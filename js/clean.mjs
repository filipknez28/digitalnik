// Čiščenje HTML člankov brez DOM, zato je na strežniku in v brskalniku enako.
// Varnost: izhod se v celoti zapiše na novo iz dovoljenih oznak in atributov, zato vhod vanj ne more
// prinesti ničesar drugega. Poleg tega uredi zgradbo: vrstice <div>, golo besedilo in <br><br> postanejo odstavki.
import {esc,isCld,thumb,srcset} from './render.mjs';

const VOID=new Set(['br','hr','img','wbr','input','meta','link','source','track','area','base','embed','param','col']);
/** Vsebina teh oznak se izpusti v celoti. */
const DROP=new Set(['script','style','template','noscript','object','embed','applet','form','input','button','select','option','textarea','svg','math','canvas','audio','video','title','head','xmp','noembed','noframes','frameset','frame','link','meta','base']);
const RAW=/^(script|style|textarea|title|xmp|noembed|noframes|noscript|iframe)$/;
const SAME={b:'strong',i:'em',strike:'s',del:'s',h1:'h2',h5:'h4',h6:'h4',tfoot:'tbody'};
const INLINE=new Set(['strong','em','u','s','sub','sup','code','a','br','img']);
const BLOCK=new Set(['p','h2','h3','h4','ul','ol','blockquote','figure','hr','div','table','pre','iframe']);
const DIVS=new Set(['vidwrap','okvir','galerija']);
const YT=/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]+(\?[\w=&%-]*)?$/; // samo način brez piškotkov (tako piše tudi politika zasebnosti)

