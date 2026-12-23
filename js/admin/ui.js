// Gradniki nadzorne plošče: gumbi z obravnavo napak, obvestila, pogovorna okna, izbira članka in predogled v pravem videzu
import {el,relTime} from '../util.js';
import {lock} from '../shell.js';
import {ICON} from '../render.mjs';

/* ------- napake ------- */
const CODES={
  'permission-denied':'Baza dejanja ni dovolila. Odjavi se in prijavi znova; če ne pomaga, preveri pravila baze (Orodja → Stanje strani).',
  'unauthenticated':'Prijava je potekla. Odjavi se in prijavi znova.',
  'unavailable':'Ni povezave z bazo. Preveri internet in poskusi znova.',
  'deadline-exceeded':'Baza se ne odziva. Poskusi znova.',
  'resource-exhausted':'Dnevna brezplačna količina baze je porabljena. Obnovi se zjutraj ob devetih.',
  'not-found':'Tega zapisa ni več. Osveži stran.',
  'gone':'Tega članka ni več v bazi.',
  'invalid-argument':'Baza zapisa ni sprejela (prevelik ali neveljaven).'
};
export const errText=e=>CODES[e&&e.code]||(e&&e.message)||'Nekaj je šlo narobe. Poskusi znova.';

/** Izvede fn; med tem gumb ne sprejema klikov, napaka pa se pokaže kot obvestilo. */
export async function busy(b,fn){
  if(b.getAttribute('aria-busy')==='true')return;
  b.setAttribute('aria-busy','true');
  try{return await fn(b)}catch(e){console.warn(e);toast(errText(e),'err')}finally{b.removeAttribute('aria-busy')}
}
export function btn(text,cls,fn,label){
  const b=el('button',cls==='ico'?'a-ico':'btn '+(cls||''),text);b.type='button';
  if(label){b.title=label;if(!/\p{L}{3}/u.test(text))b.setAttribute('aria-label',label)} // gumb z besedo se imenuje po njej, znak ali ikona dobi ime
  if(fn)b.addEventListener('click',()=>busy(b,fn));
  return b;
}
export function link(text,href,cls,out){
  const a=el('a',cls,text);a.href=href;
  if(out){a.target='_blank';a.rel='noopener'}
  return a;
}
/** Naslov strani z gumbi na desni. */
export function head(title,...tools){
  const b=el('div','a-bar');b.append(el('h1',null,title),...tools);return b;
}

/* ------- kratka obvestila spodaj ------- */
let box=null;
export function toast(text,kind='ok'){
  if(!box){box=el('div','a-toasts');box.setAttribute('role','status');document.body.append(box)}
  const t=el('div','a-toast '+kind);t.append(el('span',null,text),btn('✕','ico',()=>t.remove(),'Zapri obvestilo'));
  box.append(t);if(box.children.length>3)box.firstChild.remove();
  setTimeout(()=>t.remove(),kind==='err'?12000:5000);
}

/* ------- polja ------- */
let n=0;
/** Polje z oznako: {node,input,value}. type: text, url, number, datetime-local, textarea, select, checkbox */
export function field({label,type='text',value='',options=[],hint,placeholder,max,rows=3,required}){
  const id='f'+ ++n,node=el('div','a-field'),check=type==='checkbox';
  const i=el(type==='textarea'?'textarea':type==='select'?'select':'input',check?null:'in');i.id=id;
  if(check){const l=el('label','a-check');i.type='checkbox';i.checked=!!value;l.append(i,' '+label);node.append(l)}
  else{
    const l=el('label','f',label);l.htmlFor=id;node.append(l,i);
    if(type==='textarea')i.rows=rows;
    else if(type==='select')options.forEach(([v,t])=>{const o=el('option',null,t);o.value=v;i.append(o)});
    else i.type=type;
    if(placeholder)i.placeholder=placeholder;
    if(max)i.maxLength=max;
    i.value=value??'';
  }
  i.required=!!required;
  if(hint){const h=el('div','a-hint',hint);h.id=id+'h';i.setAttribute('aria-describedby',h.id);node.append(h)}
  return {node,input:i,get value(){return check?i.checked:i.value.trim()},set value(v){check?i.checked=!!v:i.value=v??''}};
}

