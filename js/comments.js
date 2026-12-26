// Komentarji pod člankom. Seznam bere vsak (JSON s strežnika, brez Firebase); piše prijavljen bralec prek /api/comment,
// kjer strežnik preveri račun, blokade in omejitev hitrosti. Odgovori so v eni ravni.
import {el,relTime,toDate,avatar,store} from './util.js';
import {openAuth,whenAccount} from './shell.js';

const MAX=1000;
const ERR={
  ipban:'Komentiranje s tvojega omrežja je začasno onemogočeno.',
  banned:'S tem računom ni mogoče komentirati.',
  unverified:'Najprej potrdi e-poštni naslov.',
  rate:'Počakaj nekaj sekund pred naslednjim komentarjem.',
  auth:'Prijava je potekla. Prijavi se znova.',
  text:'Komentar je prazen ali predolg.',
  article:'Tega članka ni več.',
  parent:'Komentarja, na katerega odgovarjaš, ni več.',
  closed:'Komentarji pod tem člankom so zaprti.'
};

export function mountComments(host){
  const articleId=host.dataset.clanek,closed='zaprto' in host.dataset;
  const title=host.querySelector('h2'),formBox=el('div'),list=el('div');
  list.setAttribute('aria-live','off');host.replaceChildren(title,formBox,list);
  let A=null,F=null,user=null,role='',rows=[],hidden=[],mine=new Set(),failed=false,seq=0;

  async function load(){
    const my=++seq;
    try{
      const r=await fetch(`/api/page?t=komentarji&slug=${encodeURIComponent(articleId)}${user?'&sveze=1':''}`);
      if(!r.ok)throw new Error(r.status);
      const l=await r.json();let own=[];
      if(user)own=(await F.getDocs(F.query(F.collection(F.db,'comments'),F.where('articleId','==',articleId),F.where('uid','==',user.uid)))
        .catch(e=>{console.warn(e);return {docs:[]}})).docs.map(d=>({...d.data(),id:d.id}));
      if(my!==seq)return; // medtem se je začelo novejše nalaganje
      // svoj pravkar objavljen komentar bralec vidi takoj, tudi če ga predpomnjeni seznam še nima
      const has=new Set(l.map(c=>c.id));
      own.forEach(c=>{if(c.status==='visible'&&!has.has(c.id)&&!(c.reports>=3))l.push({id:c.id,name:c.authorName||'Bralec',photo:c.photoURL||'',text:c.text||'',at:(toDate(c.createdAt)||new Date()).toISOString(),...(c.staff?{staff:true}:{}),...(c.parentId?{parent:c.parentId}:{})})});
      rows=l.sort((x,y)=>x.at<y.at?-1:1);mine=new Set(own.map(c=>c.id));hidden=own.filter(c=>c.status==='hidden');failed=false;
    }catch(e){console.warn('komentarji:',e);if(my!==seq)return;failed=true}
    draw();
  }

  /* ------- seznam ------- */
  function draw(){
    title.textContent=rows.length?`Komentarji (${rows.length})`:'Komentarji';
    host.hidden=closed&&!rows.length&&!failed;
    if(failed){
      const p=el('p','dim','Komentarjev trenutno ni mogoče naložiti. '),b=el('button','linkbtn','Poskusi znova');
      b.type='button';b.addEventListener('click',load);p.append(b);list.replaceChildren(p);return;
    }
    const ids=new Set(rows.map(c=>c.id)),top=rows.filter(c=>!c.parent||!ids.has(c.parent));
    const out=top.map(c=>{
      const n=row(c),replies=rows.filter(x=>x.parent===c.id);
      if(replies.length){const box=el('div','odgovori');box.append(...replies.map(row));n.append(box)}
      return n;
    });
    // obrazložitev: avtor vidi svoje skrite komentarje in razlog
    out.push(...hidden.map(c=>{
      const b=el('div','cnote'),d=el('div');
      d.append(el('b',null,'Tvoj komentar je skrit. '),(c.modReason?'Razlog: '+c.modReason+'. ':'')+'Če se z odločitvijo ne strinjaš, nam piši (glej ');
      const a=el('a',null,'Pogoje uporabe');a.href='/pogoji';a.style.textDecoration='underline';d.append(a,').',el('p','dim',c.text||''));
      b.append(d);return b;
    }));
    if(!rows.length&&!hidden.length&&!closed)out.push(el('p','dim','Še ni komentarjev. Napiši prvega.'));
    list.replaceChildren(...out);
  }
  function row(c){
    const r=el('article','comment');r.id='k-'+c.id;
    const b=el('div'),h=el('div','head');
    const t=el('time','when',relTime(c.at));t.dateTime=c.at;
    h.append(el('b',null,c.name),...(c.staff?[el('span','ekipa','Uredništvo')]:[]),t);
    const acts=el('div','acts');
    const act=(label,fn)=>{const x=el('button',null,label);x.type='button';x.addEventListener('click',()=>fn(x));acts.append(x)};
    if(!closed)act('Odgovori',()=>reply(c,b,acts));
    if(mine.has(c.id)||role==='admin')act('Izbriši',async()=>{
      if(!confirm('Izbrišem komentar?'))return;
      try{await F.deleteDoc(F.doc(F.db,'comments',c.id));rows=rows.filter(x=>x.id!==c.id&&x.parent!==c.id);mine.delete(c.id);draw()}
      catch(e){console.warn(e);alert('Brisanje ni uspelo. Poskusi znova.')}
    });
    if(!mine.has(c.id))act('Prijavi',x=>report(c,x));
    b.append(h,el('p','text',c.text),acts);
    r.append(avatar(c.name,c.photo),b);return r;
  }
  async function report(c,btn){
    if(!user){openAuth('in');return}
    if(!user.emailVerified){alert(ERR.unverified);return}
    if(!confirm('Prijavim komentar uredništvu kot neprimeren?'))return;
    btn.disabled=true;
    try{await F.updateDoc(F.doc(F.db,'comments',c.id),{reports:F.increment(1),reportedBy:F.arrayUnion(user.uid)});btn.textContent='Prijavljeno';
      fetch('/api/obvestila',{method:'POST',keepalive:true,headers:{'content-type':'application/json'},body:JSON.stringify({id:c.id})}).catch(()=>{})} // uredništvo dobi obvestilo; prijava velja tudi brez njega
    catch(e){
      console.warn(e);
      if(e.code==='permission-denied')btn.textContent='Že prijavljeno';
      else{btn.disabled=false;btn.textContent='Prijava ni uspela, poskusi znova'}
    }
  }

  /* ------- pisanje ------- */
  function reply(c,box,acts){
    const open=list.querySelector('.cform');if(open)open.remove();
    if(!can()){formBox.scrollIntoView({block:'center'});if(!user)openAuth('in');return}
    const f=writer({label:'Odgovor za '+c.name,button:'Objavi odgovor',parentId:c.id,cancel:()=>f.remove()});
    acts.after(f);f.querySelector('textarea').focus();
  }
  const can=()=>user&&user.emailVerified&&!closed&&!A.myProfile()?.banned;
  function writer({label,button,parentId,cancel}){
    const f=el('form','cform'),lab=el('label','sr',label),t=el('textarea','in');
    t.id='c-'+(parentId||'nov');lab.htmlFor=t.id;t.maxLength=MAX;t.placeholder=parentId?label+' …':'Kaj meniš? Piši spoštljivo.';
    const bar=el('div','row'),cnt=el('span','count','0 / '+MAX),btns=el('div','deli'),msg=el('div','msg');msg.setAttribute('role','status');
    const btn=el('button','btn solid small',button);btn.type='submit';
    if(cancel){const x=el('button','btn small','Prekliči');x.type='button';x.addEventListener('click',cancel);btns.append(x)}
    btns.append(btn);bar.append(cnt,btns);f.append(lab,t,bar,msg);
    const say=(m,k)=>{msg.className='msg '+(k||'');msg.textContent=m};
    t.addEventListener('input',()=>{cnt.textContent=t.value.length+' / '+MAX});
    f.addEventListener('submit',async e=>{
      e.preventDefault();const text=t.value.trim();
      if(!text){say('Napiši komentar.','err');return}
      btn.disabled=true;say('Objavljam …');
      try{
        const r=await fetch('/api/comment',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:await user.getIdToken(),articleId,text,...(parentId?{parentId}:{})})});
        const j=await r.json().catch(()=>({}));
        if(!r.ok){say(ERR[j.error]||'Komentarja ni bilo mogoče objaviti. Poskusi znova.','err');btn.disabled=false;return}
        const p=A.myProfile()||{},top=parentId&&rows.find(x=>x.id===parentId);
        rows.push({id:j.id,name:p.displayName||'Bralec',photo:p.photoURL||'',text,at:new Date().toISOString(),...(role?{staff:true}:{}),...(top?{parent:top.parent||top.id}:{})});
        mine.add(j.id);t.value='';cnt.textContent='0 / '+MAX;say('Objavljeno.','ok');draw();
      }catch(err){console.warn(err);say('Ni povezave s strežnikom. Besedilo je ostalo v polju, poskusi znova.','err')}
      btn.disabled=false;
    });
    return f;
  }
  function renderForm(){
    if(closed){formBox.replaceChildren(el('p','dim','Komentarji pod tem člankom so zaprti.'));return}
    if(!user){
      const n=el('div','cnote'),b=el('button','btn solid small','Prijava ali registracija');
      b.type='button';b.addEventListener('click',()=>openAuth('in'));
      n.append(el('span',null,'Za komentiranje se prijavi.'),b);formBox.replaceChildren(n);return;
    }
    if(A.myProfile()?.banned){formBox.replaceChildren(el('div','cnote',ERR.banned));return}
    if(!user.emailVerified){formBox.replaceChildren(el('div','cnote','Za komentiranje potrdi e-poštni naslov (povezava je v tvoji pošti).'));return}
    formBox.replaceChildren(writer({label:'Tvoj komentar',button:'Objavi komentar'}));
  }

  // Računa tu ne nalagamo: če je bralec prijavljen, ga naloži shell.js, sicer šele ob kliku na prijavo.
  let uid=null,loaded=false;
  const first=()=>{if(!loaded){loaded=true;load()}};
  renderForm();
  whenAccount(async acc=>{
    F=await import('./firebase.js');A=acc;
    A.onUser((u,r)=>{
      const changed=(u?u.uid:null)!==uid,text=formBox.querySelector('textarea')?.value;
      uid=u?u.uid:null;user=u;role=r;renderForm();
      const t=formBox.querySelector('textarea');if(t&&text)t.value=text; // osvežen račun ne izbriše napisanega
      if(changed){loaded=true;load()}else first();
    });
  });
  if(store.get('dg-who'))setTimeout(first,5000);else first(); // račun se ne naloži: komentarje vseeno pokažemo
}
