// Slike novic: razmerje in barva.
// Okvir se prilagodi sliki (nikoli obratno), plošča novice pa dobi barvo, ki v sliki prevladuje.
// Podatka se zapišeta ob nalaganju slike v urejevalniku (cover.w, cover.h, ink); pri starih člankih se izmerita v brskalniku.

/** Barve Digitalnika. Kot (h) je barvni odtenek v prostoru OKLab, po katerem sliki poiščemo najbližjo barvo. */
export const INKS={
  meta:{name:'Meta',hex:'#82dfb2',h:160},
  roza:{name:'Roza',hex:'#ff9db1',h:8},
  koral:{name:'Koral',hex:'#ff9a76',h:45},
  limona:{name:'Limona',hex:'#eedf62',h:102},
  nebo:{name:'Nebo',hex:'#8ad2f7',h:235},
  sivka:{name:'Sivka',hex:'#c7b1ff',h:298},
  papir:{name:'Papir',hex:'#e3eadd',h:null}
};
const COLORED=Object.keys(INKS).filter(k=>INKS[k].h!=null);
export const okInk=k=>Object.prototype.hasOwnProperty.call(INKS,k)?k:null;

/** Cloudinary: manjša datoteka za hitrejše nalaganje; c_limit majhnih slik ne napihuje. Ostale povezave pustimo. */
export const isCld=url=>/res\.cloudinary\.com\/.+\/upload\//.test(url||'');
export function thumb(url,w){return isCld(url)?url.replace('/upload/','/upload/c_limit,f_auto,q_auto,w_'+w+'/'):url}

/** Barva za novico brez slike: vedno ista za isti članek. */
export function hashInk(a){
  let n=0;for(const c of String(a.slug||a.id||a.title||''))n=(n*31+c.charCodeAt(0))>>>0;
  return COLORED[n%COLORED.length];
}

const lin=c=>{c/=255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)};
function oklab(r,g,b){
  r=lin(r);g=lin(g);b=lin(b);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459085*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
/** Prevladujoča barva slike → ključ iz INKS (sive slike dobijo papir). null, če pikslov ne smemo brati. */
export function inkOf(img){
  try{
    const n=32,c=document.createElement('canvas');c.width=c.height=n;
    const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,n,n);
    const d=x.getImageData(0,0,n,n).data,sum={};let all=0,cnt=0;
    for(let i=0;i<d.length;i+=4){
      if(d[i+3]<128)continue;
      const [a,b]=oklab(d[i],d[i+1],d[i+2]),ch=Math.hypot(a,b);
      cnt++;all+=ch;
      if(ch<.03)continue;
      const h=(Math.atan2(b,a)*180/Math.PI+360)%360;
      let best=null,bd=999;
      for(const k of COLORED){const q=Math.abs(h-INKS[k].h),dist=Math.min(q,360-q);if(dist<bd){bd=dist;best=k}}
      sum[best]=(sum[best]||0)+ch*ch; // živi deli slike štejejo več kot motno ozadje
    }
    if(!cnt||all/cnt<.018)return 'papir';
    return Object.keys(sum).sort((p,q)=>sum[q]-sum[p])[0]||'papir';
  }catch(e){return null}
}

function load(src,cors,ms){
  return new Promise(res=>{
    const i=new Image();if(cors)i.crossOrigin='anonymous';
    const t=setTimeout(()=>res(undefined),ms);
    i.onload=()=>{clearTimeout(t);res(i)};i.onerror=()=>{clearTimeout(t);res(null)};
    i.src=src;
  });
}
const KEY='dg-slike-1';
let memo=null;
const memory=()=>{if(!memo){try{memo=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){memo={}}}return memo};
function remember(url,m){
  const o=memory();o[url]=[m.w,m.h,m.ink];
  const k=Object.keys(o);if(k.length>150)k.slice(0,50).forEach(x=>delete o[x]);
  try{localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}
}
/** Izmeri sliko na danem naslovu: {w,h,ink} ali null, če slike ni. */
export async function measureUrl(url,{max=800,ms=4000}={}){
  const src=thumb(url,max);
  let i=await load(src,true,ms);
  if(i===null)i=await load(src,false,ms); // vir brez CORS: velikost dobimo, barve ne
  if(i===null)return null;
  if(!i||!i.naturalWidth)return {w:0,h:0,ink:null}; // počasna povezava: ne čakamo
  return {w:i.naturalWidth,h:i.naturalHeight,ink:inkOf(i)};
}
/** Mere in barva naslovne slike članka: {url,w,h,r,ink}; url je null, če slike ni ali je ni mogoče naložiti. */
export async function measure(a){
  const c=a.cover||{},url=c.url||null,own=okInk(a.ink);
  if(!url)return {url:null,w:0,h:0,r:0,ink:own||hashInk(a)};
  let m=null;
  if(c.w>0&&c.h>0&&own)m={w:c.w,h:c.h,ink:own};
  else if(memory()[url]){const [w,h,ink]=memory()[url];m={w,h,ink}}
  else{
    m=await measureUrl(url);
    if(m&&m.w&&m.ink)remember(url,m);
  }
  if(!m)return {url:null,w:0,h:0,r:0,ink:own||hashInk(a)};
  return {url,w:m.w,h:m.h,r:m.w&&m.h?m.w/m.h:1.5,ink:own||m.ink||hashInk(a)};
}
