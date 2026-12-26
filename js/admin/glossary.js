// Slovarček: izrazi z razlago. Ves je v enem dokumentu (layout/slovar), zato ga strežnik prebere z enim branjem.
import {el,slugify,fold,sklon} from '../util.js';
import {termsOf} from '../glossary.mjs';
import {db,doc,setDoc,one,changed} from './api.js';
import {head,btn,link,ask,toast} from './ui.js';

const MAX=1000;
const START=[
  ['umetna inteligenca','Računalniški programi, ki rešujejo naloge, za katere bi sicer potrebovali človeka: prepoznajo sliko, razumejo besedilo ali napišejo odgovor.','AI'],
  ['jezikovni model','Program, ki se je iz ogromno besedil naučil, katera beseda najverjetneje sledi. Tako piše odgovore, povzetke in prevode. Lahko se tudi zmoti.','LLM'],
  ['globoki ponaredek','Slika, posnetek ali glas, ki ga je naredila umetna inteligenca, da je videti ali slišati kot resnična oseba.','deepfake'],
  ['algoritem','Navodila, po katerih računalnik korak za korakom reši nalogo. Na družbenih omrežjih algoritem izbira, kaj vidiš.',''],
  ['procesor','Glavni čip v napravi. Izvaja ukaze programov, zato od njega ni odvisna samo hitrost, ampak tudi poraba baterije.','CPU'],
  ['grafični procesor','Čip, ki riše sliko na zaslonu. Ker zna veliko računov narediti hkrati, je pomemben za igre in umetno inteligenco.','GPU, grafična kartica'],
  ['NPU','Del čipa, namenjen umetni inteligenci. Naloge, kot je urejanje fotografij, opravi kar v napravi, hitro in z malo energije.',''],
  ['RAM','Delovni pomnilnik. V njem je tisto, kar naprava pravkar uporablja. Več ga je, več aplikacij je lahko odprtih hkrati.','delovni pomnilnik'],
  ['SSD','Shramba brez vrtečih se delov. Je precej hitrejša od starih trdih diskov, zato se računalnik prej zažene.',''],
  ['OLED','Zaslon, pri katerem vsaka pika sveti sama. Črna je zato res črna, ker so pike takrat ugasnjene.','AMOLED'],
  ['LCD','Zaslon, ki ga od zadaj osvetljuje lučka. Navadno je cenejši od zaslona OLED, črna pa je bolj siva.',''],
  ['hitrost osveževanja','Kolikokrat na sekundo se slika na zaslonu zamenja, v hercih (Hz). Pri 120 Hz je drsenje bolj gladko kot pri 60 Hz.','frekvenca osveževanja'],
  ['HDR','Prikaz ali snemanje z večjo razliko med svetlim in temnim, da v soncu in senci vidiš več podrobnosti.',''],
  ['megapiksel','Milijon pik, iz katerih je sestavljena fotografija. Več jih ne pomeni nujno boljše slike, saj šteje tudi velikost tipala.',''],
  ['mAh','Miliamperska ura: koliko elektrike gre v baterijo. Večja številka praviloma pomeni daljše delovanje, odvisno pa je tudi od porabe naprave.',''],
  ['IP68','Oznaka zaščite. Šestica pomeni, da v napravo ne pride prah, osmica pa, da prenese potopitev v vodo pod pogoji, ki jih navede proizvajalec.',''],
  ['NFC','Brezžična povezava na nekaj centimetrov. Z njo plačaš s telefonom ali povežeš slušalke z dotikom.',''],
  ['eSIM','Kartica SIM, vgrajena v napravo. Naročnino vklopiš s kodo, zato plastične kartice ne potrebuješ.',''],
  ['USB-C','Ovalni priključek za polnjenje in prenos podatkov, ki ga lahko vstaviš v obe smeri.',''],
  ['5G','Peta generacija mobilnega omrežja. Omogoča hitrejši prenos in krajši odzivni čas kot 4G, če je signal dober.',''],
  ['operacijski sistem','Osnovni program naprave, ki poganja vse druge. Primeri so Android, iOS, Windows in macOS.',''],
  ['odprta koda','Program, katerega izvorno kodo lahko vsak pogleda in jo pod pogoji licence tudi spremeni.',''],
  ['VPN','Šifrirana povezava prek drugega strežnika. Omrežju, na katerem si, skrije, katere strani obiskuješ, ponudniku VPN pa ne.',''],
  ['šifriranje','Zapis podatkov v obliki, ki jo prebere samo tisti, ki ima ključ.',''],
  ['lažno predstavljanje','Prevara, pri kateri se nekdo izdaja za banko, pošto ali znanca, da bi mu dal geslo ali denar.','phishing']
].map(([t,x,o])=>({t,x,o:o?o.split(', ').filter(Boolean):[]}));

