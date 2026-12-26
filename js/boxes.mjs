// Okvirji v članku: »Na kratko«, primerjava dveh izdelkov in ocena. Čiste funkcije, enake na strežniku in v predogledu urejevalnika.
// Polja članka: short:[stavek], review:{name,score,price,verdict,pros,cons}, compare:{a:{name,img},b:{name,img},rows:[{k,a,b,win}],verdict}
import {esc,thumb,srcset,withDot} from './render.mjs';

const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
/** Vrstice besedila ali seznam nizov → očiščen seznam. */
export const lines=(v,n=12,len=300)=>(Array.isArray(v)?v:String(v||'').split('\n')).map(x=>str(x,len)).filter(Boolean).slice(0,n);
const ul=(l,cls)=>`<ul${cls?` class="${cls}"`:''}>${l.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;

/* ------- na kratko ------- */
export function shortBox(a){
  const l=lines(a.short,5);
  return l.length?`<aside class="na-kratko" aria-labelledby="na-kratko"><h2 id="na-kratko">Na kratko</h2>${ul(l)}</aside>`:'';
}

/* ------- ocena ------- */
/** Ocena od 1 do 10 na pol točke natančno; 0, če ni veljavna. Sprejme tudi decimalno vejico. */
export function score(v){const n=Math.round(parseFloat(String(v??'').replace(',','.'))*2)/2;return n>=1&&n<=10?n:0}
export const scoreText=n=>String(n).replace('.',',');
/** Ocena, pripravljena za prikaz, ali null, če manjkata ime ali ocena. */
export function reviewOf(a){
  const r=a.review||{},name=str(r.name,120),n=score(r.score);
  return name&&n?{name,score:n,price:str(r.price,60),verdict:str(r.verdict,400),pros:lines(r.pros),cons:lines(r.cons)}:null;
}
export function reviewBox(a){
  const r=reviewOf(a);if(!r)return'';
  const part=(t,l,c)=>l.length?`<div><h3>${t}</h3>${ul(l,c)}</div>`:'';
  return `<section class="ocena" id="ocena" aria-labelledby="ocena-h"><div class="ocena-glava"><p class="ocena-st"><span class="sr">Ocena: </span><b>${scoreText(r.score)}</b><span aria-hidden="true">/10</span><span class="sr"> od 10</span></p>`+
    `<div><h2 id="ocena-h">${withDot(r.name)}</h2>${r.price?`<p class="ocena-cena">Cena: ${esc(r.price)}</p>`:''}</div></div>`+
    (r.verdict?`<p class="ocena-sodba">${esc(r.verdict)}</p>`:'')+
    (r.pros.length||r.cons.length?`<div class="ocena-za">${part('Prednosti',r.pros,'plus')}${part('Slabosti',r.cons,'minus')}</div>`:'')+'</section>';
}
/** Podatki o oceni za iskalnike (schema.org Product z oceno uredništva). */
export function reviewData(a,{author,publisher,image}){
  const r=reviewOf(a);if(!r)return null;
  const notes=l=>l.length?{'@type':'ItemList',itemListElement:l.map((name,i)=>({'@type':'ListItem',position:i+1,name}))}:undefined;
  return {'@context':'https://schema.org','@type':'Product',name:r.name,image,review:{'@type':'Review',author,publisher,reviewBody:r.verdict||undefined,
    reviewRating:{'@type':'Rating',ratingValue:r.score,bestRating:10,worstRating:1},positiveNotes:notes(r.pros),negativeNotes:notes(r.cons)}};
}

/* ------- primerjava ------- */
const okUrl=u=>/^https:\/\/[^\s"'<>]+$/.test(u||'');
/** Primerjava, pripravljena za prikaz, ali null, če manjka ime izdelka ali vrstica s podatki. */
export function compareOf(a){
  const c=a.compare||{},side=s=>{const x=s||{},i=x.img||{};return {name:str(x.name,80),img:okUrl(i.url)?i:null}},A=side(c.a),B=side(c.b);
  const rows=(Array.isArray(c.rows)?c.rows:[]).map(r=>({k:str(r&&r.k,80),a:str(r&&r.a,200),b:str(r&&r.b,200),win:r&&/^[ab]$/.test(r.win)?r.win:''})).filter(r=>r.k&&(r.a||r.b)).slice(0,40);
  return A.name&&B.name&&rows.length?{a:A,b:B,rows,verdict:str(c.verdict,400)}:null;
}
export function compareBox(a){
  const c=compareOf(a);if(!c)return'';
  const pic=(i,w=i.w||0)=>{const set=srcset(i.url,Math.min(w||800,800));return `<img src="${esc(thumb(i.url,400))}"${set?` srcset="${set}" sizes="(max-width:600px) 45vw, 240px"`:''} alt="" loading="lazy" decoding="async"${i.w&&i.h?` width="${i.w}" height="${i.h}"`:''}>`};
  const head=s=>`<th scope="col">${s.img?pic(s.img):''}<span>${esc(s.name)}</span></th>`;
  const cell=(r,k)=>`<td${r.win===k?' class="boljsi"':''}>${esc(r[k]||'–')}${r.win===k?'<span class="sr"> (boljše)</span>':''}</td>`;
  return `<section class="primerjava" id="primerjava" aria-labelledby="primerjava-h"><h2 id="primerjava-h">Primerjava</h2><table><thead><tr><td></td>${head(c.a)}${head(c.b)}</tr></thead>`+
    `<tbody>${c.rows.map(r=>`<tr><th scope="row">${esc(r.k)}</th>${cell(r,'a')}${cell(r,'b')}</tr>`).join('')}</tbody></table>`+
    (c.rows.some(r=>r.win)?'<p class="primerjava-opis">S piko je označen boljši izdelek v vrstici.</p>':'')+
    (c.verdict?`<p class="primerjava-sodba">${esc(c.verdict)}</p>`:'')+'</section>';
}

/** Kar gre pred besedilo in za njim. */
export const around=a=>({before:shortBox(a),after:compareBox(a)+reviewBox(a)});
