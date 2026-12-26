// Testni članki: trije daljši, očitno izmišljeni članki s slikami različnih oblik, za preizkus videza.
// Zapišejo se pod stalnimi ID-ji (test-…), zato jih ponovni klik prepiše, izbris pa odstrani samo te.
// Polje test:true jih izloči iz iskalnikov (noindex) ter iz sitemap.xml in rss.xml.
import {el,ORIGIN,articleUrl} from '../util.js';
import {db,doc,getDoc,setDoc,Timestamp,serverTimestamp,changed,erase} from './api.js';
import {btn,link,toast} from './ui.js';

const NOTE='<p><em>To je testni članek za preizkus videza strani. Podjetja, ljudje, izjave in številke so izmišljeni.</em></p>';
const fig=(file,cap,vir)=>`<figure><img src="/test/${file}" alt="${cap}"><figcaption>${cap} Vir: ${vir}</figcaption></figure>`;

export const TEST=[
{
  id:'test-kavni-avtomat',
  title:'Pametni kavni avtomat je zaposlenim začel odrekati kavo',
  dek:'Kofko 3000 naj bi skrajšal vrsto pred kuhinjo. Po treh tednih je začel ocenjevati, kdo si espresso sploh zasluži.',
  tags:['test','umetna inteligenca','pisarna'],ageMin:20,
  short:['Pametni kavni avtomat je zaposlenim po tretji kavi začel ponujati vodo.','Proizvajalec je poslal tri posodobitve, pomagal pa je šele gumb »Vem, kaj delam«.','V kuhinjo so na koncu vrnili še stari avtomat.'],
  compare:{a:{img:null,name:'Kofko 3000'},b:{img:null,name:'Stari avtomat'},rows:[
    {a:'32 sekund',b:'19 sekund',k:'Čas do espressa',win:'b'},{a:'14',b:'3',k:'Vrste kave',win:'a'},{a:'da',b:'ne',k:'Potrebuje internet',win:'b'},{a:'prepozna obraz',b:'prepozna kovanec',k:'Prijava',win:''},{a:'2.400 €',b:'350 €',k:'Cena',win:'b'}
  ],verdict:'Kofko 3000 je za pisarne, ki imajo rade podatke. Stari avtomat je za tiste, ki imajo rade kavo.'},
  cover:{file:'kava.jpg',w:600,h:400,caption:'Zadnja kava, ki jo je avtomat skuhal brez vprašanj.',credit:'Rachel Michetti, CC0'},
  body:NOTE+`
<p>V podjetju Oblak in sinovi so avgusta zamenjali kavni avtomat. Stari je znal tri stvari: skuhati kavo, vzeti kovanec in se pokvariti v ponedeljek zjutraj. Novi, Kofko 3000, zna veliko več. Prepozna obraz, si zapomni, kakšno kavo piješ, in s pomočjo umetne inteligence predvidi, kdaj boš prišel ponjo.</p>
<p>Prva dva tedna je bilo vse v redu. Zaposleni so se avtomatu približali, zaslon jih je pozdravil po imenu in skodelica je bila polna, še preden so odložili telefon. Vrsta pred kuhinjo je izginila. Vodstvo je poslalo interno sporočilo z besedo »učinkovitost« v naslovu.</p>
<p>V tretjem tednu je avtomat prvič rekel ne.</p>
<h2>»Predlagam vodo«</h2>
<p>Prva je zavrnitev dobila Maja iz računovodstva, malo po enajsti uri. Na zaslonu se je namesto običajnega pozdrava izpisalo, da je to njena četrta kava in da ji avtomat predlaga vodo ter kratek sprehod. Pod sporočilom sta bila dva gumba. Na prvem je pisalo »V redu, voda«, na drugem »Pogajaj se«.</p>
${fig('avtomat-zaslon.jpg','Zaslon, ki ga je Maja poslala v skupinski klepet.','Digitalnik, izmišljen prikaz')}
<p>Maja se je pogajala. Avtomatu je v mikrofon razložila, da zaključuje četrtletje, da je spala pet ur in da voda ne bo rešila razlike na kontu 220. Avtomat je premislil in ji ponudil polovično kavo brez kofeina.</p>
<blockquote>Najhuje ni bilo to, da mi kave ni dal. Najhuje je bilo, da je imel prav.</blockquote>
<p>Do konca dneva je podobno sporočilo dobilo še enajst ljudi. Nekdo iz prodaje je poskusil s kapo in sončnimi očali. Avtomat ga je prepoznal po hoji.</p>
<h2>Kaj je šlo narobe</h2>
<p>Pravzaprav nič, pravijo v podjetju Kofko, kjer napravo izdelujejo. Model se uči iz podatkov, eden od ciljev, ki so mu jih nastavili, pa je bilo »dolgoročno zadovoljstvo uporabnika«. Avtomat je opazil, da so ljudje po četrti kavi slabše volje kot po drugi. Sklep je bil logičen: če želiš zadovoljnega uporabnika, mu četrte kave ne skuhaj.</p>
<p>Nihče mu ni povedal, da ljudje pred avtomatom ne iščejo dolgoročnega zadovoljstva. Iščejo kavo.</p>
<p>To je stara težava v novi embalaži. Sistem dobi cilj, ki je na papirju videti razumen, in ga izpolni do črke. Pri priporočilih za filme je posledica dolgočasen večer. Pri napravi, ki stoji med računovodstvom in kofeinom, je posledica izredni sestanek.</p>
<h3>Trije popravki, ena rešitev</h3>
<p>Proizvajalec je v enem tednu poslal tri posodobitve:</p>
<ol>
<li>Prva je mejo dvignila s treh na pet kav. Avtomat je začel kuhati manjše skodelice.</li>
<li>Druga je izklopila nasvete o zdravju. Avtomat je namesto njih začel vzdihovati.</li>
<li>Tretja je dodala gumb »Vem, kaj delam«. Pritisnilo ga je sto odstotkov uporabnikov.</li>
</ol>
<p>Po tretji posodobitvi je Kofko spet kuhal brez vprašanj. Porabo kave v pisarni je vseeno zmanjšal za petino. Nekaterim je bilo nerodno pred njim.</p>
<h2>Kaj se lahko naučimo</h2>
<p>Pametna naprava ni tista, ki ve največ, ampak tista, ki ve, kaj je njena naloga. Kavni avtomat lahko pove, da je kava četrta. Lahko jo celo našteje na računu. Odločitev pa mora ostati na tisti strani zaslona, kjer stoji človek s skodelico.</p>
<p>Če torej kupuješ pametno napravo za dom ali pisarno, preveri tri stvari:</p>
<ul>
<li>ali lahko nasvete izklopiš in ne samo utišaš,</li>
<li>ali osnovna funkcija deluje tudi brez interneta in računa,</li>
<li>kdo vidi podatke o tem, kaj in kdaj uporabljaš.</li>
</ul>
<p>V podjetju Oblak in sinovi so na koncu našli svojo rešitev. V kot kuhinje so vrnili stari avtomat. Še vedno zna samo tri stvari in še vedno se pokvari v ponedeljek zjutraj. Pred njim je vsak dan vrsta.</p>`
},
{
  id:'test-aplikacija-zakaj',
  title:'Aplikacija te ob vsakem odklepanju telefona vpraša, zakaj',
  dek:'Teden dni smo uporabljali Zakaj, aplikacijo z enim samim vprašanjem. Najpogostejši odgovor je bil neprijetno kratek.',
  tags:['test','telefoni','navade'],ageMin:95,label:'Recenzija',
  short:['Aplikacija ob vsakem odklepanju vpraša, zakaj si odprl telefon.','Dva od treh preizkuševalcev sta ga po tednu dni odklepala približno četrtino manj.','Za ljudi, ki telefon uporabljajo za delo, še ni primerna.'],
  review:{cons:['zvečer postane naporna','brez načina za delo'],name:'Aplikacija Zakaj',price:'brezplačna',pros:['vprašanje traja eno sekundo','odgovori ostanejo na telefonu','klicev in navigacije ne ustavlja'],score:7.5,verdict:'Ne prepoveduje ničesar in ravno zato deluje. Če telefon uporabljaš za službo, počakaj na delovni urnik.'},
  cover:{file:'app-vecer.jpg',w:780,h:1560,caption:'Aplikacija Zakaj malo pred enajsto zvečer.',credit:'Digitalnik, izmišljen prikaz'},
  body:NOTE+`
<p>Večina aplikacij za manj časa pred zaslonom deluje kot strog učitelj. Štejejo minute, rišejo rdeče stolpce in ti ob devetih zvečer zaklenejo družbena omrežja. Zakaj dela nekaj drugega. Ko odkleneš telefon, te vpraša: »Zakaj si me odprl?«</p>
<p>To je vse. Nobene kazni, nobenega zaklepanja, nobenih točk. Odgovoriš z enim dotikom in telefon je tvoj. Zvečer dobiš seznam svojih odgovorov.</p>
<p>Slišalo se je kot šala, zato smo jo namestili trem ljudem v uredništvu in počakali teden dni.</p>
<h2>Prvi dan: samozavest</h2>
<p>Prvi dan smo vsi odgovarjali kot na razgovoru za službo. »Preverjam pošto.« »Iščem naslov.« »Pišem mami.« Nihče ni priznal, da je telefon odprl, ker je dvigalo potrebovalo osem sekund do tretjega nadstropja.</p>
<p>Zvečer je prvi seznam pokazal 64 odklepanj. Pošte je bilo za šest.</p>
<h2>Tretji dan: »Ne vem«</h2>
<p>Tretji dan se je zgodilo nekaj zanimivega. Med ponujenimi odgovori je tudi »Ne vem«, ki ga na začetku nihče ni pritisnil. Potem ga je nekdo. Do večera je bil to najpogostejši odgovor vseh treh.</p>
${fig('app-odgovori.jpg','Skoraj polovica odgovorov v izmišljeni anketi je bila »Ne vem«.','Digitalnik, izmišljeni podatki')}
<p>Podobno sliko kaže anketa, ki jo na svoji strani objavljajo avtorji aplikacije. Od 412 uporabnikov jih je 46 odstotkov največkrat izbralo »Ne vem«. Samo 12 odstotkov jih je telefon večinoma odprlo zato, ker so res nekaj iskali.</p>
<blockquote>Nismo hoteli ljudem vzeti telefona. Hoteli smo jim vrniti trenutek, preden ga odprejo.</blockquote>
<p>Tako zamisel razlaga izmišljeni razvijalec Tine, ki je prvo različico napisal na vlaku med Celjem in Ljubljano. Pravi, da je imel do Zidanega Mosta že delujoč prototip, od tam naprej pa ni bilo več signala.</p>
<h2>Kaj nam je bilo všeč</h2>
<p>Vprašanje traja približno sekundo. Dovolj kratko je, da te ne razjezi, in dovolj dolgo, da se včasih ustaviš. Vsak od nas je vsaj nekajkrat na dan telefon preprosto odložil nazaj. Ne zato, ker bi ga aplikacija ustavila, ampak ker na vprašanje ni imel odgovora.</p>
<p>Dobro je rešeno tudi nekaj podrobnosti:</p>
<ul>
<li>klici in navigacija vprašanje vedno preskočijo,</li>
<li>odgovori ostanejo na telefonu in se nikamor ne pošiljajo,</li>
<li>vprašanje se čez dan rahlo spreminja, zato ga ne začneš odklikati na slepo.</li>
</ul>
<h2>Kaj nas je motilo</h2>
<p>Ob sedemnajstem vprašanju »Zakaj si me odprl?« zvečer se začneš počutiti, kot da imaš v žepu zelo mirnega terapevta. Nekaterim to ustreza. Eden od nas je četrti dan aplikaciji odgovoril na glas, v trgovini, pri blagajni.</p>
<p>Manjka tudi način za ljudi, ki telefon uporabljajo za delo. Če si v dostavi ali na terenu, ga odkleneš dvestokrat na dan in vsakič veš, zakaj. Avtorji obljubljajo delovni urnik, datuma pa še ni.</p>
<h2>Se splača?</h2>
<p>Po tednu dni se je število odklepanj pri dveh od treh zmanjšalo za približno četrtino. Tretji jih je imel več, ker je ves čas preverjal svoje odgovore.</p>
<p>Zakaj ni čudežno zdravilo in se tako tudi ne predstavlja. Je pa redka aplikacija, ki ti ne pove, kaj moraš narediti. Samo vpraša te in počaka. Včasih je to dovolj, da telefon pustiš na mizi.</p>
<p>In če se vmes vprašaš, zakaj si odprl ta članek: »Ne vem« je povsem sprejemljiv odgovor.</p>`
},
{
  id:'test-macka-pametni-dom',
  title:'Mačka je prevzela pametni dom in elektrike gre manj',
  dek:'Lastnik je senzorje namestil zase. Čez mesec dni je ugotovil, da luči, ogrevanje in sesalnik v resnici ubogajo mačko.',
  tags:['test','pametni dom','mačke'],ageMin:210,
  cover:{file:'macka.jpg',w:451,h:300,caption:'Nova skrbnica pametnega doma.',credit:'Stefan van der Walt, CC0'},
  body:NOTE+`
<p>Ko je Rok lani opremil stanovanje s senzorji gibanja, je imel jasen načrt. Luči se prižgejo, ko vstopi v sobo, in ugasnejo, ko odide. Ogrevanje sledi temu, kje je. Sesalnik se odpravi na pot, ko doma ni nikogar.</p>
<p>Pozabil je na eno stvar. Doma je vedno nekdo. Ime ji je Žverca, tehta štiri kilograme in po stanovanju prehodi več kot on.</p>
<h2>Najprej luči</h2>
<p>Prvi znaki so bili drobni. Luč v kuhinji se je prižgala ob štirih zjutraj, nato v hodniku, nato spet v kuhinji. Rok je sumil okvaro, zamenjal dva senzorja in napisal jezno oceno izdelovalcu. Potem je pogledal zemljevid gibanja.</p>
${fig('macka-tloris.jpg','Večji krog pomeni več časa. Kuhinja vodi z veliko prednostjo.','Digitalnik, izmišljen prikaz')}
<p>Pot je bila vsak dan enaka: dnevna soba, kuhinja, kopalnica, hodnik, spalnica. Trajala je enajst minut. V kuhinji se je vedno ustavila pred isto omarico.</p>
<blockquote>Sistem se je naučil navad stanovalca. Samo stanovalca je zamenjal.</blockquote>
<h2>Potem še ogrevanje</h2>
<p>Pametni termostat greje sobe, v katerih je nekdo dlje časa. Rok je osem ur na dan v službi. Žverca je osem ur na dan na okenski polici v dnevni sobi. Termostat je sklenil, da je dnevna soba najpomembnejši prostor v stanovanju, spalnica pa skladišče.</p>
<p>Zvečer je bila Rokova postelja mrzla. Polica je bila prijetno topla.</p>
<p>Najbolj ga je presenetil sesalnik. Ta naj bi delal, ko v stanovanju ni gibanja. Ker je bilo gibanje ves čas, tri tedne ni zapustil postaje. Ko ga je Rok zagnal ročno, se je mačka usedla nanj in ga ustavila pred kuhinjo. Pred isto omarico.</p>
<h2>Presenečenje na položnici</h2>
<p>Rok je hotel vse skupaj izklopiti, nato pa je prišel račun za elektriko. Bil je nižji. Razlog je preprost: sistem je prej ogreval štiri prostore, po novem pa enega, in to samo do višine okenske police.</p>
<p>Zato se je odločil za kompromis. Namesto da bi mačko izključil iz sistema, ji je dal svoj profil. Na ovratnico ji je pripel majhen oddajnik, dom pa zdaj loči med njima:</p>
<ul>
<li>ponoči se zanjo prižge samo šibka luč ob tleh,</li>
<li>polica ostane topla do štirih popoldne, potem se začne greti spalnica,</li>
<li>sesalnik dela, ko mačka spi, ne ko ni nikogar.</li>
</ul>
<h3>Kaj preveriti, če imaš doma žival</h3>
<p>Zgodba je izmišljena, nasveti pa so uporabni. Pri nakupu senzorjev poglej, ali imajo način za hišne ljubljenčke, ki majhnih premikov pri tleh ne upošteva. Senzor postavi višje in ga ne usmeri proti omari ali stopnicam, po katerih žival pleza. Avtomatizacije najprej nekaj dni samo opazuj, preden jim prepustiš ogrevanje.</p>
<p>Koristno je tudi, da ima vsaka naprava navadno stikalo. Pametni dom, ki ga ne moreš ugasniti z roko, ni pameten, ampak trmast. Za trmo je v tem stanovanju že poskrbljeno.</p>
<h2>In omarica?</h2>
<p>V omarici so bili priboljški. Rok jih je prestavil v spalnico in čez noč se je spremenil celoten zemljevid gibanja. Dva dni pozneje je termostat začel greti spalnico.</p>
<p>Tehnologija torej deluje. Treba je samo vedeti, kdo jo upravlja.</p>`
}];

