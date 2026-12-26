// Novičnik za bralce. Stran /novicnik (vercel.json) in prijava, potrditev ter odjava.
//   GET  /novicnik                          obrazec
//   GET  /novicnik?delo=odjava              obrazec za odjavo
//   GET  /novicnik?delo=potrdi|odjava&id&z  stran z gumbom; sama povezava ne spremeni ničesar, ker jih odpirajo tudi poštni filtri
//   POST {email, soglasje}                  prijava: pošlje povezavo za potrditev
//   POST {email, vrsta:'odjava'}            naročniku pošlje povezavo za odjavo (brez nje bi ga lahko odjavil kdo drug)
//   POST ?delo=…&id=…&z=…                   potrditev ali odjava (tudi odjava z enim klikom iz poštnega programa, RFC 8058)
import {configured,getDoc,query,count,commit,remove,q,versionOf,hashIp,clientIp,json,readBody} from './_db.mjs';
import {load,WRITES} from './_index.mjs';
import {page,shellData} from './_html.mjs';
import {clean,idOf,linker,valid,post,ready,open} from './_posta.mjs';
import {confirmation,goodbye} from './_pismo.mjs';
import * as R from '../js/render.mjs';

const DAY=864e5,PER_IP=5,PER_DAY=40,AGAIN=6e5,PENDING=7; // PER_DAY varuje dnevno količino pri ponudniku
const time=t=>t?new Date(t).getTime():0;

async function signup(b,req){
  if(b.splet)return 'poslano'; // polje, ki ga izpolnijo samo roboti
  const email=clean(b.email);
  if(!email)return 'naslov';
  if(!b.soglasje)return 'soglasje';
  if(!WRITES)return 'predogled';
  const s=(await load()).site;
  if(!ready()||!open(s))return 'zaprto';
  const id=idOf(email),path='narocniki/'+id,old=await getDoc(path),now=Date.now();
  if(old&&(old.status==='potrjen'||now-time(old.poslanoAt)<AGAIN))return 'poslano'; // odgovor ne pove, ali je naslov že naročen
  const ip=hashIp(clientIp(req)),since=new Date(now-DAY);
  const [mine,all]=await Promise.all([query(q('narocniki',[['ip','==',ip]],{limit:50})),count(q('narocniki',[['poslanoAt','>',since]]))]);
  if(all>=PER_DAY||mine.filter(x=>time(x.poslanoAt)>now-DAY).length>=PER_IP)return 'prevec';
  await commit([{path,data:{email,status:'caka',ip,at:old?new Date(old.at):new Date(),poslanoAt:new Date()}}]);
  const url=(await linker())('potrdi',id),bad=await post([{to:email,...confirmation(url)}]);
  if(bad){await remove([path]);return bad==='kvota'?'prevec':'napaka'}
  if(Math.random()<.2)await cleanup().catch(e=>console.warn('novičnik:',e.message));
  return 'poslano';
}
async function leave(b){
  if(b.splet)return 'odjava';
  const email=clean(b.email);
  if(!email)return 'naslov2';
  if(!WRITES)return 'predogled';
  if(!ready())return 'napaka';
  const id=idOf(email),path='narocniki/'+id,d=await getDoc(path);
  if(!d||Date.now()-time(d.odjavaAt)<AGAIN)return 'odjava'; // odgovor ne pove, ali je naslov naročen
  await commit([{path,merge:true,if:versionOf(d),data:{odjavaAt:new Date()}}]);
  return await post([{to:email,...goodbye((await linker())('odjava',id))}])?'napaka':'odjava';
}
/** Nepotrjene prijave po sedmih dneh izbrišemo. */
async function cleanup(){
  const l=await query(q('narocniki',[['status','==','caka']],{limit:200}));
  await remove(l.filter(x=>time(x.poslanoAt)<Date.now()-PENDING*DAY).map(x=>'narocniki/'+x.id));
}
async function act(delo,id,z){
  if(!await valid(delo,id,z))return 'neveljavno';
  if(!WRITES)return 'predogled';
  const path='narocniki/'+id;
  if(delo==='odjava'){await remove([path]);return 'odjavljen'}
  const d=await getDoc(path);
  if(!d)return 'poteklo';
  if(d.status!=='potrjen')await commit([{path,if:versionOf(d),data:{email:d.email,status:'potrjen',at:new Date(d.at),poslanoAt:new Date(d.poslanoAt),potrjenAt:new Date()}}]); // zgoščenega IP-ja ne hranimo več
  return 'potrjen';
}

