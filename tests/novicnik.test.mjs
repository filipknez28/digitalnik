// Novičnik: prijava s potrditvijo, odjava, omejitve in pošiljanje, ki nikomur ne pošlje dvakrat.
import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {baza,stanje,zapisi,klic} from './baza.mjs';
process.env.RESEND_API_KEY='re_test';process.env.IP_HASH_SECRET='x';
const osnova=globalThis.fetch;
// prijava lastnika: naslov je v pravilih baze, zato ga preizkus prebere tam
import fs from 'node:fs';
const LASTNIK=/token\.email == '([^']+)'/.exec(fs.readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'))[1];
let kdo=LASTNIK;
globalThis.fetch=async(u,o)=>String(u).includes('accounts:lookup')?new Response(JSON.stringify({users:[{localId:'u',email:kdo,emailVerified:true}]})):osnova(u,o);

const {default:novicnik}=await import('../api/novicnik.mjs');
const {default:pisma}=await import('../api/pisma.mjs');
const {idOf}=await import('../api/_posta.mjs');
const J={'content-type':'application/json'};
const objavi=(url,body,ip='192.0.2.1',headers=J)=>klic(novicnik,url,{method:'POST',headers:{...headers,'x-real-ip':ip},body});
const prijava=async(email,ip,x={})=>JSON.parse((await objavi('/novicnik',{email,soglasje:'da',...x},ip)).telo).state;
const plosca=async(delo,x={})=>JSON.parse((await klic(pisma,'/',{method:'POST',body:{idToken:'t'.repeat(200),delo,...x}})).telo);
const pot=html=>/href="https:\/\/www\.digitalnik\.top(\/novicnik\?[^"]+)"/.exec(html)[1].replace(/&amp;/g,'&');
const zdaj=new Date(Date.now()-6e4);

before(()=>{
  for(const i of [1,2])zapisi('articles/c'+i,{title:`Naslov <${i}>`,slug:'c'+i,dek:'Povzetek',status:'published',publishedAt:zdaj,updatedAt:zdaj,cover:{url:'https://res.cloudinary.com/x/image/upload/v1/a.jpg',w:3,h:2}});
  zapisi('layout/site',{newsletter:'digitalnik'}); // zapis iz časa Buttondowna pomeni vklopljeno
});

