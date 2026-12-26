// Skupni klici nadzorne plošče: članki, različice, rubrike, nastavitve in osvežitev strani po spremembi
import {db,auth,collection,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,deleteField,query,where,orderBy,limit,startAfter,serverTimestamp,runTransaction,writeBatch,getCountFromServer} from '../firebase.js';
import {slugify,setCats,toDate} from '../util.js';
export {db,auth,collection,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,deleteField,query,where,orderBy,limit,startAfter,serverTimestamp,writeBatch};
export {Timestamp} from '../firebase.js';

export const norm=d=>({...d.data(),id:d.id});
export const ms=t=>{const d=toDate(t);return d?d.getTime():0};
const A=()=>collection(db,'articles');
export const one=path=>getDoc(doc(db,...path.split('/'))).then(s=>s.exists()?s.data():null);
export const many=(...q)=>getDocs(query(...q)).then(s=>s.docs.map(norm));
export const count=(...q)=>getCountFromServer(query(...q)).then(s=>s.data().count);
export const STATE={published:'Objavljeno',scheduled:'Načrtovano',draft:'Osnutek',trash:'V košu'};
/** Stanje za prikaz (članek z uro v prihodnosti je načrtovan ne glede na zapis). */
export const stateOf=a=>a.status==='published'&&ms(a.publishedAt)>Date.now()?'scheduled':a.status==='scheduled'&&ms(a.publishedAt)<=Date.now()?'published':a.status||'draft';

/* ------- osvežitev strani za bralce ------- */
let say=()=>{},timer=0,running=false,again=false;
/** fn(besedilo) dobi sporočila o osveževanju strani. */
export const onLive=fn=>{say=fn};
/** Pokliči po vsaki spremembi, ki jo vidijo bralci: strežnik jo prebere in počisti predpomnilnik. */
export async function changed(){
  say('Osvežujem stran za bralce …');
  await setDoc(doc(db,'layout','stanje'),{v:serverTimestamp()}).catch(e=>console.warn('stanje:',e)); // vsebina je že shranjena; strežnik jo opazi tudi brez tega, le pozneje
  clearTimeout(timer);timer=setTimeout(push,250);
}
async function push(){
  if(running){again=true;return}
  running=true;
  try{
    const r=await fetch('/api/refresh',{method:'POST',keepalive:true,headers:{'content-type':'application/json'},body:JSON.stringify({idToken:await auth.currentUser.getIdToken()})});
    if(!r.ok)throw new Error(r.status);
    say('Stran je osvežena.');
  }catch(e){console.warn('osvežitev:',e);say('Bralci spremembo vidijo v dveh minutah.')}
  running=false;
  if(again){again=false;say('Osvežujem stran za bralce …');push()}
}
/** Klic strežniške funkcije z dokazilom o prijavi; vrne odgovor ali vrže napako. */
export async function server(url,data){
  const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...data,idToken:await auth.currentUser.getIdToken()})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error==='preview'?'To deluje samo na pravi strani, v predogledu ne.':'Strežnik tega trenutno ne zmore. Poskusi čez nekaj minut.');
  return j;
}
/** Podatki o strežniku za stran Orodja. */
export async function serverInfo(){
  const r=await fetch('/api/refresh',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:await auth.currentUser.getIdToken(),status:true})});
  return {status:r.status,...await r.json().catch(()=>({}))};
}

