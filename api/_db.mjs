// Dostop do Firestore za strežniške funkcije (REST, brez dodatnih paketov).
// S servisnim računom (FIREBASE_SERVICE_ACCOUNT, glej README) bere in piše vse; brez njega bere samo javne podatke
// po pravilih baze, zato strani delujejo tudi takrat. Datoteke z začetnim »_« Vercel ne objavi kot končne točke.
import crypto from 'node:crypto';

const PROJECT='digitalnik-slovenia';
const WEB_KEY='AIzaSyD86GZCX1rihwubVVrDCBXJyWyxezsJpkw'; // javni spletni ključ (isti kot v js/firebase.js)
const DB=`projects/${PROJECT}/databases/(default)/documents`;
// samo za preizkuse (Firebase emulator); v produkciji ti spremenljivki nista nastavljeni
const EMU=process.env.FIRESTORE_EMULATOR_HOST||'',AUTH_EMU=process.env.FIREBASE_AUTH_EMULATOR_HOST||'';
const BASE=`${EMU?'http://'+EMU:'https://firestore.googleapis.com'}/v1/${DB}`;

let sa=null;
function account(){
  if(sa!==null)return sa||null;
  let raw=process.env.FIREBASE_SERVICE_ACCOUNT||'';
  try{
    if(raw&&raw.trim()[0]!=='{')raw=Buffer.from(raw,'base64').toString('utf8');
    const j=JSON.parse(raw);
    sa=j.client_email&&j.private_key?j:false;
  }catch(e){sa=false}
  return sa||null;
}
/** Ali je servisni račun na voljo (pisanje, zasebni podatki). */
export const configured=()=>!!account()||(!!EMU&&!process.env.BREZ_RACUNA);

