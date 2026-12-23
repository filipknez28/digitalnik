// Glava, noga, meni, prijavno okno, hitro iskanje in račun: skupno vsem stranem.
// Firebase (približno 700 KB) naložimo šele, ko je potreben: ob prijavi, pri komentiranju ali če je bralec že prijavljen.
import {setCats,CATS,el,initials,relTime,store,avatar} from './util.js';
import {nav,footer,ICON} from './render.mjs';

const GOOGLE_SVG='<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.9 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 40.4 44 35 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
const byId=id=>document.getElementById(id);
// prehod med stranmi, ki ga brskalnik prekine (hiter klik, preusmeritev), ni napaka
for(const t of ['pageswap','pagereveal'])addEventListener(t,e=>{const v=e.viewTransition;if(v)for(const k of ['ready','finished','updateCallbackDone'])v[k]?.catch?.(()=>{})});
const here=location.pathname.replace(/\/+$/,'')||'/';

/* ------- podatki lupine: rubrike, stalne strani, nastavitve -------
   Strani s strežnika jih imajo vpisane, statične (račun, pravne, 404) jih vzamejo iz brskalnika in nato osvežijo. */
const shape=d=>({cats:[],pages:[],site:{},latest:[],...(Array.isArray(d)?{cats:d}:d)});
const inline=byId('dg-data');
export let shell=shape(inline?JSON.parse(inline.textContent):store.get('dg-cats'));
setCats(shell.cats);
if(inline)store.set('dg-cats',{cats:shell.cats,pages:shell.pages,site:shell.site});
store.set('dg-slike-2',null); // ostanek starejše različice strani

export async function loadShell(){
  const r=await fetch('/api/page?t=lupina');
  if(!r.ok)throw new Error('lupina '+r.status);
  shell=shape(await r.json());setCats(shell.cats);
  store.set('dg-cats',{cats:shell.cats,pages:shell.pages,site:shell.site});
  paintShell();return shell;
}
/** Statične strani: sveži podatki lupine (na straneh s strežnika so že v HTML). */
export const shellReady=inline?Promise.resolve(shell):loadShell().catch(e=>{console.warn(e);return shell});

function paintShell(){
  const m=document.querySelector('.mainnav');if(m&&!inline)m.innerHTML=nav(CATS,here);
  const d=byId('drawerLinks');if(d)d.innerHTML=nav(CATS,here);
  const f=byId('shell-foot')||(!inline&&document.querySelector('.site-foot'));if(f)f.outerHTML=footer(shell);
}

/* ------- zaklep drsenja strani, ko je odprto okno, meni ali iskanje ------- */
const locks=new Set();
export function lock(name,on){
  on?locks.add(name):locks.delete(name);
  document.documentElement.classList.toggle('locked',locks.size>0);
}
/** Odpre <dialog> čez stran; Esc, past za fokus in vrnitev fokusa so delo brskalnika. */
export function openDialog(d,name){
  if(d.open)return;
  if(!d.dataset.on){d.dataset.on=1;d.addEventListener('close',()=>lock(name,false));d.addEventListener('click',e=>{if(e.target===d)d.close()})}
  lock(name,true);d.showModal();
}

/* ------- prijava ------- */
let authMod=null;const queue=[];
/** Naloži modul za račun. Če ne gre (ni povezave), napaka velja samo za ta poskus. */
export const loadAuth=()=>authMod||(authMod=import('./auth.js').then(A=>{
  A.onUser((u,role)=>renderAccount(A,u,role));queue.splice(0).forEach(fn=>fn(A));return A;
}).catch(e=>{authMod=null;throw e}));
/** Izvede fn(A), ko je modul za račun naložen, zdaj ali kasneje; sam ga ne naloži. */
export function whenAccount(fn){authMod?authMod.then(fn,()=>queue.push(fn)):queue.push(fn)}

