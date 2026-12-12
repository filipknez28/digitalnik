// Strežniški dostop do Firestore s servisnim računom (brez dodatnih paketov).
// Potrebuje spremenljivko okolja FIREBASE_SERVICE_ACCOUNT (JSON ključ servisnega računa, glej README).
// Brez nje configured() vrne false in /api/comment sporoči »not_configured«; stran potem deluje kot prej.
// Datoteke z začetnim »_« Vercel ne objavi kot končne točke.
const crypto=require('crypto');

const PROJECT='digitalnik-slovenia';
const WEB_KEY='AIzaSyD86GZCX1rihwubVVrDCBXJyWyxezsJpkw'; // javni spletni ključ (isti kot v js/firebase.js)
const DB=`projects/${PROJECT}/databases/(default)/documents`;
const BASE=`https://firestore.googleapis.com/v1/${DB}`;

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
const configured=()=>!!account();

const b64u=b=>Buffer.from(b).toString('base64').replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
let tok={v:null,exp:0};
async function accessToken(){
  if(tok.v&&Date.now()<tok.exp-60000)return tok.v;
  const a=account();
  const now=Math.floor(Date.now()/1000);
  const head=b64u(JSON.stringify({alg:'RS256',typ:'JWT'}));
  const claim=b64u(JSON.stringify({iss:a.client_email,scope:'https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  const sig=b64u(crypto.createSign('RSA-SHA256').update(head+'.'+claim).sign(a.private_key));
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
    body:'grant_type='+encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')+'&assertion='+head+'.'+claim+'.'+sig});
  if(!r.ok)throw new Error('oauth '+r.status);
  const j=await r.json();
  tok={v:j.access_token,exp:Date.now()+(j.expires_in||3600)*1000};
  return tok.v;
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

async function call(url,opt={}){
  const t=await accessToken();
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),8000);
  try{
    return await fetch(url,{...opt,signal:c.signal,headers:{'content-type':'application/json',authorization:'Bearer '+t,...(opt.headers||{})}});
  }finally{clearTimeout(timer)}
}

/** Prebere dokument; vrne null, če ga ni. */
async function getDoc(path){
  const r=await call(`${BASE}/${path}`);
  if(r.status===404)return null;
  if(!r.ok)throw new Error('firestore get '+r.status);
  const d=await r.json();
  return {...decFields(d.fields||{}),id:d.name.split('/').pop()};
}
/** Atomarno zapiše več dokumentov. writes: [{path,data,serverTime:[polja],create:true}] */
async function commit(writes){
  const body={writes:writes.map(w=>({
    update:{name:`${DB}/${w.path}`,fields:encFields(w.data)},
    ...(w.serverTime&&w.serverTime.length?{updateTransforms:w.serverTime.map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'}))}:{}),
    ...(w.create?{currentDocument:{exists:false}}:{})
  }))};
  const r=await call(`${BASE}:commit`,{method:'POST',body:JSON.stringify(body)});
  if(!r.ok)throw new Error('firestore commit '+r.status);
}
/** Izbriše dokumente. */
async function remove(paths){
  if(!paths.length)return;
  const r=await call(`${BASE}:commit`,{method:'POST',body:JSON.stringify({writes:paths.map(p=>({delete:`${DB}/${p}`}))})});
  if(!r.ok)throw new Error('firestore delete '+r.status);
}
/** Poizvedba: vrne dokumente (id + polja). */
async function query(sq){
  const r=await call(`${BASE}:runQuery`,{method:'POST',body:JSON.stringify({structuredQuery:sq})});
  if(!r.ok)throw new Error('firestore query '+r.status);
  return (await r.json()).filter(x=>x.document).map(x=>({...decFields(x.document.fields||{}),id:x.document.name.split('/').pop()}));
}

/** Preveri Firebase ID žeton (podpis, rok); vrne {uid,email,emailVerified} ali null. */
async function verifyIdToken(idToken){
  if(typeof idToken!=='string'||idToken.length<100||idToken.length>4000)return null;
  const r=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${WEB_KEY}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken})});
  if(!r.ok)return null;
  const u=((await r.json()).users||[])[0];
  if(!u||u.disabled)return null;
  return {uid:u.localId,email:u.email||'',emailVerified:!!u.emailVerified};
}

/* --- zgoščen IP: IP sam se nikoli ne shrani, samo HMAC (ključ ostane na strežniku) --- */
function ipKey(ip){
  ip=String(ip||'').split(',')[0].trim().replace(/^::ffff:/i,'');
  if(!ip.includes(':'))return ip;
  // IPv6: štejemo omrežje /64 (prvi štirje bloki), ker ima uporabnik običajno cel /64
  let [h,t]=ip.split('::');
  const a=h?h.split(':'):[],b=t?t.split(':'):[];
  const mid=ip.includes('::')?Array(Math.max(0,8-a.length-b.length)).fill('0'):[];
  return [...a,...mid,...b].slice(0,4).map(x=>x.toLowerCase().replace(/^0+(?=.)/,'')).join(':')+'::/64';
}
function hashIp(ip){
  const key=process.env.IP_HASH_SECRET||crypto.createHash('sha256').update('ip:'+account().private_key).digest('hex');
  return crypto.createHmac('sha256',key).update(ipKey(ip)).digest('hex').slice(0,32);
}
const clientIp=req=>req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||req.headers['x-forwarded-for']||(req.socket&&req.socket.remoteAddress)||'';

module.exports={configured,getDoc,commit,remove,query,verifyIdToken,hashIp,clientIp};
