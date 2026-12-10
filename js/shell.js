// Glava, noga, prijavno okno in meni računa: skupno vsem straneh.
import {CATS,setCats,el,initials,esc} from './util.js';
import {loadCats,cachedCats} from './data.js';
import {onUser,isAdmin,signOut,auth,registerEmail,loginEmail,loginGoogle,resetPassword,authError,resendVerification,refreshUser} from './auth.js';

const GOOGLE_SVG='<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.9 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 40.4 44 35 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
const SEARCH_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const LOGO_HTML='<img class="logo-img" src="/logo.png" width="905" height="216" alt="Digitalnik">';
const BURGER_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

const here=location.pathname.replace(/\/+$/,'');
function navHTML(){
  return CATS.filter(c=>c.showInHeader).map(c=>{
    const href='/kategorija/'+encodeURIComponent(c.slug);
    return `<a href="${href}"${here===href?' aria-current="page"':''}>${esc(c.name)}</a>`;
  }).join('');
}
function renderNav(){
  const m=document.querySelector('.mainnav');if(m)m.innerHTML=navHTML();
  const d=document.getElementById('drawer');if(d)d.innerHTML=navHTML()+'<a href="/iskanje">Iskanje</a>';
  const f=document.getElementById('footCats');
  if(f)f.innerHTML=CATS.map(c=>`<li><a href="/kategorija/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`).join('');
}
setCats(cachedCats());

function buildHeader(){
  const h=el('div');
  h.innerHTML=`
  <header class="site-head">
    <div class="wrap">
      <a class="logo" href="/" aria-label="Digitalnik, domov">${LOGO_HTML}</a>
      <nav class="mainnav" aria-label="Rubrike">${navHTML()}</nav>
      <div class="head-tools">
        <a class="icon-btn" href="/iskanje" aria-label="Iskanje">${SEARCH_SVG}</a>
        <div class="account" id="account"></div>
        <button class="icon-btn burger" id="burger" aria-label="Meni" aria-expanded="false">${BURGER_SVG}</button>
      </div>
    </div>
  </header>
  <nav class="drawer" id="drawer" aria-label="Rubrike (mobilno)">${navHTML()}<a href="/iskanje">Iskanje</a></nav>
  <div class="verify-bar" id="verifyBar" hidden></div>`;
  return h;
}

