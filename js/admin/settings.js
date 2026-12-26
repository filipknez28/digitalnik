// Nastavitve strani (layout/site): obvestilo, družbena omrežja, komentarji, novičnik, izdajatelj in avtorji
import {el,slugify,photoUrl} from '../util.js';
import {SOCIAL} from '../render.mjs';
import {SITE} from '../site.js';
import {upload} from '../upload.js';
import {site,saveSite,Timestamp} from './api.js';
import {head,btn,field,busy,ask,toast} from './ui.js';
import {localInput} from './editor.js';
import {fixUrl} from './body.js';

export async function renderSettings(page){
  const s=await site();page.append(head('Nastavitve'));
  /** Razdelek s polji in gumbom Shrani. toData(vrednosti) vrne polja za bazo ali vrže napako z razlago. */
  function section(title,hint,fields,toData){
    const f=el('form','a-box'),x={},go=el('button','btn solid small','Shrani'),row=el('div','a-actions'),grid=el('div','a-fields');go.type='submit';row.append(go);
    f.append(el('h2','a-h',title),el('p','a-hint',hint));
    for(const k in fields){x[k]=field(fields[k]);grid.append(x[k].node)}
    f.append(grid,row);
    f.addEventListener('submit',e=>{e.preventDefault();busy(go,async()=>{const v={};for(const k in x)v[k]=x[k].value;const d=toData(v,x);await saveSite(d);Object.assign(s,d);toast('Shranjeno.')})});
    page.append(f);
  }
  const url=(v,name)=>{if(!v)return '';const u=fixUrl(v);if(!/^https?:/.test(u))throw new Error(`Povezava pri »${name}« ni pravilna. Začne naj se s https://.`);return u.replace(/^http:/,'https:')};

  const n=s.notice||{};
  section('Obvestilo na vrhu strani','Besedilo teče na vrhu vsake strani in ostane vidno tudi med drsenjem, na primer za nagradno igro ali vzdrževanje. Prazno besedilo jo skrije.',{
    text:{label:'Besedilo',value:n.text,max:160},url:{label:'Povezava (ni obvezna)',value:n.url,placeholder:'https:// ali /clanek/…'},until:{label:'Prikazuj do',type:'datetime-local',value:localInput(n.until)}
  },v=>{
    const u=v.url?fixUrl(v.url):'';if(v.url&&!u)throw new Error('Povezava ni pravilna.');
    return {notice:v.text?{text:v.text,url:u,until:v.until?Timestamp.fromDate(new Date(v.until)):null}:null};
  });
  section('Družbena omrežja','Povezave se pokažejo v nogi in Googlu povejo, kateri profili so tvoji. Prazna polja se ne prikažejo.',
    Object.fromEntries(SOCIAL.map(([k,t])=>[k,{label:t,value:(s.social||{})[k],placeholder:'https://'}])),
    v=>({social:Object.fromEntries(SOCIAL.map(([k,t])=>[k,url(v[k],t)]).filter(x=>x[1]))}));
  section('Komentarji','Z izklopom zapreš komentiranje na celi strani. Že objavljeni komentarji ostanejo vidni.',{on:{label:'Bralci lahko komentirajo',type:'checkbox',value:s.comments!==false}},v=>({comments:v.on}));
  section('Vprašaj Digitalnik','Obrazec za vprašanja je na naslovu /vprasaj, vabilo pa na prvi strani in v nogi. Vprašanja bereš pod Vprašanja.',{on:{label:'Bralci lahko pošiljajo vprašanja',type:'checkbox',value:s.questions!==false}},v=>({questions:v.on}));
  section('Ogledi člankov','Ogled se šteje, ko je članek odprt osem sekund. Shrani se samo število, brez piškotkov in brez podatkov o bralcu. Ko štetje vklopiš, se v Politiki zasebnosti in na strani Piškotki samodejno pokaže odstavek o tem.',{
    on:{label:'Štej oglede',type:'checkbox',value:s.stats===true},top:{label:'Na prvi strani pokaži »Najbolj brano« (ko imajo vsaj trije članki v tednu po deset ogledov)',type:'checkbox',value:s.top===true}
  },v=>{
    if(v.top&&!v.on)throw new Error('Za »Najbolj brano« vklopi tudi štetje ogledov.');
    return {stats:v.on,top:v.top};
  });
  section('Novičnik','Obrazec za prijavo je na dnu prve strani in na naslovu /novicnik. Pisma pišeš pod Novičnik.',{on:{label:'Bralci se lahko prijavijo',type:'checkbox',value:s.newsletter!==false&&s.newsletter!==''},reply:{label:'Odgovori bralcev prihajajo na',type:'email',value:s.replyTo||SITE.odgovori,max:120}},v=>{
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.reply))throw new Error('E-poštni naslov ni pravilen.');
    return {newsletter:v.on,replyTo:v.reply};
  });
  const p=s.publisher||{};
  section('Izdajatelj','Podatki za Pogoje uporabe, Politiko zasebnosti in podcast.',{
    name:{label:'Ime in priimek ali podjetje',value:p.name||SITE.izdajatelj,max:120},address:{label:'Naslov',value:p.address||SITE.naslov,max:200},email:{label:'E-pošta za bralce',type:'email',value:p.email||SITE.email,max:120}
  },v=>{
    if(!v.name)throw new Error('Vpiši ime izdajatelja.');
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))throw new Error('E-poštni naslov ni pravilen.');
    return {publisher:v};
  });

  /* avtorji */
  const b=el('section','a-box'),ul=el('ul','a-list');
  b.append(el('h2','a-h','Avtorji'),el('p','a-hint','Vsak avtor ima svojo stran z vsemi članki. Tu ji dodaš sliko in kratek opis. Ime mora biti enako kot pri člankih.'),ul,btn('Dodaj avtorja','small',()=>edit()));page.append(b);
  const draw=()=>ul.replaceChildren(...Object.entries(s.authors||{}).map(([k,a])=>{const li=el('li');li.append(el('span','a-title',a.name),el('span','a-row-actions'));li.lastChild.append(btn('Uredi','small',()=>edit(k)),btn('Odstrani','small danger',async()=>{if(!confirm(`Odstranim opis avtorja »${a.name}«? Članki ostanejo.`))return;const x={...s.authors};delete x[k];await saveSite({authors:x});s.authors=x;draw()}));return li}));
  async function edit(k){
    const a=(s.authors||{})[k]||{};let photo=a.photo||'';
    const v=await ask({title:k?a.name:'Nov avtor',ok:'Shrani',fields:{name:{label:'Ime in priimek',value:a.name,max:60},bio:{label:'Opis',type:'textarea',value:a.bio,max:300},url:{label:'Povezava (npr. LinkedIn)',value:a.url,placeholder:'https://'}},
      check:v=>!slugify(v.name)?'Vpiši ime.':v.url&&!/^https?:/.test(fixUrl(v.url))?'Povezava ni pravilna.':'',
      more({panel}){
        const box=el('div','a-photo'),i=el('input');i.type='file';i.accept='image/*';i.setAttribute('aria-label','Slika avtorja');
        const show=()=>{box.replaceChildren(...(photoUrl(photo)?[Object.assign(el('img'),{src:photo,alt:'',width:64,height:64})]:[]),i)};
        i.addEventListener('change',async()=>{const f=i.files[0];if(!f)return;box.append(' Nalagam …');try{photo=(await upload(f,'avtorji',{max:480})).url}catch(e){toast(e.message,'err')}i.value='';show()});
        const l=el('span','f-label','Slika');show();panel.append(l,box);
      }});
    if(!v)return;
    const x={...s.authors};if(k)delete x[k];
    x[slugify(v.name)]={name:v.name,bio:v.bio,url:v.url?fixUrl(v.url).replace(/^http:/,'https:'):'',photo};
    await saveSite({authors:x});s.authors=x;draw();toast('Shranjeno.');
  }
  draw();
}
