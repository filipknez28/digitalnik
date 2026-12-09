// Moderiranje komentarjev
import {el,fmtDateTime} from '../util.js';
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

  let docs=[];
  const titles={},banned={};
  try{
    const [snap,arts]=await Promise.all([getDocs(query(collection(db,'comments'),orderBy('createdAt','desc'),limit(200))),listArticles().catch(()=>[])]);
    docs=snap.docs.map(d=>({...d.data(),id:d.id}));
    arts.forEach(a=>titles[a.id]=a.title);
    // stanje blokade za vse avtorje naenkrat (vzporedno), da je izris takojšen
    const uids=[...new Set(docs.map(c=>c.uid).filter(Boolean))];
    await Promise.all(uids.map(async uid=>{
      try{const s=await getDoc(doc(db,'users',uid));banned[uid]=!!(s.exists()&&s.data().banned)}catch(e){banned[uid]=false}
    }));
  }catch(e){console.warn(e);list.innerHTML='';list.appendChild(el('p','a-dim','Komentarjev ni bilo mogoče naložiti ('+(e.code||e.message)+').'));return}

  /** Gumb med klicem onemogočen; ob napaki opozori, sicer znova izriše seznam. */
  async function act(btn,fn){
    btn.disabled=true;
    try{await fn();draw()}
    catch(e){console.warn(e);alert('Ni uspelo ('+(e.code||e.message)+').');btn.disabled=false}
  }

  function card(c){
    const box=el('article','a-comment'+(c.status==='hidden'?' hidden':''));
    const top=el('div','a-ctop');
    top.appendChild(el('b',null,c.authorName||'Bralec'));
    top.appendChild(el('span','a-dim',fmtDateTime(c.createdAt)));
    if(c.status==='hidden')top.appendChild(el('span','a-badge draft','Skrit'));
    if((c.reports||0)>0)top.appendChild(el('span','a-badge flag','Prijav: '+c.reports));
    if(banned[c.uid])top.appendChild(el('span','a-badge flag','Avtor blokiran'));
    box.appendChild(top);
    const on=el('div','a-dim','pod: ');
    const lk=el('a',null,titles[c.articleId]||c.articleId);lk.href='#/uredi/'+c.articleId;on.appendChild(lk);
    box.appendChild(on);
    box.appendChild(el('p','a-ctext',c.text||''));

    const acts=el('div','a-row-actions');
    const hide=el('button','btn small',c.status==='hidden'?'Obnovi':'Skrij');
    hide.addEventListener('click',()=>act(hide,async()=>{
      const next=c.status==='hidden'?'visible':'hidden';
      await updateDoc(doc(db,'comments',c.id),{status:next});c.status=next;
    }));
    acts.appendChild(hide);
    if((c.reports||0)>0){
      const clr=el('button','btn small','Počisti prijave');
      clr.addEventListener('click',()=>act(clr,async()=>{
        await updateDoc(doc(db,'comments',c.id),{reports:0,reportedBy:[]});c.reports=0;c.reportedBy=[];
      }));
      acts.appendChild(clr);
    }
    const del=el('button','btn small danger','Izbriši');
    del.addEventListener('click',()=>{
      if(!confirm('Trajno izbrišem komentar?'))return;
      act(del,async()=>{await deleteDoc(doc(db,'comments',c.id));docs=docs.filter(x=>x.id!==c.id)});
    });
    acts.appendChild(del);
    if(c.uid){
      const b=!!banned[c.uid];
      const ban=el('button','btn small danger',b?'Odblokiraj avtorja':'Blokiraj avtorja');
      ban.addEventListener('click',()=>{
        if(!b&&!confirm('Blokiram avtorja »'+(c.authorName||'')+'«? Ne bo mogel več komentirati.'))return;
        act(ban,async()=>{await updateDoc(doc(db,'users',c.uid),{banned:!b});banned[c.uid]=!b});
      });
      acts.appendChild(ban);
    }
    box.appendChild(acts);
    return box;
  }

  function draw(){
    let rows=docs;
    if(filter==='prijavljeni')rows=docs.filter(c=>(c.reports||0)>0).sort((a,b)=>(b.reports||0)-(a.reports||0));
    if(filter==='skriti')rows=docs.filter(c=>c.status==='hidden');
    list.innerHTML='';
    if(!rows.length){list.appendChild(el('div','a-empty',filter==='vsi'?'Še ni komentarjev.':'Ni komentarjev v tem pogledu.'));return}
    rows.forEach(c=>list.appendChild(card(c)));
  }
  draw();
}
