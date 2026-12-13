// Glava, noga, prijavno okno, hitro iskanje in meni računa: skupno vsem straneh.
// Pomembno: tu ne uvažamo Firebase statično. Glava in noga se morata izrisati takoj,
// Firebase (≈700 KB) pa naložimo v ozadju z dinamičnim import().
import {CATS,setCats,el,initials,esc,catName,relTime,articleUrl} from './util.js';

const GOOGLE_SVG='<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.9 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 40.4 44 35 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
const SEARCH_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const CLOSE_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const LOGO_HTML='<img class="logo-img" src="/logo.png" width="905" height="216" alt="Digitalnik">';
const BURGER_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

// Firebase moduli: naložimo jih enkrat, v ozadju.
let authMod=null;
const authP=()=>authMod||(authMod=import('./auth.js'));
const dataP=()=>import('./data.js');

/* ------- rubrike: najprej iz predpomnilnika (takoj), nato sveže iz baze ------- */
function cachedCats(){
  try{return JSON.parse(localStorage.getItem('dg-cats')||sessionStorage.getItem('dg-cats')||'[]')}catch(e){return []}
}
setCats(cachedCats());

const here=location.pathname.replace(/\/+$/,'');
function navHTML(){
  return CATS.filter(c=>c.showInHeader).map(c=>{
    const href='/kategorija/'+encodeURIComponent(c.slug);
    return `<a href="${href}"${here===href?' aria-current="page"':''}>${esc(c.name)}</a>`;
  }).join('');
}
function drawerSearchHTML(){
  return `<form class="drawer-search" action="/iskanje" role="search"><label class="sr" for="drawerQ">Iskanje</label><input class="in" id="drawerQ" name="q" type="search" placeholder="Išči članke" autocomplete="off" enterkeyhint="search"><button class="icon-btn" type="submit" aria-label="Išči">${SEARCH_SVG}</button></form>`;
}
function footCatsHTML(){return CATS.map(c=>`<li><a href="/kategorija/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`).join('')}
function renderNav(){
  const m=document.querySelector('.mainnav');if(m){const h=navHTML();if(m.innerHTML!==h)m.innerHTML=h}
  const d=document.getElementById('drawerLinks');if(d)d.innerHTML=navHTML();
  const f=document.getElementById('footCats');if(f)f.innerHTML=footCatsHTML();
}

/* Ista oznaka kot v HTML datotekah (te jo imajo že vpisano, da se glava pokaže brez čakanja). */
function headerHTML(){
  return `<header class="site-head">
    <div class="wrap">
      <a class="logo" href="/" aria-label="Digitalnik, domov">${LOGO_HTML}</a>
      <nav class="mainnav" aria-label="Rubrike"></nav>
      <div class="head-tools">
        <a class="icon-btn" id="searchBtn" href="/iskanje" aria-label="Iskanje">${SEARCH_SVG}</a>
        <div class="account" id="account"></div>
        <button class="icon-btn burger" id="burger" type="button" aria-label="Meni" aria-expanded="false" aria-controls="drawer">${BURGER_SVG}</button>
      </div>
    </div>
  </header>`;
}

function buildFooter(){
  const f=el('footer','site-foot');
  f.innerHTML=`
  <div class="wrap">
    <div class="foot-grid">
      <div><a class="logo" href="/" aria-label="Digitalnik, domov">${LOGO_HTML}</a><p>Slovenski tehnološki medij: AI, telefoni, igre in internet. Ko tehnološke novice postanejo razumljive.</p></div>
      <div><h4>Rubrike</h4><ul id="footCats">${footCatsHTML()}</ul></div>
      <div><h4>Digitalnik</h4><ul><li><a href="/iskanje">Iskanje</a></li><li><a href="/#novicnik">Novičnik</a></li><li><a href="/profil">Moj račun</a></li></ul></div>
    </div>
    <div class="foot-end"><span>© ${new Date().getFullYear()} Digitalnik</span><span class="foot-legal"><a href="/zasebnost">Zasebnost</a><a href="/piskotki">Piškotki</a><a href="/pogoji">Pogoji uporabe</a></span><span>Izdelava strani: FK Digital</span></div>
  </div>`;
  return f;
}

/* ------- zaklep drsenja strani, ko je odprto okno, meni ali iskanje ------- */
const locks=new Set();
function lock(name,on){
  on?locks.add(name):locks.delete(name);
  document.documentElement.classList.toggle('locked',locks.size>0);
}

