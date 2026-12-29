// Polje za besedilo članka: orodna vrstica, lepljenje iz drugih programov, slike, video, preglednice in razveljavitev.
// Pri shranjevanju gre vsebina skozi cleanHTML, zato na stran nikoli ne pride nič drugega kot dovoljene oznake.
import {el,articleUrl,sklon} from '../util.js';
import {cleanHTML,safeUrl} from '../clean.mjs';
import {upload} from '../upload.js';
import {ask,finder,btn,busy,toast,errText} from './ui.js';

const ISLANDS='figure,.vidwrap,hr'; // deli, ki se urejajo kot celota
const ORIGIN=/^https?:\/\/(www\.)?digitalnik\.top(?=\/|$)/i;
const para=()=>{const p=el('p');p.append(el('br'));return p};
const isEmpty=e=>!e.textContent.trim()&&!e.querySelector('img,iframe,hr,table');
const unwrap=e=>e.replaceWith(...e.childNodes);
const rename=(e,tag)=>{const n=el(tag);n.append(...e.childNodes);e.replaceWith(n);return n};
const ytId=u=>{const m=/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})(?![\w-])/.exec(u||'');return m?m[1]:/^[\w-]{11}$/.test((u||'').trim())?u.trim():''};
/** Naslov povezave, kot ga vpiše človek: domena brez https://, e-pošta ali pot na tej strani. */
export function fixUrl(u){
  u=(u||'').trim();
  if(/^[^\s@\/]+@[^\s@\/]+\.[a-z]{2,}$/i.test(u))u='mailto:'+u;
  else if(/^(?!\w+:)[\w-]+(\.[\w-]+)+([\/?#]|$)/i.test(u))u='https://'+u;
  u=u.replace(/^(https?:\/\/)(www\.)?google\.[a-z.]+\/url\?(?:.*&)?(?:q|url)=([^&]+).*$/i,(m,a,b,t)=>{try{return decodeURIComponent(t)}catch(e){return m}});
  return safeUrl(u.replace(ORIGIN,'')||(ORIGIN.test(u)?'/':''),true)||'';
}

/* ------- napis pod sliko ------- */
function readCaption(fig){
  const c=fig.querySelector('figcaption');if(!c)return {cap:'',vir:''};
  const a=[...c.querySelectorAll('a')].pop(),m=/^([\s\S]*?)[\s·]*\bvir:\s*([\s\S]*)$/i.exec(c.textContent);
  return m?{cap:m[1].trim(),vir:a&&m[2].includes(a.textContent)?a.getAttribute('href'):m[2].trim()}:{cap:c.textContent.trim(),vir:''};
}
function writeCaption(fig,cap,vir){
  let c=fig.querySelector('figcaption');
  if(!cap&&!vir){if(c)c.remove();return}
  if(!c){c=el('figcaption');fig.append(c)}
  c.replaceChildren(...(cap?[cap+(vir?(/[.!?…]$/.test(cap)?' ':'. '):'')]:[]));
  if(!vir)return;
  const u=/^(https?:\/\/|www\.)/i.test(vir)&&fixUrl(vir);
  c.append('Vir: ');
  if(u){const a=el('a',null,new URL(u,'https://x').hostname.replace(/^www\./,''));a.href=u;c.append(a)}else c.append(vir);
}

/* ------- lepljenje: Google Dokumenti in Word oblikujejo s slogi, zato jih najprej pretvorimo v oznake ------- */
function fromOffice(html,img){
  const d=new DOMParser().parseFromString(html,'text/html');
  d.querySelectorAll('b,strong').forEach(b=>{if(/^(normal|[1-4]00)$/.test(b.style.fontWeight))unwrap(b)});
  d.querySelectorAll('span[style]').forEach(s=>{
    const bold=s.style.fontWeight==='bold'||+s.style.fontWeight>=600,it=s.style.fontStyle==='italic';
    if(!s.textContent.trim()||s.closest('h1,h2,h3,h4,h5,h6'))return;
    for(const t of [bold&&'strong',it&&'em'])if(t){const x=d.createElement(t);x.append(...s.childNodes);s.append(x)}
  });
  d.querySelectorAll('p[class*="MsoListParagraph"]').forEach(p=>{ // Wordove alineje so odstavki z vpisano oznako
    const mark=[...p.querySelectorAll('[style]')].find(x=>/mso-list:\s*ignore/i.test(x.getAttribute('style'))),tag=mark&&/^\s*\w+[.)]/.test(mark.textContent)?'OL':'UL';
    if(mark)mark.remove();
    const li=d.createElement('li'),prev=p.previousElementSibling;li.append(...p.childNodes);
    if(prev&&prev.tagName===tag&&prev.dataset.word){prev.append(li);p.remove()}
    else{const l=d.createElement(tag);l.dataset.word=1;l.append(li);p.replaceWith(l)}
  });
  d.querySelectorAll(':is(h1,h2,h3,h4,h5,h6) :is(b,strong)').forEach(unwrap);
  d.querySelectorAll('a[href]').forEach(a=>{const u=fixUrl(a.getAttribute('href'));u?a.setAttribute('href',u):unwrap(a)});
  d.querySelectorAll('img').forEach(i=>{const s=img(i.getAttribute('src')||'');s?i.setAttribute('src',s):i.remove()});
  return cleanHTML(d.body.innerHTML);
}
async function toFile(src){ // data:image/…;base64 → datoteka
  const m=/^data:(image\/[\w+.-]+);base64,(.+)$/s.exec(src);if(!m)return null;
  return new File([Uint8Array.from(atob(m[2].replace(/\s/g,'')),c=>c.charCodeAt(0))],'slika',{type:m[1]});
}

export function mountBody(host,{onInput=()=>{}}={}){
  const tools=el('div','tools'),ctx=el('div','tools tools-ctx'),root=el('div','body-edit prose'),stat=el('div','a-hint ed-stat');
  const pickImg=el('input'),pickGal=el('input');
  for(const f of [pickImg,pickGal]){f.type='file';f.accept='image/*';f.hidden=true}pickGal.multiple=true;
  tools.setAttribute('role','toolbar');tools.setAttribute('aria-label','Oblikovanje besedila');ctx.setAttribute('role','toolbar');ctx.hidden=true;
  root.contentEditable='true';root.spellcheck=true;root.lang='sl';
  root.setAttribute('role','textbox');root.setAttribute('aria-multiline','true');root.setAttribute('aria-label','Besedilo članka');
  const stick=el('div','ed-tools');stick.append(tools,ctx);host.append(stick,root,stat,pickImg,pickGal);
  try{document.execCommand('defaultParagraphSeparator',false,'p');document.execCommand('styleWithCSS',false,false)}catch(e){}

  /* ------- izbor ------- */
  let last=null,chosen=null; // zadnji izbor v polju; izbrana slika, video ali črta
  const inside=n=>n&&root.contains(n);
  function cur(){
    const s=getSelection();
    if(s.rangeCount&&inside(s.getRangeAt(0).commonAncestorContainer))last=s.getRangeAt(0).cloneRange();
    return last&&inside(last.startContainer)?last:null;
  }
  function select(a,b,c=a,d=b){
    const len=n=>n.nodeType===3?n.length:n.childNodes.length,r=document.createRange(),s=getSelection();
    r.setStart(a,Math.min(b,len(a)));r.setEnd(c,Math.min(d,len(c)));
    // isti izbor pustimo pri miru: ponovna postavitev kazalca izklopi pravkar vklopljeno krepko ali ležečo pisavo
    if(document.activeElement===root&&s.rangeCount){const x=s.getRangeAt(0);if(x.startContainer===r.startContainer&&x.startOffset===r.startOffset&&x.endContainer===r.endContainer&&x.endOffset===r.endOffset){last=r;return}}
    root.focus({preventScroll:true});s.removeAllRanges();s.addRange(r);last=r.cloneRange();
  }
  const caret=(e,end)=>{let n=e;while((end?n.lastChild:n.firstChild)&&!/^(BR|IMG)$/.test((end?n.lastChild:n.firstChild).nodeName))n=end?n.lastChild:n.firstChild;select(n,end?1e9:0)};
  const near=(n,sel)=>{const e=n&&(n.nodeType===1?n:n.parentElement),x=e&&e.closest(sel);return x&&x!==root&&inside(x)?x:null};
  const top=n=>{while(n&&n.parentNode!==root)n=n.parentNode;return n};
  /** Blok na mestu izbora: otrok polja ali okvirja. */
  const blockOf=n=>{if(n===root)return null;while(n.parentNode!==root&&!n.parentNode.classList?.contains('okvir'))n=n.parentNode;return n};
  const atEnd=(n,o,b)=>{const t=document.createRange();t.setStart(n,o);t.setEnd(b,b.childNodes.length);return !t.toString()&&!t.cloneContents().querySelector?.('img')};
  const atStart=(n,o,b)=>{const t=document.createRange();t.setStart(b,0);t.setEnd(n,o);return !t.toString()&&!t.cloneContents().querySelector?.('img')};
  function selected(){
    const r=cur();if(!r)return [];
    let a=blockOf(r.startContainer),b=blockOf(r.endContainer);
    if(!a||!b)return [...root.children];
    if(a.parentNode!==b.parentNode){a=top(a);b=top(b)}
    if(b!==a&&atStart(r.endContainer,r.endOffset,b))b=b.previousElementSibling||b; // trojni klik seže na začetek naslednjega odstavka
    const out=[];for(let x=a;x;x=x.nextElementSibling){out.push(x);if(x===b)break}
    return out;
  }
  /* Izbor, ki se začne ali konča pri sliki, videu ali črti (tudi Ctrl+A): brskalnik ga ne zna izbrisati, zato to naredimo sami. */
  const island=n=>near(n,'.galerija')||near(n,ISLANDS);
  const hard=r=>!!r&&!r.collapsed&&[r.startContainer,r.endContainer].some(n=>n===root||island(n));
  function remove(r){
    const i=island(r.startContainer),j=island(r.endContainer),g=r.cloneRange();
    if(i)g.setStartBefore(i);if(j)g.setEndAfter(j);
    const a=g.startContainer===root?null:top(g.startContainer),b=g.endContainer===root?null:top(g.endContainer);
    g.deleteContents();chosen=null;
    if(a){caret(a,true);if(b&&b!==a&&/^(P|H\d)$/.test(a.nodeName)&&/^(P|H\d)$/.test(b.nodeName)){a.append(...b.childNodes);b.remove()}if(!a.firstChild){a.append(el('br'));caret(a)}}
    else if(b)caret(b);
    else{const p=para();g.insertNode(p);caret(p)}
  }
  /** Izvede fn, izbor pa ostane na istih mestih v besedilu. */
  function keep(fn){
    if(chosen)return fn();
    const r=cur(),s=r&&[r.startContainer,r.startOffset,r.endContainer,r.endOffset],out=fn();
    if(s&&inside(s[0])&&inside(s[2])&&s[0]!==root)select(...s);
    return out;
  }

  /* ------- razveljavitev: lastna, ker brskalnikova ne pozna slik, preglednic in okvirjev ------- */
  const past=[];let at=-1,timer=0;
  const path=(n,o)=>{const p=[o];while(n!==root){p.unshift([...n.parentNode.childNodes].indexOf(n));n=n.parentNode}return p};
  const find=p=>{let n=root;for(const i of p.slice(0,-1)){if(!n.childNodes[i])break;n=n.childNodes[i]}return [n,p[p.length-1]]};
  function snap(){
    clearTimeout(timer);const html=root.innerHTML.replace(/ data-(izbran|ph)="[^"]*"/g,'');
    if(at>=0&&past[at].html===html)return;
    const r=cur();past.length=at+1;past.push({html,s:r?[path(r.startContainer,r.startOffset),path(r.endContainer,r.endOffset)]:null});
    if(past.length>150)past.shift();
    at=past.length-1;
  }
  function travel(d){
    snap();if(!past[at+d])return;
    at+=d;const p=past[at];root.innerHTML=p.html;chosen=null;
    if(p.s)select(...find(p.s[0]),...find(p.s[1]));
    touched();
  }
  /** Sprememba z gumbom: en korak razveljavitve. */
  function change(fn){snap();const out=fn();settle();snap();touched();return out}
  function touched(){context();count();onInput()}

  /* ------- red v polju ------- */
  function settle(){
    keep(()=>{
      root.querySelectorAll('p>:is(ul,ol,p,h2,h3,blockquote,figure,table,div)').forEach(x=>{if(x.parentNode.nodeName==='P')unwrap(x.parentNode)});
      for(const box of [root,...root.querySelectorAll('.okvir')])[...box.childNodes].forEach(n=>{ // golo besedilo in tuje oznake v odstavke
        if(n.nodeType===3&&!n.data.trim())n.remove();
        else if(n.nodeName==='DIV'&&!n.className)rename(n,'p');
        else if(n.nodeType===3||/^(SPAN|FONT|B|STRONG|I|EM|A|U|S|CODE|BR)$/.test(n.nodeName)){
          const p=n.previousSibling;
          if(p&&p.loose)p.append(n);else{const x=el('p');x.loose=true;n.replaceWith(x);x.append(n)}
        }
      });
      root.querySelectorAll('p').forEach(p=>{delete p.loose});
      root.querySelectorAll('blockquote').forEach(q=>{if(!q.querySelector('p')){const p=el('p');p.append(...q.childNodes);q.append(p)}});
      root.querySelectorAll('span:not(.nalagam span),font').forEach(unwrap); // slogi, ki jih doda brskalnik ob združevanju odstavkov
      root.querySelectorAll('[style]').forEach(x=>x.removeAttribute('style'));
      root.querySelectorAll(ISLANDS+',.galerija').forEach(x=>{x.contentEditable='false'});
      mark();
      if(!root.lastElementChild||!/^(P|H2|H3|H4|UL|OL)$/.test(root.lastElementChild.nodeName))root.append(para());
    });
  }
  const mark=()=>{root.querySelectorAll('[data-izbran]').forEach(x=>{if(x!==chosen)delete x.dataset.izbran});if(chosen)chosen.dataset.izbran=''};
  const messy=()=>[...root.childNodes].some(n=>n.nodeType===3?n.data.trim():n.nodeName==='DIV'&&!n.className)||!root.firstElementChild||root.querySelector('font,p>ul,p>ol,[style]')||root.querySelector('span:not(.nalagam span)');
  /** Vstavi blok za trenutnega (prazen odstavek zamenja) in postavi kazalec v naslednji odstavek. */
  function insert(...nodes){
    const r=cur(),b=chosen&&inside(chosen)?top(chosen):r&&r.startContainer!==root?top(r.startContainer):root.lastElementChild;
    if(b&&b.nodeName==='P'&&isEmpty(b))b.replaceWith(...nodes);else if(b)b.after(...nodes);else root.append(...nodes);
    const e=nodes[nodes.length-1];let p=e.nextElementSibling;chosen=null;
    if(!p||!/^(P|H2|H3|H4)$/.test(p.nodeName)){p=para();e.after(p)}
    caret(p);
  }

  /* ------- oblikovanje ------- */
  const cmd=(c,v)=>{const r=cur();if(r)select(r.startContainer,r.startOffset,r.endContainer,r.endOffset);else root.focus();change(()=>document.execCommand(c,false,v))};
  /* Krepko in ležeče brez izbranega besedila velja za to, kar sledi. Če brskalnik izbiro do prve črke pozabi, jo uveljavimo na vpisanem. */
  let pen=null;
  const state=c=>{try{return document.queryCommandState(c)}catch(e){return false}};
  function style(c){
    const r=cur(),flat=!chosen&&r&&r.collapsed,on=flat&&!state(c);
    cmd(c);if(!flat)return;
    const x=cur();pen={at:[x.startContainer,x.startOffset],want:{...(pen&&pen.want),[c]:on}};
    for(const k in pen.want)tools.querySelector(`[data-t=${k}]`).setAttribute('aria-pressed',pen.want[k]);
  }
  const penHere=()=>{const r=pen&&cur();return !!r&&r.collapsed&&r.startContainer===pen.at[0]&&r.startOffset===pen.at[1]};
  function penApply(){
    const w=pen.want,[n,o]=pen.at,r=cur();pen=null;
    const wrong=Object.keys(w).filter(c=>state(c)!==w[c]);
    if(!wrong.length||!r||r.startContainer!==n||n.nodeType!==3||r.startOffset<=o)return;
    select(n,o,n,r.startOffset);wrong.forEach(c=>document.execCommand(c));
    const x=cur();select(x.endContainer,x.endOffset);
  }
  const flatten=l=>l.flatMap(b=>{if(b.nodeName!=='BLOCKQUOTE')return [b];const c=[...b.children];unwrap(b);return c});
  function setBlock(tag){
    change(()=>{
      const l=selected().filter(b=>/^(P|H2|H3|H4|BLOCKQUOTE)$/.test(b.nodeName));if(!l.length)return;
      const off=l.every(b=>b.nodeName===tag);let first=null;
      keep(()=>{flatten(l).forEach(b=>{const n=rename(b,off?'P':tag);first=first||n})});
      if(first&&!inside(cur()?.startContainer))caret(first);
    });
  }
  function quote(){
    change(()=>{
      const l=selected().filter(b=>/^(P|H2|H3|H4|BLOCKQUOTE)$/.test(b.nodeName));if(!l.length)return;
      keep(()=>{
        if(l.every(b=>b.nodeName==='BLOCKQUOTE')){flatten(l);return}
        const q=el('blockquote');l[0].before(q);q.append(...flatten(l).map(b=>b.nodeName==='P'?b:rename(b,'p')));
      });
    });
  }
  /* Seznam: brskalnikov ukaz pri tem prestavi kazalec na začetek, zato ga naredimo sami. */
  const isList=b=>b.nodeName==='UL'||b.nodeName==='OL';
  function list(tag){
    change(()=>{
      const l=selected().filter(b=>isList(b)||/^(P|H2|H3|H4|BLOCKQUOTE)$/.test(b.nodeName));if(!l.length)return;
      keep(()=>{
        if(l.every(b=>b.nodeName===tag)){ // že seznam: izbrane alineje postanejo odstavki
          const r=cur();[...l[0].parentNode.querySelectorAll('li')].filter(li=>r.intersectsNode(li)&&![...li.querySelectorAll('li')].some(x=>r.intersectsNode(x))).forEach(unlist);return;
        }
        const u=el(tag);l[0].before(u);
        flatten(l).forEach(b=>{if(isList(b)){u.append(...b.children);b.remove()}else u.append(rename(b,'li'))});
      });
    });
  }
  function unlist(li){
    const u=li.parentNode,up=u.parentNode.closest('li'),rest=u.cloneNode(false);
    while(li.nextSibling)rest.append(li.nextSibling);
    if(up&&inside(up)){if(rest.children.length)li.append(rest);up.after(li)} // alineja v alineji gre za eno raven ven
    else{
      const p=el('p'),sub=[...li.children].filter(isList);p.append(...[...li.childNodes].filter(n=>!sub.includes(n)));if(!p.firstChild)p.append(el('br'));
      u.after(p,...sub,...(rest.children.length?[rest]:[]));li.remove();
    }
    if(!u.children.length)u.remove();
  }
  function frameBox(){
    change(()=>{
      const l=selected().map(b=>top(b)).filter((b,i,a)=>b&&a.indexOf(b)===i&&!b.matches(ISLANDS)&&!b.classList.contains('okvir'));
      const d=el('div','okvir');
      if(!l.length||l.every(isEmpty)){const h=el('h3',null,'Na kratko');d.append(h,para());insert(d);caret(d.lastChild);return}
      keep(()=>{l[0].before(d);d.append(...l)});
    });
  }
  function clear(){
    cmd('removeFormat');
    change(()=>keep(()=>flatten(selected()).filter(b=>/^H/.test(b.nodeName)).forEach(b=>rename(b,'p'))));
  }

  /* ------- povezave ------- */
  async function linkTo(){
    const r=cur(),a=r&&near(r.startContainer,'a'),old=a?a.getAttribute('href'):'',text=a?a.textContent:r?r.toString():'';
    const v=await ask({title:a?'Uredi povezavo':'Povezava',ok:a?'Shrani':'Vstavi',
      fields:{u:{label:'Prilepi naslov ali poišči svoj članek',value:old,placeholder:'https:// ali beseda iz naslova'},t:{label:'Besedilo povezave',value:text}},
      check:v=>fixUrl(v.u)?'':'Naslov ni pravilen. Začne naj se s https://, lahko pa izbereš članek s seznama.',
      more({fields,panel}){
        const box=el('div','a-hits');panel.append(box);
        finder(fields.u.input,box,x=>{fields.u.value=articleUrl(x);if(!fields.t.value)fields.t.value=x.title;box.replaceChildren()},{when:q=>q&&!/^(https?:|mailto:|\/|#|www\.)/i.test(q)});
      }});
    if(!v)return;
    const u=fixUrl(v.u),t=v.t||u.replace(/^(https?:\/\/(www\.)?|mailto:)/,'');
    change(()=>{
      if(a&&inside(a)){a.setAttribute('href',u);if(t!==text)a.textContent=t;caret(a,true);return}
      if(r&&!r.collapsed&&t===text){select(r.startContainer,r.startOffset,r.endContainer,r.endOffset);document.execCommand('createLink',false,u);return}
      const n=el('a',null,t);n.href=u;
      if(!r)caret(root.lastElementChild,true);
      const x=cur();x.deleteContents();x.insertNode(n);select(n.parentNode,[...n.parentNode.childNodes].indexOf(n)+1);
    });
  }
  const unlink=a=>change(()=>keep(()=>unwrap(a)));

  /* ------- slike ------- */
  const pending=new Set();
  const track=p=>{pending.add(p);p.finally(()=>pending.delete(p));return p};
  async function addImages(files,gallery){
    files=[...files].filter(f=>f.type.startsWith('image/'));if(!files.length)return;
    const figs=files.map(()=>{const f=el('figure','nalagam');f.append(el('span',null,'Nalagam sliko …'));return f});
    change(()=>{
      const g=gallery&&(gallery===true?el('div','galerija'):gallery);
      if(g){g.append(...figs);if(!inside(g))insert(g)}else insert(...figs);
    });
    let ok=0;
    for(const [i,f] of files.entries()){ // ena za drugo, da telefon ne ostane brez pomnilnika
      const fig=figs[i];
      try{
        const u=await track(upload(f,'slika',{max:2000})),img=el('img');
        img.src=u.url;img.alt='';if(u.w){img.width=u.w;img.height=u.h}
        fig.classList.remove('nalagam');fig.replaceChildren(img);ok++;
      }catch(e){fig.remove();toast('Slika ni naložena: '+errText(e),'err')}
    }
    settle();past.forEach(p=>{if(/class="nalagam"/.test(p.html))p.old=true});
    for(let i=past.length-1;i>=0;i--)if(past[i].old){past.splice(i,1);if(at>=i)at--} // razveljavitev ne vrne okvirja »Nalagam«
    snap();touched();
    if(ok===1&&files.length===1&&figs[0].isConnected)await editImage(figs[0]);
  }
  async function editImage(fig){
    const img=fig.querySelector('img');if(!img)return;
    const old=readCaption(fig),alt=img.getAttribute('alt')||'';
    const v=await ask({title:'Slika',ok:'Shrani',fields:{
      cap:{label:'Napis pod sliko',value:old.cap,max:300},
      vir:{label:'Vir (ime ali povezava)',value:old.vir,max:300},
      alt:{label:'Kaj je na sliki',value:alt===old.cap?'':alt,max:300,hint:'Za slepe bralce in za Google. Če pustiš prazno, velja napis.'}}});
    if(!v)return;
    change(()=>{if(v.cap!==old.cap||v.vir!==old.vir)writeCaption(fig,v.cap,v.vir);img.alt=v.alt||v.cap});
  }
  /** Slike iz prilepljenega besedila prenesemo k sebi, ker tuje povezave prenehajo delovati. */
  function adopt(list){
    list.forEach((src,i)=>root.querySelectorAll(`img[src$="?uvoz=${i}"]`).forEach(img=>{
      const fig=img.closest('figure')||img;img.src=/^data:/.test(src)?'/favicon.svg':src;
      track((async()=>{
        try{
          const f=/^data:/.test(src)?await toFile(src):src;
          const u=await upload(f,'slika',{max:2000});img.src=u.url;if(u.w){img.width=u.w;img.height=u.h}
        }catch(e){fig.remove();toast('Ena od prilepljenih slik ni prenesena. Dodaj jo z gumbom Slika.','err')}
        touched();
      })());
    }));
  }

  async function video(){
    const v=await ask({title:'Video z YouTuba',ok:'Vstavi',fields:{u:{label:'Povezava do videa',placeholder:'https://www.youtube.com/watch?v=…'},t:{label:'Naslov videa (za bralnike zaslona)',max:120}},check:v=>ytId(v.u)?'':'To ni povezava do videa na YouTubu.'});
    if(v)change(()=>insert(videoNode(ytId(v.u),v.t)));
  }
  function videoNode(id,title){
    const d=el('div','vidwrap'),f=el('iframe');f.src='https://www.youtube-nocookie.com/embed/'+id;f.title=title||'Video';d.append(f);return d;
  }
  async function table(){
    const n=(a,b)=>Array.from({length:b-a+1},(_,i)=>[a+i,a+i]);
    const v=await ask({title:'Preglednica',ok:'Vstavi',text:'Preglednico lahko tudi prilepiš iz Excela ali Google Preglednic.',fields:{s:{label:'Stolpci',type:'select',options:n(2,8),value:3},v:{label:'Vrstice (brez glave)',type:'select',options:n(1,20),value:3}}});
    if(!v)return;
    const t=el('table'),h=el('thead'),b=el('tbody'),row=(tag)=>{const r=el('tr');for(let i=0;i<+v.s;i++){const c=el(tag);c.append(el('br'));r.append(c)}return r};
    h.append(row('th'));for(let i=0;i<+v.v;i++)b.append(row('td'));t.append(h,b);
    change(()=>{insert(t);caret(t.rows[0].cells[0])});
  }

  /* ------- vrstica za izbrani del: slika, video, preglednica, okvir, povezava ------- */
  let shown=null;
  const move=(e,d)=>change(()=>{const s=d<0?e.previousElementSibling:e.nextElementSibling;if(s)d<0?s.before(e):s.after(e);e.scrollIntoView({block:'nearest'})});
  const drop=e=>change(()=>{const p=e.nextElementSibling||e.previousElementSibling;e.remove();chosen=null;if(p&&inside(p)&&!p.matches(ISLANDS))caret(p)});
  function context(){
    const r=cur(),n=r&&r.startContainer;
    if(chosen&&!inside(chosen))chosen=null;
    const e=chosen||near(n,'table')||near(n,'a')||near(n,'.okvir');
    tools.querySelectorAll('[data-t]').forEach(b=>{
      let on=false;const t=b.dataset.t;
      if(!chosen&&n)try{on=t==='bold'||t==='italic'?(pen&&t in pen.want?pen.want[t]:document.queryCommandState(t)):t==='link'?!!near(n,'a'):!!near(n,t)}catch(x){}
      b.setAttribute('aria-pressed',on);
    });
    if(e===shown)return;
    shown=e;ctx.hidden=!e;ctx.replaceChildren();if(!e)return;
    const add=(t,fn,l)=>{const b=btn(t,'small',fn,l);b.addEventListener('mousedown',x=>x.preventDefault());ctx.append(b)},label=t=>{ctx.append(el('b',null,t));ctx.setAttribute('aria-label',t)};
    const order=()=>{add('↑',()=>move(e,-1),'Premakni više');add('↓',()=>move(e,1),'Premakni niže')};
    if(e.nodeName==='FIGURE'){
      const g=e.closest('.galerija');label(g?'Slika v galeriji':'Slika');add('Napis in vir',()=>editImage(e));order();
      if(g){add('Dodaj slike',()=>{pickGal.dataset.g=1;pickGal.click()});add('Galerija ↑',()=>move(g,-1),'Galerijo premakni više');add('Galerija ↓',()=>move(g,1),'Galerijo premakni niže')}
      add('Odstrani',()=>drop(e));
    }else if(e.nodeName==='A'){
      label('Povezava');ctx.append(el('span','a-dim tools-url',e.getAttribute('href')));
      add('Uredi',linkTo);add('Odpri',()=>window.open(new URL(e.getAttribute('href'),location.origin),'_blank','noopener'));add('Odstrani povezavo',()=>unlink(e));
    }else if(e.nodeName==='TABLE'){
      label('Preglednica');
      const row=()=>near(cur()?.startContainer,'tr')||e.rows[e.rows.length-1],i=()=>{const c=near(cur()?.startContainer,'td,th');return c?c.cellIndex:0};
      const fresh=(r,tag)=>{const x=el('tr');for(let k=0;k<r.cells.length;k++){const c=el(tag);c.append(el('br'));x.append(c)}return x};
      add('+ Vrstica',()=>change(()=>{const r=row(),x=fresh(r,'td'),b=e.tBodies[0]||e.createTBody();r.closest('thead')?b.prepend(x):r.after(x);caret(x.cells[0])}));
      add('+ Stolpec',()=>change(()=>{const k=i();[...e.rows].forEach(r=>{const c=el(r.closest('thead')?'th':'td');c.append(el('br'));r.cells[k]?r.cells[k].after(c):r.append(c)})}));
      add('− Vrstica',()=>change(()=>{const r=row(),x=r.nextElementSibling||r.previousElementSibling||e.rows[0];r.remove();if(!e.rows.length)e.remove();else if(inside(x))caret(x.cells[0])}));
      add('− Stolpec',()=>change(()=>{const k=i();[...e.rows].forEach(r=>{r.cells[k]?.remove();if(!r.cells.length)r.remove()});if(!e.rows.length)e.remove()}));
      order();add('Odstrani',()=>drop(e));
    }else if(e.nodeName==='HR'){label('Črta');order();add('Odstrani',()=>drop(e))}
    else if(e.classList.contains('vidwrap')){label('Video');order();add('Odstrani',()=>drop(e))}
    else{label('Okvir');order();add('Odstrani okvir',()=>change(()=>keep(()=>unwrap(e))))}
  }
  /** Nov odstavek pod izbrano sliko. */
  function below(){const p=para();snap();top(chosen).after(p);choose(null);caret(p)}
  function choose(e){
    chosen=e;mark();if(e)getSelection().removeAllRanges();
    context();
  }
  root.addEventListener('mousedown',e=>{if(chosen&&!e.target.closest(ISLANDS))choose(null)});
  root.addEventListener('click',e=>{const i=e.target.closest(ISLANDS);if(i&&inside(i)){e.preventDefault();choose(i)}if(e.target.closest('a'))e.preventDefault()});
  root.addEventListener('dblclick',e=>{const f=e.target.closest('figure');if(f)editImage(f)});
  const life=new AbortController(); // poslušalci zunaj polja veljajo, dokler je polje na strani
  document.addEventListener('selectionchange',()=>{
    if(!root.isConnected){life.abort();return}
    const s=getSelection();if(!s.rangeCount||!inside(s.anchorNode))return;
    if(chosen)return; // izbor slike odpravi šele klik ali tipka
    if(pen&&!pen.typing&&!penHere())pen=null;
    cur();context();
  },{signal:life.signal});

  /* ------- tipkovnica ------- */
  root.addEventListener('focus',()=>{if(!root.firstElementChild)root.append(para())});
  root.addEventListener('beforeinput',e=>{
    if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){e.preventDefault();travel(e.inputType==='historyUndo'?-1:1);return}
    if(pen){if(/^insert(Text|ReplacementText|CompositionText|FromDictation)$/.test(e.inputType)&&penHere())pen.typing=true;else if(!pen.typing&&!/^format/.test(e.inputType))pen=null}
    const r=cur();if(chosen||!hard(r))return;
    if(/^delete/.test(e.inputType)){e.preventDefault();change(()=>remove(r))}else if(/^insert/.test(e.inputType)){snap();remove(r)}
  });
  root.addEventListener('input',e=>{
    if(pen&&pen.typing&&!e.isComposing)penApply();
    const one=root.children.length===1&&root.firstElementChild;
    if(/^delete/.test(e.inputType)&&one&&isEmpty(one)){const p=para();one.replaceWith(p);caret(p)} // izbrisano je vse: naprej kot navaden odstavek
    if(messy())settle();clearTimeout(timer);timer=setTimeout(snap,500);count();onInput();
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||!root.isConnected||!chosen||document.querySelector('dialog[open]')||/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(document.activeElement?.nodeName))return;
    const t=top(chosen);
    if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();drop(chosen)}
    else if(e.key==='Enter'){e.preventDefault();below();touched()}
    else if(/^Arrow/.test(e.key)){const up=/Up|Left/.test(e.key),n=up?t.previousElementSibling:t.nextElementSibling;e.preventDefault();if(!n)return;if(n.matches(ISLANDS+',.galerija'))choose(n.matches('.galerija')?n.firstElementChild:n);else{choose(null);caret(n,up)}}
    else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey)below(); // tipkanje se nadaljuje pod sliko
    else if(e.key==='Escape')choose(null);
  },{signal:life.signal});
  root.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
    if(mod&&!e.altKey&&k==='z'){e.preventDefault();travel(e.shiftKey?1:-1);return}
    if(mod&&!e.altKey&&k==='y'){e.preventDefault();travel(1);return}
    if(mod&&!e.altKey&&k==='k'){e.preventDefault();linkTo();return}
    if(mod&&!e.altKey&&k==='a'){e.preventDefault();choose(null);select(root,0,root,root.childNodes.length);return}
    const r=cur();if(chosen||!r||mod)return;
    if(hard(r)){
      if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();change(()=>remove(r))}
      else if(e.key.length===1||e.key==='Enter'){snap();remove(r)} // znak nato vpiše brskalnik
      return;
    }
    if(!r.collapsed)return;
    const p=near(r.startContainer,'p,h2,h3,h4'),b=p&&near(p.parentNode,'blockquote,.okvir');
    // brisanje ob sliki, videu ali črti jo najprej izbere, šele drugi pritisk jo odstrani
    const back=e.key==='Backspace',by=p&&(back&&p.nodeName==='P'&&atStart(r.startContainer,r.startOffset,p)?p.previousElementSibling:e.key==='Delete'&&atEnd(r.startContainer,r.startOffset,p)?p.nextElementSibling:null);
    if(by&&by.matches(ISLANDS+',.galerija')){
      e.preventDefault();if(isEmpty(p)&&p.nextElementSibling)change(()=>p.remove());
      choose(by.matches('.galerija')?by[back?'lastElementChild':'firstElementChild']:by);return;
    }
    if(by&&by.nodeName==='TABLE'){e.preventDefault();if(isEmpty(p)&&p.nextElementSibling)change(()=>p.remove());const c=by.querySelectorAll('td,th');caret(c[back?c.length-1:0],back);return}
    if(e.key==='Enter'&&!e.shiftKey&&b&&isEmpty(p)&&!p.nextElementSibling&&p.previousElementSibling){ // prazna zadnja vrstica: ven iz citata ali okvirja
      e.preventDefault();change(()=>{const n=para();b.after(n);p.remove();caret(n)});
    }else if(e.key==='Backspace'&&b&&!p.previousElementSibling&&atStart(r.startContainer,r.startOffset,p)){
      e.preventDefault();change(()=>keep(()=>unwrap(b)));
    }else if(e.key==='Backspace'&&p&&/^H/.test(p.nodeName)&&atStart(r.startContainer,r.startOffset,p)){
      e.preventDefault();change(()=>{const n=keep(()=>rename(p,'p'));if(isEmpty(n)){n.replaceChildren(el('br'));caret(n)}});
    }else if(e.key==='Tab'&&near(r.startContainer,'td,th')){
      const c=near(r.startContainer,'td,th'),all=[...c.closest('table').querySelectorAll('td,th')],n=all[all.indexOf(c)+(e.shiftKey?-1:1)];
      if(n){e.preventDefault();caret(n)}
    }
  });

  /* ------- lepljenje in spuščanje datotek ------- */
  for(const type of ['copy','cut'])document.addEventListener(type,e=>{ // izbrana slika ali izbor, ki sega čez njo
    if(!root.isConnected||!e.clipboardData||document.querySelector('dialog[open]')||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.nodeName))return;
    const r=cur(),s=getSelection();if(!chosen&&!(hard(r)&&s.rangeCount&&inside(s.anchorNode)))return;
    const box=el('div');if(chosen)box.append(chosen.cloneNode(true));else box.append(r.cloneContents());
    e.preventDefault();e.clipboardData.setData('text/html',cleanHTML(box.innerHTML));e.clipboardData.setData('text/plain',[...box.children].map(x=>x.textContent.trim()).filter(Boolean).join('\n\n'));
    if(type==='cut'){const c=chosen;c?drop(c):change(()=>remove(r))}
  },{signal:life.signal});
  root.addEventListener('paste',e=>{
    const c=e.clipboardData;if(!c)return;
    e.preventDefault();if(chosen)below();
    const html=c.getData('text/html'),text=c.getData('text/plain').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ');
    const files=[...c.files].filter(f=>f.type.startsWith('image/'));
    if(files.length&&!text.trim()){addImages(files);return}
    const r=cur(),line=text.trim();
    if(r&&!r.collapsed&&/^https?:\/\/\S+$/.test(line)&&fixUrl(line)){cmd('createLink',fixUrl(line));return} // naslov čez izbrano besedilo
    const p=r&&near(r.startContainer,'p');
    if(/^https?:\/\/\S+$/.test(line)&&/youtu/.test(line)&&ytId(line)&&p&&isEmpty(p)){change(()=>insert(videoNode(ytId(line))));return}
    const imgs=[];
    let out=html&&/<[a-z]/i.test(html)?fromOffice(html,s=>{
      s=s.replace(ORIGIN,'').replace(/\/c_limit,f_auto,q_auto,w_\d+(?=\/)/,'');
      return /^(https:\/\/res\.cloudinary\.com\/vdenuu6t\/|\/(?!\/))/.test(s)?s:/^(https?:|data:image\/)/.test(s)?'/favicon.svg?uvoz='+(imgs.push(s)-1):'';
    }):cleanHTML(text);
    if(!out)out=cleanHTML(text);
    if(!out&&!text)return;
    change(()=>place(out,text));adopt(imgs);
  });
  function place(html,text){
    let r=cur();if(!r){root.focus();caret(root.lastElementChild,true);r=cur()}
    if(!r.collapsed){select(r.startContainer,r.startOffset,r.endContainer,r.endOffset);if(hard(r))remove(r);else document.execCommand('delete');settle();r=cur()}
    const t=el('template');t.innerHTML=html;const l=[...t.content.children];
    const inner=near(r.startContainer,'li,td,th,h2,h3,h4,blockquote p');
    if(!l.length||(l.length===1&&l[0].nodeName==='P')||inner){ // ena vrstica ali v seznam, celico, naslov: samo besedilo
      const f=document.createDocumentFragment();
      if(/^[ \t]/.test(text))f.append(' ');
      l.forEach((x,i)=>{if(i)f.append(' ');/^P$/.test(x.nodeName)?f.append(...x.childNodes):f.append(x.textContent)});
      if(/[ \t]$/.test(text)&&l.length)f.append(' ');
      f.normalize();const e=f.lastChild;r.insertNode(f);if(e)select(...(e.nodeType===3?[e,e.length]:[e.parentNode,[...e.parentNode.childNodes].indexOf(e)+1]));return;
    }
    const b=r.startContainer===root?null:blockOf(r.startContainer);
    if(!b){insert(...l);return}
    const tail=document.createRange();tail.setStart(r.startContainer,r.startOffset);tail.setEnd(b,b.childNodes.length);
    const rest=b.cloneNode(false);rest.append(tail.extractContents());b.after(...l,rest);
    if(isEmpty(b))b.remove();if(isEmpty(rest))rest.remove();
    const e=l[l.length-1];e.matches(ISLANDS+',table,.galerija')?(()=>{let p=e.nextElementSibling;if(!p){p=para();e.after(p)}caret(p)})():caret(e,true);
  }
  root.addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault()});
  root.addEventListener('drop',e=>{
    if(!e.dataTransfer.files.length)return;
    e.preventDefault();
    const c=document.caretPositionFromPoint?document.caretPositionFromPoint(e.clientX,e.clientY):null,r=!c&&document.caretRangeFromPoint?document.caretRangeFromPoint(e.clientX,e.clientY):null;
    const n=c?c.offsetNode:r&&r.startContainer;if(inside(n)&&n!==root)select(n,c?c.offset:r.startOffset);
    addImages(e.dataTransfer.files);
  });

  /* ------- orodna vrstica ------- */
  const TOOLS=[
    ['B','Krepko (Ctrl+B)',()=>style('bold'),'bold'],['I','Ležeče (Ctrl+I)',()=>style('italic'),'italic'],['Povezava','Povezava (Ctrl+K)',linkTo,'link'],0,
    ['Naslov','Naslov poglavja',()=>setBlock('H2'),'h2'],['Podnaslov','Manjši naslov',()=>setBlock('H3'),'h3'],['Citat','Izpostavljena izjava',quote,'blockquote'],
    ['• Seznam','Seznam z alinejami',()=>list('UL'),'ul'],['1. Seznam','Oštevilčen seznam',()=>list('OL'),'ol'],0,
    ['Slika','Dodaj sliko (lahko jo tudi prilepiš ali povlečeš)',()=>{pickImg.click()}],['Galerija','Več slik skupaj',()=>{delete pickGal.dataset.g;pickGal.click()}],['Video','Video z YouTuba',video],
    ['Preglednica','Preglednica',table],['Okvir','Okvir z dodatnimi podatki',frameBox,'.okvir'],['Črta','Ločilna črta',()=>change(()=>insert(el('hr')))],0,
    ['Počisti','Odstrani oblikovanje',clear],['↶','Razveljavi (Ctrl+Z)',()=>travel(-1)],['↷','Uveljavi znova (Ctrl+Y)',()=>travel(1)]
  ];
  const GLYPH={
    'Povezava':'<path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.1-1.1"/>',
    'Naslov':'<path d="M4 5h16M12 5v15" stroke-width="2.8"/>','Podnaslov':'<path d="M7 10h10M12 10v10"/>',
    'Citat':'<path d="M5 6v12M10 8h10M10 12h10M10 16h6"/>',
    '• Seznam':'<path d="M10 6h10M10 12h10M10 18h10M5 6h.01M5 12h.01M5 18h.01"/>',
    '1. Seznam':'<path d="M11 6h9M11 12h9M11 18h9M4.5 5 6 4v5M4 15.5c0-2 3-2 3-.3 0 1.3-3 2-3 4.3h3.2"/>',
    'Slika':'<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="m4 16 5-4.5 4 3.5 2.5-2 4.5 4M15.5 9h.01"/>',
    'Galerija':'<rect x="7" y="4" width="13.5" height="12" rx="2"/><path d="M4 8v10a2 2 0 0 0 2 2h11M8 14l4-3.5 3 2.5 2-1.5 3 2.5"/>',
    'Video':'<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>',
    'Preglednica':'<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M3.5 14.5h17M12 5v14"/>',
    'Okvir':'<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 9.5h6M7.5 14h9"/>',
    'Črta':'<path d="M4 12h16"/>','Počisti':'<path d="M6 5h12M12 5l-2.5 14M15 14l5 5M20 14l-5 5"/>'
  };
  TOOLS.forEach(t=>{
    if(!t){tools.append(el('i','tools-sep'));return}
    const b=btn(t[0],'small',t[2],t[1]);if(t[3])b.dataset.t=t[3];
    if(GLYPH[t[0]]){ // na telefonu je namesto besede znak (css/admin.css)
      b.setAttribute('aria-label',t[0].replace('• ',''));b.replaceChildren(el('span','t',t[0]));
      b.insertAdjacentHTML('beforeend',`<svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[t[0]]}</svg>`);
    }
    b.addEventListener('mousedown',e=>e.preventDefault()); // izbor v besedilu ostane
    tools.append(b);
  });
  pickImg.addEventListener('change',()=>{const f=[...pickImg.files];pickImg.value='';addImages(f).catch(e=>toast(errText(e),'err'))});
  pickGal.addEventListener('change',()=>{const f=[...pickGal.files],g=pickGal.dataset.g&&chosen&&chosen.closest('.galerija');pickGal.value='';addImages(f,f.length>1||g?g||true:false).catch(e=>toast(errText(e),'err'))});

  function count(){const n=(root.innerText.match(/[\p{L}\p{N}]+/gu)||[]).length;stat.textContent=n?`${sklon(n,'beseda','besedi','besede','besed')} · ${Math.max(1,Math.round(n/200))} min branja`:'';
    const empty=!n&&root.children.length<2&&!root.querySelector('img,iframe,hr,table,li,blockquote,.okvir'),p=root.firstElementChild;
    root.classList.toggle('prazno',empty);if(p&&empty)p.dataset.ph='Piši tukaj ali prilepi besedilo.';else root.querySelectorAll('[data-ph]').forEach(x=>{delete x.dataset.ph})}
  return {
    root,
    get(){const c=root.cloneNode(true);c.querySelectorAll('.nalagam').forEach(x=>x.remove());return cleanHTML(c.innerHTML)},
    set(html){root.innerHTML=cleanHTML(html);chosen=null;last=null;shown=null;ctx.hidden=true;settle();past.length=0;at=-1;snap();count()},
    /** Počaka, da so vse slike naložene. */
    ready:()=>Promise.allSettled([...pending]),
    focus(){root.focus();caret(root.firstElementChild)}
  };
}
