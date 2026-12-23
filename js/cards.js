// Gradniki za prikaz novic: plošča, zid iz vrst, glavna novica, glava članka
import {el,catName,relTime,articleUrl,fmtDate,toDate} from './util.js';
import {measure,thumb,isCld} from './slika.js';

function catLink(a){
  const c=el('a','cat',catName(a.category)||'Novice');
  c.href=a.category?'/kategorija/'+encodeURIComponent(a.category):'/';
  return c;
}
/** Povezava z naslovom; pika=true doda piko iz logotipa (razen če naslov že ima svoje ločilo). */
function titleLink(a,pika){
  const l=el('a');l.href=articleUrl(a);
  withDot(l,a.title,pika);
  return l;
}
export function withDot(node,title,pika=true){
  const t=String(title||'').trim();
  if(!pika||/[?!…]$/.test(t)){node.textContent=t;return node}
  // zadnja beseda in pika ostaneta skupaj v isti vrstici
  const words=t.replace(/\.$/,'').split(' '),last=words.pop();
  if(words.length)node.appendChild(document.createTextNode(words.join(' ')+' '));
  const s=el('span','drzi',last);const d=el('i','pika');d.setAttribute('aria-hidden','true');s.appendChild(d);
  node.appendChild(s);
  return node;
}
function when(a){
  const t=el('time','when',relTime(a.publishedAt)),d=toDate(a.publishedAt);
  if(d)t.dateTime=d.toISOString();
  return t;
}
/** Cela slika v okvirju z njenim razmerjem. Le skrajno ozke ali široke slike dobijo ob straneh barvo plošče. */
function picture(a,m,{w=800,lo=.72,hi=3.4,eager=false}={}){
  const r=Math.min(hi,Math.max(lo,m.r));
  const f=el('span','slika');f.style.setProperty('--r',r.toFixed(4));
  const i=document.createElement('img');
  if(isCld(m.url))i.crossOrigin='anonymous'; // ista zahteva kot pri merjenju, zato se slika ne naloži dvakrat
  i.alt=(a.cover&&a.cover.caption)||'';i.decoding='async';i.loading=eager?'eager':'lazy';
  if(eager)i.fetchPriority='high';
  if(m.w&&m.w<480)i.style.maxWidth=Math.round(m.w*1.5)+'px'; // drobnih slik ne napihujemo čez mero
  i.src=thumb(m.url,w);
  i.addEventListener('error',()=>{
    if(!i.crossOrigin){f.remove();return}
    i.removeAttribute('crossorigin');i.src=thumb(m.url,w)+'#2'; // vir brez CORS: poskusimo navadno
  });
  f.appendChild(i);
  return {node:f,r};
}

/* ------- plošča: ena novica ------- */
function plosca(a,m,{h='h3'}={}){
  const c=el('article','plosca ink-'+m.ink);
  let r=1.15;
  if(m.url){
    const p=picture(a,m);r=p.r;
    const l=el('a','plosca-img');l.href=articleUrl(a);l.tabIndex=-1;l.setAttribute('aria-hidden','true');
    l.appendChild(p.node);c.appendChild(l);
  }else c.classList.add('brez');
  c.style.setProperty('--r',r.toFixed(4));
  if(r<1)c.classList.add('pokoncna');
  const b=el('div','plosca-txt');
  const t=el(h,'naslov');t.appendChild(titleLink(a,!m.url));b.appendChild(t);
  if(a.dek)b.appendChild(el('p','povzetek',a.dek));
  const f=el('p','podpis');f.append(catLink(a),when(a));b.appendChild(f);
  c.appendChild(b);
  return {node:c,r};
}

/* ------- zid: širino stolpcev določajo slike -------
   Vsaka vrsta se napolni do ciljne vsote razmerij; plošče dobijo širino v razmerju svojih slik,
   zato so vse slike v vrsti enako visoke in nobena ni obrezana. */
function pack(items,targets,max){
  const rows=[];let cur=[],sum=0;
  const goal=()=>targets[Math.min(rows.length,targets.length-1)];
  const push=()=>{rows.push({items:cur,sum,goal:goal()});cur=[];sum=0};
  items.forEach(it=>{
    if(cur.length&&(cur.length>=max||sum+it.r/2>goal()))push();
    cur.push(it);sum+=it.r;
  });
  if(cur.length){
    const prev=rows[rows.length-1];
    // ostanek raje pridružimo prejšnji vrsti, kot da visi sam
    if(prev&&sum<goal()*.55&&prev.items.length+cur.length<=max){prev.items.push(...cur);prev.sum+=sum}
    else push();
  }
  return rows;
}
export async function wall(host,list,{h='h3',targets=[2.7,3.7,3.1]}={}){
  const ms=await Promise.all(list.map(measure));
  const items=list.map((a,i)=>plosca(a,ms[i],{h}));
  const zid=el('div','zid');host.appendChild(zid);
  let mode='';
  const draw=()=>{
    const w=zid.clientWidth||innerWidth,next=w<620?'s':w<980?'m':'l';
    if(next===mode)return;
    mode=next;
    const rows=next==='s'?items.map(it=>({items:[it],sum:it.r,goal:0}))
      :pack(items,next==='m'?targets.map(t=>t*.68):targets,next==='m'?3:4);
    zid.replaceChildren(...rows.map(r=>{
      const v=el('div','vrsta');
      if(next==='s')v.classList.add('sama');
      // premalo slik za polno vrsto: slika gre ob besedilo, da ni ogromna
      if(next!=='s'&&(r.items.length===1||r.sum<r.goal*.62))v.classList.add('lezeca','n'+Math.min(r.items.length,3));
      v.append(...r.items.map(i=>i.node));
      return v;
    }));
  };
  draw();
  if('ResizeObserver' in window)new ResizeObserver(draw).observe(zid);
  return zid;
}