/* ------- razčlenjevanje v drevo: {n:ime, a:{atributi}, c:[otroci]} ali {x:besedilo} ------- */
const TAG=/<(\/?)([a-zA-Z][^\s\/>]*)/y,ATTR=/[\s\/]*([^\s=\/>"'<][^\s=\/>]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/y;
const NAMED={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',colon:':',tab:'\t',newline:'\n',sol:'/'};
const decode=s=>s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+(?=;));?/gi,(m,e)=>{
  if(e[0]!=='#')return NAMED[e.toLowerCase()]||m;
  const c=/^#x/i.test(e)?parseInt(e.slice(2),16):parseInt(e.slice(1),10);
  return c>0&&c<=0x10ffff&&!(c>=0xd800&&c<=0xdfff)?String.fromCodePoint(c):'';
});
const tidy=s=>s.replace(/&nbsp;|&#160;|&#xa0;|\u00a0/gi,' ').replace(/[\u200b\u2060\ufeff]/g,'').replace(/\r\n?/g,'\n');

// katere odprte oznake nova oznaka zapre in do kod sme seči
const CLOSES={li:[['li'],['ul','ol']],tr:[['tr','td','th'],['table','thead','tbody']],td:[['td','th'],['tr','table']],th:[['td','th'],['tr','table']],
  thead:[['thead','tbody','tr','td','th'],['table']],tbody:[['thead','tbody','tr','td','th'],['table']],figcaption:[['p'],['figure']],
  a:[['a'],['li','td','th','blockquote','div','figure','figcaption','table']]};
function parse(html){
  const root={n:'#',a:{},c:[]},st=[root];
  const top=()=>st[st.length-1];
  const text=s=>{s=tidy(s);if(s)top().c.push({x:s})};
  const popTo=i=>{st.length=i};
  let i=0;const len=html.length;
  while(i<len){
    const lt=html.indexOf('<',i);
    if(lt<0){text(html.slice(i));break}
    if(lt>i)text(html.slice(i,lt));
    i=lt;
    if(html.startsWith('<!--',i)){const e=html.indexOf('-->',i+4);i=e<0?len:e+3;continue}
    TAG.lastIndex=i;const m=TAG.exec(html);
    if(!m){
      if(/[!?\/]/.test(html[i+1]||'')){const e=html.indexOf('>',i);i=e<0?len:e+1}
      else{text('&lt;');i++}
      continue;
    }
    i=TAG.lastIndex;
    const a={};
    for(;;){ATTR.lastIndex=i;const t=ATTR.exec(html);if(!t)break;const k=t[1].toLowerCase();if(!(k in a))a[k]=decode(t[2]??t[3]??t[4]??'');i=ATTR.lastIndex}
    const end=html.indexOf('>',i);i=end<0?len:end+1;
    const raw=m[2].toLowerCase(),n=SAME[raw]||raw;
    if(m[1]){ // zaključna oznaka: zapre najbližjo odprto z istim imenom
      for(let k=st.length-1;k>0;k--){if(st[k].n===n){popTo(k);break}if(/^(table|td|th)$/.test(st[k].n)&&!/^(table|thead|tbody|tr)$/.test(n))break}
      continue;
    }
    if(RAW.test(raw)){const re=new RegExp('</'+raw+'[\\s/>]','gi');re.lastIndex=i;const e=re.exec(html);if(e){const g=html.indexOf('>',e.index);i=g<0?len:g+1}else if(raw!=='iframe')i=len}
    if(DROP.has(n)&&(VOID.has(n)||RAW.test(raw)))continue;
    const rule=CLOSES[n]||(BLOCK.has(n)?[['p'],['li','td','th','blockquote','div','figure','figcaption']]:null);
    if(rule)for(let k=st.length-1;k>0;k--){if(rule[1].includes(st[k].n))break;if(rule[0].includes(st[k].n)){popTo(k);if(n!=='tr'&&n!=='thead'&&n!=='tbody')break}}
    const node={n,a,c:[]};top().c.push(node);
    if(!VOID.has(n)&&!RAW.test(raw)&&st.length<100)st.push(node);
  }
  return root.c;
}

/* ------- dovoljene oznake in atributi ------- */
const num=v=>/^\d{1,5}$/.test(v||'')?v:null;
export function safeUrl(u,mail){
  u=String(u||'').trim();
  return /^https?:\/\/[^\s<>"'`\\]+$/i.test(u)||(mail&&/^mailto:[^\s<>"'`\\]+$/i.test(u))||/^\/(?![\/\\])[^\s<>"'`\\]*$/.test(u)||(mail&&/^#[\w-]*$/.test(u))?u:null;
}
const OWN=/^https?:\/\/(www\.)?digitalnik\.top(?=\/|$)/i;
function clean(list,inLink){
  const out=[];
  for(const o of list){
    if(o.x!=null){out.push(o);continue}
    const {n,a}=o;
    if(DROP.has(n))continue;
    const h0=n==='a'&&!inLink?safeUrl(a.href,true):null,c=clean(o.c,inLink||!!h0);
    if(n==='a'){
      let h=h0; // povezave v povezavi HTML ne pozna: ostane zunanja
      if(!h){out.push(...c);continue}
      h=h.replace(OWN,'')||'/';
      out.push({n,a:{href:h},c});
    }else if(n==='img'){
      const s=safeUrl(a.src);if(!s)continue;
      const k={src:s,alt:a.alt||''},w=num(a.width),h=num(a.height);
      if(+w&&+h){k.width=w;k.height=h}
      out.push({n,a:k,c:[]});
    }else if(n==='iframe'){
      const s=(a.src||'').replace(/^(https?:)?\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//,'https://www.youtube-nocookie.com/embed/');
      if(YT.test(s))out.push({n,a:{src:s,title:a.title||'Video'},c:[]});
    }else if(n==='div'){
      const k=(a.class||'').split(/\s+/).find(x=>DIVS.has(x));
      out.push({n,a:k?{class:k}:{},c});
    }else if(n==='td'||n==='th'){
      const k={};for(const s of ['colspan','rowspan'])if(num(a[s])&&+a[s]>1&&+a[s]<=20)k[s]=a[s];
      out.push({n,a:k,c});
    }else if(INLINE.has(n)||BLOCK.has(n)||/^(li|figcaption|thead|tbody|tr)$/.test(n))out.push({n,a:{},c});
    else out.push(...c); // neznana oznaka: ostane samo njena vsebina
  }
  return out;
}

/* ------- zgradba ------- */
const isText=o=>o.x!=null;
const isBlock=o=>!isText(o)&&!INLINE.has(o.n);
const hasMedia=o=>!isText(o)&&(/^(img|iframe|hr)$/.test(o.n)||o.c.some(hasMedia));
const blank=o=>isText(o)?!o.x.trim():o.n==='br'||(!hasMedia(o)&&o.c.every(blank));
const el=(n,c,a={})=>({n,a,c});
function trim(c){
  c=c.slice();
  while(c.length&&!hasMedia(c[0])&&blank(c[0]))c.shift();
  while(c.length&&!hasMedia(c[c.length-1])&&blank(c[c.length-1]))c.pop();
  if(c.length&&isText(c[0]))c[0]={x:c[0].x.replace(/^\s+/,'')};
  const l=c.length-1;if(l>=0&&isText(c[l]))c[l]={x:c[l].x.replace(/\s+$/,'')};
  return c;
}
/** Vrstični elementi, ki vsebujejo bloke (npr. <strong><p>…), se razdelijo po blokih. */
function lift(list){
  return list.flatMap(o=>{
    if(isText(o)||isBlock(o)||!o.c.some(isBlockDeep))return [o];
    return lift(o.c).map(k=>isBlock(k)?(/^(p|h2|h3|h4)$/.test(k.n)?{...k,c:[{...o,c:k.c}]}:k):{...o,c:[k]});
  });
}
const isBlockDeep=o=>!isText(o)&&(isBlock(o)||o.c.some(isBlockDeep));
/** Vrstice → odstavki; dva ali več <br> zapored ločita odstavka. */
function paras(list,name='p'){
  const out=[];let cur=[],brs=[];
  const flush=()=>{const c=trim(cur);if(c.length&&!c.every(blank))out.push(el(name,c));cur=[];brs=[]};
  for(const o of list){
    if(!isText(o)&&o.n==='br'){brs.push(o);continue}
    if(brs.length&&isText(o)&&!o.x.trim())continue;
    if(brs.length>=2)flush();else{cur.push(...brs);brs=[]}
    cur.push(o);
  }
  flush();return out;
}
const items=c=>{ // otroci seznama so samo <li>; seznam v seznamu gre v prejšnjo alinejo
  const out=[];
  for(const o of lift(c)){
    if(o.n==='li')out.push(el('li',cell(o.c)));
    else if(o.n==='ul'||o.n==='ol'){const s=block(o);if(out.length)out[out.length-1].c.push(...s);else out.push(...s.flatMap(l=>l.c))}
    else if(!blank(o))out.push(el('li',cell([o])));
  }
  return out.filter(o=>!blank(o));
};
/** Vsebina alineje ali celice: en sam odstavek se odvije, seznami in več odstavkov ostanejo. */
function cell(c){
  if(!c.some(isBlockDeep))return trim(c);
  const b=blocks(c);
  if(b.length&&b[0].n==='p'&&b.slice(1).every(o=>o.n==='ul'||o.n==='ol'))return [...b[0].c,...b.slice(1)];
  return b;
}
function rows(c){
  const head=[],body=[];
  const add=(list,to)=>{for(const o of list){
    if(o.n==='thead')add(o.c,head);else if(o.n==='tbody')add(o.c,body);
    else if(o.n==='tr'){const t=o.c.filter(x=>x.n==='td'||x.n==='th').map(x=>({...x,c:cell(x.c)}));if(t.length)to.push(el('tr',t))}
  }};
  add(c,body);
  if(!head.length&&body.length>1&&body[0].c.every(x=>x.n==='th'))head.push(body.shift());
  return [...(head.length?[el('thead',head)]:[]),...(body.length?[el('tbody',body)]:[])];
}
/** Napis je ena vrstica: bloki v njem se zlijejo v besedilo. */
const flat=c=>c.flatMap(o=>isText(o)?[o]:isBlock(o)?[...flat(o.c),{x:' '}]:[{...o,c:flat(o.c)}]);
const deep=(c,n)=>c.flatMap(o=>isText(o)?[]:n.includes(o.n)?[o]:deep(o.c,n));
function figure(o){
  const cap=o.c.find(x=>x.n==='figcaption'),vid=deep(o.c,['iframe'])[0],tab=o.c.find(x=>x.n==='table'),img=deep(o.c,['img'])[0];
  const main=img?[img]:vid?[el('div',[vid],{class:'vidwrap'})]:tab?block(tab):[];
  if(!main.length)return cap&&!blank(cap)?blocks(cap.c):[];
  const t=cap?trim(flat(cap.c)):[];
  return [el('figure',[...main,...(t.length&&!t.every(blank)?[el('figcaption',t)]:[])])];
}
function block(o){
  switch(o.n){
    case 'hr':return [o];
    case 'iframe':return [el('div',[o],{class:'vidwrap'})];
    case 'figure':return figure(o);
    case 'ul':case 'ol':{const c=items(o.c);return c.length?[el(o.n,c)]:[]}
    case 'li':case 'td':case 'th':case 'tr':case 'thead':case 'tbody':case 'figcaption':return blocks(o.c);
    case 'table':{const c=rows(o.c);return c.length?[el('table',c)]:[]}
    case 'pre':{const t=plainOf(o);return t.trim()?[el('pre',[el('code',[{x:t.replace(/^(?:[^\S\n]*\n)+|\s+$/g,'')}])])]:[]}
    case 'blockquote':{const c=o.c.some(isBlockDeep)?blocks(o.c):trim(o.c);return c.length&&!c.every(blank)?[el('blockquote',c)]:[]}
    case 'div':
      if(o.a.class==='vidwrap'){const v=deep(o.c,['iframe'])[0];return v?[el('div',[v],{class:'vidwrap'})]:[]}
      if(o.a.class==='okvir'){const c=blocks(o.c);return c.length?[el('div',c,{class:'okvir'})]:[]}
      if(o.a.class==='galerija'){
        const f=o.c.flatMap(x=>x.n==='figure'?figure(x):deep([x],['img']).map(i=>el('figure',[i]))).filter(x=>x.n==='figure');
        return f.length>1?[el('div',f,{class:'galerija'})]:f;
      }
      return o.c.some(isBlockDeep)?blocks(o.c):paras(o.c);
    default: // p, h2, h3, h4
      if(o.c.some(isBlockDeep))return blocks(o.c);
      if(o.n==='p')return paras(o.c);
      {const c=trim(o.c.filter(x=>x.n!=='br'||1)).map(x=>x.n==='br'?{x:' '}:x);return c.length&&!c.every(blank)?[el(o.n,c)]:[]}
  }
}
function blocks(list){
  const out=[];let run=[];
  const flush=()=>{if(run.length)out.push(...paras(run));run=[]};
  for(const o of lift(list)){
    if(isBlock(o)){flush();out.push(...block(o))}else run.push(o);
  }
  flush();return out;
}
const plainOf=o=>isText(o)?o.x:o.n==='br'?'\n':o.c.map(plainOf).join('');

/* ------- zapis ------- */
const txt=s=>s.replace(/&(?!(?:[a-z][a-z0-9]{1,31}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const attrs=a=>Object.keys(a).map(k=>a[k]===''&&k!=='alt'?' '+k:` ${k}="${esc(a[k])}"`).join('');
function write(o,opt){
  if(isText(o))return txt(o.x);
  let a=o.a;
  if(o.n==='a'&&/^https?:/i.test(a.href))a={href:a.href,target:'_blank',rel:opt.ad?'sponsored noopener noreferrer nofollow':'noopener noreferrer'};
  if(o.n==='iframe')a={src:a.src,title:a.title,loading:'lazy',allowfullscreen:'',referrerpolicy:'strict-origin-when-cross-origin'};
  if(o.n==='img'){
    a={...a,loading:'lazy'};
    if(opt.show&&isCld(a.src)){const set=srcset(a.src,+a.width||0);a={...a,src:thumb(a.src,1400),'data-polna':a.src};if(set)a.srcset=set.replace(/&amp;/g,'&'),a.sizes='(max-width:740px) 100vw, 700px'}
  }
  if(opt.show&&o.n==='figure'&&opt.gal){const i=o.c[0].a;a={style:`--r:${(i.width?Math.min(3.4,Math.max(.5,i.width/i.height)):1.5).toFixed(4)}`}}
  if(VOID.has(o.n))return `<${o.n}${attrs(a)}>`;
  const inner=o.c.map(x=>write(x,{...opt,gal:o.a.class==='galerija'})).join('');
  const html=`<${o.n}${attrs(a)}>${inner}</${o.n}>`;
  return opt.show&&o.n==='table'?`<div class="table-wrap" tabindex="0" role="group" aria-label="Preglednica">${html}</div>`:html;
}

/** Očisti in uredi HTML članka. show:true pripravi za prikaz (manjše slike, drsne preglednice), sicer za shranjevanje. */
export function cleanHTML(html,opt={}){
  let h=String(html||'');
  // navadno besedilo brez oznak: vsaka vrstica je odstavek
  if(!/<[a-z!\/][\s\S]*?>/i.test(h))h=h.split(/\n+/).map(s=>s.trim()).filter(Boolean).map(s=>'<p>'+txt(s)+'</p>').join('');
  return blocks(clean(parse(h))).map(o=>write(o,opt)).join('');
}