const TEXT={
  poslano:['Preveri e-pošto','Poslali smo ti povezavo, s katero potrdiš naročilo. Če je ne najdeš, poglej med neželeno pošto. Če novičnik že dobivaš, sporočila ne bo.'],
  odjava:['Preveri e-pošto','Če je ta naslov naročen, smo nanj poslali povezavo za odjavo.'],
  potrjen:['Naročilo je potrjeno','Naslednje pismo pride na tvoj naslov.'],
  odjavljen:['Odjava je končana','Tvoj naslov smo izbrisali. Pisem ne bo več.'],
  naslov:['Naslov ni pravilen','Preveri e-poštni naslov in poskusi znova.'],
  naslov2:['Naslov ni pravilen','Preveri e-poštni naslov in poskusi znova.'],
  soglasje:['Manjka soglasje','Označi, da se strinjaš s pošiljanjem, in poskusi znova.'],
  prevec:['Danes je bilo prijav preveč','Poskusi znova jutri.'],
  zaprto:['Prijave so zaprte','Novičnik trenutno ne sprejema novih naročil.'],
  poteklo:['Povezava je potekla','Prijavi se znova in potrdi naročilo v sedmih dneh.'],
  neveljavno:['Povezava ni pravilna','Odpri jo znova iz e-sporočila ali kopiraj celo.'],
  predogled:['To je predogled','Prijava deluje samo na pravi strani.'],
  napaka:['Sporočila nismo mogli poslati','Poskusi znova čez nekaj minut.']
};
const GOOD=/^(poslano|odjava|potrjen|odjavljen)$/,FORM=/^(naslov|soglasje|poteklo)$/;
const ASK={potrdi:['Potrdi naročilo','S klikom potrdiš, da želiš na svoj naslov prejemati Digitalnikov novičnik.','Potrdi naročilo'],odjava:['Odjava od novičnika','S klikom izbrišemo tvoj naslov in pisem ne bo več.','Odjavi me']};

async function show(res,{state='',delo='',action='',status=200}){
  const d=await load(),now=Date.now(),is=open(d.site);
  let title='Novičnik',main;
  const home='<p class="nl-form"><a class="nl-gumb" href="/">Na prvo stran</a></p>';
  if(state){const [t,x]=TEXT[state];title=t;main=FORM.test(state)&&is?R.newsletter(true,{h:'h1',title:t,text:x}):R.mailCard({title:t,text:x,body:home,state})}
  else if(delo&&action){const [t,x,go]=ASK[delo];title=t;main=R.mailCard({title:t,text:x,state:'vprasaj-'+delo,body:`<form class="nl-form" method="post" action="${R.esc(action)}"><button class="nl-gumb" type="submit">${go}</button></form>`})}
  else if(delo){title='Odjava od novičnika';main=R.unsubscribe()}
  else main=is?R.newsletter(true,{h:'h1'}):R.mailCard({title:TEXT.zaprto[0],text:TEXT.zaprto[1],body:home});
  const pages=d.items.filter(a=>a.kind==='page'&&R.isLive(a,now)),bare=!state&&!delo;
  res.statusCode=status;
  res.setHeader('content-type','text/html; charset=utf-8');
  res.setHeader('cache-control','no-store');
  if(!bare)res.setHeader('referrer-policy','no-referrer'); // podpis povezave ne sme na druge strani
  res.end(page({now,shell:shellData(d,pages),here:'/novicnik',main:`<div class="nl-stran">${main}</div>`,
    meta:{title:title+' | Digitalnik',desc:'Digitalnikov novičnik: tehnologija, ki jo razumeš, v tvojem e-nabiralniku.',path:bare?'/novicnik':'',index:bare&&is}}));
}

export default async function handler(req,res){
  if(!/^(GET|HEAD|POST)$/.test(req.method))return json(res,405,{error:'method'});
  const p=new URL(req.url,'http://x').searchParams,g=k=>(p.get(k)||'').slice(0,60),delo=g('delo'),id=g('id'),z=g('z');
  const asJson=/json/.test(req.headers['content-type']||'');
  try{
    if(req.method!=='POST'){
      if(!delo||!configured())return await show(res,{});
      if(delo==='odjava'&&!id)return await show(res,{delo});
      if(!await valid(delo,id,z))return await show(res,{state:'neveljavno',status:400});
      return await show(res,{delo,action:`/novicnik?delo=${delo}&id=${id}&z=${z}`});
    }
    if(!configured())return asJson?json(res,503,{state:'zaprto'}):await show(res,{state:'zaprto',status:503});
    let state;
    if(delo)state=await act(delo,id,z);
    else{const b=await readBody(req);state=!b?'naslov':b.vrsta==='odjava'?await leave(b):await signup(b,req)}
    const status=GOOD.test(state)?200:state==='napaka'?502:state==='prevec'?429:400;
    if(asJson){const [title,text]=TEXT[state];return json(res,status,{state,title,text})}
    await show(res,{state,status});
  }catch(e){
    console.error('novičnik:',e);
    if(asJson||res.headersSent)return json(res,502,{state:'napaka',title:TEXT.napaka[0],text:TEXT.napaka[1]});
    await show(res,{state:'napaka',status:502}).catch(()=>json(res,502,{error:'server'}));
  }
}
