// Moderiranje komentarjev
import {el,relTime,fmtDateTime} from '../util.js';
import {db,collection,getDocs,query,orderBy,limit,updateDoc,deleteDoc,doc,getDoc,setDoc,serverTimestamp,Timestamp} from '../firebase.js';
import {listArticles} from './api.js';

export async function renderComments(host,filter='vsi'){
  host.innerHTML='';
  const bar=el('div','a-bar');bar.appendChild(el('h1',null,'Komentarji'));host.appendChild(bar);
  const tabs=el('div','a-tabs');
  [['vsi','Vsi'],['prijavljeni','Prijavljeni'],['skriti','Skriti'],['ip','Blokirani IP']].forEach(([k,t])=>{
    const a=el('a',null,t);a.href='#/komentarji'+(k==='vsi'?'':'?f='+k);if(k===filter)a.setAttribute('aria-current','true');tabs.appendChild(a);
  });
  host.appendChild(tabs);
  const list=el('div','a-comments');host.appendChild(list);
  list.appendChild(el('p','a-dim','Nalagam …'));
  if(filter==='ip')return renderBans(list);

  let docs=[],titles={},banned={};
  try{
    const [snap,arts]=await Promise.all([getDocs(query(collection(db,'comments'),orderBy('createdAt','desc'),limit(200))),listArticles().catch(()=>[])]);
    docs=snap.docs.map(d=>({...d.data(),id:d.id}));
    arts.forEach(a=>titles[a.id]=a.title);
  }catch(e){console.warn(e);list.innerHTML='';list.appendChild(el('p','a-dim','Komentarjev ni bilo mogoče naložiti ('+(e.code||e.message)+').'));return}

  async function isBanned(uid){
    if(uid in banned)return banned[uid];
    try{const s=await getDoc(doc(db,'users',uid));banned[uid]=!!(s.exists()&&s.data().banned)}catch(e){banned[uid]=false}
    return banned[uid];
  }
  async function draw(){
    let rows=docs;
    if(filter==='prijavljeni')rows=docs.filter(c=>(c.reports||0)>0).sort((a,b)=>(b.reports||0)-(a.reports||0));
    if(filter==='skriti')rows=docs.filter(c=>c.status==='hidden');
    list.innerHTML='';
    if(!rows.length){list.appendChild(el('div','a-empty',filter==='vsi'?'Še ni komentarjev.':'Ni komentarjev v tem pogledu.'));return}
    for(const c of rows){
      const card=el('article','a-comment'+(c.status==='hidden'?' hidden':''));
      const top=el('div','a-ctop');
      top.appendChild(el('b',null,c.authorName||'Bralec'));
      const t=el('span','a-dim',fmtDateTime(c.createdAt));top.appendChild(t);
      if(c.status==='hidden')top.appendChild(el('span','a-badge draft','Skrit'));
      if((c.reports||0)>0)top.appendChild(el('span','a-badge flag','Prijav: '+c.reports));
      card.appendChild(top);
      const on=el('div','a-dim','pod: ');
      const lk=el('a',null,titles[c.articleId]||c.articleId);lk.href='#/uredi/'+c.articleId;on.appendChild(lk);
      card.appendChild(on);
      card.appendChild(el('p','a-ctext',c.text||''));
      const acts=el('div','a-row-actions');
      const hide=el('button','btn small',c.status==='hidden'?'Obnovi':'Skrij');
      hide.addEventListener('click',async()=>{
        const next=c.status==='hidden'?'visible':'hidden';
        let why='';
        if(next==='hidden'){why=prompt('Razlog skritja (viden avtorju, npr. »žaljivka«). Pusti prazno, če ga ne želiš navesti:','');if(why===null)return}
        await updateDoc(doc(db,'comments',c.id),{status:next,modReason:why.trim().slice(0,200),modAt:serverTimestamp()});
        c.status=next;c.modReason=why.trim();draw();
      });
      acts.appendChild(hide);
      if((c.reports||0)>0){
        const clr=el('button','btn small','Počisti prijave');
        clr.addEventListener('click',async()=>{await updateDoc(doc(db,'comments',c.id),{reports:0,reportedBy:[]});c.reports=0;draw()});
        acts.appendChild(clr);
      }
      const del=el('button','btn small danger','Izbriši');
      del.addEventListener('click',async()=>{if(!confirm('Trajno izbrišem komentar?'))return;await deleteDoc(doc(db,'comments',c.id));docs=docs.filter(x=>x.id!==c.id);draw()});
      acts.appendChild(del);
      const b=await isBanned(c.uid);
      const ban=el('button','btn small danger',b?'Odblokiraj avtorja':'Blokiraj avtorja');
      ban.addEventListener('click',async()=>{
        if(!b&&!confirm('Blokiram avtorja »'+(c.authorName||'')+'«? Ne bo mogel več komentirati.'))return;
        await updateDoc(doc(db,'users',c.uid),{banned:!b});banned[c.uid]=!b;draw();
      });
      acts.appendChild(ban);
      const ipb=el('button','btn small danger','Blokiraj IP');
      ipb.addEventListener('click',()=>banIp(c));
      acts.appendChild(ipb);
      card.appendChild(acts);list.appendChild(card);
    }
  }
  draw();
}

