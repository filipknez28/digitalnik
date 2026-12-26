// Slovarček: izrazi z razlago (layout/slovar, ureja ga lastnik v nadzorni plošči). V članku se prva omemba izraza podčrta;
// ob kliku se pokaže razlaga (enhance.js), brez skript pa povezava odpre stran /slovarcek.
import {esc,slugify,fold,forms} from './render.mjs';

/** Zapis iz baze v urejen seznam: [{id,t:izraz,x:razlaga,o:[druge oblike]}]. */
export function termsOf(doc){
  const seen=new Set(),str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
  return (doc&&Array.isArray(doc.terms)?doc.terms:[]).map(e=>({t:str(e&&e.t,60),x:str(e&&e.x,500),o:(Array.isArray(e&&e.o)?e.o:[]).map(o=>str(o,60)).filter(Boolean).slice(0,10)}))
    .map(e=>({id:slugify(e.t),...e})).filter(e=>e.id&&e.x&&!seen.has(e.id)&&seen.add(e.id)).sort((a,b)=>a.t.localeCompare(b.t,'sl'));
}

/* ------- iskanje izrazov ------- */
const quote=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
/** Male črke brez strešic, vendar enako dolgo besedilo, da se mesta ujemajo z izvirnikom. */
const even=s=>s.replace(/[^\x00-\x60\x7b-\x7f]|[A-Z]/g,c=>{const f=fold(c);return f.length===1?f:c});
/** Kratica ali ime z veliko črko ali številko v sredini (NPU, eSIM, USB-C, 5G): velikost črk šteje, dovoljena je kratka končnica (NPU-ja). */
const isCode=w=>!/\s/.test(w)&&/.[A-Z]|\d/.test(w);
function pattern(w){
  if(isCode(w))return {re:new RegExp(`(?<![\\p{L}\\d&#-])${quote(esc(w))}(?:-\\p{Ll}{1,4}(?![\\p{L}\\d]))?(?![\\p{L}\\d])`,'gu'),raw:true};
  const parts=fold(w).split(/[\s-]+/).filter(Boolean).map(p=>{const f=forms(p);return f?f.source:quote(p)});
  return {re:new RegExp(`(?<![a-z0-9&#])${parts.join('[\\s-]+')}(?![a-z0-9])`,'g')};
}
const ready=new WeakMap();
const compiled=terms=>{let c=ready.get(terms);if(!c)ready.set(terms,c=terms.map(e=>({e,p:[e.t,...e.o].map(pattern)})));return c};

const SKIP=/^(a|h[1-6]|code|pre|figcaption|button)$/;
/** V očiščenem HTML članka označi prvo omembo vsakega izraza. Naslovov, povezav, kode in napisov pod slikami se ne dotakne. */
export function mark(html,terms){
  if(!terms||!terms.length)return html;
  let todo=compiled(terms),skip=0;
  return html.split(/(<[^>]*>)/).map(s=>{
    if(s[0]==='<'){const m=/^<(\/?)([a-z0-9]+)/.exec(s);if(m&&SKIP.test(m[2]))skip+=m[1]?-1:1;return s}
    if(skip>0||!s.trim()||!todo.length)return s;
    const low=even(s);let out='',at=0;
    for(;;){ // najbližji izraz od mesta »at« naprej; na istem mestu velja daljši
      let best=null;
      for(const c of todo)for(const {re,raw} of c.p){re.lastIndex=at;const m=re.exec(raw?s:low);if(m&&(!best||m.index<best.i||m.index===best.i&&m[0].length>best.n))best={i:m.index,n:m[0].length,c}}
      if(!best)break;
      const {i,n,c}=best,e=c.e;
      out+=s.slice(at,i)+`<a class="izraz" href="/slovarcek#${e.id}" data-izraz="${esc(e.t)}" data-razlaga="${esc(e.x)}">${s.slice(i,i+n)}</a>`;
      at=i+n;todo=todo.filter(x=>x!==c);
    }
    return out+s.slice(at);
  }).join('');
}

/** Seznam na strani /slovarcek. */
export const glossaryList=terms=>`<dl class="slovar">${terms.map(e=>`<div id="${e.id}"><dt>${esc(e.t)}</dt><dd>${esc(e.x)}</dd></div>`).join('')}</dl>`;
