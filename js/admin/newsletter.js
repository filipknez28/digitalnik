// Novičnik: naročniki, osnutki in pošiljanje pisem (strežnik: api/pisma.mjs)
import {el,fmtDateTime,sklon} from '../util.js';
import {server} from './api.js';
import {head,btn,link,field,ask,toast,articles,pick,download,errText} from './ui.js';

const api=(delo,data)=>server('/api/pisma',{delo,...data});
const people=n=>sklon(n,'naročnik','naročnika','naročniki','naročnikov'),to=n=>sklon(n,'naročniku','naročnikoma','naročnikom','naročnikom');
const STOP={
  kvota:'Dnevna količina pri ponudniku e-pošte je porabljena. Jutri odpri to stran in klikni »Nadaljuj pošiljanje«; nihče ne dobi pisma dvakrat.',
  nastavitev:'Pošiljanje ni pravilno nastavljeno. Preveri ključ RESEND_API_KEY na Vercelu in domeno pri storitvi Resend.',
  zacasno:'Ponudnik e-pošte se trenutno ne odziva. Čez nekaj minut klikni »Nadaljuj pošiljanje«.',
  prazno:'Pismo je prazno. Dodaj vsaj en objavljen članek ali uvod.',
  brez:'Potrjenih naročnikov še ni.'
};
/** Minute kot besedilo: 90 → 1,5 ure, 1440 → 1 dan. */
export const before=m=>m%1440?`${(m/60).toLocaleString('sl-SI',{maximumFractionDigits:1})} h`:sklon(m/1440,'dan','dneva','dnevi','dni');
const SHOWN=100;
const wait=ms=>new Promise(r=>setTimeout(r,ms));