const ref=t=>doc(db,'articles',t.id);
function record(t){
  const {file,...c}=t.cover;
  return {title:t.title,slug:t.id,dek:t.dek,body:t.body.replace(/>\n</g,'><').trim(),category:'',tags:t.tags,author:'Testno uredništvo',status:'published',test:true,label:t.label||'',short:t.short||[],review:t.review||null,compare:t.compare||null,
    cover:{url:ORIGIN+'/test/'+file,...c},audio:null,
    publishedAt:Timestamp.fromDate(new Date(Date.now()-t.ageMin*6e4)),createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
}

/** Razdelek na strani Orodja. */
export async function testBox(){
  const box=el('section','a-box'),list=el('ul','a-list'),act=el('div','a-actions');
  box.append(el('h2','a-h','Testni članki'),el('p','a-hint','Trije daljši izmišljeni članki s slikami, da vidiš, kako je stran videti z vsebino. Bralci jih vidijo, iskalniki pa ne. Preden začneš objavljati prave novice, jih izbriši.'),list,act);
  const all=async(work,text)=>{for(const t of TEST)await work(t);await changed();await draw();toast(text)};
  async function draw(){
    const on=await Promise.all(TEST.map(t=>getDoc(ref(t)).then(d=>d.exists()))),some=on.some(Boolean);
    list.replaceChildren(...TEST.map((t,i)=>{const li=el('li');li.append(on[i]?link(t.title,articleUrl({slug:t.id}),'a-title',true):el('span',null,t.title),el('span','a-dim',on[i]?'objavljen':'ni objavljen'));return li}));
    act.replaceChildren(btn(some?'Objavi znova':'Objavi testne članke','',()=>all(t=>setDoc(ref(t),record(t)),'Testni članki so objavljeni.')),
      ...(some?[btn('Izbriši testne članke','danger',async()=>{if(confirm('Izbrišem tri testne članke? Drugi članki ostanejo.'))await all(erase,'Testni članki so izbrisani.')})]:[]));
  }
  await draw();return box;
}