const b64u=b=>Buffer.from(b).toString('base64').replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
let tok={v:null,exp:0};
async function accessToken(){
  if(EMU&&!account())return 'owner';
  if(tok.v&&Date.now()<tok.exp-60000)return tok.v;
  const a=account();
  const now=Math.floor(Date.now()/1000);
  const head=b64u(JSON.stringify({alg:'RS256',typ:'JWT'}));
  const claim=b64u(JSON.stringify({iss:a.client_email,scope:'https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  const sig=b64u(crypto.createSign('RSA-SHA256').update(head+'.'+claim).sign(a.private_key));
  const r=await timed('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
    body:'grant_type='+encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')+'&assertion='+head+'.'+claim+'.'+sig},5000);
  if(!r.ok)throw Object.assign(new Error('oauth '+r.status),{auth:true});
  const j=await r.json();
  tok={v:j.access_token,exp:Date.now()+(j.expires_in||3600)*1000};
  return tok.v;
}
/** fetch s časovno omejitvijo, ki velja za cel odgovor (tudi če se strežnik ustavi sredi pošiljanja). */
export async function timed(url,opt={},ms=8000){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(url,{...opt,signal:c.signal}),s=await r.text();return {ok:r.ok,status:r.status,json:async()=>JSON.parse(s)}}
  finally{clearTimeout(t)}
}
/** Klic Firestore. pub:true bere kot obiskovalec (velja po pravilih baze). */
async function call(path,body,pub){
  const headers={'content-type':'application/json'};
  if(!pub)headers.authorization='Bearer '+await accessToken();
  return timed(BASE+path+(pub?(path.includes('?')?'&':'?')+'key='+WEB_KEY:''),{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})});
}

/* --- pretvorba vrednosti Firestore REST <-> JS --- */
function dec(v){
  if(!v)return null;
  if('stringValue' in v)return v.stringValue;
  if('timestampValue' in v)return v.timestampValue;
  if('integerValue' in v)return Number(v.integerValue);
  if('doubleValue' in v)return v.doubleValue;
  if('booleanValue' in v)return v.booleanValue;
  if('arrayValue' in v)return (v.arrayValue.values||[]).map(dec);
  if('mapValue' in v)return decFields(v.mapValue.fields||{});
  return null;
}
const decFields=f=>{const o={};for(const k in f)o[k]=dec(f[k]);return o};
const fromDoc=d=>({...decFields(d.fields||{}),id:d.name.split('/').pop()});
/** Čas zadnje spremembe dokumenta v bazi, za pogojni zapis (commit z if:). */
const VERSION=Symbol('updateTime');
export const versionOf=d=>d[VERSION];
function enc(v){
  if(v===null||v===undefined)return {nullValue:null};
  if(typeof v==='string')return {stringValue:v};
  if(typeof v==='boolean')return {booleanValue:v};
  if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
  if(v instanceof Date)return {timestampValue:v.toISOString()};
  if(Array.isArray(v))return {arrayValue:v.length?{values:v.map(enc)}:{}};
  const f={};for(const k in v)f[k]=enc(v[k]);return {mapValue:{fields:f}};
}
const encFields=o=>{const f={};for(const k in o)f[k]=enc(o[k]);return f};

/** Prebere dokument; vrne null, če ga ni (ali če ga obiskovalec ne sme videti). */
export async function getDoc(path,{pub=false}={}){
  const r=await call('/'+path.split('/').map(encodeURIComponent).join('/'),null,pub);
  if(r.status===404||(pub&&r.status===403))return null;
  if(!r.ok)throw new Error('firestore get '+r.status);
  const d=await r.json();
  return Object.defineProperty(fromDoc(d),VERSION,{value:d.updateTime});
}
/** Poizvedba (structuredQuery); vrne dokumente (id + polja), z raw:true pa zapise, kot jih pošlje baza (ohranijo vrsto podatkov). */
export async function query(sq,{pub=false,raw=false}={}){
  const r=await call(':runQuery',{structuredQuery:sq},pub);
  if(!r.ok)throw new Error('firestore query '+r.status);
  return (await r.json()).filter(x=>x.document).map(x=>raw?x.document:fromDoc(x.document));
}
/** Število dokumentov v poizvedbi (en obračunan bralni zahtevek na tisoč zapisov). */
export async function count(sq){
  const r=await call(':runAggregationQuery',{structuredAggregationQuery:{structuredQuery:sq,aggregations:[{alias:'n',count:{}}]}});
  if(!r.ok)throw new Error('firestore count '+r.status);
  const j=await r.json();return Number(j[0].result.aggregateFields.n.integerValue);
}
const transforms=w=>[...(w.serverTime||[]).map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'})),...(w.add?Object.entries(w.add[1]).map(([k,n])=>({fieldPath:`${w.add[0]}.\`${k}\``,increment:enc(n)})):[])];
/** Atomarno zapiše več dokumentov. writes: [{path,data,serverTime:[polja],add:[polje,{ključ:število}],create:true,merge:true,if:čas}] */
export async function commit(writes){
  const r=await call(':commit',{writes:writes.map(w=>({
    update:{name:`${DB}/${w.path}`,fields:encFields(w.data)},
    ...(w.merge?{updateMask:{fieldPaths:Object.keys(w.data)}}:{}),
    ...(w.serverTime||w.add?{updateTransforms:transforms(w)}:{}),
    ...(w.create?{currentDocument:{exists:false}}:w.if?{currentDocument:{updateTime:w.if}}:{})
  }))});
  if(!r.ok)throw new Error('firestore commit '+r.status);
}
export async function remove(paths){
  if(!paths.length)return;
  const r=await call(':commit',{writes:paths.map(p=>({delete:`${DB}/${p}`}))});
  if(!r.ok)throw new Error('firestore delete '+r.status);
}

/* --- kratice za poizvedbe --- */
const OPS={'==':'EQUAL','>':'GREATER_THAN','<':'LESS_THAN','>=':'GREATER_THAN_OR_EQUAL','<=':'LESS_THAN_OR_EQUAL',in:'IN'};
const f=(field,op,v)=>({fieldFilter:{field:{fieldPath:field},op:OPS[op],value:enc(v)}});
/** q('articles',[['status','==','published']],{order:'-publishedAt',limit:10,select:[…]}) */
export function q(from,where=[],{order,limit,select,after}={}){
  const w=where.map(x=>f(...x));
  return {from:[{collectionId:from}],
    ...(w.length?{where:w.length===1?w[0]:{compositeFilter:{op:'AND',filters:w}}}:{}),
    ...(order?{orderBy:[{field:{fieldPath:order.replace(/^-/,'')},direction:order[0]==='-'?'DESCENDING':'ASCENDING'}]}:{}),
    ...(after?{startAt:{values:[order==='__name__'?{referenceValue:`${DB}/${from}/${after}`}:enc(after)],before:false}}:{}),
    ...(limit?{limit}:{}),...(select?{select:{fields:select.map(x=>({fieldPath:x}))}}:{})};
}

/* --- prijavljeni uporabnik --- */
// Lastnik strani: SHA-256 njegovega e-naslova (naslova samega ni v javni kodi strani). Enako v js/auth.js; pravila baze ga preverjajo sama.
export const CHIEF='6309a967fa53c9196d2feb5d8f3886b72675a156d08c227549c18402b8e19b23';
export const sha256=s=>crypto.createHash('sha256').update(s).digest('hex');
/** Preveri Firebase ID žeton (podpis, rok); vrne {uid,email,emailVerified} ali null. */
export async function verifyIdToken(idToken){
  if(typeof idToken!=='string'||idToken.length<100||idToken.length>4000)return null;
  const host=AUTH_EMU?`http://${AUTH_EMU}/identitytoolkit.googleapis.com`:'https://identitytoolkit.googleapis.com';
  const r=await timed(`${host}/v1/accounts:lookup?key=${WEB_KEY}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken})});
  if(r.status>=500)throw new Error('identitytoolkit '+r.status);
  if(!r.ok)return null;
  const u=((await r.json()).users||[])[0];
  if(!u||u.disabled)return null;
  return {uid:u.localId,email:u.email||'',emailVerified:!!u.emailVerified};
}
/** Vloga: 'admin' (lastnik strani), 'urednik' (users/{uid}.role, naslov v profilu mora biti pravi) ali ''. Enako v pravilih baze. */
export function roleOf(user,profile){
  if(!user||!user.emailVerified)return '';
  if(sha256(user.email.toLowerCase())===CHIEF)return 'admin';
  return profile&&profile.role==='urednik'&&profile.email===user.email?'urednik':'';
}

/* --- zgoščen IP: IP sam se nikoli ne shrani, samo HMAC (ključ ostane na strežniku) --- */
function ipKey(ip){
  ip=String(ip||'').split(',')[0].trim().replace(/^::ffff:/i,'');
  if(!ip.includes(':'))return ip;
  // IPv6: štejemo omrežje /64 (prvi štirje bloki), ker ima uporabnik običajno cel /64
  const [h,t]=ip.split('::');
  const a=h?h.split(':'):[],b=t?t.split(':'):[];
  const mid=ip.includes('::')?Array(Math.max(0,8-a.length-b.length)).fill('0'):[];
  return [...a,...mid,...b].slice(0,4).map(x=>x.toLowerCase().replace(/^0+(?=.)/,'')).join(':')+'::/64';
}
export function hashIp(ip){
  const key=process.env.IP_HASH_SECRET||sha256('ip:'+(account()||{}).private_key);
  return crypto.createHmac('sha256',key).update(ipKey(ip)).digest('hex').slice(0,32);
}
export const clientIp=req=>req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||req.headers['x-forwarded-for']||(req.socket&&req.socket.remoteAddress)||'';

/** Vercelov klic za čiščenje predpomnilnika strani; null, če ga okolje ne ponuja (takrat se strani osvežijo same). */
export const purger=()=>{const g=globalThis[Symbol.for('@vercel/request-context')],c=g&&g.get&&g.get();return c&&c.purge||null};

/* --- odgovori JSON --- */
export function json(res,status,obj,cache='no-store'){
  res.statusCode=status;
  res.setHeader('content-type','application/json; charset=utf-8');
  res.setHeader('cache-control',cache);
  res.end(JSON.stringify(obj));
}
export async function readBody(req,max=20000){
  if(req.body&&typeof req.body==='object')return req.body;
  let s=typeof req.body==='string'?req.body:'';
  if(!s)for await(const c of req){s+=c;if(s.length>max)return null}
  try{return JSON.parse(s)}catch(e){return null}
}
