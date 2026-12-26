// Pisma novičnika za nadzorno ploščo; samo lastnik strani. POST {idToken, delo, …}
//   pregled                        število naročnikov, pisma, ali je pošiljanje nastavljeno
//   shrani {id?,pismo}             osnutek; vrne id            brisi {id}  izbriše osnutek
//   predogled {pismo}              HTML sporočila              preizkus {pismo}  pošlje samo lastniku
//   poslji {id}                    naslednja skupina naročnikov; plošča kliče, dokler ni vse poslano
//   obvestilo {clanek}             samodejno obvestilo o članku    nastavi {clanek,prej}  prej: minute pred objavo, null ga prekliče
//   naslovi                        potrjeni in čakajoči naslovi    odstrani {email}  izbriše naročnika
import crypto from 'node:crypto';
import {configured,verifyIdToken,roleOf,getDoc,query,count,commit,remove,q,versionOf,json,readBody} from './_db.mjs';
import {WRITES} from './_index.mjs';
import {post,ready,clean,idOf} from './_posta.mjs';
import {render,fill,info,step,noticeId,OK} from './_poslji.mjs';
import {ORIGIN} from '../js/render.mjs';

const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const draft=p=>({subject:str(p&&p.subject,150).replace(/\s+/g,' ').trim(),intro:str(p&&p.intro,5000).trim(),articles:(Array.isArray(p&&p.articles)?p.articles:[]).filter(x=>typeof x==='string'&&/^[\w-]{1,120}$/.test(x)).slice(0,12)});

/** Vsi naslovi v enem stanju: [naslov, čas]. */
async function addresses(status,time){
  const out=[];let after;
  for(;;){
    const l=await query(q('narocniki',[['status','==',status]],{order:'__name__',limit:500,...(after?{after}:{})}));
    out.push(...l.map(x=>[x.email,x[time]]));if(l.length<500)return out;after=l[l.length-1].id;
  }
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
      const [n,wait,l]=await Promise.all([count(q('narocniki',OK)),count(q('narocniki',[['status','==','caka']])),query(q('pisma',[],{order:'-at',limit:50,select:['subject','intro','articles','state','sent','total','at','sentAt','auto','prej']}))]);
      return json(res,200,{ready:ready(),n,wait,letters:l.map(info)});
    }
    if(b.delo==='predogled')return json(res,200,{html:(await render(draft(b.pismo))).html});
    const article=typeof b.clanek==='string'&&/^[\w-]{1,120}$/.test(b.clanek)?b.clanek:'';
    if(b.delo==='obvestilo'&&article){
      const [l,n]=await Promise.all([getDoc('pisma/'+noticeId(article)),count(q('narocniki',OK))]);
      return json(res,200,{ready:ready(),n,letter:l&&info(l)});
    }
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
    if(b.delo==='nastavi'&&article){
      const path='pisma/'+noticeId(article),[old,a]=await Promise.all([getDoc(path),getDoc('articles/'+article)]);
      if(!a||a.kind==='page'||a.status==='version')return json(res,404,{error:'article'});
      if(old&&old.state!=='caka')return json(res,409,{error:'sent'});
      if(b.prej===null){if(old)await remove([path]);return json(res,200,{letter:null})}
      const prej=Math.min(43200,Math.max(0,Math.round(+b.prej)||0));
      await commit([{path,data:{auto:true,state:'caka',prej,articles:[article],subject:str(a.title,150),intro:'',at:new Date()},...(old?{if:versionOf(old)}:{create:true})}]);
      return json(res,200,{letter:info(await getDoc(path))});
    }
    if(b.delo==='brisi'&&id){
      const old=await getDoc('pisma/'+id);
      if(old&&old.state!=='osnutek'&&old.state!=='caka')return json(res,409,{error:'sent'});
      await remove(['pisma/'+id]);return json(res,200,{ok:true});
    }
    if(b.delo==='odstrani'){
      const email=clean(b.email),path='narocniki/'+idOf(email),had=!!email&&!!await getDoc(path);
      if(had)await remove([path]);
      return json(res,200,{had});
    }
    if(b.delo==='preizkus'||b.delo==='poslji'&&id){
      if(!ready())return json(res,200,{stop:'nastavitev'});
      if(b.delo==='poslji'){const l=await getDoc('pisma/'+id),r=l&&l.state!=='caka'?await step(id):null;return r?json(res,200,r):json(res,404,{error:'letter'})}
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
