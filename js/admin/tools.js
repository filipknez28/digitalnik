// Orodja: stanje strani, varnostna kopija in testni članki
import {el,fmtDateTime,sklon,toDate} from '../util.js';
import {db,doc,collection,getDoc,getDocs,setDoc,query,orderBy,limit,startAfter,serverTimestamp,Timestamp,norm,one,serverInfo,server,changed,inBatches,loadCats} from './api.js';
import {head,btn,link,ask,toast,download,busy,errText} from './ui.js';
import {testBox} from './test.js';

const RULES='https://github.com/filipknez28/digitalnik/blob/main/firestore.rules';
const CONSOLE='https://console.firebase.google.com/project/digitalnik-slovenia/firestore/rules';
/** Samodejna kopija pride po kosih (odgovor strežnika je omejen na 4,5 MB); vrne besedilo JSON. */
async function fetchCopy(k){
  let z='';
  for(let i=0;i<k.parts;i++)z+=(await server('/api/kopija',{delo:'beri',id:k.id,del:i})).data;
  const b=Uint8Array.from(atob(z),c=>c.charCodeAt(0));
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
const box=(title,hint)=>{const b=el('section','a-box');b.append(el('h2','a-h',title),...(hint?[el('p','a-hint',hint)]:[]));return b};

export async function renderTools(page){
  page.append(head('Orodja'));
  page.append(health(),backup(),await testBox());
}

/* ------- stanje strani ------- */
/** Nova pravila lastniku dovolijo branje zbirke »sistem«; po tem prepoznamo, ali so že objavljena. */
const newRules=()=>getDoc(doc(db,'sistem','pravila')).then(()=>true,e=>{if(e.code==='permission-denied')return false;throw e});
function health(){
  const b=box('Stanje strani'),ul=el('ul','a-list'),act=el('div','a-actions');
  const line=(good,text,...more)=>{const li=el('li');li.append(el('span','a-badge '+(good?'published':'flag'),good?'V redu':'Pozor'),el('span','t',text),...more);ul.append(li)};
  async function check(){
    ul.replaceChildren(el('li','a-dim','Preverjam …'));
    const [s,rules]=await Promise.all([serverInfo().catch(()=>({})),newRules().catch(()=>null)]);
    ul.replaceChildren();
    if(s.status===503)line(false,'Strežnik nima dostopa do baze: na Vercelu manjka FIREBASE_SERVICE_ACCOUNT. Stran deluje, komentarji pa ne.');
    else if(!s.ok||!s.own)line(false,'Strežnik trenutno ne bere baze. Bralci vidijo zadnje znano stanje. Preveri čez nekaj minut.');
    else line(true,`Strežnik bere bazo: ${sklon(s.articles,'članek','članka','članki','člankov')}, ${sklon(s.cats,'rubrika','rubriki','rubrike','rubrik')}.`);
    if(s.ok)line(true,s.purge?'Spremembe so bralcem vidne v nekaj sekundah.':'Spremembe so bralcem vidne v dveh minutah (sprotno čiščenje predpomnilnika ni na voljo).');
    if(rules!==null){
      if(rules)line(true,'Pravila baze so najnovejša.');
      else{
        line(false,'V Firebase so še stara pravila baze. Stran deluje, dodajanje urednikov pa ne, komentarje pa lahko kdo objavi tudi mimo blokad.');
        const how=el('li');how.append(el('span','t a-dim','Odpri pravila, kopiraj celotno vsebino, jo v Firebase prilepi namesto stare in klikni Publish.'),link('1. Odpri pravila',RULES,'btn small',true),link('2. Odpri Firebase',CONSOLE,'btn small',true));ul.append(how);
      }
    }
  }
  act.append(btn('Preveri znova','small',check),btn('Osveži stran za bralce','small',async()=>{await changed();toast('Osvežujem.')}));
  b.append(ul,act);check().catch(e=>ul.replaceChildren(el('li','a-dim',errText(e))));return b;
}

/* ------- varnostna kopija ------- */
const pack=v=>v&&v.toDate?{$t:v.toDate().toISOString()}:Array.isArray(v)?v.map(pack):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,pack(x)])):v;
const unpack=v=>v&&typeof v==='object'?'$t' in v?Timestamp.fromDate(new Date(v.$t)):Array.isArray(v)?v.map(unpack):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,unpack(x)])):v;
async function everything(col){
  const out=[];let after=null;
  for(;;){
    const s=await getDocs(query(collection(db,col),orderBy('__name__'),...(after?[startAfter(after)]:[]),limit(200)));
    out.push(...s.docs.map(norm));if(s.docs.length<200)return out;
    after=s.docs[199];
  }
}
function backup(){
  const b=box('Varnostna kopija','Datoteka z vsemi članki, osnutki, rubrikami, slovarčkom in nastavitvami. Strežnik jo naredi sam, največ enkrat na dan, ko odpreš nadzorno ploščo ali kaj objaviš. Te kopije so v isti bazi, zato eno približno enkrat na mesec prenesi še na računalnik ali v oblak. Slike ostanejo na Cloudinaryju, v kopiji so njihove povezave. Računov in komentarjev bralcev v njej ni.');
  const last=el('p','a-dim'),act=el('div','a-actions'),file=el('input'),msg=el('div','msg');file.type='file';file.accept='.json,application/json';file.hidden=true;msg.setAttribute('role','status');
  one('layout/kopija').then(k=>{last.textContent=k&&k.at?'Zadnji prenos na računalnik: '+fmtDateTime(k.at):'Na računalnik kopije še nisi prenesel.'}).catch(()=>{});
  const save=btn('Prenesi kopijo','solid',async()=>{
    msg.textContent='Berem članke …';
    const [a,cats,...set]=await Promise.all([everything('articles'),everything('categories'),one('layout/home'),one('layout/site'),one('layout/slovar')]);
    const own=a.filter(x=>x.status!=='version');
    download(`digitalnik-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify({format:'digitalnik-1',at:new Date().toISOString(),articles:own.map(pack),categories:cats.map(pack),layout:{home:pack(set[0]),site:pack(set[1]),slovar:pack(set[2])}}));
    await setDoc(doc(db,'layout','kopija'),{at:serverTimestamp()});last.textContent='Zadnji prenos na računalnik: '+fmtDateTime(new Date());
    msg.textContent=`V kopiji ${sklon(own.length,'je članek','sta članka','so članki','je člankov').replace(/^(\d+) (je|sta|so) /,'$2 $1 ')}.`;
  });
  file.addEventListener('change',()=>{const f=file.files[0];file.value='';if(f)busy(back,async()=>restore(await f.text()))});
  const back=btn('Obnovi iz kopije','',null);back.addEventListener('click',()=>file.click());
  async function restore(text){
    let d;
    try{d=JSON.parse(text)}catch(e){}
    const ok=x=>x&&typeof x==='object'&&typeof x.id==='string'&&/^[\w-]{1,120}$/.test(x.id);
    if(!d||d.format!=='digitalnik-1'||!Array.isArray(d.articles)||!d.articles.every(ok)||!Array.isArray(d.categories)||!d.categories.every(ok))throw new Error('To ni varnostna kopija Digitalnika.');
    const have=new Set((await everything('articles')).map(x=>x.id)),miss=d.articles.filter(x=>!have.has(x.id));
    const v=await ask({title:'Obnovi iz kopije',ok:'Obnovi',text:`Kopija z dne ${fmtDateTime(toDate(d.at))}: ${sklon(d.articles.length,'članek','članka','članki','člankov')}. Na strani jih manjka ${miss.length}.`,
      fields:{how:{label:'Kaj naj obnovim',type:'select',options:[['miss','Samo članke in rubrike, ki manjkajo'],['all','Vse iz kopije (prepiše sedanje članke, rubrike in nastavitve)']]}}});
    if(!v)return;
    if(v.how==='all'&&!confirm('Vsi članki, ki so v kopiji, bodo takšni, kot so bili takrat. Novejše spremembe teh člankov bodo izgubljene. Nadaljujem?'))return;
    const all=v.how==='all',list=all?d.articles:miss,cats=new Set((await everything('categories')).map(x=>x.id));
    await inBatches(d.categories.filter(c=>all||!cats.has(c.id)),(w,{id,...c})=>w.set(doc(db,'categories',id),unpack(c)));
    await inBatches(list,(w,{id,...a})=>w.set(doc(db,'articles',id),{...unpack(a),updatedAt:serverTimestamp()}),n=>{msg.textContent=`Obnovljeno: ${n} od ${list.length}`},40);
    for(const k of ['home','site','slovar'])if(d.layout&&d.layout[k]&&(all||k==='slovar'&&!await one('layout/slovar')))await setDoc(doc(db,'layout',k),unpack(d.layout[k]));
    await loadCats();await changed();msg.textContent=`Obnovljeno: ${sklon(list.length,'članek','članka','članki','člankov')}.`;toast('Kopija je obnovljena.');
  }
  act.append(save,back);b.append(last,act,msg,file);
  const auto=el('ul','a-list');b.append(el('h3','a-h3','Samodejne kopije'),auto);
  server('/api/kopija',{delo:'seznam'}).then(({list})=>auto.replaceChildren(...(list.length?list.map(k=>{
    const li=el('li'),r=el('span','a-row-actions');li.append(el('span','t',fmtDateTime(toDate(k.at))),el('span','a-dim',sklon(k.count,'članek','članka','članki','člankov')),r);
    r.append(btn('Prenesi','small',async()=>download(`digitalnik-${k.id}.json`,await fetchCopy(k))),btn('Obnovi','small',async()=>restore(await fetchCopy(k))));return li;
  }):[el('li','a-dim','Prva se naredi sama, ko naslednjič odpreš nadzorno ploščo.')]))).catch(e=>auto.replaceChildren(el('li','a-dim',errText(e))));
  return b;
}