/** Blokada IP: admin vidi samo zgoščeno vrednost (HMAC), ne pravega IP-ja. Velja za objavo komentarjev prek /api/comment. */
async function banIp(c){
  let m;
  try{m=await getDoc(doc(db,'commentMeta',c.id))}catch(e){alert('Zapisa ni mogoče prebrati ('+(e.code||e.message)+').');return}
  if(!m.exists()||!m.data().ipHash){alert('Za ta komentar IP ni zabeležen: objavljen je bil mimo strežnika (/api/comment še ni vključen v README, korak »Blokada IP«) ali je zapis že potekel (30 dni).');return}
  const days=parseInt(prompt('Za koliko dni blokiram IP-naslov tega avtorja (1–365)? Komentirati ne bo mogel z nobenim računom.','30'),10);
  if(!(days>=1&&days<=365))return;
  const reason=(prompt('Razlog (samo za tvojo evidenco):','')||'').trim().slice(0,200);
  try{
    await setDoc(doc(db,'ipbans',m.data().ipHash),{until:Timestamp.fromMillis(Date.now()+days*864e5),reason,commentId:c.id,createdAt:serverTimestamp()});
    alert('IP je blokiran za '+days+' dni. Odblokiraš ga v zavihku »Blokirani IP«.');
  }catch(e){alert('Blokada ni uspela ('+(e.code||e.message)+').')}
}

async function renderBans(list){
  list.innerHTML='';
  list.appendChild(el('p','a-dim','Blokada IP-ja prepreči objavo komentarjev tistemu, ki je komentar napisal, ne glede na račun. Ne prepreči branja strani. Zapisi sami potečejo.'));
  let docs;
  try{docs=(await getDocs(query(collection(db,'ipbans'),orderBy('until','desc'),limit(200)))).docs}
  catch(e){console.warn(e);list.appendChild(el('p','a-dim','Seznama ni bilo mogoče naložiti ('+(e.code||e.message)+').'));return}
  if(!docs.length){list.appendChild(el('div','a-empty','Ni blokiranih IP-jev.'));return}
  docs.forEach(d=>{
    const b=d.data(),until=b.until&&b.until.toDate?b.until.toDate():null;
    const active=until&&until.getTime()>Date.now();
    const card=el('article','a-comment'+(active?'':' hidden'));
    const top=el('div','a-ctop');
    top.appendChild(el('b',null,'IP …'+d.id.slice(0,8)));
    top.appendChild(el('span','a-dim','do '+(until?until.toLocaleDateString('sl-SI'):'?')));
    top.appendChild(el('span','a-badge '+(active?'flag':'draft'),active?'Aktivna':'Potekla'));
    card.appendChild(top);
    if(b.reason)card.appendChild(el('p','a-ctext',b.reason));
    const acts=el('div','a-row-actions');
    const un=el('button','btn small','Odblokiraj');
    un.addEventListener('click',async()=>{await deleteDoc(d.ref);card.remove()});
    acts.appendChild(un);card.appendChild(acts);list.appendChild(card);
  });
}
