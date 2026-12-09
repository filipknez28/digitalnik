// Nadzorna plošča: prijavna vrata + usmerjanje po #/poti
import {el} from '../util.js';
import {onUser,isAdmin,authReady} from '../auth.js';
import {openAuth} from '../shell.js';
import {renderOverview,renderArticles} from './articles.js';
import {renderEditor} from './editor.js';
import {renderComments} from './comments.js';
import {renderLayout} from './layout.js';
import {renderUsers} from './users.js';
import {renderMigrate} from './migrate.js';

const root=document.getElementById('adminRoot');
const NAV=[
  ['#/','Pregled'],['#/clanki','Članki'],['#/komentarji','Komentarji'],
  ['#/postavitev','Prva stran'],['#/uporabniki','Uporabniki'],['#/uvoz','Uvoz starih novic']
];
let user=null,content=null,navEl=null;

function gate(title,text,withLogin){
  root.innerHTML='';
  const w=el('div','wrap');const b=el('div','a-gate');
  b.appendChild(el('h1','h-display',title));b.appendChild(el('p',null,text));
  if(withLogin){const x=el('button','btn solid','Prijava');x.addEventListener('click',()=>openAuth('in'));b.appendChild(x)}
  else{const a=el('a','btn','Nazaj na stran');a.href='/';b.appendChild(a)}
  w.appendChild(b);root.appendChild(w);content=null;
}
function shell(){
  root.innerHTML='';
  const w=el('div','a-shell');
  navEl=el('nav','a-nav');navEl.setAttribute('aria-label','Nadzorna plošča');
  NAV.forEach(([h,t])=>{const a=el('a',null,t);a.href=h;a.dataset.h=h;navEl.appendChild(a)});
  content=el('main','a-content');content.id='main';
  w.append(navEl,content);root.appendChild(w);
}
let lastHash=location.hash,skipNext=false;
async function route(){
  if(!content)return;
  lastHash=location.hash;
  const [path,qs]=(location.hash||'#/').split('?');
  const params=new URLSearchParams(qs||'');
  const seg=path.replace(/^#\/?/,'').split('/');
  navEl.querySelectorAll('a').forEach(a=>{
    const h=a.dataset.h.replace('#/','');
    const on=(seg[0]===h)||(h==='clanki'&&(seg[0]==='nov'||seg[0]==='uredi'))||(h===''&&seg[0]==='');
    on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  });
  window.onbeforeunload=null;
  try{
    switch(seg[0]){
      case'':await renderOverview(content);break;
      case'clanki':await renderArticles(content);break;
      case'nov':await renderEditor(content,null,user);break;
      case'uredi':await renderEditor(content,seg[1],user);break;
      case'komentarji':await renderComments(content,params.get('f')||'vsi');break;
      case'postavitev':await renderLayout(content);break;
      case'uporabniki':await renderUsers(content);break;
      case'uvoz':await renderMigrate(content);break;
      default:location.hash='#/';
    }
  }catch(e){console.warn(e);content.innerHTML='';content.appendChild(el('p','a-dim','Nekaj je šlo narobe: '+(e.message||e)))}
}
// urejevalnik ob neshranjenih spremembah nastavi onbeforeunload; enako vprašamo pri premiku po meniju
window.addEventListener('hashchange',()=>{
  if(skipNext){skipNext=false;return}
  const dirty=typeof window.onbeforeunload==='function'&&window.onbeforeunload();
  if(dirty&&!confirm('Imaš neshranjene spremembe. Res zapustim urejevalnik?')){skipNext=true;location.hash=lastHash;return}
  route();
});

gate('Nadzorna plošča','Nalagam …',false);
authReady.then(()=>onUser(u=>{
  user=u;
  if(!u)return gate('Nadzorna plošča','Prijavi se z računom urednika.',true);
  if(!isAdmin(u)){
    const unverified=u.email&&!u.emailVerified;
    return gate('Ni dostopa',unverified?'Potrdi e-poštni naslov in osveži stran.':'Ta račun nima pravic urednika.',false);
  }
  if(!content)shell();
  route();
}));