let modal,setMode;
function buildModal(A){
  modal=el('dialog','modal');modal.id='authModal';modal.setAttribute('aria-labelledby','authTitle');
  modal.innerHTML=`
  <div class="panel" tabindex="-1">
    <button type="button" class="icon-btn panel-x" id="aX" aria-label="Zapri">${ICON.close}</button>
    <h2 id="authTitle">Prijava</h2>
    <p class="sub" id="authSub"></p>
    <div class="tabs" role="group" aria-label="Prijava ali registracija">
      <button type="button" data-mode="in" aria-pressed="true">Prijava</button>
      <button type="button" data-mode="up" aria-pressed="false">Registracija</button>
    </div>
    <button type="button" class="gbtn" id="gBtn">${GOOGLE_SVG}Nadaljuj z Google</button>
    <div class="or">ali z e-pošto</div>
    <form id="authForm" novalidate>
      <div id="nameRow" hidden><label class="f" for="aName">Ime, ki se prikaže pri komentarjih</label><input class="in" id="aName" autocomplete="nickname" maxlength="40"></div>
      <label class="f" for="aMail">E-pošta</label><input class="in" id="aMail" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" required>
      <label class="f" for="aPass">Geslo</label><input class="in" id="aPass" type="password" autocomplete="current-password" minlength="8">
      <label class="consent" id="consentRow" hidden><input type="checkbox" id="aConsent"><span>Potrjujem, da imam vsaj 15 let, da se strinjam s <a href="/pogoji" target="_blank">Pogoji uporabe</a> in da poznam <a href="/zasebnost" target="_blank">Politiko zasebnosti</a>.</span></label>
      <button class="btn solid full" id="aSubmit" type="submit">Prijavi se</button>
    </form>
    <p class="legal-note" id="gNote">Če računa še nimaš, ga s prijavo z Google ustvariš. S tem sprejmeš <a href="/pogoji" target="_blank">Pogoje uporabe</a>, potrdiš, da imaš vsaj 15 let, in da poznaš <a href="/zasebnost" target="_blank">Politiko zasebnosti</a>.</p>
    <div class="msg" id="aMsg" role="status" aria-live="polite"></div>
    <div class="foot-links"><button type="button" class="linkbtn" id="aForgot">Pozabljeno geslo</button><button type="button" class="linkbtn" id="aClose">Zapri</button></div>
  </div>`;
  document.body.appendChild(modal);
  const $=id=>modal.querySelector('#'+id),close=()=>modal.close();
  const msg=(t,ok)=>{const m=$('aMsg');m.textContent=t||'';m.className='msg '+(t?(ok?'ok':'err'):'')};
  let mode='in';
  setMode=m=>{
    mode=m;const up=m==='up';
    modal.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===m));
    $('nameRow').hidden=$('consentRow').hidden=!up;$('aForgot').hidden=$('gNote').hidden=up;
    $('aPass').autocomplete=up?'new-password':'current-password';
    $('aSubmit').textContent=up?'Ustvari račun':'Prijavi se';
    $('authTitle').textContent=up?'Registracija':'Prijava';
    $('authSub').textContent=up?'Brezplačno. Na e-pošto dobiš povezavo, s katero potrdiš naslov.':'Z računom lahko komentiraš pod članki.';
    msg('');
  };
  modal.querySelectorAll('.tabs button').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
  $('aClose').addEventListener('click',close);$('aX').addEventListener('click',close);
  const needConsent=()=>mode==='up'&&!$('aConsent').checked&&(msg('Za registracijo potrdi soglasje s Pogoji uporabe.'),true);

  $('gBtn').addEventListener('click',async()=>{
    msg('');if(needConsent())return;
    try{await A.loginGoogle();close()}catch(e){if(!A.wasCancelled(e))msg(A.authError(e))}
  });
  $('aForgot').addEventListener('click',async()=>{
    const mail=$('aMail').value.trim();
    if(!mail){msg('Vpiši e-poštni naslov in klikni znova.');$('aMail').focus();return}
    try{await A.resetPassword(mail);msg('Če račun s tem naslovom obstaja, smo poslali povezavo za novo geslo. Preveri tudi neželeno pošto.',true)}
    catch(e){msg(A.authError(e))}
  });
  $('authForm').addEventListener('submit',async e=>{
    e.preventDefault();msg('');
    const mail=$('aMail').value.trim(),pass=$('aPass').value,name=$('aName').value.trim();
    if(mode==='up'&&!name){msg('Vpiši ime.');$('aName').focus();return}
    if(!mail){msg('Vpiši e-poštni naslov.');$('aMail').focus();return}
    if(!pass||(mode==='up'&&pass.length<8)){msg(mode==='up'?'Geslo naj ima vsaj 8 znakov.':'Vpiši geslo.');$('aPass').focus();return}
    if(needConsent())return;
    const btn=$('aSubmit');btn.disabled=true;
    try{
      if(mode==='up'){await A.registerEmail(name,mail,pass);msg('Račun je ustvarjen. Na e-pošto smo poslali povezavo za potrditev naslova.',true);setTimeout(close,2600)}
      else{await A.loginEmail(mail,pass);close()}
      $('aPass').value='';
    }catch(err){msg(A.authError(err))}
    btn.disabled=false;
  });
}
/** Odpre prijavno okno (m: 'in' prijava, 'up' registracija). */
export async function openAuth(m='in'){
  if(qs&&qs.open)qs.close();
  closeDrawer();
  let A;
  try{A=await loadAuth();await A.authReady}
  catch(e){console.warn('prijava:',e);alert('Prijava se ni naložila. Preveri povezavo z internetom in poskusi znova.');return}
  if(A.currentUser())return; // prijava še velja, le ikone še ni bilo
  if(!modal)buildModal(A);
  setMode(m);openDialog(modal,'modal');modal.scrollTop=0;
  // na telefonu ne odpiramo tipkovnice takoj, da je najprej vidno celo okno
  (matchMedia('(pointer:fine)').matches?modal.querySelector(m==='up'?'#aName':'#aMail'):modal.querySelector('.panel')).focus({preventScroll:true});
}

