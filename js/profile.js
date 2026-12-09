import {el,initials} from './util.js';
import {onUser,isAdmin,renameSelf,signOut,auth,resendVerification,refreshUser,authError} from './auth.js';
import {openAuth} from './shell.js';

const root=document.getElementById('prof');
onUser(u=>{
  root.innerHTML='';
  root.appendChild(el('h1','h-display','Moj račun'));
  if(!u){
    const b=el('div','box');b.appendChild(el('p',null,'Za ogled računa se prijavi.'));
    const btn=el('button','btn solid','Prijava ali registracija');btn.style.marginTop='14px';btn.addEventListener('click',()=>openAuth('in'));
    b.appendChild(btn);root.appendChild(b);return;
  }
  const info=el('div','box');
  info.appendChild(el('h2',null,'E-pošta'));
  info.appendChild(el('p',null,u.email||''));
  const st=el('p','dim',u.emailVerified?'E-pošta je potrjena. Lahko komentiraš.':'E-pošta še ni potrjena.');st.style.marginTop='6px';
  info.appendChild(st);
  if(!u.emailVerified){
    const re=el('button','btn small','Pošlji potrditveno e-pošto');re.style.marginTop='12px';
    re.addEventListener('click',async()=>{try{await resendVerification();st.textContent='Poslano. Preveri e-pošto in nato osveži to stran.'}catch(e){st.textContent=authError(e)}});
    const ok=el('button','btn small','Potrdil sem');ok.style.cssText='margin:12px 0 0 8px';
    ok.addEventListener('click',async()=>{const x=await refreshUser();st.textContent=x.emailVerified?'Hvala, potrjeno.':'Še ni potrjeno.'});
    info.append(re,ok);
  }
  root.appendChild(info);

  const nm=el('form','box');
  nm.appendChild(el('h2',null,'Ime pri komentarjih'));
  const inp=el('input','in');inp.value=u.displayName||'';inp.maxLength=40;inp.setAttribute('aria-label','Ime');
  const save=el('button','btn solid small','Shrani ime');save.type='submit';save.style.marginTop='12px';
  const msg=el('div','msg');
  nm.append(inp,save,msg);
  nm.addEventListener('submit',async e=>{
    e.preventDefault();const v=inp.value.trim();
    if(!v){msg.className='msg err';msg.textContent='Ime ne sme biti prazno.';return}
    try{await renameSelf(v);msg.className='msg ok';msg.textContent='Shranjeno.'}catch(err){msg.className='msg err';msg.textContent='Shranjevanje ni uspelo.'}
  });
  root.appendChild(nm);

  const acts=el('div');acts.style.cssText='display:flex;gap:10px;flex-wrap:wrap';
  if(isAdmin(u)){const a=el('a','btn solid','Nadzorna plošča');a.href='/admin';acts.appendChild(a)}
  const out=el('button','btn','Odjava');out.addEventListener('click',async()=>{await signOut(auth);location.href='/'});
  acts.appendChild(out);root.appendChild(acts);
});
