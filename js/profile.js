import {el,initials} from './util.js';
import {onUser,isAdmin,renameSelf,setPhoto,signOut,auth,resendVerification,refreshUser,authError,deleteAccount,exportMyData} from './auth.js';
import {cldUpload} from './upload.js';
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
  const ph=el('div','box');
  ph.appendChild(el('h2',null,'Profilna slika'));
  const row=el('div','ph-row');
  const av=el('div','avatar big');
  if(u.photoURL){const i=document.createElement('img');i.src=u.photoURL;i.alt='';i.referrerPolicy='no-referrer';av.appendChild(i)}else av.textContent=initials(u.displayName||u.email);
  const side=el('div');
  const file=document.createElement('input');file.type='file';file.accept='image/*';file.hidden=true;
  const pick=el('button','btn small','Izberi sliko');pick.type='button';
  const rm=el('button','btn small','Odstrani');rm.type='button';rm.hidden=!u.photoURL;rm.style.marginLeft='8px';
  const pm=el('div','msg');pm.setAttribute('role','status');
  pick.addEventListener('click',()=>file.click());
  file.addEventListener('change',async()=>{
    const f=file.files[0];if(!f)return;
    if(f.size>5*1024*1024){pm.className='msg err';pm.textContent='Slika je prevelika (največ 5 MB).';return}
    pm.className='msg';pm.textContent='Nalagam …';
    try{
      const url=(await cldUpload(f,'avatar')).replace('/upload/','/upload/c_fill,g_auto,w_256,h_256,f_auto,q_auto/');
      await setPhoto(url);
    }catch(e){console.warn(e);pm.className='msg err';pm.textContent='Nalaganje ni uspelo. Poskusi manjšo sliko.'}
  });
  rm.addEventListener('click',async()=>{try{await setPhoto(null)}catch(e){pm.className='msg err';pm.textContent='Odstranjevanje ni uspelo.'}});
  side.append(pick,rm,file,pm);row.append(av,side);ph.appendChild(row);root.appendChild(ph);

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

  const dz=el('div','box');
  dz.appendChild(el('h2',null,'Moji podatki'));
  const dp=el('p','dim','Prenesi kopijo svojih podatkov ali trajno izbriši račun. Izbris odstrani tudi tvoje komentarje. Več v Politiki zasebnosti.');
  dp.style.marginBottom='12px';dz.appendChild(dp);
  const dm=el('div','msg');dm.setAttribute('role','status');
  const ex=el('button','btn small','Prenesi moje podatke');ex.type='button';
  ex.addEventListener('click',async()=>{
    try{
      const d=await exportMyData();
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));
      a.download='digitalnik-moji-podatki.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
      dm.className='msg ok';dm.textContent='Prenos je pripravljen.';
    }catch(e){dm.className='msg err';dm.textContent='Prenos ni uspel.'}
  });
  const del=el('button','btn small','Izbriši račun');del.type='button';del.style.marginLeft='8px';
  del.addEventListener('click',async()=>{
    if(!confirm('Račun in vsi tvoji komentarji bodo trajno izbrisani. Nadaljujem?'))return;
    dm.className='msg';dm.textContent='Brišem …';
    try{await deleteAccount();location.href='/'}
    catch(e){
      dm.className='msg err';
      dm.textContent=(e&&(e.code==='auth/popup-closed-by-user'||e.code==='auth/cancelled-popup-request'))?'Preklicano.':(e&&e.code==='cancelled')?'Brisanje preklicano.':'Brisanje ni uspelo. Odjavi se, prijavi znova in poskusi še enkrat.';
    }
  });
  dz.append(ex,del,dm);dz.classList.add('danger-zone');
  if(isAdmin(u)){const n=el('p','dim','Račun urednika je vezan na nadzorno ploščo; z izbrisom izgubiš dostop.');n.style.marginTop='10px';dz.appendChild(n)}
  root.appendChild(dz);

  const acts=el('div');acts.style.cssText='display:flex;gap:10px;flex-wrap:wrap';
  if(isAdmin(u)){const a=el('a','btn solid','Nadzorna plošča');a.href='/admin';acts.appendChild(a)}
  const out=el('button','btn','Odjava');out.addEventListener('click',async()=>{await signOut(auth);location.href='/'});
  acts.appendChild(out);root.appendChild(acts);
});