/* ------- račun v glavi -------
   dg-who: začetnice in slika prijavljenega, da se ikona pokaže takoj (in da vemo, ali naložiti Firebase). */
function avatarBtn(name,photo){
  const b=avatar(name,photo,'avatar','button');b.type='button';
  b.setAttribute('aria-expanded','false');b.setAttribute('aria-label',('Račun '+b.textContent).trim());return b;
}
function loginBtn(){
  const b=el('button','btn small','Prijava');b.type='button';
  b.addEventListener('click',()=>openAuth('in'));return b;
}
let menuAbort=null;
function renderAccount(A,user,role){
  const box=byId('account');if(!box)return;
  store.set('dg-who',user?{i:[...initials(user.displayName||user.email)].join(' '),p:user.photoURL||'',...(role?{u:1}:{})}:null); // u: urednik, njegovih ogledov ne štejemo
  if(menuAbort)menuAbort.abort();
  const signal=(menuAbort=new AbortController()).signal;
  renderVerify(A,user,signal);
  if(!user){box.replaceChildren(loginBtn());return}
  const av=avatarBtn(user.displayName||user.email,user.photoURL),menu=el('div','menu');menu.hidden=true;
  const who=el('div','who');who.append(el('b',null,user.displayName||'Brez imena'),user.email||'');menu.append(who);
  const link=(t,h)=>{const a=el('a',null,t);a.href=h;menu.append(a)};
  link('Moj račun','/profil');if(role)link('Nadzorna plošča','/admin');
  const out=el('button',null,'Odjava');out.type='button';out.addEventListener('click',()=>A.logout());menu.append(out);
  const open=o=>{menu.hidden=!o;av.setAttribute('aria-expanded',o)};
  av.addEventListener('click',()=>open(menu.hidden));
  document.addEventListener('click',e=>{if(!box.contains(e.target))open(false)},{signal});
  box.addEventListener('focusout',e=>{if(e.relatedTarget&&!box.contains(e.relatedTarget))open(false)},{signal});
  box.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){open(false);av.focus()}},{signal});
  box.replaceChildren(av,menu);
}
function renderVerify(A,user,signal){
  const bar=byId('verifyBar');if(!bar)return;
  bar.hidden=true;bar.replaceChildren();
  if(!user||user.emailVerified||!A.hasPassword(user))return;
  const w=el('div','wrap'),t=el('span',null,'Za komentiranje potrdi e-poštni naslov. Povezavo smo poslali na '),st=el('span','dim');st.setAttribute('role','status');
  t.append(el('b',null,user.email),'.');
  const re=el('button','linkbtn','Pošlji znova'),ok=el('button','linkbtn','Naslov je potrjen');re.type=ok.type='button';
  re.addEventListener('click',async()=>{try{await A.resendVerification();st.textContent='Poslano. Preveri tudi neželeno pošto.'}catch(e){st.textContent=A.authError(e)}});
  ok.addEventListener('click',async()=>{try{if(!await A.refreshUser())st.textContent='Naslov še ni potrjen.'}catch(e){st.textContent=A.authError(e)}});
  // ko se bralec vrne iz pošte, stanje preverimo sami
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)A.refreshUser().catch(()=>{})},{signal});
  w.append(t,re,ok,st);bar.append(w);bar.hidden=false;
}

