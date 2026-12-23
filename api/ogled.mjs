// Štetje ogledov člankov. Deluje samo, če je vklopljeno v nastavitvah (layout/site.stats).
// V bazo gre samo število: brez piškotkov, brez naslova IP in brez oznake bralca. Tako piše tudi v politiki zasebnosti.
//   POST {id}       ogled članka se prišteje
//   POST {idToken}  številke za nadzorno ploščo
import {configured,verifyIdToken,roleOf,getDoc,commit,json,readBody} from './_db.mjs';
import {load,WRITES} from './_index.mjs';
import {day,days,since,ranked} from './_stats.mjs';
import {isLive} from '../js/render.mjs';

const EVERY=30000; // na strežnik največ en zapis v pol minute, da še tako velik obisk ne porabi dnevne kvote baze
const BOT=/bot|crawl|spider|slurp|preview|headless|lighthouse/i;
let sum={},last=0;

async function save(){
  const n=Object.fromEntries(Object.entries(sum).slice(0,400)),d=day(Date.now()); // Firestore dovoli 500 prištevanj na dokument
  for(const k in n)delete sum[k];
  last=Date.now();
  try{await commit([{path:'statistika/'+d,merge:true,data:{d},add:['n',n]},{path:'statistika/skupaj',merge:true,data:{zadnji:d},add:['n',n]}])}
  catch(e){for(const k in n)sum[k]=(sum[k]||0)+n[k];console.warn('ogledi:',e.message)} // poskusimo znova čez pol minute
}
async function numbers(b,res){
  const u=await verifyIdToken(b.idToken);
  if(!u)return json(res,401,{error:'auth'});
  if(!roleOf(u,await getDoc('users/'+u.uid)))return json(res,403,{error:'role'});
  const d=days(30),[l,all,c]=await Promise.all([since(d[0]),getDoc('statistika/skupaj'),load()]);
  const by=new Map(l.map(x=>[x.d,Object.values(x.n||{}).reduce((s,n)=>s+n,0)])),title=new Map(c.items.map(a=>[a.id,a.title]));
  json(res,200,{
    days:d.map(x=>[x,by.get(x)||0]),
    top:ranked(l.filter(x=>x.d>=d[23])).filter(x=>title.has(x[0])).slice(0,10).map(([id,n])=>({id,n,title:title.get(id)})),
    all:all&&all.n||{}
  });
}
export default async function handler(req,res){
  if(req.method!=='POST')return json(res,405,{error:'method'});
  if(!configured())return json(res,503,{error:'not_configured'});
  try{
    const b=await readBody(req);
    if(b&&b.idToken)return await numbers(b,res);
    const c=await load(),a=b&&c.items.find(x=>x.id===b.id);
    if(WRITES&&c.site.stats&&a&&a.kind!=='page'&&isLive(a)&&!BOT.test(req.headers['user-agent']||'')){
      sum[a.id]=(sum[a.id]||0)+1;
      if(Date.now()-last>=EVERY)await save();
    }
    json(res,200,{ok:true});
  }catch(e){
    console.error('ogled:',e);
    json(res,502,{error:'server'});
  }
}
