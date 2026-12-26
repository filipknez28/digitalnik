// Samodejna varnostna kopija: članki, rubrike in nastavitve v zbirki »kopije«, ki jo bere in piše samo strežnik.
// Oblika je ista kot pri ročni kopiji v Orodjih (digitalnik-1), zato jo obnovi ista koda. Velike so razdeljene na dele:
// kopije/{dan} ima podatke o kopiji in prvi del, kopije/{dan}-{n} naslednje.
import zlib from 'node:zlib';
import {query,getDoc,commit,remove,q} from './_db.mjs';
import {day} from './_stats.mjs';
import {WRITES} from './_index.mjs';

const PART=700000,KEEP=14,MONTHS=12; // dokument v bazi sme imeti največ 1 MB

/** Vrednost Firestore REST v zapis kopije; čas je {$t}, da ga obnova spet zapiše kot čas. */
function pack(v){
  if('timestampValue' in v)return {$t:new Date(v.timestampValue).toISOString()};
  if('integerValue' in v)return Number(v.integerValue);
  if('arrayValue' in v)return (v.arrayValue.values||[]).map(pack);
  if('mapValue' in v)return fields(v.mapValue.fields||{});
  return v.stringValue??v.booleanValue??v.doubleValue??null;
}
const fields=f=>Object.fromEntries(Object.entries(f).map(([k,v])=>[k,pack(v)]));
async function all(col){
  const out=[];let after;
  for(;;){
    const l=await query(q(col,[],{order:'__name__',limit:300,after}),{raw:true});
    out.push(...l.map(d=>({...fields(d.fields||{}),id:d.name.split('/').pop()})));
    if(l.length<300)return out;
    after=out[out.length-1].id;
  }
}
/** Seznam kopij, najnovejša prva: [{id,at,count,parts}]. */
export const copies=async()=>(await query(q('kopije',[['first','==',true]],{select:['at','count','parts']}))).sort((a,b)=>a.id<b.id?1:-1);
const paths=c=>Array.from({length:c.parts},(_,i)=>'kopije/'+c.id+(i?'-'+i:''));

/** Katere kopije so odveč: ostane zadnjih 14 in najnovejša v vsakem od zadnjih 12 mesecev. */
export function extra(list){
  const months=new Set();
  return list.filter((c,i)=>{const m=c.id.slice(0,7),fresh=!months.has(m)&&months.size<MONTHS;if(fresh)months.add(m);return i>=KEEP&&!fresh});
}
let done='';
/** Naredi kopijo, če današnje še ni. Vrne true, če jo je naredil. */
export async function backup(){
  const id=day(Date.now());
  if(!WRITES||done===id)return false;
  if(await getDoc('kopije/'+id)){done=id;return false}
  const [a,categories,layout]=await Promise.all([all('articles'),all('categories'),all('layout')]);
  const articles=a.filter(x=>x.status!=='version'),part=k=>{const l=layout.find(x=>x.id===k);if(!l)return null;const {id:_,...d}=l;return d};
  if(!articles.length&&!categories.length)return false; // prazna baza ne sme izriniti dobre kopije
  const at=new Date(),z=zlib.gzipSync(JSON.stringify({format:'digitalnik-1',at:at.toISOString(),articles,categories,layout:{home:part('home'),site:part('site'),slovar:part('slovar')}})).toString('base64');
  const parts=[];for(let i=0;i<z.length;i+=PART)parts.push(z.slice(i,i+PART));
  for(let i=1;i<parts.length;i++)await commit([{path:`kopije/${id}-${i}`,data:{data:parts[i]}}]);
  await commit([{path:'kopije/'+id,data:{first:true,at,count:articles.length,parts:parts.length,data:parts[0]}}]); // zadnji, da je kopija na seznamu šele, ko je cela
  done=id;
  for(const c of extra(await copies()))await remove(paths(c));
  return true;
}
/** En del kopije (base64 zapisa gzip) ali null. */
export async function copyPart(id,n){
  const d=await getDoc('kopije/'+id+(n?'-'+n:''));
  return d&&d.data||null;
}
