// Gradniki za prikaz člankov
import {el,catName,relTime,articleUrl} from './util.js';

function link(a,cls,children){
  const x=el('a',cls);x.href=articleUrl(a);
  [].concat(children).forEach(c=>c&&x.appendChild(c));
  return x;
}
/** Slika kot povezava: ista povezava je že na naslovu, zato je ne ponavljamo za tipkovnico in bralnike zaslona. */
function imgLink(a,im){
  const x=link(a,'c-img',im);
  x.tabIndex=-1;x.setAttribute('aria-hidden','true');
  return x;
}
export function coverImg(a,{w=800}={}){
  if(!a.cover||!a.cover.url)return null;
  const i=document.createElement('img');
  i.src=thumb(a.cover.url,w);i.alt=a.cover.caption||'';i.loading='lazy';i.decoding='async';
  return i;
}
/** Cloudinary: zmanjšaj sliko za hitrejše nalaganje (ostale povezave pustimo). */
export function thumb(url,w){
  return /res\.cloudinary\.com\/.+\/upload\//.test(url)?url.replace('/upload/','/upload/f_auto,q_auto,w_'+w+'/'):url;
}
export function catLink(a){
  const c=el('a','cat',catName(a.category)||'Novice');
  c.href=a.category?'/kategorija/'+a.category:'/';
  return c;
}

/** Velika kartica s sliko. */
export function cardLarge(a){
  const c=el('article','c-large');
  const im=coverImg(a,{w:1200});
  if(im)c.appendChild(imgLink(a,im));
  const b=el('div','c-body');
  b.appendChild(catLink(a));
  const h=el('h3','c-title');h.appendChild(link(a,null,document.createTextNode(a.title||'')));
  b.appendChild(h);
  if(a.dek)b.appendChild(el('p','c-dek',a.dek));
  b.appendChild(el('span','when',relTime(a.publishedAt)));
  c.appendChild(b);return c;
}
/** Običajna kartica s sliko. */
export function cardMedium(a){
  const c=el('article','c-med');
  const im=coverImg(a,{w:700});
  if(im)c.appendChild(imgLink(a,im));
  c.appendChild(catLink(a));
  const h=el('h3','c-title');h.appendChild(link(a,null,document.createTextNode(a.title||'')));
  c.appendChild(h);
  if(a.dek)c.appendChild(el('p','c-dek',a.dek));
  c.appendChild(el('span','when',relTime(a.publishedAt)));
  return c;
}
/** Vrstica brez slike: za sezname. */
export function cardRow(a,{showCat=true}={}){
  const c=el('article','c-row');
  c.appendChild(el('span','when',relTime(a.publishedAt)));
  const h=el('h3','c-title');h.appendChild(link(a,null,document.createTextNode(a.title||'')));
  c.appendChild(h);
  if(showCat&&a.category)c.appendChild(catLink(a));
  return c;
}
/** Vodoravna kartica: majhna slika + naslov. */
export function cardSide(a){
  const c=el('article','c-side');
  const im=coverImg(a,{w:320});
  if(im)c.appendChild(imgLink(a,im));
  const b=el('div');
  b.appendChild(catLink(a));
  const h=el('h3','c-title');h.appendChild(link(a,null,document.createTextNode(a.title||'')));
  b.appendChild(h);
  b.appendChild(el('span','when',relTime(a.publishedAt)));
  c.appendChild(b);return c;
}
export function empty(text,action){
  const d=el('div','empty');
  d.appendChild(el('p',null,text));
  if(action)d.appendChild(action);
  return d;
}
