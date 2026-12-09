// Moderiranje komentarjev
import {el,relTime,fmtDateTime} from '../util.js';
import {db,collection,getDocs,query,orderBy,limit,updateDoc,deleteDoc,doc,getDoc} from '../firebase.js';
import {listArticles} from './api.js';

export async function renderComments(host,filter='vsi'){
  host.innerHTML='';
  const bar=el('div','a-bar');bar.appendChild(el('h1',null,'Komentarji'));host.appendChild(bar);
  const tabs=el('div','a-tabs');
  [['vsi','Vsi'],['prijavljeni','Prijavljeni'],['skriti','Skriti']].forEach(([k,t])=>{
    const a=el('a',null,t);a.href='#/komentarji'+(k==='vsi'?'':'?f='+k);if(k===filter)a.setAttribute('aria-current','true');tabs.appendChild(a);
  });
  host.appendChild(tabs);
  const list=el('div','a-comments');host.appendChild(list);
  list.appendChild(el('p','a-dim','Nalagam …'));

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
      hide.addEventListener('click',async()=>{c.status=c.status==='hidden'?'visible':'hidden';await updateDoc(doc(db,'comments',c.id),{status:c.status});draw()});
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
      card.appendChild(acts);list.appendChild(card);
    }
  }
  draw();
}