/* ------- mobilni meni ------- */
let burger,drawer;
function setDrawer(o){
  drawer.classList.toggle('open',o);burger.setAttribute('aria-expanded',o);
  burger.setAttribute('aria-label',o?'Zapri meni':'Meni');
  burger.innerHTML=o?ICON.close:ICON.menu;
  lock('drawer',o);
  for(const x of document.body.children)if(x!==drawer&&!x.classList.contains('site-head'))x.inert=o;
}
function closeDrawer(){if(drawer&&drawer.classList.contains('open'))setDrawer(false)}

/* ------- hitro iskanje v glavi ------- */
let qs=null,qsIn,qsRes,qsTimer=0,qsCall=null;
function buildSearch(){
  qs=el('dialog','qs');qs.id='qs';qs.setAttribute('aria-label','Iskanje');
  qs.innerHTML=`
    <div class="qs-panel"><div class="wrap">
      <form class="qs-form" action="/iskanje" role="search">
        <span class="qs-ico">${ICON.search}</span>
        <label class="sr" for="qsIn">Išči članke</label>
        <input id="qsIn" name="q" type="search" placeholder="Naslov, tema ali oznaka" autocomplete="off" enterkeyhint="search" spellcheck="false" maxlength="100">
        <button type="button" class="icon-btn qs-x" aria-label="Zapri iskanje">${ICON.close}</button>
      </form>
      <div class="qs-res" id="qsRes" aria-live="polite"></div>
    </div></div>`;
  document.body.appendChild(qs);
  qsIn=qs.querySelector('#qsIn');qsRes=qs.querySelector('#qsRes');
  qs.querySelector('.qs-x').addEventListener('click',()=>qs.close());
  qs.querySelector('form').addEventListener('submit',e=>{if(!qsIn.value.trim()){e.preventDefault();qsIn.focus()}});
  qsIn.addEventListener('input',()=>{clearTimeout(qsTimer);qsTimer=setTimeout(runQuick,160)});
  qs.addEventListener('keydown',e=>{
    const d=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;if(!d)return;
    const items=[qsIn,...qsRes.querySelectorAll('a')],i=items.indexOf(document.activeElement);
    if(i<0)return;
    e.preventDefault();items[Math.max(0,Math.min(items.length-1,i+d))].focus();
  });
}
function hitRow(a){
  const x=el('a','qs-hit');x.href=a.url;
  const m=el('span','qs-meta');m.append(el('span','cat',a.cat),el('span','when',relTime(a.at)));
  x.append(m,el('span','qs-title',a.title));return x;
}
async function runQuick(){
  const v=qsIn.value.trim();
  if(qsCall)qsCall.abort();
  if(!v){qsRes.replaceChildren();return}
  const call=qsCall=new AbortController();
  if(!qsRes.firstChild)qsRes.replaceChildren(el('p','qs-note','Iščem …'));
  let r;
  try{
    const x=await fetch('/api/page?t=isci&q='+encodeURIComponent(v),{signal:call.signal});
    if(!x.ok)throw new Error(x.status);
    r=await x.json();
  }catch(e){if(e.name!=='AbortError')qsRes.replaceChildren(el('p','qs-note','Iskanje trenutno ni na voljo. Poskusi čez nekaj trenutkov.'));return}
  if(!r.total){qsRes.replaceChildren(el('p','qs-note','Za »'+v+'« ni zadetkov. Poskusi krajšo ali drugačno besedo.'));return}
  const all=el('a','qs-all',r.total>r.hits.length?'Vseh zadetkov: '+r.total:'Odpri na strani iskanja');all.href='/iskanje?q='+encodeURIComponent(v);
  qsRes.replaceChildren(...r.hits.map(hitRow),all);
}
function openSearch(){
  const pageQ=byId('q');closeDrawer(); // na strani iskanja samo skočimo v polje
  if(pageQ){pageQ.focus();pageQ.select();return}
  if(!qs)buildSearch();
  openDialog(qs,'search');qsIn.focus({preventScroll:true});qsIn.select();
}

