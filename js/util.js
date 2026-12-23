// Pripomočki za brskalnik. Besedilo, datumi in naslovi povezav so skupni s strežnikom (render.mjs).
export {ORIGIN,esc,plain,clip,readMin,slugify,fold,sklon,toDate,fmtDate,fmtDateTime,relTime,articleUrl,catUrl,LABELS,photoUrl} from './render.mjs';

/** Rubrike: napolni jih shell.js. Isto polje, zato uvozi vidijo spremembe. */
export const CATS=[];
export function setCats(list){CATS.length=0;CATS.push(...list)}
export const catName=s=>(CATS.find(c=>c.slug===s)||{}).name||'';

export function el(tag,cls,txt){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(txt!=null)e.textContent=txt;
  return e;
}
export const param=name=>new URLSearchParams(location.search).get(name);
export function initials(name){
  const p=String(name||'').trim().split(/\s+/);
  return ((p[0]||'?')[0]+(p[1]?p[1][0]:'')).toUpperCase();
}
/** Shramba v brskalniku; v zasebnem načinu ali s polnim diskom samo ne naredi nič. */
export const store={
  get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},
  set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
};
/** Krog z začetnicami ali sliko. */
export function avatar(name,photo,cls='avatar',tag='div'){
  const a=el(tag,cls);
  if(photo){
    const i=el('img');i.src=photo;i.alt='';i.referrerPolicy='no-referrer';
    i.onerror=()=>{a.textContent=initials(name)};a.appendChild(i);
  }else a.textContent=initials(name);
  return a;
}