export async function renderGlossary(page){
  const read=async()=>termsOf(await one('layout/slovar'));
  let all=await read();
  const q=el('input','in'),box=el('div'),bar=el('div','a-filters'),n=el('p','a-dim');
  page.append(head('Slovarček',link('Odpri na strani','/slovarcek','btn',true),btn('Nov izraz','solid',()=>edit())),
    el('p','a-dim','V vsakem članku se prva omemba izraza podčrta, ob kliku pa se bralcu pokaže tvoja razlaga. Sklone stran prepozna sama.'),bar,n,box);
  q.type='search';q.placeholder='Išči';q.maxLength=60;q.setAttribute('aria-label','Išči po slovarčku');bar.append(q);q.addEventListener('input',draw);

  /** Spremembo naredi na svežem seznamu, da drugo okno ne prepiše dodanih izrazov. */
  async function save(change){
    const l=change(await read());
    if(l.length>MAX)throw new Error(`V slovarčku je lahko največ ${MAX} izrazov.`);
    await setDoc(doc(db,'layout','slovar'),{terms:l.map(({t,x,o})=>({t,x,o}))});
    all=termsOf({terms:l});draw();await changed();
  }
  async function edit(e){
    const v=await ask({title:e?'Uredi izraz':'Nov izraz',ok:'Shrani',fields:{
      t:{label:'Izraz',value:e&&e.t,max:60,placeholder:'npr. NPU'},
      x:{label:'Razlaga',type:'textarea',rows:4,value:e&&e.x,max:500,hint:'Dva ali trije stavki, kot bi razložil prijatelju.'},
      o:{label:'Druga imena (loči jih z vejico)',value:e&&e.o.join(', '),max:300,hint:'Kratica ali tuje ime z isto razlago. Sklonov ne vpisuj.'}},
      check:v=>!slugify(v.t)?'Vpiši izraz.':!v.x?'Vpiši razlago.':all.some(y=>y.id===slugify(v.t)&&(!e||y.id!==e.id))?'Ta izraz je že v slovarčku.':''});
    if(!v)return;
    const id=slugify(v.t),item={id,t:v.t,x:v.x,o:v.o.split(',').map(s=>s.trim()).filter(Boolean)};
    await save(l=>[...l.filter(y=>y.id!==id&&(!e||y.id!==e.id)),item]);toast('Shranjeno.');
  }
  function draw(){
    const v=fold(q.value.trim()),l=all.filter(e=>!v||fold([e.t,...e.o,e.x].join(' ')).includes(v));
    bar.hidden=all.length<8;n.textContent=all.length?sklon(all.length,'izraz','izraza','izrazi','izrazov'):'';
    if(!all.length){
      const e=el('div','a-empty');e.append(el('p',null,'Slovarček je še prazen. Začneš lahko s pripravljenimi razlagami in jih popraviš po svoje.'),btn(`Dodaj ${sklon(START.length,'izraz','izraza','izraze','izrazov')}`,'solid',async()=>{await save(l=>[...l,...START.filter(s=>!l.some(y=>y.id===slugify(s.t)))]);toast('Izrazi so dodani.')}));
      box.replaceChildren(e);return;
    }
    if(!l.length){box.replaceChildren(el('div','a-empty','Tega izraza ni.'));return}
    const ul=el('ul','a-list a-box');
    ul.append(...l.map(e=>{
      const li=el('li'),t=el('div','a-izraz'),r=el('span','a-row-actions');
      t.append(el('b',null,e.t),...(e.o.length?[el('span','a-dim',' tudi '+e.o.join(', '))]:[]),el('p',null,e.x));
      r.append(btn('Uredi','small',()=>edit(e),'Uredi '+e.t),btn('Izbriši','small danger',async()=>{if(!confirm(`Izbrišem »${e.t}« iz slovarčka?`))return;await save(l=>l.filter(y=>y.id!==e.id));toast('Izbrisano.')},'Izbriši '+e.t));
      li.append(t,r);return li;
    }));
    box.replaceChildren(ul);
  }
  draw();
}
