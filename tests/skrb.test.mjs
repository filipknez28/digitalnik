// Varnostne kopije in obvestila urednikom.
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import {baza,zapisi,klic} from './baza.mjs';

const {backup,copies,copyPart,extra}=await import('../api/_kopije.mjs');
const {default:kopija}=await import('../api/kopija.mjs');
const {default:obvestila}=await import('../api/obvestila.mjs');
const {day}=await import('../api/_stats.mjs');
const DAN=864e5;

test('kopija: enkrat na dan, celotna vsebina, čas ostane čas, brez starih različic',async t=>{
  const cas=new Date('2026-12-01T10:00:00Z');
  assert.equal(await backup(),false);assert.equal(baza.size,0); // prazne baze ne kopira
  for(let i=0;i<650;i++)zapisi('articles/a'+String(i).padStart(3,'0'),{title:'N'+i,status:i%2?'draft':'published',body:crypto.randomBytes(1500).toString('hex'),publishedAt:cas,cover:{w:3,k:1.5},tags:['a',null],comments:false});
  zapisi('articles/star',{status:'version',versionOf:'a000'});zapisi('categories/ai',{name:'AI',order:0});zapisi('layout/site',{stats:true,notice:{until:cas}});zapisi('layout/slovar',{terms:[{t:'NPU',x:'čip',o:[]}]});
  assert.equal(await backup(),true);assert.equal(await backup(),false);
  const [k]=await copies();assert.equal(k.id,day(Date.now()));assert.equal(k.count,650);assert.ok(k.parts>1);
  for(const [p,d] of baza)if(p.startsWith('kopije/'))assert.ok(JSON.stringify(d).length<1e6,p);
  let z='';for(let i=0;i<k.parts;i++)z+=await copyPart(k.id,i);
  const d=JSON.parse(zlib.gunzipSync(Buffer.from(z,'base64')));
  assert.equal(d.format,'digitalnik-1');assert.equal(new Set(d.articles.map(a=>a.id)).size,650);
  const {body,...a}=d.articles[1];assert.equal(body.length,3000);
  assert.deepEqual(a,{id:'a001',title:'N1',status:'draft',publishedAt:{$t:cas.toISOString()},cover:{w:3,k:1.5},tags:['a',null],comments:false});
  assert.deepEqual(d.categories,[{id:'ai',name:'AI',order:0}]);assert.deepEqual(d.layout,{home:null,site:{stats:true,notice:{until:{$t:cas.toISOString()}}},slovar:{terms:[{t:'NPU',x:'čip',o:[]}]}});
  t.mock.timers.enable({apis:['Date'],now:Date.now()+DAN});assert.equal(await backup(),true);assert.equal((await copies()).length,2);
});
test('kopije: ostane zadnjih 14 in po ena za 12 mesecev',()=>{
  const l=Array.from({length:800},(_,i)=>({id:new Date(Date.UTC(2031,5,20)-i*DAN).toISOString().slice(0,10),parts:1})),x=new Set(extra(l)),o=l.filter(c=>!x.has(c)).map(c=>c.id);
  assert.deepEqual(o.slice(0,14),l.slice(0,14).map(c=>c.id));
  assert.deepEqual(o.slice(14),['2031-05-31','2031-04-30','2031-03-31','2031-02-28','2031-01-31','2030-12-31','2030-11-30','2030-10-31','2030-09-30','2030-08-31','2030-07-31']);
});
test('kopije in naprave samo s prijavo',async()=>{
  for(const [f,b] of [[kopija,{delo:'seznam'}],[kopija,{delo:'beri',id:day(Date.now()),del:0}],[obvestila,{idToken:'x',delo:'kljuc'}]])assert.equal((await klic(f,'/',{method:'POST',body:b})).status,401);
  assert.equal((await klic(kopija,'/')).status,405);assert.equal((await klic(obvestila,'/')).status,405);
});
test('obvestilo: enkrat na prijavo, s pravilnim podpisom, mrtve naprave se odstranijo',async()=>{
  const prava=globalThis.fetch,poslano=[];
  globalThis.fetch=async(u,o)=>{if(String(u).startsWith('http://baza'))return prava(u,o);poslano.push([u,o]);return new Response(null,{status:u.endsWith('mrtva')?410:201})};
  try{
    const prijavi=id=>klic(obvestila,'/',{method:'POST',body:{id}});
    zapisi('naprave/n1',{url:'https://fcm.googleapis.com/fcm/send/ziva'});zapisi('naprave/n2',{url:'https://web.push.apple.com/mrtva'});
    zapisi('comments/k',{status:'visible',reports:0,reportedBy:[],text:'x'});
    await prijavi('k');await prijavi('ni-ga');assert.equal(poslano.length,0); // nihče ni prijavil
    assert.equal((await prijavi('../x')).status,400);
    zapisi('comments/k',{status:'visible',reports:1,reportedBy:['b'],text:'x'});
    await prijavi('k');await prijavi('k');assert.equal(poslano.length,2);
    assert.equal(baza.has('naprave/n2'),false);assert.equal(baza.has('naprave/n1'),true);assert.equal(baza.get('comments/k').text,'x');
    const [,t,k]=/^vapid t=(\S+), k=(\S+)$/.exec(poslano[0][1].headers.authorization),[h,c,s]=t.split('.'),pub=Buffer.from(k,'base64url');
    const key=crypto.createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:pub.subarray(1,33).toString('base64url'),y:pub.subarray(33).toString('base64url')}});
    assert.ok(crypto.verify('sha256',Buffer.from(h+'.'+c),{key,dsaEncoding:'ieee-p1363'},Buffer.from(s,'base64url')));
    assert.equal(JSON.parse(Buffer.from(c,'base64url')).aud,'https://fcm.googleapis.com');assert.equal(poslano[0][1].body,undefined);
    zapisi('comments/k',{...baza.get('comments/k'),reports:2,reportedBy:['b','c']});await prijavi('k');assert.equal(poslano.length,3);
  }finally{globalThis.fetch=prava}
});
