// Registrirani bralci: iskanje, blokada in vloga urednika
import {el,fmtDateTime} from '../util.js';
import {db,doc,collection,getDocs,updateDoc,query,where,orderBy,limit,startAfter,norm,many,setBan} from './api.js';
import {head,btn,busy,toast} from './ui.js';

const PER=50,U=()=>collection(db,'users');
export async function renderUsers(page,{user}){
  page.append(head('Uporabniki'),el('p','a-dim','Urednik lahko piše in ureja članke, prvo stran in komentarje. Rubrik, uporabnikov in nastavitev ne vidi.'));
  const bar=el('div','a-filters'),q=el('input','in'),box=el('div','a-table'),more=el('p','a-more');
  q.type='search';q.placeholder='Išči po začetku e-poštnega naslova';q.setAttribute('aria-label','Išči po e-pošti');q.autocapitalize='off';bar.append(q);page.append(bar,box,more);
  let next=null,rows=[],turn=0,timer=0;
  async function load(reset){
    const my=++turn,v=q.value.trim().toLowerCase();if(reset){rows=[];next=null}
    let l;
    if(v){l=await many(U(),where('email','>=',v),where('email','<',v+'\uf8ff'),orderBy('email'),limit(PER));if(my===turn)next=null}
    else{const s=await getDocs(query(U(),orderBy('createdAt','desc'),...(next?[startAfter(next)]:[]),limit(PER)));if(my!==turn)return;next=s.docs.length===PER?s.docs[PER-1]:null;l=s.docs.map(norm)}
    if(my!==turn)return;
    rows.push(...l);draw();
  }
  function draw(){
    more.replaceChildren(...(next?[btn('Naloži starejše','',()=>load())]:[]));
    if(!rows.length){box.replaceChildren(el('div','a-empty',q.value?'Nihče nima takega naslova.':'Še ni registriranih bralcev.'));return}
    const t=el('table'),b=el('tbody');t.innerHTML='<thead><tr><th>Ime</th><th>E-pošta</th><th>Registracija</th><th><span class="sr">Dejanja</span></th></tr></thead>';
    b.append(...rows.map(line));t.append(b);box.replaceChildren(t);
  }
  function line(u){
    const tr=el('tr'),n=el('td',null,u.displayName||'–'),act=el('div','a-row-actions'),cell=el('td'),ed=u.role==='urednik';
    if(ed)n.append(' ',el('span','a-badge published','Urednik'));if(u.banned)n.append(' ',el('span','a-badge flag','Blokiran'));
    act.append(btn(ed?'Odvzemi vlogo':'Dodaj med urednike','small',async()=>{
      if(!confirm(ed?`${u.email} ne bo več mogel urejati člankov. Nadaljujem?`:`${u.email} bo lahko pisal in urejal vse članke. Nadaljujem?`))return;
      try{await updateDoc(doc(db,'users',u.id),{role:ed?'':'urednik'})}
      catch(e){if(e.code==='permission-denied')throw new Error('Za urednike moraš najprej objaviti nova pravila baze. Navodila so v Orodja → Stanje strani.');throw e}
      u.role=ed?'':'urednik';draw();toast(ed?'Vloga je odvzeta.':'Dodano. Nadzorna plošča je v meniju pod sliko računa, ko se urednik znova prijavi.');
    }),btn(u.banned?'Odblokiraj':'Blokiraj','small '+(u.banned?'':'danger'),async()=>{
      if(!u.banned&&!confirm(`${u.email} ne bo več mogel komentirati. Nadaljujem?`))return;
      await setBan(u.id,!u.banned);u.banned=!u.banned;draw();
    }));
    if(u.id===user.uid)act.replaceChildren(el('span','a-dim','to si ti'));
    tr.append(n,el('td','a-dim',u.email||''),el('td','a-dim',fmtDateTime(u.createdAt)),cell);cell.append(act);return tr;
  }
  q.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>busy(q,()=>load(true)),250)});
  await load(true);
}
