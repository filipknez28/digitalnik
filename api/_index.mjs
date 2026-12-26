// Kazalo: podatki o vseh objavljenih člankih (brez besedil), rubrike, postavitev in nastavitve, pripravljeni v pomnilniku.
// Iz njega nastanejo naslovnica, seznami, iskanje, sitemap in RSS, zato obiski baze skoraj ne berejo
// (brezplačna kvota Firestore je 50.000 branj na dan, prej jih je vsak obisk porabil okoli 45).
//
// Kako ostane sveže:
//  1. najpogosteje preberemo samo layout/stanje (eno branje); nadzorna plošča ga spremeni ob vsaki spremembi,
//  2. če se je spremenil (ali vsakih 10 minut), preberemo članke, spremenjene od zadnjič,
//  3. celo kazalo shranimo v sistem/kazalo, da nov strežnik ne bere vseh člankov znova,
//  4. enkrat na dan ali če se število člankov ne ujema, ga sestavimo na novo.
// Če baza ne odgovori, velja zadnje znano stanje. Brez servisnega računa beremo zadnjih 300 člankov javno.
import zlib from 'node:zlib';
import {getDoc,query,count,commit,configured,versionOf,q} from './_db.mjs';
import {popular} from './_stats.mjs';
import {announce} from './_indexnow.mjs';
import {isCld,isLive,toDate} from '../js/render.mjs';
import {termsOf} from '../js/glossary.mjs';

const SCHEMA=1,PART=700000,QUICK=5000,DEEP=6e5,DAY=864e5;
const FIELDS=['title','slug','dek','category','tags','author','status','cover','audio','audioMeta','publishedAt','updatedAt','revisedAt','test','oldSlugs','kind','order','label','comments'];
const OUT=[['status','in',['published','scheduled']]]; // načrtovane pokažemo, ko jim pride čas (isLive)

// predogledi (preview) berejo isto bazo, zato vanjo ne pišejo; brez podatka o okolju velja, da je to produkcija
export const WRITES=!/^(preview|development)$/.test(process.env.VERCEL_ENV||'');

let mem=null,busy=null;
const wait=ms=>new Promise(r=>setTimeout(r,ms).unref());
const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';

/** Zapis članka v kazalu: samo to, kar potrebujejo seznami. */
function slim(d){
  const c=d.cover||{},o={id:d.id,slug:str(d.slug,120)||d.id,title:str(d.title,300),dek:str(d.dek,320),category:str(d.category,80),
    tags:(Array.isArray(d.tags)?d.tags:[]).filter(t=>typeof t==='string').slice(0,12),author:str(d.author,80),publishedAt:d.publishedAt||null,updatedAt:d.updatedAt||null,
    cover:c.url?{url:c.url,w:c.w||0,h:c.h||0,alt:str(c.alt||c.caption,200)}:null};
  for(const k of ['revisedAt','test','kind','order','label'])if(d[k])o[k]=d[k];
  if(d.status==='scheduled')o.status=d.status;
  if(d.comments===false)o.comments=false;
  if(Array.isArray(d.oldSlugs)&&d.oldSlugs.length)o.oldSlugs=d.oldSlugs;
  if(d.audio)o.audio={url:d.audio,...(d.audioMeta||{})};
  return o;
}
const time=a=>{const d=toDate(a.publishedAt);return d?d.getTime():0};
const sorted=l=>l.sort((a,b)=>time(b)-time(a));

/* ------- mere naslovnih slik, ki jih stari članki nimajo (Cloudinary jih pove brez prenosa slike) ------- */
const noSize=new Set();
async function sizes(items){
  const todo=items.filter(a=>a.cover&&!a.cover.w&&isCld(a.cover.url)&&!noSize.has(a.cover.url)).slice(0,12);
  await Promise.all(todo.map(async a=>{
    try{
      const c=new AbortController(),t=setTimeout(()=>c.abort(),2500);
      const r=await fetch(a.cover.url.replace('/upload/','/upload/fl_getinfo/'),{signal:c.signal});clearTimeout(t);
      const i=(await r.json()).input;if(i.width>0&&i.height>0){a.cover.w=i.width;a.cover.h=i.height}else noSize.add(a.cover.url);
    }catch(e){noSize.add(a.cover.url)}
  }));
  return todo.some(a=>a.cover.w);
}

/* ------- shranjeno kazalo ------- */
async function restore(){
  const a=await getDoc('sistem/kazalo');
  if(!a||a.schema!==SCHEMA)return null;
  const rest=await Promise.all(Array.from({length:a.parts-1},(_,i)=>getDoc('sistem/kazalo-'+(i+1))));
  if(rest.some(p=>!p||p.sync!==a.sync))return null;
  try{return {items:JSON.parse(zlib.gunzipSync(Buffer.from([a,...rest].map(p=>p.data).join(''),'base64'))),sync:a.sync,full:a.full}}catch(e){return null}
}
async function store(d){
  if(!WRITES)return;
  const z=zlib.gzipSync(JSON.stringify(d.items)).toString('base64'),parts=[];
  for(let i=0;i<z.length||!i;i+=PART)parts.push(z.slice(i,i+PART));
  await commit(parts.map((data,i)=>({path:'sistem/kazalo'+(i?'-'+i:''),data:{schema:SCHEMA,parts:parts.length,sync:d.sync,full:d.full,data}})));
}
async function everything(){
  const out=[];let after;
  for(;;){
    const l=await query(q('articles',OUT,{order:'__name__',limit:1000,select:FIELDS,after}));
    out.push(...l.map(slim));
    if(l.length<1000)return out;
    after=l[l.length-1].id;
  }
}