/* ------- članki ------- */
export const getArticle=id=>getDoc(doc(db,'articles',id)).then(s=>s.exists()?norm(s):null);
/** Seznam po zavihkih. Vrne {rows,next}; next je oznaka za nadaljevanje. */
export async function listArticles(tab,{cat='',after=null,n=30}={}){
  if(tab==='objavljeno'){
    const s=await getDocs(query(A(),where('status','==','published'),...(cat?[where('category','==',cat)]:[]),orderBy('publishedAt','desc'),...(after?[startAfter(after)]:[]),limit(n)));
    return {rows:s.docs.map(norm).filter(a=>a.kind!=='page'),next:s.docs.length===n?s.docs[n-1]:null};
  }
  const st={nacrtovano:'scheduled',osnutki:'draft',kos:'trash'}[tab];
  const rows=await many(A(),st?where('status','==',st):where('kind','==','page'),limit(500));
  const key=a=>tab==='nacrtovano'?ms(a.publishedAt):tab==='strani'?(a.order||99):-ms(a.updatedAt);
  return {rows:rows.filter(a=>(tab==='kos'||(a.kind==='page')===(tab==='strani'))&&(tab!=='strani'||a.status!=='trash')&&(!cat||a.category===cat)).sort((a,b)=>key(a)-key(b)),next:null};
}
/** Prost naslov povezave (doda -2, -3 …). id = članek, ki ga urejamo. */
export async function uniqueSlug(base,id){
  base=slugify(base)||'clanek';
  for(let i=1;;i++){
    const s=i>1?`${base.slice(0,76)}-${i}`:base;
    const [a,b]=await Promise.all([many(A(),where('slug','==',s),limit(3)),many(A(),where('oldSlugs','array-contains',s),limit(3))]);
    if([...a,...b].every(x=>x.id===id))return s;
  }
}
// Vsebina, ki se ob shranjevanju prepiše v različico (zgodovina članka).
const CONTENT=['title','dek','body','category','tags','author','label','cover','audio','audioMeta','correction','seoTitle','short','review','compare'];
const flat=v=>v==null||v===''?'':typeof v==='object'&&!Array.isArray(v)?JSON.stringify(Object.keys(v).sort().map(k=>[k,flat(v[k])])):JSON.stringify(v);
const content=a=>Object.fromEntries(CONTENT.filter(k=>a[k]!==undefined).map(k=>[k,a[k]]));
const KEEP=10;
/** Shrani članek in vrne sveži zapis. base: čas zadnje spremembe ob odprtju; če se ne ujema, vrže napako »conflict«. */
export async function saveArticle(id,data,base){
  const ref=id?doc(db,'articles',id):doc(A());
  await runTransaction(db,async t=>{
    const now=serverTimestamp();
    if(!id){t.set(ref,{...data,createdAt:now,updatedAt:now});return}
    const s=await t.get(ref);
    if(!s.exists())throw Object.assign(new Error('gone'),{code:'gone'});
    const old=s.data();
    if(base!=null&&ms(old.updatedAt)!==base)throw Object.assign(new Error('conflict'),{code:'conflict',at:toDate(old.updatedAt)});
    t.update(ref,{...data,updatedAt:now});
    if(CONTENT.some(k=>k in data&&flat(old[k])!==flat(data[k])))t.set(doc(A()),{...content(old),status:'version',versionOf:id,savedAt:now});
  });
  if(id)versions(id).then(l=>Promise.all(l.slice(KEEP).map(v=>deleteDoc(doc(db,'articles',v.id))))).catch(e=>console.warn('različice:',e));
  return getArticle(ref.id);
}
/** Prejšnje različice članka, najnovejša prva. */
export const versions=id=>many(A(),where('versionOf','==',id)).then(l=>l.sort((a,b)=>ms(b.savedAt)-ms(a.savedAt)));
/** Zamenja stanje ali posamezna polja; velja kot sprememba članka. */
export async function patch(a,data){
  await updateDoc(doc(db,'articles',a.id),{...data,updatedAt:serverTimestamp()});
  if(a.status==='published'||a.status==='scheduled'||data.status)await changed();
}
export const publish=a=>patch(a,{status:'published',previewKey:deleteField(),...(ms(a.publishedAt)&&ms(a.publishedAt)<=Date.now()?{}:{publishedAt:serverTimestamp()})});
export const withdraw=a=>patch(a,{status:'draft',previewKey:deleteField()}); // stara povezava za predogled ne velja več
export const trash=a=>patch(a,{status:'trash',trashedAt:serverTimestamp()});
export async function duplicate(a){
  const s=await saveArticle(null,{...content(a),title:(a.title||'').slice(0,130)+' (kopija)',slug:await uniqueSlug((a.slug||a.title)+'-kopija'),status:'draft',publishedAt:null,...(a.kind?{kind:a.kind}:{})});
  return s.id;
}
/** Trajen izbris: članek, njegove različice in komentarji. */
export async function erase(a){
  const [v,c]=await Promise.all([versions(a.id),many(collection(db,'comments'),where('articleId','==',a.id))]);
  await inBatches([...v.map(x=>['articles',x.id]),...c.map(x=>['comments',x.id]),['articles',a.id]],(b,[col,id])=>b.delete(doc(db,col,id)));
}
/** Veliko zapisov po skupinah (Firestore v eni sprejme največ 500 zapisov in 10 MB). fn(batch,zapis) */
export async function inBatches(list,fn,step=()=>{},size=300){
  for(let i=0;i<list.length;i+=size){
    const b=writeBatch(db);list.slice(i,i+size).forEach(x=>fn(b,x));
    await b.commit();step(Math.min(i+size,list.length));
  }
}

/* ------- rubrike in nastavitve ------- */
export async function loadCats(){
  const l=(await many(collection(db,'categories'),orderBy('order'))).map(c=>({...c,slug:c.slug||c.id,showInHeader:c.showInHeader!==false}));
  setCats(l);return l;
}
export const site=()=>one('layout/site').then(s=>s||{});
/** Zapiše cela polja nastavitev (druga pusti pri miru). */
export async function saveSite(data){
  await setDoc(doc(db,'layout','site'),data,{mergeFields:Object.keys(data)});
  await changed();
}

/* ------- blokade ------- */
/** bans/{uid} obstane, tudi če uporabnik izbriše profil; oznaka v users je samo za prikaz. */
export async function setBan(uid,on){
  if(on)await setDoc(doc(db,'bans',uid),{createdAt:serverTimestamp()});else await deleteDoc(doc(db,'bans',uid));
  await updateDoc(doc(db,'users',uid),{banned:!!on}).catch(e=>console.warn('profil:',e.code)); // profil je morda že izbrisan
}
