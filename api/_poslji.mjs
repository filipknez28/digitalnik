// Priprava in pošiljanje pisem novičnika. Pisma so v zbirki pisma:
//   ročna      osnutek → posiljam → poslano (api/pisma.mjs, ob kliku lastnika)
//   samodejna  caka → posiljam → poslano (tick): eno na članek, ob objavi ali prej = toliko minut pred njo
import {configured,getDoc,query,count,commit,q,versionOf,sha256} from './_db.mjs';
import {load,WRITES} from './_index.mjs';
import {linker,early,post,ready,open} from './_posta.mjs';
import {letter} from './_pismo.mjs';
import {isLive,toDate,fmtDateTime,ORIGIN} from '../js/render.mjs';
import {SITE} from '../js/site.js';

const GROUP=25,OFF=ORIGIN+'/novicnik?delo=odjava&id=0&z=0'; // OFF v shranjenem pismu zamenja povezava vsakega naročnika
export const OK=[['status','==','potrjen']];
const MIN=6e4,wait=ms=>new Promise(r=>setTimeout(r,ms));

/** Pismo iz člankov p.articles. soon: članek, ki ga naročniki dobijo pred objavo (povezava velja samo zanje). */
export async function render(p,soon){
  const d=await load(),pub=d.site.publisher||{};
  const items=soon?[{...soon,link:await early(soon)}]:p.articles.map(id=>d.items.find(a=>a.id===id)).filter(a=>a&&isLive(a));
  const subject=p.subject||(items[0]||{}).title||'Digitalnik',intro=soon?`Naročniki ta članek berete prvi. Na strani bo za vse objavljen ${fmtDateTime(soon.publishedAt)}.`:p.intro;
  return {subject,reply:d.site.replyTo||SITE.odgovori,empty:!items.length&&!intro,...letter({subject,intro,items,off:OFF,publisher:{name:pub.name||SITE.izdajatelj,address:pub.address||SITE.naslov}})};
}
export const fill=(m,off)=>({subject:m.subject,reply:m.reply,off,html:m.html.replaceAll(OFF.replace(/&/g,'&amp;'),off.replace(/&/g,'&amp;')),text:m.text.replaceAll(OFF,off)});
export const info=({id,subject,intro,articles,state,sent=0,total=0,at,sentAt,auto,prej})=>({id,subject,intro,articles,state,sent,total,at,sentAt:sentAt||null,...(auto?{auto,prej}:{})});

/** Pošlje eno skupino. Mesto v seznamu se shrani po vsaki, zato se prekinjeno pošiljanje nadaljuje tam, kjer je obstalo. */
export async function step(id,soon){
  const path='pisma/'+id;let l=await getDoc(path);
  if(!l)return null;
  if(l.state==='poslano')return info(l);
  if(l.state==='osnutek'||l.state==='caka'){
    const m=await render(l,soon),total=await count(q('narocniki',OK));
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

/* ------- samodejna obvestila o člankih ------- */
/** Vsak članek ima eno samo obvestilo, zato ga ni mogoče poslati dvakrat. */
export const noticeId=article=>sha256('clanek:'+article).slice(0,20);
const RETRY={kvota:60,zacasno:5,nastavitev:60},LEASE=2; // minute do novega poskusa
const time=t=>{const d=toDate(t);return d?d.getTime():0};
let list=[],at=0,stamp=null,running=false;

/** Pošlje obvestila, ki jim je prišel čas. Kličejo ga obiski strani in nadzorna plošča (urnika ni);
    dokler ni česa poslati, bere bazo le ob spremembi v plošči in sicer na deset minut. */
export async function tick(d,{force=false,budget=6000}={}){
  if(running||!WRITES||!configured()||!d.own||!ready()||!open(d.site))return;
  running=true;
  try{
    const now=Date.now(),until=now+budget;
    if(force||stamp!==d.stamp||now-at>10*MIN){
      list=(await query(q('pisma',[['state','in',['caka','posiljam']]],{limit:100,select:['auto','prej','articles','next']}))).filter(l=>l.auto);
      at=now;stamp=d.stamp;
    }
    for(const l of list){
      const a=d.items.find(x=>x.id===l.articles[0]);
      if(!a||!time(a.publishedAt)||time(a.publishedAt)-(l.prej||0)*MIN>now||time(l.next)>now)continue;
      await deliver(l,until).catch(e=>console.warn('obvestilo:',e.message));
    }
  }finally{running=false}
}
async function deliver(l,until){
  const path='pisma/'+l.id,x=await getDoc(path),now=Date.now();
  if(!x||x.state!=='caka'&&x.state!=='posiljam'){list=list.filter(y=>y!==l);return}
  if(time(x.next)>now){l.next=x.next;return}
  const a=await getDoc('articles/'+x.articles[0]),live=!!a&&isLive(a);
  if(!a||!live&&!isLive(a,time(a.publishedAt))||time(a.publishedAt)-(x.prej||0)*MIN>now)return; // medtem umaknjen ali prestavljen
  // zakup: drug strežnik istega obvestila medtem ne pošilja
  l.next=new Date(now+LEASE*MIN);
  await commit([{path,merge:true,if:versionOf(x),data:{next:l.next}}]);
  let r;
  do{r=await step(l.id,live?null:a);if(r&&!r.stop&&r.state!=='poslano')await wait(300)}while(r&&!r.stop&&r.state!=='poslano'&&Date.now()<until);
  if(!r||r.state==='poslano'||r.stop==='brez'||r.stop==='prazno'){
    if(r&&r.stop)await commit([{path,merge:true,data:{state:'poslano',sentAt:new Date(),sent:0,total:0}}]); // brez naročnikov ni komu poslati niti pozneje
    list=list.filter(y=>y!==l);return;
  }
  l.next=new Date(Date.now()+(RETRY[r.stop]||0)*MIN);
  await commit([{path,merge:true,data:{next:l.next,stop:r.stop||''}}]);
}
/** Delo po odgovoru bralcu: Vercel počaka, da se konča. */
export function later(p){
  p=p.catch(e=>console.warn('obvestila:',e.message));
  const g=globalThis[Symbol.for('@vercel/request-context')],c=g&&g.get&&g.get();
  if(c&&c.waitUntil)c.waitUntil(p);
}