/* ------- osvežitev ------- */
const layout=opt=>Promise.all([
  query(q('categories',[],{order:'order'}),opt),getDoc('layout/home',opt),getDoc('layout/site',opt),getDoc('layout/stanje',opt),getDoc('layout/slovar',opt)
]).then(([cats,home,site,st,glossary])=>({
  cats:cats.map(c=>({slug:c.slug||c.id,name:c.name||c.id,desc:c.desc||'',showInHeader:c.showInHeader!==false})),
  home:home||{},site:site||{},terms:termsOf(glossary),stamp:st?String(st.v):''
}));
async function refresh(force){
  const now=Date.now();
  if(mem&&mem.own&&!force&&now-mem.deep<DEEP){
    const st=await getDoc('layout/stanje');
    if((st?String(st.v):'')===mem.stamp){mem.at=now;mem.ok=true;return mem}
  }
  let d=mem&&mem.own?{items:mem.items,sync:mem.sync,full:mem.full}:await restore(),dirty=false;
  const L=layout();L.catch(()=>{});
  if(d&&now-d.full<DAY){
    const news=await query(q('articles',[['updatedAt','>',new Date(d.sync-12e4)]],{order:'updatedAt',limit:400,select:FIELDS}));
    if(news.length===400)d=null;
    else{
      const old=new Map(d.items.map(a=>[a.id,a]));
      for(const n of news){
        const was=old.get(n.id);
        if(!OUT[0][2].includes(n.status)){if(was){old.delete(n.id);dirty=true}continue}
        const s=slim(n);
        if(was&&was.updatedAt===s.updatedAt)continue;
        // izmerjene mere slike ostanejo, če je slika ista
        if(was&&was.cover&&s.cover&&!s.cover.w&&was.cover.url===s.cover.url)Object.assign(s.cover,{w:was.cover.w,h:was.cover.h});
        old.set(n.id,s);dirty=true;
      }
      d={items:[...old.values()],sync:now,full:d.full};
      if(await count(q('articles',OUT))!==d.items.length&&(force||now-d.full>DEEP))d=null; // nekaj je bilo spremenjeno mimo nadzorne plošče
    }
  }else d=null;
  if(!d){d={items:await everything(),sync:now,full:now};dirty=true}
  if(await sizes(d.items))dirty=true;
  sorted(d.items);
  if(dirty)await store(d).catch(e=>console.warn('kazalo:',e.message));
  const l=await L;
  l.top=l.site.stats&&l.site.top?await popular().catch(e=>{console.warn('najbolj brano:',e.message);return mem&&mem.top||[]}):[];
  return mem={...d,...l,at:now,deep:now,own:true,ok:true};
}
/** Načrtovan članek, ki mu je prišel čas, dobi stanje »objavljeno«. Bralci ga vidijo že prej, to je samo red v bazi. */
async function promote(d){
  if(!WRITES)return;
  const due=d.items.filter(a=>a.status==='scheduled'&&isLive(a));
  for(const a of due){
    delete a.status;
    const x=await getDoc('articles/'+a.id);
    if(x&&x.status==='scheduled'&&isLive(x))await commit([{path:'articles/'+a.id,merge:true,if:versionOf(x),data:{status:'published'}}]);
  }
  if(due.length)await announce(due,{all:true}).catch(e=>console.warn('indexnow:',e.message));
}
/** Rezerva brez servisnega računa: zadnjih 300 člankov, kot jih vidi obiskovalec. */
async function open(){
  const pub={pub:true},now=Date.now();
  const [l,L]=await Promise.all([query(q('articles',[['status','==','published']],{order:'-publishedAt',limit:300,select:FIELDS}),pub),layout(pub)]);
  const items=l.map(slim);await sizes(items);
  return mem={items:sorted(items),...L,at:now+55000,deep:now,own:false,ok:true};
}
async function run(force){
  try{
    if(!configured())return await open();
    try{const d=await refresh(force);await promote(d).catch(e=>console.warn('objava:',e.message));return d}
    catch(e){console.error('kazalo:',e.message);if(mem)throw e;return await open()}
  }catch(e){
    if(!mem)throw e;
    console.error('kazalo (velja zadnje stanje):',e.message);
    mem.ok=false;mem.at=Date.now();return mem;
  }
}
/** Trenutno kazalo: {items,cats,home,site,terms,ok}. Vrže napako samo, če podatkov še nikoli ni bilo mogoče prebrati. */
export async function load({force=false}={}){
  if(mem&&!force&&Date.now()-mem.at<QUICK)return mem;
  if(!busy||force)busy=run(force).finally(()=>{busy=null});
  if(!mem||force)return busy;
  return Promise.race([busy,wait(4000).then(()=>mem)]); // počasna baza bralca ne zadržuje
}

/* ------- besedilo posameznega članka ------- */
const docs=new Map();
/** Cel članek; dokler se ne spremeni, ostane v pomnilniku. */
export async function full(item){
  const c=docs.get(item.id);
  if(c&&c.u===item.updatedAt)return c.d;
  let d;
  try{d=await getDoc('articles/'+item.id,{pub:!configured()})}
  catch(e){
    if(c)return c.d;
    d=await getDoc('articles/'+item.id,{pub:true});
  }
  if(!d)return null;
  // mere slike iz kazala, če jih članek nima
  if(d.cover&&d.cover.url&&!d.cover.w&&item.cover)d.cover={...d.cover,w:item.cover.w,h:item.cover.h};
  docs.delete(item.id);docs.set(item.id,{u:item.updatedAt,d});
  if(docs.size>80)docs.delete(docs.keys().next().value);
  return d;
}
