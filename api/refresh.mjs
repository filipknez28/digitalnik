// Po spremembi v nadzorni plošči: osveži kazalo in počisti predpomnilnik strani, da bralci novico vidijo takoj.
// Če klic ne uspe, ni škode: strani se osvežijo same v minuti ali dveh. POST {idToken, status?:true}
import {announce} from './_indexnow.mjs';
import {configured,verifyIdToken,roleOf,getDoc,purger,json,readBody} from './_db.mjs';
import {load,WRITES} from './_index.mjs';
import {backup} from './_kopije.mjs';
import {tick} from './_poslji.mjs';

const wait=ms=>new Promise(r=>setTimeout(r,ms));

export default async function handler(req,res){
  if(req.method!=='POST')return json(res,405,{error:'method'});
  if(!configured())return json(res,503,{error:'not_configured'});
  try{
    const b=await readBody(req);
    const u=b&&await verifyIdToken(b.idToken);
    if(!u)return json(res,401,{error:'auth'});
    if(!roleOf(u,await getDoc('users/'+u.uid)))return json(res,403,{error:'role'});
    const start=Date.now(),d=await load({force:true}),api=purger();
    const info={ok:d.ok,own:d.own,articles:d.items.length,cats:d.cats.length,purge:!!api,node:process.version,region:process.env.VERCEL_REGION||''};
    if(b.status)return json(res,200,info);
    if(api){
      // drugi primerki funkcije spremembo opazijo v petih sekundah; šele potem počistimo, da se v CDN ne vrne stara stran
      await wait(Math.max(0,5500-(Date.now()-start)));
      await api.dangerouslyDeleteByTag('digitalnik');
      if(WRITES)await announce(d.items).catch(e=>console.warn('indexnow:',e.message));
    }
    await backup().catch(e=>console.warn('kopija:',e.message)); // največ ena na dan
    await tick(d,{force:true,budget:30000}).catch(e=>console.warn('obvestila:',e.message)); // obvestila naročnikom o novih člankih
    json(res,200,info);
  }catch(e){
    console.error('refresh:',e);
    json(res,502,{error:'server'});
  }
}
