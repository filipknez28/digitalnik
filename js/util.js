// Skupni pripomočki
export const BOSS='filip.knez28@gmail.com';
/** Rubrike: polni se iz Firestora (loadCats v data.js). Isto polje, zato uvozi vidijo spremembe. */
export const CATS=[];
export function setCats(list){CATS.length=0;CATS.push(...list)}
export const catName=s=>{
  const c=CATS.find(c=>c.slug===s);
  return c?c.name:(s?s.charAt(0).toUpperCase()+s.slice(1):'');
};

export function el(tag,cls,txt){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(txt!=null)e.textContent=txt;
  return e;
}
export function esc(t){const d=document.createElement('div');d.textContent=t==null?'':String(t);return d.innerHTML}
export function escA(t){return esc(t).replace(/"/g,'&quot;')}

export function slugify(t){
  const map={š:'s',đ:'d',č:'c',ć:'c',ž:'z'};
  return String(t||'').toLowerCase().replace(/[šđčćž]/g,c=>map[c])
    .normalize('NFD').replace(/[̀-ͯ]/g,'')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);
}

export function toDate(ts){
  if(!ts)return null;
  if(ts.toDate)return ts.toDate();
  if(ts instanceof Date)return ts;
  const d=new Date(ts);return isNaN(d)?null:d;
}
export function fmtDate(ts){
  const d=toDate(ts);if(!d)return'';
  return d.toLocaleDateString('sl-SI',{day:'numeric',month:'long',year:'numeric'});
}
export function fmtDateTime(ts){
  const d=toDate(ts);if(!d)return'';
  return d.toLocaleString('sl-SI',{day:'numeric',month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
export function relTime(ts){
  const d=toDate(ts);if(!d)return'';
  const s=Math.max(0,(Date.now()-d.getTime())/1000);
  if(s<60)return'pravkar';
  const m=Math.floor(s/60);
  if(m<60)return'pred '+m+' min';
  const h=Math.floor(m/60);
  if(h<24)return'pred '+h+' h';
  const dd=Math.floor(h/24);
  if(dd<7)return'pred '+dd+(dd===1?' dnevom':' dnevi');
  return fmtDate(d);
}
export function param(name){return new URLSearchParams(location.search).get(name)}
/** zadnji del poti, npr. /clanek/moj-slug → moj-slug */
export function pathSlug(){
  const p=location.pathname.replace(/\/+$/,'').split('/');
  const last=decodeURIComponent(p[p.length-1]||'');
  return last.replace(/\.html$/,'');
}
function meta(attr,key,val){
  if(val==null)return;
  let m=document.head.querySelector('meta['+attr+'="'+key+'"]');
  if(!m){m=document.createElement('meta');m.setAttribute(attr,key);document.head.appendChild(m)}
  m.setAttribute('content',val);
}
export const ORIGIN='https://www.digitalnik.top';
/** Meta oznake po nalaganju (strežnik jih za članke in rubrike vpiše že v HTML; to je rezerva). */
export function setMeta(title,desc,img,path){
  document.title=title?title+' | Digitalnik':'Digitalnik';
  meta('name','description',desc);
  meta('property','og:title',title);meta('name','twitter:title',title);
  meta('property','og:description',desc);meta('name','twitter:description',desc);
  if(img){meta('property','og:image',img);meta('name','twitter:image',img)}
  if(path){
    const url=ORIGIN+path;
    let l=document.head.querySelector('link[rel=canonical]');
    if(!l){l=document.createElement('link');l.rel='canonical';document.head.appendChild(l)}
    l.href=url;meta('property','og:url',url);
  }
}
export function noindex(){meta('name','robots','noindex,follow')}
export function initials(name){
  const p=String(name||'?').trim().split(/\s+/);
  return (p[0][0]+(p[1]?p[1][0]:'')).toUpperCase();
}
export function articleUrl(a){return '/clanek/'+encodeURIComponent(a.slug||a.id)}
