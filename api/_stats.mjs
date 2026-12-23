// Ogledi člankov: statistika/{dan} = {d:'2026-12-23',n:{idČlanka:število}} in statistika/skupaj = {n:{…}} za ves čas.
// V bazi so samo števila. Zapisuje jih api/ogled.mjs, bere pa nadzorna plošča in seznam »Najbolj brano«.
import {query,q} from './_db.mjs';

const F=new Intl.DateTimeFormat('en',{timeZone:'Europe/Ljubljana',year:'numeric',month:'2-digit',day:'2-digit'});
/** Dan po slovenskem času, npr. 2026-12-23. */
export const day=t=>{const p={};for(const x of F.formatToParts(t))p[x.type]=x.value;return `${p.year}-${p.month}-${p.day}`};
/** Zadnjih n dni; današnji je zadnji. */
export function days(n){
  const t=Date.parse(day(Date.now())+'T00:00:00Z');
  return Array.from({length:n},(_,i)=>new Date(t-(n-1-i)*864e5).toISOString().slice(0,10));
}
/** Zapisi od tega dneva naprej (največ eden na dan). */
export const since=d=>query(q('statistika',[['d','>=',d]],{order:'d'}));
/** Ogledi po člankih: [[id,število],…], najbolj bran je prvi. */
export function ranked(l){
  const o={};
  for(const x of l)for(const k in x.n||{})o[k]=(o[k]||0)+x.n[k];
  return Object.entries(o).sort((a,b)=>b[1]-a[1]);
}
/** Id-ji najbolj branih člankov zadnjih sedmih dni; manj kot deset ogledov še ne pove ničesar. */
export const popular=async()=>ranked(await since(days(7)[0])).filter(x=>x[1]>=10).slice(0,20).map(x=>x[0]);
