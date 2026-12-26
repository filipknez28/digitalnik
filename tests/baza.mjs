// Namišljena baza Firestore za preizkuse: na klice REST odgovarja kot prava, brez interneta in brez ključev.
process.env.FIRESTORE_EMULATOR_HOST='baza.test';
const PRE='projects/digitalnik-slovenia/databases/(default)/documents/';

/** Vsebina baze: pot dokumenta → polja. */
export const baza=new Map();
/** nedosegljiva: baza ne odgovarja; samoJavno: branje s servisnim računom ne uspe; klici: koliko klicev je bilo. */
export const stanje={nedosegljiva:false,samoJavno:false,klici:0,posta:[],kljuci:new Set(),zavrni:'',indexnow:[]};

let ura=0;const cas=new Map(); // čas zadnje spremembe dokumenta
const enc=v=>v==null?{nullValue:null}:v instanceof Date?{timestampValue:v.toISOString()}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:
  typeof v==='number'?(Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}):Array.isArray(v)?{arrayValue:{values:v.map(enc)}}:{mapValue:{fields:polja(v)}};
const polja=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==undefined).map(([k,v])=>[k,enc(v)]));
const dec=v=>'nullValue' in v?null:'timestampValue' in v?new Date(v.timestampValue):'integerValue' in v?+v.integerValue:'arrayValue' in v?(v.arrayValue.values||[]).map(dec):
  'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,dec(x)])):v.stringValue??v.booleanValue??v.doubleValue??v.referenceValue;
const n=v=>v instanceof Date?v.getTime():v; // za primerjavo

/** Zapiše dokument, kot bi ga zapisala nadzorna plošča. */
export function zapisi(pot,podatki){baza.set(pot,podatki);cas.set(pot,new Date(1.7e12+ ++ura).toISOString())}
const dokument=pot=>({name:PRE+pot,fields:polja(baza.get(pot)),updateTime:cas.get(pot)});

function poizvedba(q){
  const zbirka=q.from[0].collectionId,kje=!q.where?[]:q.where.compositeFilter?q.where.compositeFilter.filters:[q.where];
  let l=[...baza.keys()].filter(p=>p.startsWith(zbirka+'/')).map(p=>({p,d:baza.get(p)}));
  for(const {fieldFilter:f} of kje){
    const b=dec(f.value),k=f.field.fieldPath;
    l=l.filter(({d})=>{const a=d[k];if(a===undefined)return false;return f.op==='IN'?b.includes(a):f.op==='EQUAL'?n(a)===n(b):f.op==='GREATER_THAN'?n(a)>n(b):f.op==='LESS_THAN'?n(a)<n(b):f.op==='GREATER_THAN_OR_EQUAL'?n(a)>=n(b):n(a)<=n(b)});
  }
  const o=q.orderBy&&q.orderBy[0],polje=o&&o.field.fieldPath,od=x=>polje==='__name__'?PRE+x.p:n(x.d[polje]);
  if(o){
    if(polje!=='__name__')l=l.filter(x=>x.d[polje]!==undefined); // dokumentov brez polja, po katerem se razvršča, Firestore ne vrne
    l.sort((x,y)=>(od(x)<od(y)?-1:od(x)>od(y)?1:0)*(o.direction==='DESCENDING'?-1:1));
    if(q.startAt){const v=n(dec(q.startAt.values[0]));l=l.filter(x=>od(x)>v)}
  }
  return q.limit?l.slice(0,q.limit):l;
}
function zapis(writes){
  for(const w of writes){ // najprej pogoji, šele nato zapisi: vse ali nič
    const p=(w.delete||w.update.name).slice(PRE.length),c=w.currentDocument;
    if(c&&(c.exists===false&&baza.has(p)||c.updateTime&&c.updateTime!==cas.get(p)))return false;
  }
  for(const w of writes){
    if(w.delete){baza.delete(w.delete.slice(PRE.length));continue}
    const p=w.update.name.slice(PRE.length),d=dec({mapValue:{fields:w.update.fields}});
    const o=w.updateMask?{...baza.get(p),...d}:d;
    for(const t of w.updateTransforms||[]){
      if(!t.increment){o[t.fieldPath]=new Date();continue}
      const [,polje,kljuc]=/^(\w+)\.`([^`]+)`$/.exec(t.fieldPath),m={...o[polje]};
      m[kljuc]=(m[kljuc]||0)+dec(t.increment);o[polje]=m;
    }
    zapisi(p,o);
  }
  return true;
}
const odgovor=(o,status=200)=>new Response(JSON.stringify(o),{status});
globalThis.fetch=async(url,opt={})=>{
  url=String(url);
  if(url.startsWith('https://res.cloudinary.com/'))return odgovor({input:{width:1600,height:900}});
  if(url==='https://api.indexnow.org/indexnow'){stanje.indexnow.push(JSON.parse(opt.body));return odgovor({})}
  if(url==='https://api.resend.com/emails/batch'){
    if(stanje.zavrni)return odgovor({name:stanje.zavrni},429);
    const k=(opt.headers||{})['idempotency-key'];if(k&&stanje.kljuci.has(k))return odgovor({data:[]});
    if(k)stanje.kljuci.add(k);stanje.posta.push(...JSON.parse(opt.body));return odgovor({data:[]});
  }
  if(!url.startsWith('http://baza.test/'))throw new Error('Preizkus ne sme v internet: '+url);
  stanje.klici++;
  if(stanje.nedosegljiva)throw new TypeError('fetch failed');
  const javno=/[?&]key=/.test(url);
  if(stanje.samoJavno&&!javno)return odgovor({error:{status:'RESOURCE_EXHAUSTED'}},429);
  const pot=decodeURIComponent(url.split('/documents')[1].split('?')[0]),b=opt.body&&JSON.parse(opt.body);
  if(pot===':runQuery'){const l=poizvedba(b.structuredQuery);return odgovor(l.length?l.map(x=>({document:dokument(x.p)})):[{readTime:new Date().toISOString()}])}
  if(pot===':runAggregationQuery')return odgovor([{result:{aggregateFields:{n:{integerValue:String(poizvedba(b.structuredAggregationQuery.structuredQuery).length)}}}}]);
  if(pot===':commit')return zapis(b.writes)?odgovor({}):odgovor({error:{status:'FAILED_PRECONDITION'}},409);
  return baza.has(pot.slice(1))?odgovor(dokument(pot.slice(1))):odgovor({},404);
};

/** Pokliče strežniško funkcijo in vrne {status,glave,telo}. */
export async function klic(funkcija,url,{method='GET',headers={},body}={}){
  const r={status:200,glave:{},telo:''},res={
    set statusCode(v){r.status=v},get statusCode(){return r.status},
    setHeader(k,v){r.glave[k.toLowerCase()]=v},end(t=''){r.telo=String(t)}
  };
  await funkcija({method,url,headers,body,socket:{remoteAddress:'192.0.2.1'}},res);
  return r;
}
