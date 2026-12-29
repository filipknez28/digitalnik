// Bralci: vprašanja za »Vprašaj Digitalnik« in shranjeni članki prijavljenih. Zbirki »vprasanja« in »shranjeno« bere in piše samo strežnik,
// zato zanju ni posebnih pravil baze (kar v pravilih ni omenjeno, je zaprto).
//   POST {delo:'vprasanje', vprasanje, ime?, eposta?}             bralec, brez prijave
//   POST {idToken, delo:'shranjeno'|'pozabi'}                     seznam prijavljenega bralca; izbris seznama (ob izbrisu računa)
//   POST {idToken, delo:'shrani'|'odstrani'|'zdruzi', ids:[…]}    sprememba seznama; vrne novega
//   POST {idToken, delo:'vprasanja'|'stevilo'|'oznaci'|'brisi'}   uredniki
import crypto from 'node:crypto';
import {configured,verifyIdToken,roleOf,getDoc,query,count,commit,remove,q,versionOf,hashIp,clientIp,json,readBody} from './_db.mjs';
import {load,WRITES} from './_index.mjs';
import {clean} from './_posta.mjs';

const DAY=864e5,PER_IP=5,PER_DAY=200,IP_DAYS=30,KEEP_DAYS=365,MAX=100;
const ID=/^[\w-]{1,120}$/,tidy=(v,n)=>typeof v==='string'?v.replace(/\r\n?/g,'\n').replace(/[^\n\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,' ').replace(/\n{3,}/g,'\n\n').trim().slice(0,n):'';

/* ------- vprašanja ------- */
const TEXT={
  poslano:['Hvala za vprašanje','Prebrali ga bomo. Če iz njega nastane članek, ga najdeš na tej strani.'],
  kratko:['Vprašanje je prekratko','Napiši ga z nekaj besedami več.'],
  naslov:['E-poštni naslov ni pravilen','Popravi ga ali pusti polje prazno.'],
  prevec:['Danes je bilo vprašanj preveč','Poskusi znova jutri.'],
  zaprto:['Vprašanj trenutno ne sprejemamo','Poskusi znova kdaj pozneje.'],
  predogled:['To je predogled','Pošiljanje deluje samo na pravi strani.'],
  napaka:['Vprašanja nismo mogli shraniti','Poskusi znova čez nekaj minut.']
};
/** Besedilo za stran /vprasaj?stanje=…; null, če stanja ni. */
export const askText=k=>Object.hasOwn(TEXT,k)?TEXT[k]:null;

async function ask(b,req){
  if(b.splet)return 'poslano'; // polje, ki ga izpolnijo samo roboti
  const text=tidy(b.vprasanje,600),name=tidy(b.ime,60).replace(/\n/g,' '),mail=clean(b.eposta);
  if(text.length<10)return 'kratko';
  if(typeof b.eposta==='string'&&b.eposta.trim()&&!mail)return 'naslov';
  if(!WRITES)return 'predogled';
  if(!configured()||(await load()).site.questions===false)return 'zaprto';
  const ip=hashIp(clientIp(req)),since=Date.now()-DAY;
  const [mine,all]=await Promise.all([query(q('vprasanja',[['ip','==',ip]],{limit:100})),count(q('vprasanja',[['at','>',new Date(since)]]))]);
  if(all>=PER_DAY||mine.filter(x=>new Date(x.at).getTime()>since).length>=PER_IP)return 'prevec';
  const at=new Date();
  await commit([{path:'vprasanja/'+crypto.randomBytes(10).toString('hex'),create:true,data:{text,name,mail,at,ip,ipAt:at,state:'novo'}}]);
  if(Math.random()<.1)await cleanup().catch(e=>console.warn('vprašanja:',e.message));
  return 'poslano';
}
/** Zgoščen IP po 30 dneh, celo vprašanje po enem letu. */
async function cleanup(){
  const before=n=>new Date(Date.now()-n*DAY);
  const [old,ips]=await Promise.all([query(q('vprasanja',[['at','<',before(KEEP_DAYS)]],{limit:200})),query(q('vprasanja',[['ipAt','<',before(IP_DAYS)]],{limit:200}))]);
  await remove(old.map(x=>'vprasanja/'+x.id));
  const gone=new Set(old.map(x=>x.id)),rest=ips.filter(x=>!gone.has(x.id));
  if(rest.length)await commit(rest.map(x=>({path:'vprasanja/'+x.id,merge:true,data:{ip:null,ipAt:null}})));
}
async function editors(b,res){
  if(b.delo==='stevilo')return json(res,200,{n:await count(q('vprasanja',[['state','==','novo']]))});
  if(b.delo==='vprasanja'){
    if(WRITES)await cleanup().catch(e=>console.warn('vprašanja:',e.message));
    const l=await query(q('vprasanja',[],{order:'-at',limit:300}));
    return json(res,200,{list:l.map(({id,text,name,mail,at,state,article})=>({id,text,name,mail,at,state,article:article||''}))}); // zgoščenega IP-ja ne pošiljamo
  }
  if(!WRITES)return json(res,409,{error:'preview'});
  if(typeof b.id!=='string'||!ID.test(b.id))return json(res,400,{error:'id'});
  const path='vprasanja/'+b.id;
  if(b.delo==='brisi')await remove([path]);
  else{
    const d=await getDoc(path);if(!d)return json(res,404,{error:'gone'});
    const article=typeof b.clanek==='string'&&ID.test(b.clanek)?b.clanek:'';
    await commit([{path,merge:true,if:versionOf(d),data:{state:article?'clanek':'novo',article}}]);
  }
  json(res,200,{ok:true});
}

/* ------- shranjeni članki ------- */
const idsOf=v=>[...new Set((Array.isArray(v)?v:[]).filter(x=>typeof x==='string'&&ID.test(x)))].slice(0,MAX);
async function saved(uid,b,res){
  const path='shranjeno/'+uid;
  if(b.delo==='shranjeno'){const d=await getDoc(path);return json(res,200,{ids:d?d.ids:[]})}
  if(!WRITES)return json(res,409,{error:'preview'});
  if(b.delo==='pozabi'){await remove([path]);return json(res,200,{ids:[]})}
  const ids=idsOf(b.ids);
  for(let i=0;;i++){ // hkratna sprememba z druge naprave: preberemo znova in poskusimo še enkrat
    const d=await getDoc(path),old=d?d.ids:[];
    const next=b.delo==='odstrani'?old.filter(x=>!ids.includes(x)):[...ids.filter(x=>!old.includes(x)),...old];
    if(b.delo==='shrani'&&next.length>MAX)return json(res,409,{error:'polno'});
    const l=next.slice(0,MAX);
    if(l.join()===old.join())return json(res,200,{ids:old});
    try{await commit([{path,data:{ids:l,at:new Date()},...(d?{if:versionOf(d)}:{create:true})}]);return json(res,200,{ids:l})}
    catch(e){if(i>=2)throw e}
  }
}

export default async function handler(req,res){
  if(req.method!=='POST')return json(res,405,{error:'method'});
  const form=!/json/.test(req.headers['content-type']||'')&&/form/.test(req.headers['content-type']||'');
  let asking=form;
  try{
    const b=await readBody(req);
    if(!b)return json(res,400,{error:'bad_request'});
    if(b.delo==='vprasanje'){
      asking=true;
      const state=await ask(b,req);
      return answer(res,state,form);
    }
    if(!configured())return json(res,503,{error:'not_configured'});
    const u=await verifyIdToken(b.idToken);
    if(!u)return json(res,401,{error:'auth'});
    if(/^(shranjeno|pozabi|shrani|odstrani|zdruzi)$/.test(b.delo))return await saved(u.uid,b,res);
    if(!/^(vprasanja|stevilo|oznaci|brisi)$/.test(b.delo))return json(res,400,{error:'bad_request'});
    if(!roleOf(u,await getDoc('users/'+u.uid)))return json(res,403,{error:'role'});
    await editors(b,res);
  }catch(e){
    console.error('bralci:',e);
    asking?answer(res,'napaka',form):json(res,502,{error:'server'});
  }
}
function answer(res,state,form){
  if(form){res.statusCode=303;res.setHeader('location','/vprasaj?stanje='+state);res.setHeader('cache-control','no-store');return res.end()} // brskalnik brez skript
  const [title,text]=TEXT[state];
  json(res,{poslano:200,napaka:502,prevec:429,zaprto:503}[state]||400,{state,title,text});
}
