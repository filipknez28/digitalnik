// Obvestila urednikom o prijavljenih komentarjih (Web Push). Obvestilo nima vsebine, zato proizvajalec brskalnika o komentarju ne izve ničesar.
// Ključa nastaneta sama in ostaneta v sistem/obvestila; naprave so v zbirki »naprave«, ki jo bere samo strežnik.
//   POST {id}                      bralec je prijavil komentar (strežnik to preveri v bazi)
//   POST {idToken, delo:'kljuc'}   javni ključ za prijavo naprave
//   POST {idToken, delo:'vklopi'|'izklopi', naslov}
import crypto from 'node:crypto';
import {configured,verifyIdToken,roleOf,getDoc,query,commit,remove,q,versionOf,sha256,timed,json,readBody} from './_db.mjs';
import {WRITES} from './_index.mjs';
import {ORIGIN} from '../js/render.mjs';

// samo strežniki proizvajalcev brskalnikov, da nihče ne usmeri zahtevkov drugam
const PUSH=/^https:\/\/(fcm\.googleapis\.com|[\w-]+(\.[\w-]+)*\.push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|[\w-]+(\.[\w-]+)*\.notify\.windows\.com)\//;
const b64=o=>Buffer.from(typeof o==='string'?o:JSON.stringify(o)).toString('base64url');

async function keys(){
  const k=await getDoc('sistem/obvestila');
  if(k)return k;
  const {publicKey,privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'}),j=publicKey.export({format:'jwk'});
  const data={pub:Buffer.concat([Buffer.from([4]),Buffer.from(j.x,'base64url'),Buffer.from(j.y,'base64url')]).toString('base64url'),priv:privateKey.export({format:'pem',type:'pkcs8'})};
  try{await commit([{path:'sistem/obvestila',create:true,data}]);return data}
  catch(e){const other=await getDoc('sistem/obvestila');if(other)return other;throw e} // hkrati ju je naredil drug strežnik
}
async function push(url,k){
  const t=b64({typ:'JWT',alg:'ES256'})+'.'+b64({aud:new URL(url).origin,exp:Math.floor(Date.now()/1000)+43200,sub:ORIGIN+'/'});
  const sig=crypto.sign('sha256',Buffer.from(t),{key:k.priv,dsaEncoding:'ieee-p1363'}).toString('base64url');
  return (await timed(url,{method:'POST',headers:{authorization:`vapid t=${t}.${sig}, k=${k.pub}`,ttl:'86400',urgency:'high','content-length':'0'}},5000)).status;
}
/** Vsem napravam; tiste, ki jih ni več, odstrani. */
async function notify(){
  const [l,k]=await Promise.all([query(q('naprave',[],{limit:50})),keys()]);
  const gone=await Promise.all(l.map(async d=>{
    const s=await push(d.url,k).catch(e=>{console.warn('obvestilo:',e.message);return 0});
    if(s>=400&&s!==404&&s!==410)console.warn('obvestilo:',s);
    return s===404||s===410?'naprave/'+d.id:null;
  }));
  await remove(gone.filter(Boolean));
}
async function reported(id,res){
  if(typeof id!=='string'||!/^[\w-]{1,60}$/.test(id))return json(res,400,{error:'id'});
  const c=await getDoc('comments/'+id),who=c&&(c.reportedBy||[]).join(',');
  // vsaka prijava sproži eno obvestilo, ne glede na to, kolikokrat kdo pokliče ta naslov
  if(WRITES&&c&&c.status==='visible'&&c.reports>0&&c.obvesceno!==who){
    const mine=await commit([{path:'comments/'+id,merge:true,if:versionOf(c),data:{obvesceno:who}}]).then(()=>true,()=>false);
    if(mine)await notify();
  }
  json(res,200,{ok:true});
}
export default async function handler(req,res){
  if(req.method!=='POST')return json(res,405,{error:'method'});
  if(!configured())return json(res,503,{error:'not_configured'});
  try{
    const b=await readBody(req);
    if(!b)return json(res,400,{error:'bad_request'});
    if(!b.idToken)return await reported(b.id,res);
    const u=await verifyIdToken(b.idToken);
    if(!u)return json(res,401,{error:'auth'});
    if(!roleOf(u,await getDoc('users/'+u.uid)))return json(res,403,{error:'role'});
    if(!WRITES)return json(res,409,{error:'preview'});
    if(b.delo==='kljuc')return json(res,200,{key:(await keys()).pub});
    if(typeof b.naslov!=='string'||b.naslov.length>1000||!PUSH.test(b.naslov))return json(res,400,{error:'url'});
    const path='naprave/'+sha256(b.naslov).slice(0,40);
    if(b.delo==='vklopi')await commit([{path,serverTime:['at'],data:{url:b.naslov,uid:u.uid}}]);
    else if(b.delo==='izklopi')await remove([path]);
    else return json(res,400,{error:'bad_request'});
    json(res,200,{ok:true});
  }catch(e){
    console.error('obvestila:',e);
    json(res,502,{error:'server'});
  }
}
