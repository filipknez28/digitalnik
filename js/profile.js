// Moj račun: e-pošta, potrditev, ime pri komentarjih, odjava
import {el} from './util.js';
import {onUser,isAdmin,renameSelf,signOut,auth,resendVerification,refreshUser,authError} from './auth.js';
import {openAuth} from './shell.js';

const root=document.getElementById('prof');

function loggedOut(){
  const b=el('div','box');
  b.appendChild(el('p',null,'Za ogled računa se prijavi.'));
  const btn=el('button','btn solid','Prijava ali registracija');
  btn.addEventListener('click',()=>openAuth('in'));
  const row=el('div','prof-actions');row.appendChild(btn);
  b.appendChild(row);
  return b;
}

function emailBox(u){
  const box=el('div','box');
  box.appendChild(el('h2',null,'E-pošta'));
  box.appendChild(el('p',null,u.email||''));
  const st=el('p','dim prof-status',u.emailVerified?'E-pošta je potrjena. Lahko komentiraš.':'E-pošta še ni potrjena.');
  st.setAttribute('role','status');
  box.appendChild(st);
  if(!u.emailVerified){
    const re=el('button','btn small','Pošlji potrditveno e-pošto');
    re.addEventListener('click',async()=>{
      try{await resendVerification();st.textContent='Poslano. Klikni povezavo v e-pošti, nato tukaj »Potrdil sem«.'}
      catch(e){st.textContent=authError(e)}
    });
    const ok=el('button','btn small','Potrdil sem');
    ok.addEventListener('click',async()=>{
      try{const x=await refreshUser();if(!x.emailVerified)st.textContent='Še ni potrjeno. Klikni povezavo v e-pošti.'}
      catch(e){st.textContent=authError(e)}
    });
    const row=el('div','prof-actions');row.append(re,ok);
    box.appendChild(row);
  }
  return box;
}

function nameBox(u){
  const f=el('form','box');
  const lab=el('label',null,'Ime pri komentarjih');lab.htmlFor='pName';
  const h=el('h2');h.appendChild(lab);
  const inp=el('input','in');inp.id='pName';inp.value=u.displayName||'';inp.maxLength=40;inp.autocomplete='nickname';
  const save=el('button','btn solid small','Shrani ime');save.type='submit';
  const msg=el('div','msg');msg.setAttribute('role','status');
  const row=el('div','prof-actions');row.appendChild(save);
  f.append(h,inp,row,msg);
  f.addEventListener('submit',async e=>{
    e.preventDefault();
    const v=inp.value.trim();
    if(!v){msg.className='msg err';msg.textContent='Ime ne sme biti prazno.';return}
    save.disabled=true;
    try{await renameSelf(v);msg.className='msg ok';msg.textContent='Shranjeno. Novi komentarji bodo pod tem imenom.'}
    catch(err){console.warn(err);msg.className='msg err';msg.textContent='Shranjevanje ni uspelo.'}
    save.disabled=false;
  });
  return f;
}

onUser(u=>{
  root.innerHTML='';
  root.appendChild(el('h1','h-display','Moj račun'));
  if(!u){root.appendChild(loggedOut());return}
  root.append(emailBox(u),nameBox(u));

  const acts=el('div','prof-actions');
  if(isAdmin(u)){const a=el('a','btn solid','Nadzorna plošča');a.href='/admin';acts.appendChild(a)}
  const out=el('button','btn','Odjava');
  out.addEventListener('click',async()=>{await signOut(auth);location.href='/'});
  acts.appendChild(out);
  root.appendChild(acts);
});
