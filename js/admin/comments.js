// Komentarji: pregled prijavljenih, skrivanje z razlogom, izbris in blokade
import {el,fmtDateTime,sklon} from '../util.js';
import {db,doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,query,where,orderBy,limit,startAfter,serverTimestamp,Timestamp,many,norm,ms,setBan} from './api.js';
import {head,btn,link,ask,toast,articles} from './ui.js';
import {alertButton} from './alerts.js';

const C=()=>collection(db,'comments'),PER=40;
export async function renderComments(page,{params,role}){
  const f=['prijavljeni','skriti','ip'].includes(params.get('f'))?params.get('f'):'vsi';
  page.append(head('Komentarji',alertButton()));
  const tabs=el('nav','a-tabs');tabs.setAttribute('aria-label','Prikaz komentarjev');
  [['vsi','Vsi'],['prijavljeni','Prijavljeni'],['skriti','Skriti'],...(role==='admin'?[['ip','Blokirana omrežja']]:[])].forEach(([k,t])=>{const a=link(t,'#/komentarji'+(k==='vsi'?'':'?f='+k));if(k===f)a.setAttribute('aria-current','page');tabs.append(a)});
  page.append(tabs);
  if(f==='ip'&&role==='admin')return bans(page);
  if(f==='prijavljeni')page.append(el('p','a-dim','Komentar, ki ga prijavijo trije bralci, se skrije sam, dokler ga ne pregledaš.'));
  const list=el('div'),more=el('p','a-more');page.append(list,more);

  const title=new Map(),slug=new Map(),banned=new Map();
  articles('',300).then(l=>{l.forEach(a=>{title.set(a.id,a.title);slug.set(a.id,a.slug)});page.querySelectorAll('[data-a]').forEach(name)}).catch(e=>console.warn(e));
  const name=a=>{a.textContent=title.get(a.dataset.a)||'članek';a.href=slug.has(a.dataset.a)?`/clanek/${slug.get(a.dataset.a)}#komentarji`:'#/uredi/'+a.dataset.a};
  let next=null;
  async function load(){
    let l;
    if(f==='vsi'){
      const s=await getDocs(query(C(),orderBy('createdAt','desc'),...(next?[startAfter(next)]:[]),limit(PER)));
      l=s.docs.map(norm);next=s.docs.length===PER?s.docs[PER-1]:null;
    }else l=f==='prijavljeni'?await many(C(),where('reports','>',0),orderBy('reports','desc'),limit(200)):(await many(C(),where('status','==','hidden'),limit(300))).sort((a,b)=>ms(b.createdAt)-ms(a.createdAt));
    if(role==='admin')await Promise.all([...new Set(l.map(c=>c.uid))].filter(u=>u&&!banned.has(u)).map(u=>getDoc(doc(db,'bans',u)).then(s=>banned.set(u,s.exists()))));
    if(!list.children.length&&!l.length)list.append(el('div','a-empty',{vsi:'Še ni komentarjev.',prijavljeni:'Ni prijavljenih komentarjev.',skriti:'Ni skritih komentarjev.'}[f]));
    list.append(...l.map(card));
    more.replaceChildren(...(next?[btn('Naloži starejše','',load)]:[]));
  }
  function card(c){
    const box=el('article','a-comment');
    const draw=()=>{
      const hidden=c.status==='hidden',held=!hidden&&c.reports>=3,off=banned.get(c.uid);
      box.classList.toggle('hidden',hidden);
      const top=el('div','a-ctop'),on=el('div','a-dim'),a=el('a'),acts=el('div','a-row-actions');
      top.append(el('b',null,c.authorName||'Bralec'),el('span','a-dim',fmtDateTime(c.createdAt)),...(c.staff?[el('span','a-badge published','Uredništvo')]:[]),...(hidden?[el('span','a-badge','Skrit')]:[]),
        ...(c.reports>0?[el('span','a-badge flag',sklon(c.reports,'prijava','prijavi','prijave','prijav'))]:[]),...(held?[el('span','a-badge','Začasno skrit')]:[]),...(off?[el('span','a-badge flag','Avtor je blokiran')]:[]));
      a.dataset.a=c.articleId;a.target='_blank';a.rel='noopener';name(a);on.append(c.parentId?'odgovor pod: ':'pod: ',a);
      const set=async(data,text)=>{await updateDoc(doc(db,'comments',c.id),data);Object.assign(c,data);draw();toast(text)};
      if(hidden)acts.append(btn('Prikaži spet','small',()=>set({status:'visible',modReason:'',modAt:serverTimestamp(),reports:0,reportedBy:[]},'Komentar je spet viden.')));
      else acts.append(btn('Skrij','small',async()=>{
        const v=await ask({title:'Skrijem komentar?',ok:'Skrij',fields:{why:{label:'Razlog (vidi ga avtor komentarja)',max:200,placeholder:'npr. žaljivka'}}});
        if(v)await set({status:'hidden',modReason:v.why,modAt:serverTimestamp()},'Komentar je skrit.');
      }));
      if(c.reports>0&&!hidden)acts.append(btn(held?'V redu je, prikaži':'V redu je, počisti prijave','small',()=>set({reports:0,reportedBy:[]},'Prijave so počiščene.')));
      acts.append(btn('Izbriši','small danger',async()=>{if(!confirm('Komentar izbrišem za vedno?'))return;await deleteDoc(doc(db,'comments',c.id));box.remove();toast('Izbrisano.')}));
      if(role==='admin'&&!c.staff)acts.append(btn(off?'Odblokiraj avtorja':'Blokiraj avtorja','small danger',async()=>{
        if(!off&&!confirm(`»${c.authorName||'Bralec'}« s tem računom ne bo več mogel komentirati. Nadaljujem?`))return;
        await setBan(c.uid,!off);banned.set(c.uid,!off);list.querySelectorAll('article').forEach(x=>x.draw());toast(off?'Avtor spet lahko komentira.':'Avtor je blokiran.');
      }),btn('Blokiraj omrežje','small danger',()=>banIp(c)));
      box.replaceChildren(top,on,el('p','a-ctext',c.text||''),...(hidden&&c.modReason?[el('p','a-hint','Razlog: '+c.modReason)]:[]),acts);
    };
    box.draw=draw;draw();return box;
  }
  await load();
}

