// Komentarji prek strežnika. POST {idToken, articleId, text, parentId?}
// Strežnik preveri prijavo, blokado računa in blokado IP-ja ter komentar zapiše s servisnim računom.
// IP se ne shrani; v commentMeta gre samo HMAC-zgoščena vrednost (30 dni), s katero admin lahko blokira IP, ne da bi ga kdaj videl.
import crypto from 'node:crypto';
import {configured,verifyIdToken,roleOf,getDoc,query,commit,remove,q,hashIp,clientIp,json,readBody} from './_db.mjs';
import {isLive,photoUrl} from '../js/render.mjs';

const MAX=1000,COOLDOWN_MS=15000,META_DAYS=30;

/** Priložnostno čiščenje (vsak 10. komentar): stari commentMeta in potekle blokade IP. */
async function cleanup(){
  const old=await query(q('commentMeta',[['createdAt','<',new Date(Date.now()-META_DAYS*864e5)]],{limit:50}));
  const expired=await query(q('ipbans',[['until','<',new Date(Date.now()-7*864e5)]],{limit:25}));
  await remove([...old.map(d=>'commentMeta/'+d.id),...expired.map(d=>'ipbans/'+d.id)]);
}

export default async function handler(req,res){
  if(req.method!=='POST')return json(res,405,{error:'method'});
  if(!configured())return json(res,503,{error:'not_configured'});
  try{
    const b=await readBody(req);
    if(!b)return json(res,400,{error:'bad_request'});
    const text=typeof b.text==='string'?b.text.replace(/\r\n?/g,'\n').replace(/\n{3,}/g,'\n\n').trim():'';
    const articleId=typeof b.articleId==='string'?b.articleId:'',parentId=typeof b.parentId==='string'?b.parentId:'';
    if(!text||text.length>MAX)return json(res,400,{error:'text'});
    if(!/^[\w-]{1,120}$/.test(articleId))return json(res,400,{error:'article'});
    if(parentId&&!/^[\w-]{1,60}$/.test(parentId))return json(res,400,{error:'parent'});

    const u=await verifyIdToken(b.idToken);
    if(!u)return json(res,401,{error:'auth'});
    if(!u.emailVerified)return json(res,403,{error:'unverified'});

    const ipHash=hashIp(clientIp(req));
    const [profile,article,ban,userBan,site,last,parent]=await Promise.all([
      getDoc('users/'+u.uid),getDoc('articles/'+articleId),getDoc('ipbans/'+ipHash),getDoc('bans/'+u.uid),getDoc('layout/site'),
      getDoc('commentMeta/zadnji-'+u.uid),parentId?getDoc('comments/'+parentId):null
    ]);
    if(userBan||(profile&&profile.banned===true))return json(res,403,{error:'banned'});
    if(ban&&ban.until&&new Date(ban.until).getTime()>Date.now())return json(res,403,{error:'ipban'});
    if(!article||!isLive(article))return json(res,404,{error:'article'});
    if(article.comments===false||(site&&site.comments===false))return json(res,403,{error:'closed'});
    if(parentId&&(!parent||parent.articleId!==articleId||parent.status!=='visible'))return json(res,404,{error:'parent'});

    // omejitev hitrosti: en komentar na uporabnika v COOLDOWN_MS (čas zadnjega hrani commentMeta/zadnji-{uid})
    if(last&&Date.now()-new Date(last.createdAt).getTime()<COOLDOWN_MS)return json(res,429,{error:'rate'});

    const id=crypto.randomBytes(10).toString('hex');
    const name=((profile&&profile.displayName)||'Bralec').slice(0,60),staff=!!roleOf(u,profile);
    await commit([
      {path:'comments/'+id,create:true,serverTime:['createdAt'],data:{articleId,uid:u.uid,authorName:name,photoURL:photoUrl(profile&&profile.photoURL)||null,text,status:'visible',reports:0,reportedBy:[],
        ...(staff?{staff:true}:{}),...(parent?{parentId:parent.parentId||parentId}:{})}}, // odgovori so v eni ravni
      {path:'commentMeta/'+id,create:true,serverTime:['createdAt'],data:{uid:u.uid,articleId,ipHash}},
      {path:'commentMeta/zadnji-'+u.uid,serverTime:['createdAt'],data:{uid:u.uid}}
    ]);
    if(Math.random()<.1)await cleanup().catch(e=>console.warn('cleanup:',e.message));
    json(res,200,{ok:true,id});
  }catch(e){
    console.error('comment:',e);
    json(res,502,{error:'server'});
  }
}
