// Funkcije za bralce: na kratko, slovarček, ocena, primerjava, shranjeni članki in vprašanja.
import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {baza,zapisi,klic} from './baza.mjs';
import {mark,termsOf} from '../js/glossary.mjs';
import * as B from '../js/boxes.mjs';

const {default:page}=await import('../api/page.mjs');
const {default:bralci}=await import('../api/bralci.mjs');
const {load}=await import('../api/_index.mjs');
const odpri=u=>klic(page,'/api/page?t='+u);
const poslji=(body,ip='192.0.2.1',headers={})=>klic(bralci,'/api/bralci',{method:'POST',body,headers:{'content-type':'application/json','x-real-ip':ip,...headers}});
const T=(...l)=>termsOf({terms:l.map(([t,x='razlaga',o=[]])=>({t,x,o}))});
const izrazi=h=>[...h.matchAll(/<a class="izraz"[^>]*data-izraz="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map(m=>m[1]+':'+m[2]);

// prijava: klic Googlu nadomestimo z uporabnikom, zapisanim v žetonu
const prej=globalThis.fetch;
globalThis.fetch=async(url,opt)=>/accounts:lookup/.test(String(url))?new Response(JSON.stringify({users:[JSON.parse(opt.body)].map(b=>({localId:b.idToken.trim(),email:b.idToken.trim()+'@x.si',emailVerified:true}))})):prej(url,opt);
const zeton=u=>u.padEnd(120);

before(async()=>{
  zapisi('articles/test1',{title:'Test telefona',slug:'test1',dek:'d',body:'<p>Zaslon OLED in nov procesor. OLED je boljši.</p>',category:'',tags:['Vprašaj Digitalnik'],author:'Ana',status:'published',label:'Recenzija',publishedAt:new Date(Date.now()-36e5),updatedAt:new Date(Date.now()-36e5),
    short:['Prvi <b>.','Drugi.','',7],review:{name:'Telefon X',score:8.5,price:'499 €',verdict:'Dober.',pros:['zaslon'],cons:['cena']},compare:{a:{name:'X',img:{url:'javascript:1'}},b:{name:'Y',img:null},rows:[{k:'Zaslon',a:'6,1"',b:'6,7"',win:'b'},{k:'',a:'x'}],verdict:'Y je večji.'}});
  zapisi('articles/oglas',{title:'Oglas',slug:'oglas',body:'<p>a</p>',status:'published',label:'Oglasna vsebina',tags:[],publishedAt:new Date(Date.now()-36e5),updatedAt:new Date(Date.now()-36e5),review:{name:'Z',score:10}});
  zapisi('layout/slovar',{terms:[{t:'OLED',x:'Vsaka pika sveti sama & "lepo".',o:[]},{t:'procesor',x:'Čip.',o:['CPU']},{t:'procesor',x:'dvojnik'},{t:'brez razlage'}]});
  await load({force:true});
});

test('slovarček: prva omemba, skloni, kratice in deli, ki se jih ne dotakne',()=>{
  const l=T(['NPU'],['matična plošča'],['oblak'],['USB-C'],['šifriranje','x',['enkripcija']]);
  assert.deepEqual(izrazi(mark('<p>Brez NPU-ja ne gre, NPU je hiter. Na matični plošči je USB-C.</p><p>S šifriranjem.</p>',l)),['NPU:NPU-ja','matična plošča:matični plošči','USB-C:USB-C','šifriranje:šifriranjem']);
  assert.deepEqual(izrazi(mark('<h2>NPU</h2><p><a href="/x">NPU</a> <code>NPU</code></p><figure><img src="/a.jpg" alt="NPU"><figcaption>NPU</figcaption></figure>',l)),[]);
  assert.deepEqual(izrazi(mark('<p>npu, NPUX, GNPU in Oblaki.</p>',l)),['oblak:Oblaki']);
  assert.deepEqual(izrazi(mark('<p>a &amp; b in jezikovni model ali model</p>',T(['amp'],['model'],['jezikovni model']))),['jezikovni model:jezikovni model','model:model']);
  assert.equal(mark('<p>x</p>',[]),'<p>x</p>');assert.equal(mark('<p>C++ in (a|b)</p>',T(['C++'],['(a'])).replace(/<[^>]*>/g,''),'C++ in (a|b)');
  const h=mark('<p>NPU</p>',T(['NPU','"><script>']));assert.doesNotMatch(h,/<script>/);
});
test('ocena in primerjava: pravila prikaza',()=>{
  assert.deepEqual(['8,5','8.3',10,0,'11','x',null].map(B.score),[8.5,8.5,10,0,0,0,0]);
  assert.equal(B.reviewBox({review:{name:'',score:8}}),'');assert.equal(B.reviewBox({review:{name:'X'}}),'');assert.equal(B.reviewBox({}),'');
  assert.equal(B.compareBox({compare:{a:{name:'X'},b:{name:''},rows:[{k:'a',a:'b'}]}}),'');assert.equal(B.compareBox({compare:{a:{name:'X'},b:{name:'Y'},rows:[]}}),'');
  assert.equal(B.shortBox({short:[]}),'');assert.equal(B.shortBox({}),'');
});
test('članek z vsemi okvirji in podatki za iskalnike',async()=>{
  const r=await odpri('clanek&slug=test1'),h=r.telo;
  assert.equal(r.status,200);
  assert.ok(h.indexOf('class="na-kratko"')<h.indexOf('class="prose"')&&h.indexOf('class="prose"')<h.indexOf('class="primerjava"')&&h.indexOf('class="primerjava"')<h.indexOf('class="ocena"'));
  assert.match(h,/<li>Prvi &lt;b&gt;\.<\/li><li>Drugi\.<\/li><\/ul>/);assert.match(h,/<b>8,5<\/b>/);assert.match(h,/<td class="boljsi">6,7&quot;/);assert.doesNotMatch(h,/javascript:1/);
  assert.deepEqual(izrazi(h),['OLED:OLED','procesor:procesor']);assert.match(h,/data-razlaga="Vsaka pika sveti sama &amp; &quot;lepo&quot;\."/);
  assert.equal([...h.matchAll(/data-shrani="test1" hidden/g)].length,2);
  const ld=JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(h)[1]),p=ld.find(x=>x['@type']==='Product');
  assert.equal(p.review.reviewRating.ratingValue,8.5);assert.equal(p.review.author.name,'Ana');assert.equal(ld[0].wordCount,8);
  assert.doesNotMatch((await odpri('clanek&slug=oglas')).telo,/"Product"/); // plačana ocena ne gre v iskalnike
});
test('strani /slovarcek, /vprasaj in /shranjeno',async()=>{
  const s=await odpri('slovarcek');assert.equal([...s.telo.matchAll(/<dt>/g)].length,2);assert.match(s.telo,/id="oled"/);assert.match(s.telo,/noindex/); // pod petimi izrazi je še ni v iskalnikih
  const v=await odpri('vprasaj');assert.match(v.telo,/data-vprasanje/);assert.match(v.telo,/Že odgovorjeno/);assert.match(v.telo,/href="\/clanek\/test1"/);
  assert.match((await odpri('vprasaj&stanje=poslano')).telo,/Hvala za vprašanje/);assert.equal((await odpri('vprasaj&stanje=constructor')).status,200);
  const m=await odpri('shranjeno');assert.match(m.telo,/id="shranjeno"/);assert.match(m.telo,/noindex/);
  assert.deepEqual(JSON.parse((await odpri('izbrani&ids=test1,ni-ga')).telo).items.map(a=>a.id),['test1']);
  const d=(await odpri('domov')).telo;assert.match(d,/class="vpr-pas"/);assert.match(d,/href="\/slovarcek"/);
  assert.match((await odpri('sitemap')).telo,/\/vprasaj</);
  zapisi('layout/site',{questions:false});await load({force:true});
  assert.doesNotMatch((await odpri('vprasaj')).telo,/data-vprasanje/);assert.doesNotMatch((await odpri('domov')).telo,/vpr-pas/);
  assert.equal((await poslji({delo:'vprasanje',vprasanje:'Ali se splača nov telefon?'})).status,503);
  baza.delete('layout/site');await load({force:true});
});
test('vprašanja: preverjanje, omejitev, brez skript in pravice',async()=>{
  const v=t=>({delo:'vprasanje',vprasanje:t}),vseh=()=>[...baza.keys()].filter(k=>k.startsWith('vprasanja/')).length;
  assert.equal((await poslji(v('kaj'))).status,400);assert.equal((await poslji({...v('Kako deluje NPU?'),eposta:'ni naslov'})).status,400);
  assert.equal((await poslji({...v('Kako deluje NPU?'),splet:'x'})).status,200);assert.equal(vseh(),0); // robot dobi enak odgovor
  assert.equal((await poslji({...v(' Kako deluje NPU? '),ime:'Bor',eposta:'Bor@X.si'})).status,200);
  const [k]=[...baza].find(([p])=>p.startsWith('vprasanja/')),d=baza.get(k);
  assert.equal(d.text,'Kako deluje NPU?');assert.equal(d.mail,'bor@x.si');assert.doesNotMatch(JSON.stringify(d),/192\.0\.2/);
  const f=await poslji(v('Vprašanje brez skript?'),'192.0.2.1',{'content-type':'application/x-www-form-urlencoded'});assert.equal(f.status,303);assert.equal(f.glave.location,'/vprasaj?stanje=poslano');
  for(let i=0;i<3;i++)await poslji(v('Še eno vprašanje '+i));
  assert.equal((await poslji(v('Šesto vprašanje danes'))).status,429);assert.equal((await poslji(v('Z drugega omrežja'),'198.51.100.7')).status,200);assert.equal(vseh(),6);

  assert.equal((await poslji({delo:'vprasanja',idToken:'x'})).status,401);
  assert.equal((await poslji({delo:'vprasanja',idToken:zeton('bralec')})).status,403);
  zapisi('users/ured',{role:'urednik',email:'ured@x.si'});const u=b=>poslji({...b,idToken:zeton('ured')});
  zapisi('vprasanja/staro',{text:'staro',at:new Date(Date.now()-400*864e5),ip:'a',ipAt:new Date(Date.now()-400*864e5),state:'novo'});
  zapisi('vprasanja/mesec',{text:'mesec',at:new Date(Date.now()-40*864e5),ip:'a',ipAt:new Date(Date.now()-40*864e5),state:'novo'});
  const {list}=JSON.parse((await u({delo:'vprasanja'})).telo);
  assert.equal(list.length,7);assert.ok(list.every(x=>!('ip' in x)));assert.ok(!baza.has('vprasanja/staro'));assert.equal(baza.get('vprasanja/mesec').ip,null);assert.equal(baza.get('vprasanja/mesec').text,'mesec');
  await u({delo:'oznaci',id:'mesec',clanek:'test1'});assert.equal(baza.get('vprasanja/mesec').state,'clanek');assert.equal(JSON.parse((await u({delo:'stevilo'})).telo).n,6);
  await u({delo:'brisi',id:'mesec'});assert.ok(!baza.has('vprasanja/mesec'));assert.equal((await u({delo:'brisi',id:'../users/x'})).status,400);
});
test('shranjeni članki: združevanje, omejitev in izbris, vsak vidi samo svoje',async()=>{
  const a=async(b,u='ana')=>{const r=await poslji({...b,idToken:zeton(u)});return r.status===200?JSON.parse(r.telo).ids:r.status};
  assert.deepEqual(await a({delo:'shranjeno'}),[]);
  assert.deepEqual(await a({delo:'zdruzi',ids:['c1','c2','c1','../x',5]}),['c1','c2']);
  assert.deepEqual(await a({delo:'shrani',ids:['c3']}),['c3','c1','c2']);assert.deepEqual(await a({delo:'zdruzi',ids:['c2','c4']}),['c4','c3','c1','c2']);
  assert.deepEqual(await a({delo:'odstrani',ids:['c1']}),['c4','c3','c2']);assert.deepEqual(await a({delo:'shranjeno'},'bor'),[]);
  await a({delo:'zdruzi',ids:Array.from({length:150},(_,i)=>'n'+i)},'bor');assert.equal((await a({delo:'shranjeno'},'bor')).length,100);assert.equal(await a({delo:'shrani',ids:['nov']},'bor'),409);
  await a({delo:'pozabi'});assert.ok(!baza.has('shranjeno/ana'));assert.ok(baza.has('shranjeno/bor'));
  assert.equal((await poslji({delo:'shranjeno'})).status,401);assert.equal((await klic(bralci,'/api/bralci')).status,405);
});
