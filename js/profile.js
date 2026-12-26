// Stran /profil: slika, ime, e-pošta, geslo, moji komentarji, izvoz in izbris podatkov
import {el,avatar,fmtDateTime} from './util.js';
import {loadAuth,openAuth} from './shell.js';
import {upload} from './upload.js';

const root=document.getElementById('prof');
const btn=(label,cls,fn,type='button')=>{const b=el('button','btn small '+(cls||''),label);b.type=type;if(fn)b.addEventListener('click',()=>fn(b));return b};
function box(title,...nodes){
  const b=el('section','box'),m=el('div','msg');m.setAttribute('role','status');
  b.append(el('h2',null,title),...nodes,m);
  return [b,(t,k)=>{m.className='msg '+(k||'');m.textContent=t||''}];
}
const row=(...n)=>{const d=el('div','deli');d.style.marginTop='12px';d.append(...n);return d};
const field=(label,id,type,auto)=>{
  const l=el('label','f',label),i=el('input','in');l.htmlFor=i.id=id;i.type=type;if(auto)i.autocomplete=auto;return [l,i];
};

function signedOut(){
  const p=el('p',null,'Za ogled računa se prijavi.'),b=el('button','btn solid','Prijava ali registracija');
  b.type='button';b.style.marginTop='14px';b.addEventListener('click',()=>openAuth('in'));
  const [n]=box('Račun',p,b);root.replaceChildren(el('h1','h-display','Moj račun'),n);
}

