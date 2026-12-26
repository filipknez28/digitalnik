// Pisma novičnika za nadzorno ploščo; samo lastnik strani. POST {idToken, delo, …}
//   pregled                        število naročnikov, pisma, ali je pošiljanje nastavljeno
//   shrani {id?,pismo}             osnutek; vrne id            brisi {id}  izbriše osnutek
//   predogled {pismo}              HTML sporočila              preizkus {pismo}  pošlje samo lastniku
//   poslji {id}                    naslednja skupina naročnikov; plošča kliče, dokler ni vse poslano
//   naslovi                        potrjeni in čakajoči naslovi    odstrani {email}  izbriše naročnika
import crypto from 'node:crypto';
import {configured,verifyIdToken,roleOf,getDoc,query,count,commit,remove,q,versionOf,json,readBody} from './_db.mjs';
import {load,WRITES} from './_index.mjs';
import {linker,post,ready,clean,idOf} from './_posta.mjs';
import {letter} from './_pismo.mjs';
import {isLive,ORIGIN} from '../js/render.mjs';
import {SITE} from '../js/site.js';

const GROUP=25,OFF=ORIGIN+'/novicnik?delo=odjava&id=0&z=0'; // OFF v shranjenem pismu zamenja povezava vsakega naročnika
const OK=[['status','==','potrjen']];
const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const draft=p=>({subject:str(p&&p.subject,150).replace(/\s+/g,' ').trim(),intro:str(p&&p.intro,5000).trim(),articles:(Array.isArray(p&&p.articles)?p.articles:[]).filter(x=>typeof x==='string'&&/^[\w-]{1,120}$/.test(x)).slice(0,12)});

async function render(p){
  const d=await load(),pub=d.site.publisher||{};
  const items=p.articles.map(id=>d.items.find(a=>a.id===id)).filter(a=>a&&isLive(a)),subject=p.subject||(items[0]||{}).title||'Digitalnik';
  return {subject,reply:pub.email||SITE.email,empty:!items.length&&!p.intro,...letter({subject,intro:p.intro,items,off:OFF,publisher:{name:pub.name||SITE.izdajatelj,address:pub.address||SITE.naslov}})};
}
const fill=(m,off)=>({subject:m.subject,reply:m.reply,off,html:m.html.replaceAll(OFF.replace(/&/g,'&amp;'),off.replace(/&/g,'&amp;')),text:m.text.replaceAll(OFF,off)});
const info=({id,subject,intro,articles,state,sent=0,total=0,at,sentAt})=>({id,subject,intro,articles,state,sent,total,at,sentAt:sentAt||null});

/** Vsi naslovi v enem stanju: [naslov, čas]. */
async function addresses(status,time){
  const out=[];let after;
  for(;;){
    const l=await query(q('narocniki',[['status','==',status]],{order:'__name__',limit:500,...(after?{after}:{})}));
    out.push(...l.map(x=>[x.email,x[time]]));if(l.length<500)return out;after=l[l.length-1].id;
  }
}

/** Pošlje eno skupino. Mesto v seznamu se shrani po vsaki, zato se prekinjeno pošiljanje nadaljuje tam, kjer je obstalo. */
async function step(id){
  const path='pisma/'+id;let l=await getDoc(path);
  if(!l)return null;
  if(l.state==='poslano')return info(l);
  if(l.state==='osnutek'){
    const m=await render(l),total=await count(q('narocniki',OK));
    if(m.empty)return {...info(l),stop:'prazno'};
    if(!total)return {...info(l),stop:'brez'};
    await commit([{path,merge:true,if:versionOf(l),data:{state:'posiljam',total,sent:0,after:'',subject:m.subject,reply:m.reply,html:m.html,text:m.text}}]);
    l=await getDoc(path);
  }
  const people=await query(q('narocniki',OK,{order:'__name__',limit:GROUP,...(l.after?{after:l.after}:{})}));
  if(people.length){
    const url=await linker(),after=people[people.length-1].id;
    const stop=await post(people.map(x=>({to:x.email,...fill(l,url('odjava',x.id))})),`pismo-${id}-${l.after||'0'}`);
    if(stop)return {...info(l),stop};
    l.sent+=people.length;l.after=after;
  }
  if(people.length<GROUP){l.state='poslano';l.sentAt=new Date().toISOString()}
  // če je isto skupino hkrati poslalo drugo okno, je ponudnik ni poslal dvakrat; obvelja zapis prvega
  await commit([{path,merge:true,if:versionOf(l),data:{sent:l.sent,after:l.after||'',state:l.state,...(l.sentAt?{sentAt:new Date(l.sentAt)}:{})}}]).catch(e=>console.warn('pismo:',e.message));
  return info(await getDoc(path));
}

export default async function handler(req,res){
  if(req.method!=='POST')return json(res,405,{error:'method'});
  if(!configured())return json(res,503,{error:'not_configured'});
  try{
    const b=await readBody(req,40000),u=b&&await verifyIdToken(b.idToken);
    if(!u)return json(res,401,{error:'auth'});
    if(roleOf(u,null)!=='admin')return json(res,403,{error:'role'});
    const id=typeof b.id==='string'&&/^[0-9a-f]{20}$/.test(b.id)?b.id:'';
    if(b.delo==='pregled'){
      const [n,wait,l]=await Promise.all([count(q('narocniki',OK)),count(q('narocniki',[['status','==','caka']])),query(q('pisma',[],{order:'-at',limit:50,select:['subject','intro','articles','state','sent','total','at','sentAt']}))]);
      return json(res,200,{ready:ready(),n,wait,letters:l.map(info)});
    }
    if(b.delo==='predogled')return json(res,200,{html:(await render(draft(b.pismo))).html});
    if(b.delo==='naslovi'){
      const [list,wait]=await Promise.all([addresses('potrjen','potrjenAt'),addresses('caka','poslanoAt')]);
      return json(res,200,{list,wait});
    }
    if(!WRITES)return json(res,409,{error:'preview'});
    if(b.delo==='shrani'){
      const old=id?await getDoc('pisma/'+id):null;
      if(old&&old.state!=='osnutek')return json(res,409,{error:'sent'});
      const to=old?id:crypto.randomBytes(10).toString('hex');
      await commit([{path:'pisma/'+to,data:{...draft(b.pismo),state:'osnutek',at:old?new Date(old.at):new Date()},...(old?{if:versionOf(old)}:{create:true})}]);
      return json(res,200,{id:to});
    }
    if(b.delo==='brisi'&&id){
      const old=await getDoc('pisma/'+id);
      if(old&&old.state!=='osnutek')return json(res,409,{error:'sent'});
      await remove(['pisma/'+id]);return json(res,200,{ok:true});
    }
    if(b.delo==='odstrani'){
      const email=clean(b.email),path='narocniki/'+idOf(email),had=!!email&&!!await getDoc(path);
      if(had)await remove([path]);
      return json(res,200,{had});
    }
    if(b.delo==='preizkus'||b.delo==='poslji'&&id){
      if(!ready())return json(res,200,{stop:'nastavitev'});
      if(b.delo==='poslji'){const r=await step(id);return r?json(res,200,r):json(res,404,{error:'letter'})}
      const m=await render(draft(b.pismo));
      if(m.empty)return json(res,200,{stop:'prazno'});
      return json(res,200,{stop:await post([{to:u.email,...fill({...m,subject:'Preizkus: '+m.subject},ORIGIN+'/novicnik')}])});
    }
    json(res,400,{error:'bad_request'});
  }catch(e){
    console.error('pisma:',e);
    json(res,502,{error:'server'});
  }
}