/* ------- zagon ------- */
const head=document.querySelector('.site-head');
head.insertAdjacentHTML('afterend',`<nav class="drawer" id="drawer" aria-label="Meni"><form class="drawer-search" action="/iskanje" role="search"><label class="sr" for="drawerQ">Išči članke</label><input class="in" id="drawerQ" name="q" type="search" placeholder="Išči članke" autocomplete="off" enterkeyhint="search" maxlength="100"><button class="icon-btn" type="submit" aria-label="Išči">${ICON.search}</button></form><div class="drawer-links" id="drawerLinks"></div></nav><div class="verify-bar" id="verifyBar" hidden></div>`);
paintShell();
burger=byId('burger');drawer=byId('drawer');
burger.addEventListener('click',()=>setDrawer(!drawer.classList.contains('open')));
matchMedia('(min-width:861px)').addEventListener('change',closeDrawer);
drawer.addEventListener('click',e=>{if(e.target.closest('a'))closeDrawer()});
byId('searchBtn').addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.button)return; // nov zavihek: navadna povezava
  e.preventDefault();openSearch();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeDrawer();return}
  // bližnjica »/« odpre iskanje
  if(e.key!=='/'||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return;
  const t=e.target;if(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
  e.preventDefault();openSearch();
});

const who=store.get('dg-who');
byId('account').replaceChildren(who?avatarBtn(who.i,who.p):loginBtn());
if(who){
  loadAuth().catch(e=>console.warn('račun:',e));
  // klik, preden je račun naložen: počakamo in odpremo meni
  byId('account').firstChild.addEventListener('click',()=>loadAuth().then(A=>A.authReady).then(()=>byId('account').firstChild.click(),()=>openAuth('in')),{once:true});
}
if(new URLSearchParams(location.search).has('prijava'))openAuth('in');

// Obrazci z data-popup (novičnik): po oddaji odpri stran storitve v oknu (brez inline onsubmit, zaradi CSP)
document.querySelectorAll('form[data-popup]').forEach(f=>f.addEventListener('submit',()=>window.open(f.dataset.popup,'popupwindow')));