/* ------- pogovorno okno ------- */
function dialog(title,cls=''){
  const d=el('dialog','modal '+cls),p=el('form','panel'),x=el('button','icon-btn panel-x');
  p.noValidate=true;x.type='button';x.setAttribute('aria-label','Zapri');x.innerHTML=ICON.close;x.addEventListener('click',()=>d.close());
  const h=el('h2',null,title);h.id='d'+ ++n;d.setAttribute('aria-labelledby',h.id);
  p.append(x,h);d.append(p);document.body.append(d);
  const name='okno'+n,before=document.activeElement;
  d.addEventListener('close',()=>{lock(name,false);d.remove();if(before&&before.isConnected)before.focus({preventScroll:true})});
  return {d,p,open(){lock(name,true);d.showModal()}};
}
/** Vpraša za vrednosti. fields: {ime:{label,…}} (glej field). check(v) vrne besedilo napake. Vrne vrednosti ali null. */
export function ask({title,text,fields={},ok='V redu',danger,check,more}){
  return new Promise(resolve=>{
    const {d,p,open}=dialog(title);let out=null;
    if(text)p.append(el('p','sub',text));
    const f={},msg=el('div','msg');msg.setAttribute('role','status');
    for(const k in fields){f[k]=field(fields[k]);p.append(f[k].node)}
    const done=v=>{out=v;d.close()};
    if(more)more({fields:f,panel:p,done});
    const row=el('div','a-actions'),go=el('button','btn '+(danger?'danger':'solid'),ok);go.type='submit';
    row.append(go,btn('Prekliči','',()=>d.close()));p.append(msg,row);
    p.addEventListener('submit',e=>{
      e.preventDefault();
      const v={};for(const k in f)v[k]=f[k].value;
      const bad=check&&check(v);
      if(bad){msg.className='msg err';msg.textContent=bad;return}
      done(v);
    });
    d.addEventListener('close',()=>resolve(out));
    open();const first=p.querySelector('.in');(first||go).focus();
  });
}

/* ------- članki s strežnika (samo podatki, brez besedil) ------- */
export async function articles(q='',max=30){
  const r=await fetch(`/api/page?t=seznam&n=${max}&q=${encodeURIComponent(q)}&sveze=${Math.floor(Date.now()/5000)}`);
  if(!r.ok)throw new Error('Seznama člankov ni bilo mogoče naložiti. Poskusi znova.');
  return (await r.json()).items;
}
/** Seznam zadetkov pod poljem; ob kliku pokliče fn(članek). */
export function finder(input,out,fn,{extra=[],when=()=>true}={}){
  let timer=0,turn=0;
  const run=async()=>{
    const my=++turn,q=input.value.trim();
    if(!when(q)){out.replaceChildren();return}
    let l;
    try{l=await articles(q)}catch(e){if(my===turn)out.replaceChildren(el('p','a-dim',errText(e)));return}
    if(my!==turn)return;
    if(!q)l=[...extra,...l];
    out.replaceChildren(...(l.length?l.map(a=>{
      const b=el('button','a-hit');b.type='button';
      b.append(el('b',null,a.title),el('span','a-dim',(a.status==='scheduled'?'načrtovano · ':'')+relTime(a.publishedAt)));
      b.addEventListener('click',()=>fn(a));return b;
    }):[el('p','a-dim',q?'Ni zadetkov.':'Ni še objavljenih člankov.')]));
  };
  input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(run,180)});
  run();
}
/** Izbira članka v oknu; vrne članek ali null. */
export function pick(title,extra){
  return new Promise(resolve=>{
    const {d,p,open}=dialog(title,'a-pick');let out=null;
    const q=field({label:'Išči po naslovu, temi ali avtorju',type:'search',max:100}),list=el('div','a-hits');
    p.append(q.node,list);p.addEventListener('submit',e=>e.preventDefault());
    finder(q.input,list,a=>{out=a;d.close()},{extra});
    d.addEventListener('close',()=>resolve(out));open();q.input.focus();
  });
}

/* ------- predogled v pravem videzu: okvir s slogi strani, zato veljajo tudi pravila za telefon ------- */
export function frame(html,title='Predogled'){
  const f=el('iframe','a-frame');f.title=title;
  f.srcdoc=`<!DOCTYPE html><html lang="sl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/base.css"><link rel="stylesheet" href="/css/portal.css"></head><body>${html}</body></html>`;
  return f;
}
/** Preklop širine predogleda. */
export function sizes(box){
  const w=el('div','a-seg');w.setAttribute('role','group');w.setAttribute('aria-label','Širina predogleda');
  [['Računalnik',''],['Telefon','telefon']].forEach(([t,c],i)=>{
    const b=btn(t,'small',()=>{w.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));box.classList.toggle('telefon',!!c)});
    b.setAttribute('aria-pressed',!i);w.append(b);
  });
  // pomanjšava široke strani, da gre v okvir (--k v admin.css)
  new ResizeObserver(()=>box.style.setProperty('--k',Math.max(.1,box.clientWidth/1280).toFixed(4))).observe(box);
  return w;
}
export function preview(html){
  const d=el('dialog','a-preview'),bar=el('div','a-previewbar'),body=el('div','a-previewbody');
  d.setAttribute('aria-label','Predogled');
  body.append(frame(html));bar.append(sizes(body),btn('Zapri','small solid',()=>d.close()));d.append(bar,body);document.body.append(d);
  d.addEventListener('close',()=>{lock('predogled',false);d.remove()});
  lock('predogled',true);d.showModal();
}
/** Besedilo v odložišče; če brskalnik tega ne dovoli, ga pokaže za ročno kopiranje. */
export async function copy(text,done='Kopirano.'){
  try{await navigator.clipboard.writeText(text);toast(done)}
  catch(e){await ask({title:'Kopiraj povezavo',fields:{u:{label:'Povezava',value:text}},ok:'Zapri'})}
}
export function download(name,data){
  const a=el('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