test('prijava velja šele po potrditvi, povezava sama ne spremeni ničesar',async()=>{
  assert.equal(await prijava(' Ana@Primer.si '),'poslano');
  const d=()=>baza.get('narocniki/'+idOf('ana@primer.si'));
  assert.equal(d().status,'caka');assert.equal(stanje.posta.length,1);assert.deepEqual(stanje.posta[0].to,['ana@primer.si']);
  assert.equal(await prijava('ana@primer.si'),'poslano');assert.equal(stanje.posta.length,1); // ponovljena prijava ne pošlje še enega
  assert.match(stanje.posta[0].html,/posta-pismo\.gif/);
  const url=pot(stanje.posta[0].html);
  assert.match((await klic(novicnik,url)).telo,/<form[^>]+method="post"/);assert.equal(d().status,'caka');
  assert.equal((await objavi(url.replace(/z=./,'z=g'),{})).status,400);
  assert.equal((await objavi(url.replace('potrdi','odjava'),{})).status,400);assert.ok(d()); // podpis velja samo za svoje dejanje
  assert.match((await objavi(url,{},'1.1.1.1',{'content-type':'application/x-www-form-urlencoded'})).telo,/Naročilo je potrjeno/);
  assert.equal(d().status,'potrjen');assert.equal(d().ip,undefined);
  assert.equal(await prijava('ana@primer.si'),'poslano');assert.equal(stanje.posta.length,1);assert.equal(d().status,'potrjen');
});
test('zavrne napačne naslove, prijavo brez soglasja, robote in množične prijave',async()=>{
  const n=stanje.posta.length;
  for(const e of ['','a','a@b','a b@c.si','a@c.si,b@c.si','a@c.si\nBcc: x@y.si',{x:1}])assert.equal(await prijava(e),'naslov');
  assert.equal(await prijava('b@primer.si','2.2.2.2',{soglasje:''}),'soglasje');
  assert.equal(await prijava('b@primer.si','2.2.2.2',{splet:'x'}),'poslano');assert.equal(stanje.posta.length,n);
  for(let i=0;i<5;i++)assert.equal(await prijava(`m${i}@primer.si`,'3.3.3.3'),'poslano');
  assert.equal(await prijava('m5@primer.si','3.3.3.3'),'prevec');
  stanje.zavrni='daily_quota_exceeded';assert.equal(await prijava('n@primer.si','4.4.4.4'),'prevec');stanje.zavrni='';
  assert.ok(!baza.has('narocniki/'+idOf('n@primer.si'))); // lahko poskusi znova
});
test('odjava na strani pošlje povezavo samo naročniku in ne izda, kdo je naročen',async()=>{
  const odjava=async email=>JSON.parse((await objavi('/novicnik',{email,vrsta:'odjava'})).telo);
  const n=stanje.posta.length,a=await odjava('nihce@primer.si');assert.equal(stanje.posta.length,n);
  assert.deepEqual(await odjava('ana@primer.si'),a);await odjava('ana@primer.si');assert.equal(stanje.posta.length,n+1);
  assert.ok(baza.has('narocniki/'+idOf('ana@primer.si')));
  const r=await objavi(pot(stanje.posta.at(-1).html),'List-Unsubscribe=One-Click','5.5.5.5',{'content-type':'application/x-www-form-urlencoded'});
  assert.equal(r.status,200);assert.ok(!baza.has('narocniki/'+idOf('ana@primer.si')));
  assert.match((await klic(novicnik,'/novicnik?delo=odjava')).telo,/name="vrsta" value="odjava"/);
});
test('pismo dobi vsak natanko enkrat, tudi če se pošiljanje ustavi',async()=>{
  for(const p of [...baza.keys()])if(p.startsWith('narocniki/'))baza.delete(p);
  for(let i=0;i<60;i++){const email=`r${i}@primer.si`;zapisi('narocniki/'+idOf(email),{email,status:i<55?'potrjen':'caka',at:zdaj,poslanoAt:zdaj,potrjenAt:zdaj})}
  const {id}=await plosca('shrani',{pismo:{subject:'',intro:'Živjo <b>.\n\nhttps://primer.si/a.',articles:['c1','c2','ni-ga']}});
  stanje.posta=[];
  let r=await plosca('poslji',{id});assert.equal(r.sent,25);assert.equal(r.total,55);
  stanje.zavrni='daily_quota_exceeded';r=await plosca('poslji',{id});assert.equal(r.stop,'kvota');assert.equal(r.sent,25);stanje.zavrni='';
  assert.equal((await plosca('shrani',{id,pismo:{subject:'x'}})).error,'sent'); // začetega pisma ni mogoče spremeniti
  await Promise.all([plosca('poslji',{id}),plosca('poslji',{id})]);
  for(let i=0;i<5&&r.state!=='poslano';i++)r=await plosca('poslji',{id});
  assert.equal(r.state,'poslano');assert.equal(r.sent,55);
  await plosca('poslji',{id});
  const kam=stanje.posta.map(m=>m.to[0]);assert.equal(kam.length,55);assert.equal(new Set(kam).size,55);
  const m=stanje.posta[0];
  assert.equal(m.subject,'Naslov <1>');assert.match(m.html,/Naslov &lt;1&gt;/);assert.match(m.html,/Živjo &lt;b&gt;/);assert.match(m.html,/href="https:\/\/primer\.si\/a"/);
  assert.equal(m.reply_to,'digitalnik.slovenia@gmail.com');assert.equal(m.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
  assert.ok(m.html.includes(idOf(m.to[0])));assert.ok(m.text.includes(idOf(m.to[0])));assert.doesNotMatch(m.html+m.text,/id=0&/);
  assert.equal((await objavi(new URL(m.headers['List-Unsubscribe'].slice(1,-1)).href.slice(27),'','6.6.6.6',{})).status,200);
  assert.ok(!baza.has('narocniki/'+idOf(m.to[0])));
});
test('pisma ureja samo lastnik',async()=>{
  kdo='drug@primer.si';zapisi('users/u',{role:'urednik',email:kdo});
  for(const delo of ['pregled','naslovi','poslji','preizkus'])assert.equal((await plosca(delo)).error,'role');
  kdo=LASTNIK;assert.equal((await plosca('pregled')).n,54);
  const s=await plosca('naslovi');assert.equal(s.list.length,54);assert.equal(s.wait.length,5);assert.match(s.wait[0][0],/@primer\.si$/);
});