export async function renderNewsletter(page,{guard}){
  const d=await api('pregled');let cur=null,names=null,term=''; // names: naloženi naslovi {list,wait}; cur: odprt osnutek {id,subject,intro,articles:[{id,title}]}
  page.append(head('Novičnik',btn('Novo pismo','solid',()=>open(null))));
  if(!d.ready)page.append(el('div','a-note','Pošiljanje še ni vklopljeno: na Vercelu manjka ključ RESEND_API_KEY. Pisma lahko že pišeš, obrazec za prijavo pa se bralcem pokaže, ko ključ dodaš. Navodila so v datoteki README.'));
  const work=el('div'),list=el('section','a-box'),subs=el('section','a-box');page.append(work,list,subs);

  /* pošiljanje: strežnik pošlje skupino, plošča ga kliče, dokler ni konec */
  async function send(id,say){
    for(let tries=0;;){
      const r=await api('poslji',{id});
      if(r.stop==='zacasno'&&++tries<4){await wait(2500*tries);continue}
      if(r.stop){await refresh();throw new Error(STOP[r.stop])}
      tries=0;say(`Poslano: ${r.sent} od ${r.total}`);
      if(r.state==='poslano'){await refresh();toast(`Pismo je poslano: ${to(r.sent)}.`);return}
      await wait(300);
    }
  }
  async function refresh(){Object.assign(d,await api('pregled'));if(names)names=await api('naslovi');draw()}
  async function drop(email){const {had}=await api('odstrani',{email});toast(had?'Naslov je izbrisan.':'Tega naslova ni na seznamu.',had?'ok':'err');await refresh()}

  /* seznam naslovov se naloži šele na klik, ker prebere vsakega naročnika */
  function addresses(){
    const box=el('div'),ul=el('ul','a-list'),more=el('p','a-hint'),find=field({label:'Poišči naslov',type:'search',value:term});
    const all=[...names.wait.map(x=>[...x,true]),...names.list].sort((a,b)=>new Date(b[1])-new Date(a[1]));
    const show=()=>{
      term=find.value;const t=term.trim().toLowerCase(),l=all.filter(x=>x[0].includes(t));
      ul.replaceChildren(...l.slice(0,SHOWN).map(([email,at,waits])=>{
        const li=el('li'),r=el('span','a-row-actions');
        r.append(btn('Odstrani','small danger',async()=>{if(confirm(`Izbrišem ${email} s seznama?`))await drop(email)},'Odstrani '+email));
        li.append(el('span','a-badge '+(waits?'':'published'),waits?'Čaka na potrditev':'Potrjen'),el('span','a-title',email),el('span','a-dim',fmtDateTime(at)),r);return li;
      }));
      more.textContent=!all.length?'Prijav še ni.':!l.length?'Tega naslova ni na seznamu.':l.length>SHOWN?`Prikazanih je zadnjih ${SHOWN} od ${l.length}. Ostale najdeš z iskanjem.`:'';
    };
    find.input.addEventListener('input',show);show();
    if(all.length>10)box.append(find.node);box.append(ul,more);return box;
  }

  function draw(){
    const ul=el('ul','a-list');
    list.replaceChildren(el('h2','a-h','Pisma'),d.letters.length?ul:el('p','a-dim','Pisem še ni. Prvo sestaviš z gumbom »Novo pismo«.'));
    ul.append(...d.letters.map(l=>{
      const li=el('li'),r=el('span','a-row-actions'),s=l.state,note=el('span','a-dim',s==='osnutek'?fmtDateTime(l.at):s==='caka'?(l.prej?`samodejno, ${before(l.prej)} pred objavo`:'samodejno ob objavi'):s==='poslano'?`${fmtDateTime(l.sentAt)}, ${to(l.sent)}`:`poslano ${l.sent} od ${l.total}`);
      li.append(el('span','a-badge '+(s==='poslano'?'published':s==='posiljam'?'flag':''),{osnutek:'Osnutek',caka:'Obvestilo',posiljam:'Ni končano',poslano:'Poslano'}[s]),el('span','a-title',l.subject||'(brez zadeve)'),note,r);
      if(s==='osnutek')r.append(btn('Uredi','small',()=>open(l)),btn('Izbriši','small danger',async()=>{if(!confirm('Izbrišem osnutek?'))return;await api('brisi',{id:l.id});if(cur&&cur.id===l.id)close();await refresh()}));
      else if(s==='caka')r.append(link('Odpri članek','#/uredi/'+l.articles[0],'btn small'),btn('Prekliči','small danger',async()=>{if(!confirm('Naročniki o tem članku ne bodo obveščeni. Prekličem?'))return;await api('brisi',{id:l.id});await refresh()}));
      else if(s==='posiljam')r.append(btn('Nadaljuj pošiljanje','small solid',()=>send(l.id,t=>{note.textContent=t})));
      else r.append(btn('Uporabi znova','small',()=>open({...l,id:''})));
      return li;
    }));
    const acts=el('div','a-actions');
    acts.append(btn(names?'Skrij naslove':'Pokaži naslove','small',async()=>{names=names?null:await api('naslovi');term='';draw()}),btn('Prenesi seznam','small',async()=>{const {list:x}=await api('naslovi');download('narocniki.csv','e-naslov,potrjeno\n'+x.map(r=>r.join(',')).join('\n'))}),
      btn('Odstrani naslov','small',async()=>{
        const v=await ask({title:'Odstrani naročnika',ok:'Odstrani',danger:true,text:'Za bralca, ki te prosi za izbris. Sicer se vsak odjavi sam, s povezavo v pismu.',fields:{email:{label:'E-poštni naslov',type:'email'}}});
        if(v)await drop(v.email);
      }));
    subs.replaceChildren(el('h2','a-h',people(d.n)),el('p','a-hint',(d.wait?`Na potrditev čaka še ${d.wait}. `:'')+'Naročnik je, kdor je prijavo potrdil s povezavo v e-pošti. Seznam občasno prenesi na računalnik, ker ga v varnostni kopiji člankov ni.'),acts);
    if(names)subs.append(addresses());
  }

  function close(){cur=null;guard(()=>false);work.replaceChildren()}
  async function open(l){
    if(cur&&cur.dirty&&!confirm('Odprto pismo še ni shranjeno. Vseeno ga zaprem?'))return;
    const all=await articles('',300),find=id=>all.find(a=>a.id===id)||{id,title:'(članek ni več objavljen)'};
    // novo pismo se začne s članki, objavljenimi po zadnjem poslanem (samodejna obvestila ne štejejo)
    const last=Math.max(0,...d.letters.filter(x=>x.sentAt&&!x.auto).map(x=>new Date(x.sentAt).getTime())),fresh=all.filter(a=>a.kind!=='page'&&!a.test&&new Date(a.publishedAt).getTime()>last).slice(0,5);
    const me=cur={id:l&&l.id||'',items:l?l.articles.map(find):fresh,dirty:false};
    const f=el('section','a-box'),grid=el('div','lay'),left=el('div'),right=el('div','lay-prev'),view=el('div','nl-pregled'),frame=el('iframe'),ol=el('ol','a-orders'),state=el('p','a-hint');
    const subject=field({label:'Zadeva',value:l?l.subject:'',max:150,hint:'Prazno: naslov glavnega članka.'}),intro=field({label:'Uvod (ni obvezen)',type:'textarea',rows:5,value:l?l.intro:'',max:5000,hint:'Nekaj stavkov bralcem. Prazna vrstica naredi nov odstavek, naslov https:// postane povezava.'});
    const data=()=>({subject:subject.value,intro:intro.value,articles:me.items.map(a=>a.id)});
    frame.title='Predogled pisma';frame.setAttribute('sandbox','allow-popups');state.setAttribute('role','status');
    let timer=0,turn=0;
    const show=async()=>{const my=++turn;try{const {html}=await api('predogled',{pismo:data()});if(my===turn)frame.srcdoc=html.replace('<head>','<head><base target="_blank">')}catch(e){if(my===turn)state.textContent=errText(e)}};
    const changed=()=>{me.dirty=true;state.textContent='';clearTimeout(timer);timer=setTimeout(show,500)};
    const rows=()=>ol.replaceChildren(...me.items.map((a,i)=>{
      const li=el('li','a-order'),move=n=>{const [x]=me.items.splice(i,1);me.items.splice(n,0,x);rows();changed()};
      const up=btn('↑','ico',()=>move(i-1),'Premakni gor'),down=btn('↓','ico',()=>move(i+1),'Premakni dol');up.disabled=!i;down.disabled=i===me.items.length-1;
      const t=el('span','t',a.title);if(!i)t.append(el('span','a-dim',' (glavni)'));
      li.append(t,up,down,btn('✕','ico',()=>{me.items.splice(i,1);rows();changed()},'Odstrani iz pisma'));return li;
    }));
    async function save(){
      const sent=JSON.stringify(data()),r=await api('shrani',{id:me.id,pismo:data()});me.id=r.id;
      if(JSON.stringify(data())===sent)me.dirty=false;
    }
    const add=btn('Dodaj članek','small',async()=>{
      if(me.items.length>=12)throw new Error('V pismu je lahko največ 12 člankov.');
      const a=await pick('Dodaj članek');if(!a)return;
      if(me.items.some(x=>x.id===a.id))throw new Error('Ta članek je že v pismu.');
      me.items.push(a);rows();changed();
    });
    const acts=el('div','a-actions');
    acts.append(btn('Shrani osnutek','small',async()=>{await save();await refresh();state.textContent='Shranjeno.'}),
      btn('Pošlji preizkus meni','small',async()=>{const r=await api('preizkus',{pismo:data()});if(r.stop)throw new Error(r.stop==='zacasno'?'Ponudnik e-pošte se trenutno ne odziva. Poskusi čez nekaj minut.':STOP[r.stop]);toast('Preizkus je poslan na tvoj naslov.')}),
      btn('Pošlji naročnikom','small solid',async()=>{
        if(!d.ready)throw new Error(STOP.nastavitev);
        if(!d.n)throw new Error(STOP.brez);
        await save();await refresh();
        const v=await ask({title:'Pošljem pismo?',ok:'Pošlji naročnikom',text:`Dobi ga ${to(d.n)}. Poslanega pisma ni mogoče preklicati. Okno pusti odprto, dokler se pošiljanje ne konča.`});
        if(!v)return;
        // med pošiljanjem urejanje ni več mogoče; če se ustavi, se nadaljuje s seznama
        const id=me.id;close();const p=el('p','a-note','Pošiljam …');p.setAttribute('role','status');work.append(p);
        try{await send(id,t=>{p.textContent=t})}finally{p.remove()}
      }),btn('Zapri','small',()=>{if(!me.dirty||confirm('Pismo še ni shranjeno. Vseeno ga zaprem?'))close()}));
    subject.input.addEventListener('input',changed);intro.input.addEventListener('input',changed);
    left.append(subject.node,intro.node,el('span','f-label','Članki'),ol,add,acts,state);view.append(frame);right.append(view);grid.append(left,right);
    f.append(el('h2','a-h',me.id?'Osnutek':'Novo pismo'),grid);work.replaceChildren(f);
    guard(()=>!!cur&&cur.dirty);rows();show();f.scrollIntoView({block:'start'});
  }
  draw();
}
