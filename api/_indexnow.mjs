// IndexNow: ob objavi ali spremembi članka to takoj povemo Bingu in drugim iskalnikom, ki protokol podpirajo.
// Google ga ne uporablja, zanj skrbita sitemapa. Ključ ni skrivnost: iskalnik ga prebere iz javne datoteke /<ključ>.txt.
import {ORIGIN,articleUrl,isLive,toDate} from '../js/render.mjs';

export const KEY='23bea8d071d722b2ff39656679585043';
const FRESH=9e5; // samo spremembe zadnjih 15 minut
const sent=new Map(); // naslov → zadnja sporočena sprememba
const time=ts=>{const d=toDate(ts);return d?d.getTime():0};

/** Sporoči nove in spremenjene članke; vrne število poslanih naslovov. Skritih pred Googlom ne pošilja. all: tudi starejše (načrtovan članek, ki se je objavil z zamudo). */
export async function announce(items,{now=Date.now(),all=false}={}){
  const l=items.filter(a=>!a.test&&isLive(a,now)&&(all||now-Math.max(time(a.updatedAt),time(a.publishedAt))<FRESH))
    .map(a=>[ORIGIN+articleUrl(a),time(a.updatedAt)]).filter(([u,t])=>sent.get(u)!==t).slice(0,100);
  if(!l.length)return 0;
  const r=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'content-type':'application/json; charset=utf-8'},signal:AbortSignal.timeout(2500),
    body:JSON.stringify({host:new URL(ORIGIN).host,key:KEY,urlList:l.map(x=>x[0])})});
  if(!r.ok)throw new Error('IndexNow '+r.status);
  if(sent.size>500)sent.clear();
  l.forEach(([u,t])=>sent.set(u,t));
  return l.length;
}
