// Prikaz novic in slovenski zapisi (js/render.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/render.mjs';

const ctx={cats:[{slug:'ai',name:'AI'}],now:Date.parse('2027-03-10T12:00:00Z')};
const a=(id,d={})=>({id,slug:id,title:'Naslov '+id,dek:'',category:'ai',tags:[],publishedAt:'2027-03-10T11:00:00Z',cover:{url:`https://res.cloudinary.com/x/image/upload/v1/${id}.jpg`,w:1600,h:900},...d});
const ure=h=>new Date(ctx.now-h*36e5).toISOString();

test('naslovi povezav in iskanje brez strešic',()=>{
  assert.equal(R.slugify('Šola & Žoga: 5 čudnih đakov!'),'sola-zoga-5-cudnih-dakov');
  assert.equal(R.slugify('—'),'');assert.ok(R.slugify('a'.repeat(200)).length<=80);assert.doesNotMatch(R.slugify('beseda '.repeat(30)),/-$/);
  assert.equal(R.fold('ČŠŽ đ é'),'csz d e');
});
test('množina in čas',()=>{
  const s=n=>R.sklon(n,'članek','članka','članki','člankov');
  assert.deepEqual([0,1,2,3,4,5,11,12,100,101,102,103,105].map(s),['0 člankov','1 članek','2 članka','3 članki','4 članki','5 člankov','11 člankov','12 člankov','100 člankov','101 članek','102 članka','103 članki','105 člankov']);
  assert.deepEqual([0,.5,3,24,48,72,24*7].map(h=>R.relTime(ure(h),ctx.now)),['pravkar','pred 30 min','pred 3 h','pred 1 dnevom','pred 2 dnevoma','pred 3 dnevi','3. marec 2027']);
  assert.equal(R.fmtDateTime('2027-07-01T10:05:00Z'),'1. 7. 2027, 12:05'); // slovenski čas ne glede na strežnik
  assert.equal(R.relTime('ni datum'),'');
});
test('pika na koncu naslova',()=>{
  assert.match(R.withDot('Nov telefon'),/^Nov <span class="drzi">telefon<i class="pika"/);
  assert.equal(R.withDot('Zakaj?'),'Zakaj?');assert.match(R.withDot('<b>'),/&lt;b&gt;/);assert.equal(R.withDot(''),'');
});
test('zid: vsi članki, nobena vrsta ni predolga',()=>{
  for(const n of [1,2,3,5,8,13,24]){
    const l=Array.from({length:n},(_,i)=>a('s'+i,{cover:i%5===4?null:{url:'https://a.si/x.jpg',w:[1600,800,900,3000][i%4],h:[900,1200,900,900][i%4]}}));
    const h=R.wall(l,ctx);assert.equal([...h.matchAll(/<article /g)].length,n);
    for(const m of R.pack(l.map(x=>({r:1.5})),[2.7,3.7,3.1],4))assert.ok(m.items.length<=4);
  }
  assert.equal(R.wall([],ctx),'');
});
test('naslovnica: nič se ne izgubi in nič ne ponovi pri katerem koli številu člankov',()=>{
  for(let n=0;n<=40;n++){
    const l=Array.from({length:n},(_,i)=>a('n'+i)),h=R.home({items:l},{...ctx,now:ctx.now}),v=[...(h.hero+h.rest).matchAll(/<(?:h[123] class="naslov"|li)><a href="\/clanek\/([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(v).size,v.length,'ponovljen pri '+n);
    if(n<=14)assert.equal(v.length,n,'manjka pri '+n);else assert.match(h.rest,/href="\/arhiv"/);
  }
});
test('udarno in izbor urednika po izteku izgineta',()=>{
  const l=[a('x'),a('y'),a('z')],h=u=>R.home({items:l,home:{breaking:'y',breakingUntil:u,hero:'z',heroUntil:u,picks:['x','ni-ga']}},ctx);
  assert.match(h(null).breaking,/\/clanek\/y/);assert.match(h(ure(-1)).hero,/\/clanek\/z/);
  assert.equal(h(ure(1)).breaking,'');assert.match(h(ure(1)).hero,/\/clanek\/x/);
  assert.match(h(null).rest,/Urednik priporoča/);
});
test('slike: cele, nikoli večje od izvirnika, opis je vedno zapisan',()=>{
  const h=R.hero(a('p',{cover:{url:'https://res.cloudinary.com/x/image/upload/v1/p.jpg',w:900,h:1600,alt:'"Opis"'}}),ctx);
  assert.match(h,/--r:0\.5625/);assert.match(h,/alt="&quot;Opis&quot;"/);assert.match(h,/900w"/);assert.doesNotMatch(h,/1200w/);
  assert.equal(R.thumb('https://drugje.si/a.jpg',800),'https://drugje.si/a.jpg');
  assert.match(R.hero(a('b',{cover:null}),ctx),/glavna pas kratek brez/);
});
test('sorodni članki in objava ob času',()=>{
  const l=[a('ena',{tags:['x']}),a('dve',{category:'igre',tags:['robot']}),a('tri'),a('oglas',{label:'Oglasna vsebina',tags:['robot']})];
  assert.deepEqual(R.related(a('jaz',{tags:['Robot']}),l,2).map(x=>x.id),['dve','ena']);
  assert.equal(R.isLive(a('q',{status:'scheduled',publishedAt:ure(1)}),ctx.now),true);assert.equal(R.isLive(a('q',{status:'scheduled',publishedAt:ure(-1)}),ctx.now),false);
  for(const s of ['draft','trash','version'])assert.equal(R.isLive(a('q',{status:s}),ctx.now),false);
});
test('obvestilo in novičnik',()=>{
  assert.match(R.notice({notice:{text:'<Pozor>',url:'/a'}},ctx.now),/<a href="\/a">&lt;Pozor&gt;<\/a>/);
  assert.equal(R.notice({notice:{text:'a',until:ure(1)}},ctx.now),'');assert.doesNotMatch(R.notice({notice:{text:'a',url:'javascript:x'}},ctx.now),/href/);
  const n=R.notice({notice:{text:'Pozor',url:'/a'}},ctx.now),[,x,y]=/^<div class="obvestilo tece"><div class="trak"[^>]*><div>(.*?)<\/div><div>(.*?)<\/div><\/div><\/div>$/.exec(n);
  assert.equal(x.split('<span').length,y.split('<span').length);assert.equal([...n.matchAll(/<span>/g)].length,1); // enaki polovici, bralnik zaslona prebere eno
  assert.equal(R.newsletter(''),'');assert.match(R.newsletter('digitalnik'),/embed-subscribe\/digitalnik"/);
});

test('iskanje najde besedo tudi v drugem sklonu, spolu ali številu',()=>{
  const najde=(kaj,naslov)=>R.search([{title:naslov,publishedAt:new Date()}],kaj).length===1;
  for(const [kaj,naslov] of [['kava','začel odrekati kavo'],['igra','najboljših iger leta'],['iger','igrami'],['pameten','iz pametnega doma'],['članek','članki'],['članki','članek'],['podjetij','podjetje'],
    ['podjetje','podjetij'],['procesorji','nov procesor'],['telefoni','telefon'],['programi','program'],['aplikacijami','aplikacija'],['mačka','maček'],['umetna inteligenca','umetne inteligence'],['novice','novica'],
    ['september','septembra'],['kabli','kabel'],['posodobitve','posodobitev'],['Kávo','kava']])assert.ok(najde(kaj,naslov),`${kaj} → ${naslov}`);
  for(const [kaj,naslov] of [['meta','meter'],['meta','metoda'],['luna','lunch'],['moda','model'],['kava','kabel'],['[a-z]+','kava'],['kava.*','kavo']])assert.ok(!najde(kaj,naslov),`${kaj} ne sme najti ${naslov}`);
  // enaka beseda je pred drugo obliko, naslov pred povzetkom
  const d=new Date(),l=[{id:1,title:'O skodelicah',dek:'Kava'},{id:2,title:'Brez kave'},{id:3,title:'Kava'}].map(a=>({...a,publishedAt:d}));
  assert.deepEqual(R.search(l,'kava').map(a=>a.id),[3,2,1]);
});
