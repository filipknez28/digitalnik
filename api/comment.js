// Objava komentarja prek strežnika: preveri prijavo, blokado računa in blokado IP-ja,
// nato komentar zapiše s servisnim računom. IP se ne shrani; v commentMeta gre samo HMAC-zgoščena vrednost
// (30 dni), s katero admin lahko blokira IP, ne da bi ga kdaj videl.
// Če FIREBASE_SERVICE_ACCOUNT ni nastavljen, vrne 503 »not_configured« in stran komentira neposredno kot prej.
const crypto=require('crypto');
const F=require('./_fb.js');

const MAX=1000,COOLDOWN_MS=15000,META_DAYS=30;

function out(res,status,obj){
  res.statusCode=status;
  res.setHeader('content-type','application/json; charset=utf-8');
  res.setHeader('cache-control','no-store');
  res.end(JSON.stringify(obj));
}
async function readBody(req){
  if(req.body&&typeof req.body==='object')return req.body;
  let s=typeof req.body==='string'?req.body:'';
  if(!s){for await(const c of req)s+=c;if(s.length>20000)return null}
  try{return JSON.parse(s)}catch(e){return null}
}

/** Priložnostno čiščenje (vsak 10. komentar): stari commentMeta in potekle blokade IP. */
async function cleanup(){
  const cutoff=new Date(Date.now()-META_DAYS*864e5).toISOString();
  const old=await F.query({from:[{collectionId:'commentMeta'}],where:{fieldFilter:{field:{fieldPath:'createdAt'},op:'LESS_THAN',value:{timestampValue:cutoff}}},limit:25});
  const expired=await F.query({from:[{collectionId:'ipbans'}],where:{fieldFilter:{field:{fieldPath:'until'},op:'LESS_THAN',value:{timestampValue:new Date(Date.now()-7*864e5).toISOString()}}},limit:25});
  await F.remove([...old.map(d=>'commentMeta/'+d.id),...expired.map(d=>'ipbans/'+d.id)]);
}

module.exports=async(req,res)=>{
  if(req.method!=='POST')return out(res,405,{error:'method'});
  if(!F.configured())return out(res,503,{error:'not_configured'});
  try{
    const b=await readBody(req);
    if(!b)return out(res,400,{error:'bad_request'});
    const text=typeof b.text==='string'?b.text.trim():'';
    const articleId=typeof b.articleId==='string'?b.articleId:'';
    if(!text||text.length>MAX)return out(res,400,{error:'text'});
    if(!articleId||articleId.length>120||articleId.includes('/'))return out(res,400,{error:'article'});

    const u=await F.verifyIdToken(b.idToken);
    if(!u)return out(res,401,{error:'auth'});
    if(!u.emailVerified)return out(res,403,{error:'unverified'});

    const ipHash=F.hashIp(F.clientIp(req));
    const [profile,article,ban,userBan]=await Promise.all([
      F.getDoc('users/'+u.uid),
      F.getDoc('articles/'+encodeURIComponent(articleId)),
      F.getDoc('ipbans/'+ipHash),
      F.getDoc('bans/'+u.uid)
    ]);
    if(userBan||(profile&&profile.banned===true))return out(res,403,{error:'banned'});
    if(ban&&ban.until&&new Date(ban.until).getTime()>Date.now())return out(res,403,{error:'ipban'});
    if(!article||article.status!=='published')return out(res,404,{error:'article'});

    // omejitev hitrosti: en komentar na uporabnika v COOLDOWN_MS (zadnji čas hrani commentMeta)
    const last=await F.query({from:[{collectionId:'commentMeta'}],where:{fieldFilter:{field:{fieldPath:'uid'},op:'EQUAL',value:{stringValue:u.uid}}},limit:20});
    const newest=last.reduce((m,d)=>Math.max(m,d.createdAt?new Date(d.createdAt).getTime():0),0);
    if(Date.now()-newest<COOLDOWN_MS)return out(res,429,{error:'rate'});

    const id=crypto.randomBytes(10).toString('hex');
    const name=((profile&&profile.displayName)||u.email.split('@')[0]||'Bralec').slice(0,60);
    await F.commit([
      {path:'comments/'+id,create:true,serverTime:['createdAt'],data:{articleId,uid:u.uid,authorName:name,photoURL:(profile&&profile.photoURL)||null,text,status:'visible',reports:0,reportedBy:[]}},
      {path:'commentMeta/'+id,create:true,serverTime:['createdAt'],data:{uid:u.uid,articleId,ipHash}}
    ]);
    if(Math.random()<0.1)await cleanup().catch(e=>console.warn('cleanup:',e.message));
    out(res,200,{ok:true,id});
  }catch(e){
    console.error('comment:',e);
    out(res,502,{error:'server'});
  }
};
