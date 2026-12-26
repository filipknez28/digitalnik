// Strani, kot jih dobi bralec: naslovnica, članki, rubrike, arhiv, iskanje, viri XML in obnašanje ob izpadu baze.
import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {baza,stanje,zapisi,klic} from './baza.mjs';

const {default:page}=await import('../api/page.mjs');
const {default:comment}=await import('../api/comment.mjs');
const {default:refresh}=await import('../api/refresh.mjs');
const {load}=await import('../api/_index.mjs');

const URA=36e5,zdaj=Date.now(),pred=h=>new Date(zdaj-h*URA);
const odpri=(t,slug='',vec='')=>klic(page,`/api/page?t=${t}${slug?'&slug='+encodeURIComponent(slug):''}${vec}`);
const osvezi=()=>load({force:true});
const clanek=(id,d={})=>zapisi('articles/'+id,{title:'Naslov '+id,slug:id,dek:'Povzetek '+id,body:`<p>Besedilo ${id}</p>`,category:'ai',tags:['roboti'],author:'Uredništvo',status:'published',
  cover:{url:`https://res.cloudinary.com/x/image/upload/v1/${id}.jpg`,caption:'',credit:''},publishedAt:pred(1),updatedAt:pred(1),...d});

/** XML mora biti pravilno zaprt in brez nedovoljenih znakov, sicer ga bralniki in Google v celoti zavrnejo. */
function xml(s){
  assert.doesNotMatch(s,/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u);
  assert.doesNotMatch(s,/&(?!(amp|lt|gt|quot|#39);)/);
  const odprte=[];
  for(const [,z,ime,,konec] of s.replace(/^<\?xml[^>]*\?>/,'').matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>/g))
    if(z)assert.equal(odprte.pop(),ime);else if(!konec)odprte.push(ime);
  assert.deepEqual(odprte,[]);
  return s;
}

before(async()=>{
  zapisi('categories/ai',{name:'AI',slug:'ai',order:0,showInHeader:true,desc:'Vse o umetni inteligenci.'});
  zapisi('categories/igre',{name:'Igre',slug:'igre',order:1,showInHeader:true});
  for(let i=1;i<=60;i++)clanek('c'+i,{publishedAt:pred(i),updatedAt:pred(i),...(i%2?{}:{category:'igre',tags:['konzole']})});
  clanek('posebni',{title:'Čas & <b>denar</b> "danes"\u000b\u0001',slug:'nov-naslov',oldSlugs:['star-naslov'],author:'Ana Žagar',tags:['Pametni dom'],label:'Mnenje',publishedAt:pred(.5),updatedAt:pred(.5),
    body:'<p>Prvi.</p><script>alert(1)</script>',audio:'https://res.cloudinary.com/x/video/upload/v1/p.mp3',audioMeta:{sec:61,bytes:1234}});
  clanek('osnutek',{status:'draft',previewKey:'a'.repeat(24)});clanek('v-kosu',{status:'trash'});clanek('skrit',{test:true,publishedAt:pred(.4),updatedAt:pred(.4)});
  clanek('kmalu',{status:'scheduled',publishedAt:new Date(zdaj+2*URA)});
  clanek('o-nas',{kind:'page',title:'O nas',category:'',tags:[],publishedAt:pred(100)});
  zapisi('layout/site',{redirects:{stara:'ai',opuscena:''},social:{facebook:'https://facebook.com/digitalnik'}});
  await osvezi();
});

test('naslovnica: vsak članek enkrat, brez osnutkov in načrtovanih',async()=>{
  const r=await odpri('domov');
  assert.equal(r.status,200);assert.match(r.telo,/<title>Digitalnik \| Tehnologija, ki jo razumeš\.<\/title>/);
  const l=[...r.telo.matchAll(/<h[123] class="naslov"><a href="(\/clanek\/[^"]+)"/g)].map(m=>m[1]);
  assert.ok(l.length>=10);assert.equal(new Set(l).size,l.length);
  assert.doesNotMatch(r.telo,/osnutek|v-kosu|kmalu/);
  assert.match(r.glave['cache-control'],/s-maxage=60.*stale-if-error=604800/);assert.equal(r.glave['vercel-cache-tag'],'digitalnik');
});
test('članek: vsebina, varnost, podatki za Google in družbena omrežja',async()=>{
  const r=await odpri('clanek','nov-naslov');
  assert.equal(r.status,200);assert.match(r.telo,/<p>Prvi\.<\/p>/);assert.doesNotMatch(r.telo,/alert\(1\)|<b>denar<\/b>/);
  assert.match(r.telo,/<link rel="canonical" href="https:\/\/www\.digitalnik\.top\/clanek\/nov-naslov">/);
  assert.match(r.telo,/<meta property="og:image:width" content="1200">/);assert.match(r.telo,/content="index,follow/);
  const ld=JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(r.telo)[1]);
  assert.equal(ld[0]['@type'],'OpinionNewsArticle');assert.equal(ld[0].author.name,'Ana Žagar');assert.equal(ld[1].itemListElement.length,3);
  assert.match(r.telo,/>Mnenje</);assert.match(r.telo,/<audio controls/);
});
test('stari in napačni naslovi',async()=>{
  assert.deepEqual([(r=>[r.status,r.glave.location])(await odpri('clanek','star-naslov')),(r=>[r.status,r.glave.location])(await odpri('clanek','posebni')),(r=>[r.status,r.glave.location])(await odpri('clanek','o-nas'))],
    [[308,'/clanek/nov-naslov'],[308,'/clanek/nov-naslov'],[308,'/stran/o-nas']]);
  assert.deepEqual((r=>[r.status,r.glave.location])(await odpri('kategorija','stara')),[308,'/kategorija/ai']);
  assert.deepEqual((r=>[r.status,r.glave.location])(await odpri('kategorija','opuscena')),[308,'/arhiv']);
  for(const [t,s] of [['clanek','ni-ga'],['clanek','osnutek'],['clanek','v-kosu'],['clanek','kmalu'],['kategorija','ni-je'],['oznaka','ni-je'],['avtor','ni-ga'],['stran','ni-je'],['neznano','']]){
    const r=await odpri(t,s);assert.equal(r.status,404,t+' '+s);assert.match(r.telo,/content="noindex,follow"/);
  }
});
test('rubrika, oznaka, avtor in arhiv z več stranmi',async()=>{
  const a=await odpri('kategorija','ai'),b=await odpri('kategorija','ai','&stran=2');
  assert.match(a.telo,/Vse o umetni inteligenci\./);assert.match(a.telo,/href="\/kategorija\/ai\?stran=2" data-vec/);
  assert.match(b.telo,/Stran 2 od 2/);assert.doesNotMatch(b.telo,/data-vec/);
  const n=r=>new Set([...r.telo.matchAll(/class="naslov"><a href="(\/clanek\/[^"]+)"/g)].map(m=>m[1]));
  assert.equal(n(a).size+n(b).size,32);assert.equal(new Set([...n(a),...n(b)]).size,32); // 30 lihih, posebni in skriti
  for(const s of ['3','0','-1','x','1e3'])assert.equal((await odpri('kategorija','ai','&stran='+s)).status,404,s);
  assert.match((await odpri('oznaka','pametni-dom')).telo,/<h1 class="h-display">Pametni dom<\/h1>/);
  assert.match((await odpri('avtor','ana-zagar')).telo,/Ana Žagar/);
  assert.equal([...(await odpri('arhiv')).telo.matchAll(/<li><time/g)].length,62);
});
test('iskanje: brez strešic, po več besedah, brez vnosa in z nevarnim vnosom',async()=>{
  assert.match((await odpri('iskanje','','&q=CAS%20zagar')).telo,/1 zadetek/);
  assert.match((await odpri('iskanje','','&q=konzole')).telo,/30 zadetkov/);
  assert.match((await odpri('iskanje')).telo,/Vpiši, kar iščeš/);
  const r=await odpri('iskanje','','&q='+encodeURIComponent('"><script>alert(1)</script>'));
  assert.doesNotMatch(r.telo,/<script>alert/);assert.match(r.telo,/ni zadetkov/);
  const j=JSON.parse((await odpri('isci','','&q=naslov')).telo);assert.equal(j.hits.length,6);assert.ok(j.total>=60);
});
test('stalne strani so v nogi in imajo svoj naslov',async()=>{
  const r=await odpri('stran','o-nas');
  assert.equal(r.status,200);assert.match(r.telo,/<a href="\/stran\/o-nas">O nas<\/a>/);assert.match(r.telo,/<a href="https:\/\/facebook\.com\/digitalnik"/);
});
test('predogled osnutka samo s pravim ključem',async()=>{
  const r=await odpri('clanek','x','&predogled=osnutek1.'+'a'.repeat(24));assert.equal(r.status,404); // takega članka ni
  clanek('osnutek-2',{status:'draft',previewKey:'b'.repeat(24)});
  const p=await odpri('clanek','x','&predogled=osnutek-2.'+'b'.repeat(24));
  assert.equal(p.status,200);assert.match(p.glave['cache-control'],/no-store/);assert.match(p.telo,/noindex/);assert.match(p.telo,/Besedilo osnutek-2/);
  assert.equal((await odpri('clanek','x','&predogled=osnutek-2.'+'c'.repeat(24))).status,404);
});
test('sitemap, RSS, Google News in podcast',async()=>{
  const m=xml((await odpri('sitemap')).telo);
  for(const u of ['/','/arhiv','/kategorija/ai','/clanek/nov-naslov','/stran/o-nas'])assert.ok(m.includes(`<loc>https://www.digitalnik.top${u}</loc>`),u);
  assert.doesNotMatch(m,/skrit|osnutek|kmalu|v-kosu|star-naslov/);
  const r=await odpri('rss');xml(r.telo);assert.equal(r.glave['content-type'],'application/rss+xml; charset=utf-8');assert.equal([...r.telo.matchAll(/<item>/g)].length,30);
  assert.match(r.telo,/<title>Čas &amp; &lt;b&gt;denar&lt;\/b&gt; &quot;danes&quot;<\/title>/); // krmilna znaka iz naslova sta odstranjena
  const n=xml((await odpri('news')).telo);assert.equal([...n.matchAll(/<news:news>/g)].length,48); // samo zadnja dva dneva
  assert.match(xml((await odpri('podcast')).telo),/<enclosure url="[^"]+p\.mp3" length="1234" type="audio\/mpeg"\/><itunes:duration>61</);
});
test('strukturirani podatki in noindex za prazne strani',async()=>{
  const ld=r=>JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(r.telo)[1]),site=baza.get('layout/site');
  zapisi('categories/prazna',{name:'Prazna',slug:'prazna',order:5});
  clanek('stran-skrita',{kind:'page',title:'Skrita stran',category:'',tags:[],test:true,publishedAt:pred(100)});
  zapisi('layout/site',{...site,authors:{'ana-zagar':{name:'Ana Žagar',bio:'Piše o pametnem domu.',url:'https://example.com/ana'}}});await osvezi();
  assert.match((await odpri('kategorija','prazna')).telo,/content="noindex,follow"/);
  assert.match((await odpri('oznaka','pametni-dom')).telo,/content="noindex,follow"/);
  assert.match((await odpri('stran','stran-skrita')).telo,/content="noindex,follow"/);
  const k=await odpri('kategorija','ai','&stran=2'),[zbirka,pot]=ld(k);
  assert.match(k.telo,/<title>AI: novice in članki, stran 2 \| Digitalnik/);assert.match(k.telo,/content="index,follow,max-snippet:-1/);
  assert.equal(zbirka.url,'https://www.digitalnik.top/kategorija/ai?stran=2');assert.equal(zbirka.mainEntity.itemListElement[0].position,25);assert.equal(pot.itemListElement.length,2);
  assert.doesNotMatch(JSON.stringify(ld(await odpri('kategorija','ai'))),/skrit/);
  const a=ld(await odpri('clanek','nov-naslov'))[0];
  assert.deepEqual(a.author.sameAs,['https://example.com/ana']);assert.equal(a.image.length,3);assert.equal(a.wordCount,1);assert.equal(a.audio.duration,'PT61S');
  assert.equal(ld(await odpri('avtor','ana-zagar'))[0].mainEntity['@id'],a.author['@id']);
  assert.equal(ld(await odpri('stran','o-nas'))[0]['@type'],'AboutPage');
  const d=await odpri('domov');assert.equal(ld(d).find(x=>x['@type']==='WebPage').primaryImageOfPage.url,'https://www.digitalnik.top/kvadrat.png');assert.match(d.telo,/og:image" content="[^"]+\/og\.png/); // kvadrat za Google, široka za omrežja
  const m=(await odpri('sitemap')).telo;
  assert.match(m,/\/avtor\/ana-zagar</);assert.match(m,/\/oznaka\/roboti</);assert.doesNotMatch(m,/pametni-dom|prazna|stran-skrita/);
  zapisi('layout/site',site);baza.delete('categories/prazna');baza.delete('articles/stran-skrita');await osvezi();
});
test('llms.txt: pregled brez skritih člankov in osnutkov',async()=>{
  const r=await odpri('llms');
  assert.equal(r.glave['content-type'],'text/plain; charset=utf-8');assert.match(r.telo,/^# Digitalnik\n\n> /);
  assert.match(r.telo,/\n- \[AI\]\(https:\/\/www\.digitalnik\.top\/kategorija\/ai\): Vse o umetni inteligenci\./);assert.match(r.telo,/\/clanek\/nov-naslov\): /);
  assert.doesNotMatch(r.telo,/skrit|osnutek|kmalu|v-kosu/);
});
test('IndexNow: samo sveže, vidne in neskrite spremembe, vsaka enkrat',async()=>{
  const {announce,KEY}=await import('../api/_indexnow.mjs'),fs=await import('node:fs');
  assert.equal(fs.readFileSync(new URL(`../${KEY}.txt`,import.meta.url),'utf8'),KEY);
  const now=Date.now(),a=(id,d)=>({id,slug:id,publishedAt:new Date(now-9e7),updatedAt:new Date(now-1000),...d}),l=[a('i1'),a('i2',{test:true}),a('i3',{updatedAt:new Date(now-9e7)}),a('i4',{publishedAt:new Date(now+9e7)})];
  stanje.indexnow.length=0;
  assert.equal(await announce(l,{now}),1);assert.equal(await announce(l,{now}),0);
  assert.deepEqual(stanje.indexnow.map(x=>x.urlList),[['https://www.digitalnik.top/clanek/i1']]);
  assert.equal(await announce([a('i1',{updatedAt:new Date(now)})],{now}),1);
});
test('sprememba v nadzorni plošči je vidna, načrtovan članek se objavi sam',async t=>{
  clanek('c1',{title:'Spremenjen naslov',updatedAt:new Date()});await osvezi();
  assert.match((await odpri('clanek','c1')).telo,/Spremenjen/);
  baza.delete('articles/c2');await osvezi();assert.equal((await odpri('clanek','c2')).status,404); // izbrisano mimo nadzorne plošče
  t.mock.timers.enable({apis:['Date'],now:zdaj+3*URA});
  assert.equal((await odpri('clanek','kmalu')).status,200);
  await osvezi();assert.equal(baza.get('articles/kmalu').status,'published');
  assert.ok(stanje.indexnow.some(x=>x.urlList.includes('https://www.digitalnik.top/clanek/kmalu')));
});
test('obiski baze skoraj ne berejo',async()=>{
  await osvezi();const k=stanje.klici;
  for(let i=0;i<50;i++)await odpri('domov');
  assert.ok(stanje.klici-k<=1,`50 obiskov: ${stanje.klici-k} klicev`);
});
test('ogledi: šteje samo, če je vklopljeno, in shrani samo število',async t=>{
  const {default:ogled}=await import('../api/ogled.mjs'),{day,days}=await import('../api/_stats.mjs'),site=baza.get('layout/site'),dan=day(Date.now());
  const poslji=(id,ua='Mozilla/5.0')=>klic(ogled,'/api/ogled',{method:'POST',headers:{'user-agent':ua},body:JSON.stringify({id})});
  await poslji('c3');assert.equal(baza.has('statistika/'+dan),false); // izklopljeno
  zapisi('layout/site',{...site,stats:true,top:true});await osvezi();
  for(const x of [['c3'],['ni-ga'],['osnutek'],['o-nas'],['c4','Googlebot/2.1'],[null],['__proto__']])assert.equal((await poslji(...x)).status,200);
  assert.deepEqual(baza.get('statistika/'+dan),{d:dan,n:{c3:1}});assert.deepEqual(baza.get('statistika/skupaj').n,{c3:1});
  for(let i=0;i<11;i++)await poslji('c3');for(let i=0;i<10;i++){await poslji('c5');await poslji('c7')}
  assert.equal(baza.get('statistika/'+dan).n.c3,1); // vmes se nabira v pomnilniku, da obisk ne porabi kvote
  t.mock.timers.enable({apis:['Date'],now:Date.now()+31000});await poslji('c9');t.mock.timers.reset();
  assert.deepEqual(baza.get('statistika/skupaj').n,{c3:12,c5:10,c7:10,c9:1});
  assert.equal((await klic(ogled,'/api/ogled',{method:'POST',body:{idToken:'x'}})).status,401); // številke samo za urednike
  await osvezi();const h=(await odpri('domov')).telo,brano=/<ol class="brano">(.*?)<\/ol>/s.exec(h)[1];
  assert.deepEqual([...brano.matchAll(/href="\/clanek\/([^"]+)"/g)].map(m=>m[1]),['c3','c5','c7']);
  assert.equal(days(30).length,30);assert.equal(days(30)[29],dan);assert.equal(new Set(days(400)).size,400);
  assert.equal(day(new Date('2026-12-31T23:30:00Z')),'2027-01-01'); // slovenska polnoč
  zapisi('layout/site',site);await osvezi();assert.doesNotMatch((await odpri('domov')).telo,/class="brano"/);
});
test('izpad baze: velja zadnje stanje, nato zasilno branje',async t=>{
  t.mock.method(console,'error',()=>{});t.mock.method(console,'warn',()=>{});
  stanje.nedosegljiva=true;
  try{
    await osvezi();const r=await odpri('domov');
    assert.equal(r.status,200);assert.match(r.telo,/Naslov c3/);assert.match(r.glave['cache-control'],/s-maxage=15/);
    assert.equal((await odpri('clanek','c1')).status,200); // že prebran članek ostane na voljo
    assert.equal((await odpri('stanje')).status,503);
    const novega=await klic((await import('../api/page.mjs?nov')).default,'/api/page?t=clanek&slug=c40');
    assert.equal(novega.status,503);assert.equal(novega.glave['cache-control'],'no-store');assert.ok(novega.glave['retry-after']); // CDN medtem kaže shranjeno stran
  }finally{stanje.nedosegljiva=false}
  assert.equal((await odpri('clanek','c40')).status,200);
  await osvezi();const s=await odpri('stanje');assert.equal(s.status,200);assert.equal(JSON.parse(s.telo).racun,true);
});
test('komentarji: zavrnjeni brez prijave in z napačnimi podatki',async()=>{
  assert.equal((await klic(comment,'/api/comment')).status,405);
  for(const [body,s] of [[{},400],[{articleId:'c1',text:''},400],[{articleId:'../x',text:'a'},400],[{articleId:'c1',text:'a'.repeat(1001)},400],[{articleId:'c1',text:'a'},401]])
    assert.equal((await klic(comment,'/api/comment',{method:'POST',body})).status,s,JSON.stringify(body).slice(0,60));
  assert.equal((await klic(refresh,'/api/refresh',{method:'POST',body:{}})).status,401);
  zapisi('comments/k1',{articleId:'c3',uid:'u',authorName:'Bor',text:'<b>x</b>',status:'visible',reports:0,reportedBy:[],createdAt:pred(1)});
  zapisi('comments/k2',{articleId:'c3',uid:'u',authorName:'Bor',text:'skrit',status:'hidden',reports:0,reportedBy:[],createdAt:pred(1)});
  zapisi('comments/k3',{articleId:'c3',uid:'u',authorName:'Bor',text:'trikrat prijavljen',status:'visible',reports:3,reportedBy:['a','b','c'],createdAt:pred(1)});
  const l=JSON.parse((await odpri('komentarji','c3')).telo);
  assert.deepEqual(l.map(c=>c.id),['k1']);assert.deepEqual(Object.keys(l[0]).sort(),['at','id','name','photo','text']); // brez oznak uporabnikov
});

test('v bazo piše produkcija, predogled pa ne',async()=>{
  const pise=async(okolje)=>{if(okolje)process.env.VERCEL_ENV=okolje;else delete process.env.VERCEL_ENV;return (await import('../api/_index.mjs?'+okolje)).WRITES};
  assert.deepEqual([await pise('production'),await pise('preview'),await pise('development'),await pise('')],[true,false,false,true]);
});
