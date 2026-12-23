// Slike novic: okvir se prilagodi sliki (nikoli obratno), zato potrebujemo njene mere.
// Zapišejo se ob nalaganju slike v urejevalniku (cover.w, cover.h); pri starih člankih jih izmerimo v brskalniku.

/** Cloudinary: manjša datoteka za hitrejše nalaganje; c_limit majhnih slik ne napihuje. Ostale povezave pustimo. */
export const isCld=url=>/res\.cloudinary\.com\/.+\/upload\//.test(url||'');
export function thumb(url,w){return isCld(url)?url.replace('/upload/','/upload/c_limit,f_auto,q_auto,w_'+w+'/'):url}

const KEY='dg-slike-2';
let memo=null;
const memory=()=>{if(!memo){try{memo=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){memo={}}}return memo};
function remember(url,m){
  const o=memory();o[url]=[m.w,m.h];
  const k=Object.keys(o);if(k.length>150)k.slice(0,50).forEach(x=>delete o[x]);
  try{localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}
}
/** Mere slike na danem naslovu: {w,h}; {w:0,h:0} pri prepočasni povezavi, null, če slike ni. */
export function measureUrl(url,{max=800,ms=4000}={}){
  return new Promise(res=>{
    const i=new Image(),t=setTimeout(()=>res({w:0,h:0}),ms);
    i.onload=()=>{clearTimeout(t);res({w:i.naturalWidth,h:i.naturalHeight})};
    i.onerror=()=>{clearTimeout(t);res(null)};
    i.src=thumb(url,max);
  });
}
/** Mere naslovne slike članka: {url,w,h,r}; url je null, če slike ni ali je ni mogoče naložiti. */
export async function measure(a){
  const c=a.cover||{},url=c.url||null,none={url:null,w:0,h:0,r:0};
  if(!url)return none;
  let m=null;
  if(c.w>0&&c.h>0)m={w:c.w,h:c.h};
  else if(memory()[url]){const [w,h]=memory()[url];m={w,h}}
  else{m=await measureUrl(url);if(m&&m.w)remember(url,m)}
  if(!m)return none;
  return {url,w:m.w,h:m.h,r:m.w&&m.h?m.w/m.h:1.5};
}
