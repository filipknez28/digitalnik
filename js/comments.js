// Komentarji pod člankom: branje za vse, pisanje za prijavljene s potrjeno e-pošto
import {db,collection,addDoc,getDocs,getDoc,deleteDoc,updateDoc,doc,query,where,orderBy,serverTimestamp,increment,arrayUnion} from './firebase.js';
import {el,relTime,initials} from './util.js';
import {onUser,isAdmin,getProfile} from './auth.js';
import {openAuth} from './shell.js';

const MAX=1000,COOLDOWN=20000;
let lastPost=0;

const ERR={
  ipban:'Komentiranje s tvojega omrežja je začasno onemogočeno.',
  banned:'Tvoj račun nima pravice komentiranja.',
  unverified:'Najprej potrdi e-poštni naslov.',
  rate:'Počakaj nekaj sekund pred naslednjim komentarjem.',
  auth:'Seja je potekla. Prijavi se znova.',
  text:'Komentar je prazen ali predolg.',
  article:'Članka ni mogoče najti.'
};

/** Komentar gre prek /api/comment (preverjanje blokad). Če strežnik ni nastavljen, zapišemo neposredno kot prej. */
async function postComment(user,articleId,text){
  let r=null,j={};
  try{
    r=await fetch('/api/comment',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:await user.getIdToken(),articleId,text})});
    j=await r.json().catch(()=>({}));
  }catch(e){r=null}
  if(r&&r.ok)return;
  const direct=!r||j.error==='not_configured'||(r.status===404&&!j.error);
  if(!direct){const e=new Error(j.error||'server');e.apiCode=j.error;throw e}
  await addDoc(collection(db,'comments'),{articleId,uid:user.uid,authorName:user.displayName||(user.email||'').split('@')[0],photoURL:user.photoURL||null,text,status:'visible',reports:0,reportedBy:[],createdAt:serverTimestamp()});
}

export function mountComments(host,articleId){
  host.innerHTML='';
  const title=el('h2',null,'Komentarji');
  const formBox=el('div');
  const list=el('div');
  host.append(title,formBox,list);
  let user=null,banned=false;

  async function load(){
    list.innerHTML='';
    try{
      const s=await getDocs(query(collection(db,'comments'),where('articleId','==',articleId),where('status','==','visible'),orderBy('createdAt','asc')));
      title.textContent=s.size?'Komentarji ('+s.size+')':'Komentarji';
      if(!s.size)list.appendChild(el('p','dim','Še ni komentarjev. Napiši prvega.'));
      s.docs.forEach(d=>list.appendChild(row(d.id,d.data())));
      await loadMyHidden();
    }catch(e){console.warn('komentarji:',e);list.appendChild(el('p','dim','Komentarjev trenutno ni mogoče naložiti.'))}
  }
  /** Obrazložitev: avtor vidi svoje skrite komentarje pod tem člankom in razlog skritja. */
  async function loadMyHidden(){
    if(!user)return;
    try{
      const h=await getDocs(query(collection(db,'comments'),where('articleId','==',articleId),where('uid','==',user.uid),where('status','==','hidden')));
      h.docs.forEach(d=>{
        const c=d.data();
        const b=el('div','cnote');
        b.appendChild(el('b',null,'Tvoj komentar je skrit. '));
        b.appendChild(el('span',null,(c.modReason?'Razlog: '+c.modReason+'. ':'')+'Če se ne strinjaš z odločitvijo, nam piši (glej Pogoje uporabe).'));
        b.appendChild(el('p','text',c.text||''));
        list.appendChild(b);
      });
    }catch(e){/* nepomembno */}
  }
  function row(id,c){
    const r=el('article','comment');
    const av=el('div','avatar');
    if(c.photoURL){const i=document.createElement('img');i.src=c.photoURL;i.alt='';i.referrerPolicy='no-referrer';av.appendChild(i)}else av.textContent=initials(c.authorName);
    const b=el('div');
    const h=el('div','head');h.appendChild(el('b',null,c.authorName||'Bralec'));h.appendChild(el('span','when',relTime(c.createdAt)));
    b.appendChild(h);b.appendChild(el('p','text',c.text||''));
    const acts=el('div','acts');
    if(user&&user.uid===c.uid||isAdmin(user)){
      const d=el('button',null,'Izbriši');
      d.addEventListener('click',async()=>{if(!confirm('Izbrišem komentar?'))return;try{await deleteDoc(doc(db,'comments',id));load()}catch(e){alert('Brisanje ni uspelo.')}});
      acts.appendChild(d);
    }
    if(user&&user.uid!==c.uid){
      const rp=el('button',null,'Prijavi');
      rp.addEventListener('click',async()=>{
        try{await updateDoc(doc(db,'comments',id),{reports:increment(1),reportedBy:arrayUnion(user.uid)});rp.textContent='Prijavljeno';rp.disabled=true}
        catch(e){rp.textContent='Že prijavljeno';rp.disabled=true}
      });
      acts.appendChild(rp);
    }
    if(acts.children.length)b.appendChild(acts);
    r.append(av,b);return r;
  }
  function renderForm(){
    formBox.innerHTML='';
    if(!user){
      const n=el('div','cnote');n.appendChild(el('span',null,'Za komentiranje se prijavi.'));
      const b=el('button','btn solid small','Prijava ali registracija');b.addEventListener('click',()=>openAuth('in'));
      n.appendChild(b);formBox.appendChild(n);return;
    }
    if(banned){formBox.appendChild(el('div','cnote','Tvoj račun nima pravice komentiranja.'));return}
    if(!user.emailVerified){formBox.appendChild(el('div','cnote','Potrdi e-poštni naslov (povezava je v pošti), nato lahko komentiraš.'));return}
    const f=el('form','cform');
    const lab=el('label','sr','Komentar');lab.htmlFor='cText';
    const t=el('textarea','in');t.id='cText';t.maxLength=MAX;t.placeholder='Kaj meniš? Bodi spoštljiv.';
    const row2=el('div','row');
    const cnt=el('span','count','0 / '+MAX);
    const btn=el('button','btn solid small','Objavi komentar');btn.type='submit';
    const msg=el('div','msg');msg.setAttribute('role','status');
    t.addEventListener('input',()=>cnt.textContent=t.value.length+' / '+MAX);
    row2.append(cnt,btn);f.append(lab,t,row2,msg);
    f.addEventListener('submit',async e=>{
      e.preventDefault();
      const text=t.value.trim();
      if(!text){msg.className='msg err';msg.textContent='Napiši komentar.';return}
      if(Date.now()-lastPost<COOLDOWN){msg.className='msg err';msg.textContent='Počakaj nekaj sekund pred naslednjim komentarjem.';return}
      btn.disabled=true;
      try{
        await postComment(user,articleId,text);
        lastPost=Date.now();t.value='';cnt.textContent='0 / '+MAX;msg.className='msg ok';msg.textContent='Objavljeno.';load();
      }catch(err){console.warn(err);msg.className='msg err';msg.textContent=ERR[err.apiCode]||'Komentarja ni bilo mogoče objaviti. Poskusi znova.'}
      btn.disabled=false;
    });
    formBox.appendChild(f);
  }

  onUser(async u=>{
    user=u;banned=false;
    renderForm();
    if(u){
      try{const p=await getProfile(u.uid);banned=!!(p&&p.banned)}catch(e){}
      try{if(!banned&&(await getDoc(doc(db,'bans',u.uid))).exists())banned=true}catch(e){}
      renderForm()
    }
    load();
  });
}