/* ------- prijavno okno ------- */
let modal,mode='in',setModeFn,lastFocus=null;
function buildModal(A){
  modal=el('div','modal');modal.id='authModal';
  modal.innerHTML=`
  <div class="panel" role="dialog" aria-modal="true" aria-labelledby="authTitle" tabindex="-1">
    <button type="button" class="icon-btn panel-x" id="aX" aria-label="Zapri">${CLOSE_SVG}</button>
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
      <label class="f" for="aMail">E-pošta</label><input class="in" id="aMail" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" required>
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
  const close=()=>{
    if(!modal.classList.contains('open'))return;
    modal.classList.remove('open');lock('modal',false);
    if(lastFocus&&lastFocus.focus)lastFocus.focus({preventScroll:true});
  };
  $('aClose').addEventListener('click',close);
  $('aX').addEventListener('click',close);
  modal.addEventListener('click',e=>{if(e.target===modal)close()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});

  $('gBtn').addEventListener('click',async()=>{
    msg('');
    if(mode==='up'&&!$('aConsent').checked){msg('Za nadaljevanje potrdi soglasje s Pogoji in Politiko zasebnosti.');return}
    try{await A.loginGoogle();close()}
    catch(e){if(e.code!=='auth/popup-closed-by-user'&&e.code!=='auth/cancelled-popup-request')msg(A.authError(e))}
  });
  $('aForgot').addEventListener('click',async()=>{
    const mail=$('aMail').value.trim();
    if(!mail){msg('Vpiši e-poštni naslov in klikni znova.');return}
    try{await A.resetPassword(mail);msg('Poslali smo povezavo za novo geslo. Preveri tudi mapo z neželeno pošto.',true)}
    catch(e){msg(A.authError(e))}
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
      if(mode==='up'){await A.registerEmail(name,mail,pass);msg('Račun je ustvarjen. Poslali smo potrditveno e-pošto.',true);setTimeout(close,1400)}
      else{await A.loginEmail(mail,pass);close()}
    }catch(err){msg(A.authError(err))}
    btn.disabled=false;
  });
  return setMode;
}
export async function openAuth(m='in'){
  lastFocus=document.activeElement;
  closeSearch();closeDrawer();
  const A=await authP();
  if(!modal)setModeFn=buildModal(A);
  setModeFn(m);modal.classList.add('open');lock('modal',true);
  modal.scrollTop=0;
  // Na telefonu ne odpiramo tipkovnice takoj: najprej naj človek vidi celo okno.
  if(matchMedia('(pointer:fine)').matches)modal.querySelector(m==='up'?'#aName':'#aMail').focus({preventScroll:true});
  else modal.querySelector('.panel').focus({preventScroll:true});
}

/* ------- stanje računa v glavi ------- */
// Zadnje znano stanje hranimo lokalno, da prijavljen bralec takoj vidi svojo ikono (brez preskoka gumba).
function hint(user){
  try{
    if(user)localStorage.setItem('dg-who',JSON.stringify({i:initials(user.displayName||user.email),p:user.photoURL||''}));
    else localStorage.removeItem('dg-who');
  }catch(e){}
}
function avatarBtn(ini,photo){
  const av=el('button','avatar');av.type='button';
  av.setAttribute('aria-haspopup','true');av.setAttribute('aria-expanded','false');av.setAttribute('aria-label','Račun');
  if(photo){const i=document.createElement('img');i.src=photo;i.alt='';i.referrerPolicy='no-referrer';av.appendChild(i)}
  else av.textContent=ini;
  return av;
}
function loginBtn(){
  const b=el('button','btn small','Prijava');b.type='button';
  b.addEventListener('click',()=>openAuth('in'));
  return b;
}
function renderAccountHint(){
  const box=document.getElementById('account');if(!box)return;
  let h=null;try{h=JSON.parse(localStorage.getItem('dg-who')||'null')}catch(e){}
  box.innerHTML='';
  box.appendChild(h?avatarBtn(h.i,h.p):loginBtn());
}
let docClick=null;
function renderAccount(A,user){
  const box=document.getElementById('account');
  if(!box)return;
  hint(user);
  box.innerHTML='';
  const bar=document.getElementById('verifyBar');
  if(bar){bar.hidden=true;bar.innerHTML=''}
  if(!user){box.appendChild(loginBtn());return}
  const av=avatarBtn(initials(user.displayName||user.email),user.photoURL);
  const menu=el('div','menu');menu.hidden=true;
  const who=el('div','who');who.appendChild(el('b',null,user.displayName||'Brez imena'));who.appendChild(document.createTextNode(user.email||''));
  menu.appendChild(who);
  const prof=el('a',null,'Moj račun');prof.href='/profil';menu.appendChild(prof);
  if(A.isAdmin(user)){const a=el('a',null,'Nadzorna plošča');a.href='/admin';menu.appendChild(a)}
  const out=el('button',null,'Odjava');out.type='button';out.addEventListener('click',()=>A.signOut(A.auth));menu.appendChild(out);
  const setOpen=o=>{menu.hidden=!o;av.setAttribute('aria-expanded',o)};
  av.addEventListener('click',e=>{e.stopPropagation();setOpen(menu.hidden)});
  if(docClick)document.removeEventListener('click',docClick);
  docClick=()=>setOpen(false);
  document.addEventListener('click',docClick);
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){setOpen(false);av.focus()}});
  box.appendChild(av);box.appendChild(menu);

  const pwd=(user.providerData||[]).some(p=>p.providerId==='password');
  if(bar&&pwd&&!user.emailVerified){
    bar.hidden=false;
    bar.innerHTML='<div class="wrap"><span>Potrdi e-poštni naslov, da boš lahko komentiral. Povezavo smo poslali na <b></b>.</span></div>';
    bar.querySelector('b').textContent=user.email;
    const w=bar.querySelector('.wrap');
    const re=el('button','linkbtn','Pošlji znova');
    const ok=el('button','linkbtn','Potrdil sem');
    const st=el('span','dim');
    re.addEventListener('click',async()=>{try{await A.resendVerification();st.textContent='Poslano.'}catch(e){st.textContent=A.authError(e)}});
    ok.addEventListener('click',async()=>{const u=await A.refreshUser();st.textContent=u.emailVerified?'Hvala, potrjeno.':'Še ni potrjeno.'});
    w.append(re,ok,st);
  }
}

/* ------- mobilni meni ------- */
let burger,drawer;
function setDrawer(o){
  if(!drawer)return;
  drawer.classList.toggle('open',o);burger.setAttribute('aria-expanded',o);
  burger.setAttribute('aria-label',o?'Zapri meni':'Meni');
  burger.innerHTML=o?CLOSE_SVG:BURGER_SVG;
  lock('drawer',o);
}
function closeDrawer(){if(drawer&&drawer.classList.contains('open'))setDrawer(false)}

/* ------- hitro iskanje v glavi ------- */
let qs=null,qsIn,qsRes,qsBtn,qsTimer=0,qsSeq=0;
function buildSearch(){
  qs=el('div','qs');qs.id='qs';qs.hidden=true;
  qs.innerHTML=`
    <div class="qs-panel" role="dialog" aria-label="Iskanje">
      <div class="wrap">
        <form class="qs-form" action="/iskanje" role="search">
          <span class="qs-ico">${SEARCH_SVG}</span>
          <label class="sr" for="qsIn">Išči članke</label>
          <input id="qsIn" name="q" type="search" placeholder="Išči članke: naslov, tema ali oznaka" autocomplete="off" enterkeyhint="search" spellcheck="false">
          <button type="button" class="icon-btn qs-x" aria-label="Zapri iskanje">${CLOSE_SVG}</button>
        </form>
        <div class="qs-res" id="qsRes" aria-live="polite"></div>
      </div>
    </div>`;
  document.body.appendChild(qs);
  qsIn=qs.querySelector('#qsIn');qsRes=qs.querySelector('#qsRes');
  qs.querySelector('.qs-x').addEventListener('click',closeSearch);
  qs.addEventListener('click',e=>{if(e.target===qs)closeSearch()});
  qs.querySelector('form').addEventListener('submit',e=>{
    const v=qsIn.value.trim();
    if(!v){e.preventDefault();qsIn.focus()}
  });
  qsIn.addEventListener('input',()=>{clearTimeout(qsTimer);qsTimer=setTimeout(runQuick,140)});
  qs.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();closeSearch();return}
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    const items=[qsIn,...qs.querySelectorAll('.qs-hit,.qs-all')];
    const i=items.indexOf(document.activeElement);
    if(i<0)return;
    e.preventDefault();
    const n=items[Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowDown'?1:-1)))];
    n.focus();
  });
}
function hitRow(a){
  const x=el('a','qs-hit');x.href=articleUrl(a);
  const m=el('span','qs-meta');
  m.appendChild(el('span','cat',catName(a.category)||'Novice'));
  m.appendChild(el('span','when',relTime(a.publishedAt)));
  x.appendChild(m);
  x.appendChild(el('span','qs-title',a.title||''));
  return x;
}
async function runQuick(){
  const v=qsIn.value.trim();
  const seq=++qsSeq;
  if(!v){qsRes.innerHTML='';return}
  let S,pool;
  try{
    S=await import('./searchcore.js');
    if(!qsRes.firstChild)qsRes.innerHTML='<p class="qs-note">Iščem …</p>';
    pool=await S.getPool();
  }catch(e){console.warn(e);if(seq===qsSeq)qsRes.innerHTML='<p class="qs-note">Iskanje trenutno ni na voljo.</p>';return}
  if(seq!==qsSeq)return;
  const hits=S.find(pool,v);
  qsRes.innerHTML='';
  if(!hits.length){qsRes.appendChild(el('p','qs-note','Za »'+v+'« ni zadetkov. Poskusi krajšo ali drugačno besedo.'));return}
  hits.slice(0,6).forEach(a=>qsRes.appendChild(hitRow(a)));
  const all=el('a','qs-all',hits.length>6?'Vseh '+hits.length+' zadetkov':'Odpri na strani iskanja');
  all.href='/iskanje?q='+encodeURIComponent(v);
  qsRes.appendChild(all);
}
function openSearch(){
  if(!qs)buildSearch();
  closeDrawer();
  qs.hidden=false;
  requestAnimationFrame(()=>qs.classList.add('open'));
  qsBtn.setAttribute('aria-expanded','true');
  lock('search',true);
  qsIn.focus({preventScroll:true});qsIn.select();
  // nabor člankov začnemo nalagati takoj, da je prvi zadetek hiter
  import('./searchcore.js').then(S=>S.getPool()).catch(()=>{});
}
function closeSearch(){
  if(!qs||qs.hidden)return;
  qs.classList.remove('open');qs.hidden=true;
  qsBtn.setAttribute('aria-expanded','false');
  lock('search',false);
  qsBtn.focus({preventScroll:true});
}

/* ------- zagon ------- */
let head=document.querySelector('.site-head');
if(!head){
  const host=document.getElementById('shell-head');
  if(host){host.insertAdjacentHTML('beforebegin',headerHTML());host.remove()}
  head=document.querySelector('.site-head');
}
if(head){
  renderNav();
  // mobilni meni in vrstica za potrditev e-pošte
  head.insertAdjacentHTML('afterend',`<nav class="drawer" id="drawer" aria-label="Meni">${drawerSearchHTML()}<div class="drawer-links" id="drawerLinks">${navHTML()}</div></nav><div class="verify-bar" id="verifyBar" hidden></div>`);
  burger=document.getElementById('burger');drawer=document.getElementById('drawer');
  burger.addEventListener('click',()=>setDrawer(!drawer.classList.contains('open')));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDrawer()});
  addEventListener('resize',()=>{if(innerWidth>860)closeDrawer()});

  qsBtn=document.getElementById('searchBtn');
  if(qsBtn){
    qsBtn.setAttribute('aria-haspopup','dialog');qsBtn.setAttribute('aria-expanded','false');
    qsBtn.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.button)return; // nov zavihek: pusti navadno povezavo
      e.preventDefault();
      const pageQ=document.getElementById('q'); // na strani iskanja samo skočimo v polje
      if(pageQ){pageQ.focus();pageQ.select();return}
      qs&&!qs.hidden?closeSearch():openSearch();
    });
  }
  // bližnjica: »/« odpre iskanje
  document.addEventListener('keydown',e=>{
    if(e.key!=='/'||e.metaKey||e.ctrlKey||e.altKey)return;
    const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    e.preventDefault();const pageQ=document.getElementById('q');
    if(pageQ){pageQ.focus();return}
    openSearch();
  });
  renderAccountHint();
}
const footHost=document.getElementById('shell-foot');
if(footHost)footHost.replaceWith(buildFooter());

// Firebase v ozadju: stanje računa in sveže rubrike
authP().then(A=>A.onUser(u=>renderAccount(A,u))).catch(e=>console.warn('prijava:',e));
dataP().then(D=>D.loadCats()).then(renderNav).catch(()=>{});
if(new URLSearchParams(location.search).get('prijava')!==null)openAuth('in');

// Obrazci z data-popup (novičnik): po oddaji odpri stran storitve v oknu (brez inline onsubmit, zaradi CSP)
document.querySelectorAll('form[data-popup]').forEach(f=>f.addEventListener('submit',()=>window.open(f.dataset.popup,'popupwindow')));