function buildFooter(){
  const f=el('footer','site-foot');
  f.innerHTML=`
  <div class="wrap">
    <div class="foot-grid">
      <div><a class="logo" href="/" aria-label="Digitalnik, domov">${LOGO_HTML}</a><p>Slovenski tehnološki medij: AI, telefoni, igre in internet. Brez fraz.</p></div>
      <div><h4>Rubrike</h4><ul id="footCats">${CATS.map(c=>`<li><a href="/kategorija/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`).join('')}</ul></div>
      <div><h4>Digitalnik</h4><ul><li><a href="/iskanje">Iskanje</a></li><li><a href="/#novicnik">Novičnik</a></li><li><a href="/profil">Moj račun</a></li></ul></div>
    </div>
    <div class="foot-end"><span>© ${new Date().getFullYear()} Digitalnik</span><span class="foot-legal"><a href="/zasebnost">Zasebnost</a><a href="/piskotki">Piškotki</a><a href="/pogoji">Pogoji uporabe</a></span><span>Izdelava strani: FK Digital</span></div>
  </div>`;
  return f;
}

/* ------- prijavno okno ------- */
let modal,mode='in';
function buildModal(){
  modal=el('div','modal');modal.id='authModal';
  modal.innerHTML=`
  <div class="panel" role="dialog" aria-modal="true" aria-labelledby="authTitle">
    <h2 id="authTitle">Prijava</h2>
    <p class="sub" id="authSub">Z računom lahko komentiraš pod članki.</p>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" data-mode="in" aria-selected="true">Prijava</button>
      <button type="button" role="tab" data-mode="up" aria-selected="false">Registracija</button>
    </div>
    <button type="button" class="gbtn" id="gBtn">${GOOGLE_SVG}Nadaljuj z Google</button>
    <div class="or">ali z e-pošto</div>
    <form id="authForm" novalidate>
      <div id="nameRow" hidden><label class="f" for="aName">Ime, ki se prikaže pri komentarjih</label><input class="in" id="aName" autocomplete="nickname" maxlength="40"></div>
      <label class="f" for="aMail">E-pošta</label><input class="in" id="aMail" type="email" autocomplete="email" required>
      <div id="passRow"><label class="f" for="aPass">Geslo</label><input class="in" id="aPass" type="password" autocomplete="current-password" minlength="8"></div>
      <label class="consent" id="consentRow" hidden><input type="checkbox" id="aConsent"><span>Stara sem/sem vsaj 15 let, strinjam se s <a href="/pogoji" target="_blank">Pogoji uporabe</a> in sem prebral/a <a href="/zasebnost" target="_blank">Politiko zasebnosti</a>.</span></label>
      <button class="btn solid full" id="aSubmit" type="submit">Prijavi se</button>
    </form>
    <p class="legal-note" id="gNote">Če računa še nimaš, ga z Google prijavo ustvariš in s tem sprejmeš <a href="/pogoji" target="_blank">Pogoje uporabe</a> in <a href="/zasebnost" target="_blank">Politiko zasebnosti</a>.</p>
    <div class="foot-links"><button type="button" class="linkbtn" id="aForgot">Pozabljeno geslo</button><button type="button" class="linkbtn" id="aClose">Zapri</button></div>
    <div class="msg" id="aMsg" role="status" aria-live="polite"></div>
  </div>`;
  document.body.appendChild(modal);
  const $=id=>modal.querySelector('#'+id);
  const msg=(t,ok)=>{const m=$('aMsg');m.textContent=t||'';m.className='msg '+(t?(ok?'ok':'err'):'')};

  function setMode(m){
    mode=m;
    modal.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.mode===m));
    $('nameRow').hidden=m!=='up';
    $('aPass').autocomplete=m==='up'?'new-password':'current-password';
    $('aSubmit').textContent=m==='up'?'Ustvari račun':'Prijavi se';
    $('authTitle').textContent=m==='up'?'Registracija':'Prijava';
    $('authSub').textContent=m==='up'?'Brezplačno. Potrdit boš moral e-poštni naslov.':'Z računom lahko komentiraš pod članki.';
    $('passRow').hidden=false;$('aForgot').hidden=m==='up';
    $('consentRow').hidden=m!=='up';$('gNote').hidden=m==='up';
    msg('');
  }
  modal.querySelectorAll('.tabs button').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
  const close=()=>modal.classList.remove('open');
  $('aClose').addEventListener('click',close);
  modal.addEventListener('click',e=>{if(e.target===modal)close()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});

  $('gBtn').addEventListener('click',async()=>{
    msg('');
    if(mode==='up'&&!$('aConsent').checked){msg('Za nadaljevanje potrdi soglasje s Pogoji in Politiko zasebnosti.');return}
    try{await loginGoogle();close()}
    catch(e){if(e.code!=='auth/popup-closed-by-user'&&e.code!=='auth/cancelled-popup-request')msg(authError(e))}
  });
  $('aForgot').addEventListener('click',async()=>{
    const mail=$('aMail').value.trim();
    if(!mail){msg('Vpiši e-poštni naslov in klikni znova.');return}
    try{await resetPassword(mail);msg('Poslali smo povezavo za novo geslo. Preveri tudi mapo z neželeno pošto.',true)}
    catch(e){msg(authError(e))}
  });
  $('authForm').addEventListener('submit',async e=>{
    e.preventDefault();msg('');
    const mail=$('aMail').value.trim(),pass=$('aPass').value,name=$('aName').value.trim();
    if(!mail){msg('Vpiši e-poštni naslov.');return}
    if(mode==='up'&&!name){msg('Vpiši ime.');return}
    if(mode==='up'&&!$('aConsent').checked){msg('Za registracijo potrdi soglasje s Pogoji in Politiko zasebnosti.');return}
    if(pass.length<8){msg('Geslo naj ima vsaj 8 znakov.');return}
    const btn=$('aSubmit');btn.disabled=true;
    try{
      if(mode==='up'){await registerEmail(name,mail,pass);msg('Račun je ustvarjen. Poslali smo potrditveno e-pošto.',true);setTimeout(close,1400)}
      else{await loginEmail(mail,pass);close()}
    }catch(err){msg(authError(err))}
    btn.disabled=false;
  });
  return setMode;
}
let setModeFn;
export function openAuth(m='in'){
  if(!modal)setModeFn=buildModal();
  setModeFn(m);modal.classList.add('open');
  modal.querySelector('#aMail').focus();
}

/* ------- stanje računa v glavi ------- */
function renderAccount(user){
  const box=document.getElementById('account');
  if(!box)return;
  box.innerHTML='';
  const bar=document.getElementById('verifyBar');
  bar.hidden=true;bar.innerHTML='';
  if(!user){
    const b=el('button','btn small','Prijava');
    b.addEventListener('click',()=>openAuth('in'));
    box.appendChild(b);
    return;
  }
  const av=el('button','avatar');
  av.setAttribute('aria-haspopup','true');av.setAttribute('aria-label','Račun');
  if(user.photoURL){const i=document.createElement('img');i.src=user.photoURL;i.alt='';i.referrerPolicy='no-referrer';av.appendChild(i)}
  else av.textContent=initials(user.displayName||user.email);
  const menu=el('div','menu');menu.hidden=true;
  const who=el('div','who');who.appendChild(el('b',null,user.displayName||'Brez imena'));who.appendChild(document.createTextNode(user.email||''));
  menu.appendChild(who);
  const prof=el('a',null,'Moj račun');prof.href='/profil';menu.appendChild(prof);
  if(isAdmin(user)){const a=el('a',null,'Nadzorna plošča');a.href='/admin';menu.appendChild(a)}
  const out=el('button',null,'Odjava');out.addEventListener('click',()=>signOut(auth));menu.appendChild(out);
  av.addEventListener('click',e=>{e.stopPropagation();menu.hidden=!menu.hidden});
  document.addEventListener('click',()=>{menu.hidden=true});
  box.appendChild(av);box.appendChild(menu);

  const pwd=(user.providerData||[]).some(p=>p.providerId==='password');
  if(pwd&&!user.emailVerified){
    bar.hidden=false;
    bar.innerHTML='<div class="wrap"><span>Potrdi e-poštni naslov, da boš lahko komentiral. Povezavo smo poslali na <b></b>.</span></div>';
    bar.querySelector('b').textContent=user.email;
    const w=bar.querySelector('.wrap');
    const re=el('button','linkbtn','Pošlji znova');
    const ok=el('button','linkbtn','Potrdil sem');
    const st=el('span','dim');
    re.addEventListener('click',async()=>{try{await resendVerification();st.textContent='Poslano.'}catch(e){st.textContent=authError(e)}});
    ok.addEventListener('click',async()=>{const u=await refreshUser();st.textContent=u.emailVerified?'Hvala, potrjeno.':'Še ni potrjeno.'});
    w.append(re,ok,st);
  }
}

/* ------- zagon ------- */
const headHost=document.getElementById('shell-head');
if(headHost)headHost.replaceWith(buildHeader());
const footHost=document.getElementById('shell-foot');
if(footHost)footHost.replaceWith(buildFooter());
const burger=document.getElementById('burger'),drawer=document.getElementById('drawer');
if(burger)burger.addEventListener('click',()=>{const o=drawer.classList.toggle('open');burger.setAttribute('aria-expanded',o)});
onUser(renderAccount);
loadCats().then(renderNav);
if(new URLSearchParams(location.search).get('prijava')!==null)openAuth('in');