/* ------- glavna novica ------- */
const sizeOf=t=>{const n=String(t||'').length;return n<=42?'kratek':n<=78?'srednji':'dolg'};
export async function heroNode(a){
  const m=await measure(a);
  const s=el('article','glavna pas ink-'+m.ink+' '+sizeOf(a.title));
  const h=el('h1','naslov');h.appendChild(titleLink(a,true));
  const t=el('div','glavna-txt');
  if(a.dek)t.appendChild(el('p','povzetek',a.dek));
  const f=el('p','podpis');f.append(catLink(a),when(a));t.appendChild(f);
  s.append(h,t);
  if(m.url){
    const p=picture(a,m,{w:1600,lo:.3,hi:3.4,eager:true});
    s.classList.add(p.r<1.15?'ob-sliki':'nad-sliko');
    s.style.setProperty('--r',p.r.toFixed(4));
    if(m.w)s.style.setProperty('--w',Math.round(m.w<800?m.w*1.5:m.w*2)+'px');
    const l=el('a','glavna-img');l.href=articleUrl(a);l.tabIndex=-1;l.setAttribute('aria-hidden','true');
    l.appendChild(p.node);s.appendChild(l);
  }else s.classList.add('brez');
  return s;
}

/* ------- kratke novice: naslovi v enem toku, ločeni s piko ------- */
export async function flow(list){
  const ms=await Promise.all(list.map(measure));
  const u=el('ul','tok');
  list.forEach((a,i)=>{
    const li=el('li','ink-'+ms[i].ink);
    const l=el('a',null,a.title||'');l.href=articleUrl(a);
    const d=el('i','pika');d.setAttribute('aria-hidden','true');
    li.append(l,d);u.append(li,document.createTextNode(' '));
  });
  return u;
}

/* ------- zadetek iskanja ------- */
export async function hit(a){
  const m=await measure(a);
  const c=el('article','zadetek ink-'+m.ink);
  const l=el('a','zadetek-img');l.href=articleUrl(a);l.tabIndex=-1;l.setAttribute('aria-hidden','true');
  if(m.url)l.appendChild(picture(a,m,{w:400,lo:.5,hi:3}).node);
  const b=el('div');
  const t=el('h2','naslov');t.appendChild(titleLink(a,false));b.appendChild(t);
  if(a.dek)b.appendChild(el('p','povzetek',a.dek));
  const f=el('p','podpis');f.append(catLink(a),when(a));b.appendChild(f);
  c.append(l,b);return c;
}

/* ------- glava članka (ista zgradba kot v api/meta.js) ------- */
export function articleHead(a,ink,mins){
  const s=el('header','art-head pas ink-'+ink+' '+sizeOf(a.title));
  s.appendChild(catLink(a));
  s.appendChild(withDot(el('h1','naslov'),a.title));
  if(a.dek)s.appendChild(el('p','dek',a.dek));
  const by=el('div','byline');
  by.appendChild(el('b',null,a.author||'Uredništvo'));
  if(a.publishedAt){const t=el('time',null,fmtDate(a.publishedAt)),d=toDate(a.publishedAt);if(d)t.dateTime=d.toISOString();by.appendChild(t)}
  by.appendChild(el('span',null,mins+' min branja'));
  s.appendChild(by);
  return s;
}
/** Naslovna slika članka: cela, v svojem razmerju. */
export function articleCover(a,m){
  if(!m.url)return null;
  const f=el('figure','art-cover');
  f.style.setProperty('--r',m.r.toFixed(4));
  if(m.w)f.style.setProperty('--w',Math.round(m.w<800?m.w*1.5:m.w*2)+'px');
  f.appendChild(picture(a,m,{w:1600,lo:.3,hi:5,eager:true}).node);
  const c=a.cover||{},cap=el('figcaption');
  if(c.caption)cap.appendChild(el('span',null,c.caption));
  if(c.credit){
    const v=el('span',null,'Vir: ');cap.appendChild(v);
    if(/^https?:\/\//i.test(c.credit)){
      let host=c.credit;try{host=new URL(c.credit).hostname.replace(/^www\./,'')}catch(e){}
      const l=el('a',null,host);l.href=c.credit;l.target='_blank';l.rel='noopener noreferrer';v.appendChild(l);
    }else v.append(c.credit);
  }
  if(cap.childNodes.length)f.appendChild(cap);
  return f;
}
export function empty(text,action){
  const d=el('div','empty');
  d.appendChild(el('p',null,text));
  if(action)d.appendChild(action);
  return d;
}