/** Vsak razdelek narišemo enkrat na prijavo; spremembe osvežijo samo svoj del, zato obvestila ne izginejo. */
function signedIn(A,u,role){
  const out=[el('h1','h-display','Moj račun')];

  /* slika */
  const side=el('div'),face=el('div','ph-row'),file=el('input');file.type='file';file.accept='image/*';file.hidden=true;
  const [photo,photoMsg]=box('Profilna slika',face);
  const paint=()=>face.replaceChildren(avatar(u.displayName||u.email,u.photoURL,'avatar big'),side);
  const rm=btn('Odstrani','',async()=>{try{await A.setPhoto(null);rm.hidden=true;paint();photoMsg('Slika je odstranjena.','ok')}catch(e){console.warn(e);photoMsg('Odstranjevanje ni uspelo.','err')}});
  rm.hidden=!u.photoURL;
  file.addEventListener('change',async()=>{
    const f=file.files[0];file.value='';if(!f)return;
    photoMsg('Nalagam …');
    try{
      const {url}=await upload(f,'avatar',{max:1000});
      await A.setPhoto(url.replace('/upload/','/upload/c_fill,g_auto,w_256,h_256,f_auto,q_auto/'));
      rm.hidden=false;paint();photoMsg('Slika je shranjena. Velja za nove komentarje.','ok');
    }catch(e){console.warn(e);photoMsg('Nalaganje ni uspelo. '+(e.message||''),'err')}
  });
  side.append(btn('Izberi sliko','',()=>file.click()),' ',rm,file);paint();out.push(photo);

  /* ime */
  const name=el('form'),[nl,ni]=field('Ime pri komentarjih','pName','text','nickname');ni.value=u.displayName||'';ni.maxLength=40;
  name.append(nl,ni,row(btn('Shrani ime','solid',null,'submit')));
  const [nameBox,nameMsg]=box('Ime',name);
  name.addEventListener('submit',async e=>{
    e.preventDefault();const v=ni.value.trim();
    if(!v){nameMsg('Ime ne sme biti prazno.','err');return}
    try{await A.renameSelf(v);nameMsg('Shranjeno. Velja za nove komentarje.','ok')}catch(err){console.warn(err);nameMsg('Shranjevanje ni uspelo. Poskusi znova.','err')}
  });
  out.push(nameBox);

  /* e-pošta */
  const st=el('p','dim',u.emailVerified?'Naslov je potrjen.':'Naslov še ni potrjen, zato ne moreš komentirati.');st.style.marginTop='6px';
  const [mail,mailMsg]=box('E-pošta',el('p',null,u.email||''),st);
  if(!u.emailVerified)st.after(row(
    btn('Pošlji povezavo za potrditev','',async()=>{try{await A.resendVerification();mailMsg('Poslano. Preveri tudi neželeno pošto.','ok')}catch(e){mailMsg(A.authError(e),'err')}}),
    btn('Naslov je potrjen','',async()=>{try{if(!await A.refreshUser())mailMsg('Naslov še ni potrjen.','err')}catch(e){mailMsg(A.authError(e),'err')}})));
  out.push(mail);

  /* geslo */
  if(A.hasPassword(u)){
    const f=el('form'),[ol,oi]=field('Trenutno geslo','pOld','password','current-password'),[wl,wi]=field('Novo geslo (vsaj 8 znakov)','pNew','password','new-password');
    const h=el('input');h.type='email';h.autocomplete='username';h.value=u.email;h.hidden=true; // za upravljalnike gesel
    f.append(h,ol,oi,wl,wi,row(btn('Zamenjaj geslo','solid',null,'submit')));
    const [b,say]=box('Geslo',f);
    f.addEventListener('submit',async e=>{
      e.preventDefault();
      if(wi.value.length<8){say('Novo geslo naj ima vsaj 8 znakov.','err');return}
      try{await A.changePassword(oi.value,wi.value);f.reset();h.value=u.email;say('Geslo je zamenjano.','ok')}
      catch(err){say(/invalid-credential|wrong-password|invalid-login/.test(err.code)?'Trenutno geslo ni pravilno.':A.authError(err),'err')}
    });
    out.push(b);
  }

  /* komentarji */
  const list=el('div');list.append(btn('Pokaži moje komentarje','',async b=>{
    b.disabled=true;
    try{
      const l=(await A.myComments()).sort((x,y)=>(y.createdAt?.toMillis?.()||0)-(x.createdAt?.toMillis?.()||0));
      if(!l.length){list.replaceChildren(el('p','dim','Nimaš še nobenega komentarja.'));return}
      list.replaceChildren(...l.map(c=>{
        const d=el('div','moj'),a=el('a',null,'Odpri članek');a.href='/clanek/'+encodeURIComponent(c.articleId)+'#komentarji';
        const del=el('button','linkbtn','Izbriši');del.type='button';
        del.addEventListener('click',async()=>{if(!confirm('Izbrišem komentar?'))return;try{await A.deleteComment(c.id);d.remove()}catch(e){console.warn(e);comMsg('Brisanje ni uspelo.','err')}});
        const m=el('p','dim',fmtDateTime(c.createdAt)+(c.status==='hidden'?' · skrit'+(c.modReason?' ('+c.modReason+')':''):'')+' · ');m.append(a,' · ',del);
        d.append(el('p',null,c.text||''),m);return d;
      }));
    }catch(e){console.warn(e);b.disabled=false;comMsg('Komentarjev ni bilo mogoče naložiti.','err')}
  }));
  const [com,comMsg]=box('Moji komentarji',list);out.push(com);

  /* podatki in izbris */
  const info=el('p','dim','Prenesi kopijo svojih podatkov ali trajno izbriši račun. Izbris odstrani tudi vse tvoje komentarje in seznam shranjenih člankov.');
  const f=el('form');f.hidden=true;
  const [data,dataMsg]=box('Moji podatki',info,row(
    btn('Prenesi moje podatke','',async()=>{
      try{
        const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(await A.exportMyData(),null,2)],{type:'application/json'}));
        a.download='digitalnik-moji-podatki.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);dataMsg('Prenos je pripravljen.','ok');
      }catch(e){console.warn(e);dataMsg('Prenos ni uspel. Poskusi znova.','err')}
    }),
    btn('Izbriši račun','danger',()=>{f.hidden=!f.hidden;dataMsg('');if(!f.hidden)f.querySelector('input,button').focus()})),f);
  const [pl,pi]=field('Za potrditev vpiši geslo','pDel','password','current-password'),withPass=A.hasPassword(u);
  if(withPass)f.append(pl,pi);else f.append(el('p','dim','Odprlo se bo okno Google, da potrdiš, da si to ti.'));
  if(role)f.append(el('p','dim','S tem računom upravljaš nadzorno ploščo; z izbrisom izgubiš dostop do nje.'));
  f.append(row(btn('Trajno izbriši račun in komentarje','danger',null,'submit')));f.style.marginTop='14px';
  f.addEventListener('submit',async e=>{
    e.preventDefault();
    if(!confirm('Račun in vsi tvoji komentarji bodo trajno izbrisani. Nadaljujem?'))return;
    dataMsg('Brišem …');
    try{await A.deleteAccount(pi.value);location.href='/'}
    catch(err){console.warn(err);dataMsg(A.wasCancelled(err)?'Izbris je preklican.':/invalid-credential|wrong-password|missing-password|invalid-login/.test(err.code)?'Geslo ni pravilno.':A.authError(err),'err')}
  });
  data.classList.add('danger-zone');out.push(data);

  const acts=el('div','deli');
  if(role){const a=el('a','btn solid','Nadzorna plošča');a.href='/admin';acts.append(a)}
  const o=el('button','btn','Odjava');o.type='button';o.addEventListener('click',async()=>{await A.logout();location.href='/'});acts.append(o);
  out.push(acts);root.replaceChildren(...out);
}

root.replaceChildren(el('h1','h-display','Moj račun'),el('p','dim','Nalagam …'));
loadAuth().then(A=>{
  let shown;
  A.onUser((u,role)=>{
    const key=u?u.uid+u.emailVerified+role:'';
    if(key===shown)return;shown=key;
    u?signedIn(A,u,role):signedOut();
  });
}).catch(e=>{
  console.warn(e);
  const b=el('button','btn','Osveži stran');b.type='button';b.addEventListener('click',()=>location.reload());
  root.replaceChildren(el('h1','h-display','Moj račun'),el('p','dim','Računa trenutno ni mogoče naložiti. Preveri povezavo z internetom.'),row(b));
});