/** Blokada omrežja: vidimo samo zgoščeno vrednost (HMAC), nikoli pravega IP-naslova. */
async function banIp(c){
  const m=await getDoc(doc(db,'commentMeta',c.id));
  if(!m.exists()||!m.data().ipHash){toast('Omrežje pri tem komentarju ni več shranjeno (hranimo ga 30 dni).','err');return}
  const v=await ask({title:'Blokiram omrežje?',danger:true,ok:'Blokiraj',text:'S tega omrežja ne bo mogel komentirati nihče, z nobenim računom. V šoli ali podjetju to zadene vse uporabnike.',
    fields:{days:{label:'Koliko dni',type:'select',options:[[7,'7 dni'],[30,'30 dni'],[90,'90 dni'],[365,'eno leto']],value:30},why:{label:'Razlog (samo zate)',max:200}}});
  if(!v)return;
  await setDoc(doc(db,'ipbans',m.data().ipHash),{until:Timestamp.fromMillis(Date.now()+v.days*864e5),reason:v.why,commentId:c.id,createdAt:serverTimestamp()});
  toast('Omrežje je blokirano. Odblokiraš ga v zavihku »Blokirana omrežja«.');
}
async function bans(page){
  page.append(el('p','a-dim','Blokada omrežja prepreči komentiranje, ne pa branja strani. Poteče sama.'));
  const l=await many(collection(db,'ipbans'),orderBy('until','desc'),limit(200));
  if(!l.length){page.append(el('div','a-empty','Ni blokiranih omrežij.'));return}
  l.forEach(b=>{
    const on=ms(b.until)>Date.now(),box=el('article','a-comment'+(on?'':' hidden')),top=el('div','a-ctop'),acts=el('div','a-row-actions');
    top.append(el('b',null,'Omrežje '+b.id.slice(0,8)),el('span','a-dim','do '+fmtDateTime(b.until)),el('span','a-badge '+(on?'flag':''),on?'Velja':'Poteklo'));
    acts.append(btn('Odblokiraj','small',async()=>{await deleteDoc(doc(db,'ipbans',b.id));box.remove();toast('Omrežje je odblokirano.')}));
    box.append(top,el('p','a-ctext',b.reason||'Brez razloga.'),acts);page.append(box);
  });
}
