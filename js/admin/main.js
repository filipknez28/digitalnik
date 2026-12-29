// Nadzorna plošča: prijavna vrata in usmerjanje po #/poti. Vsaka stran se naloži šele, ko jo odpreš.
import {el} from '../util.js';
import {loadAuth,openAuth} from '../shell.js';
import {btn,link,errText} from './ui.js';

const root=document.getElementById('adminRoot');
// [pot, ime, samo za lastnika strani]
const NAV=[['','Pregled'],['clanki','Članki'],['postavitev','Prva stran'],['komentarji','Komentarji'],['vprasanja','Vprašanja'],['slovarcek','Slovarček',1],['novicnik','Novičnik',1],['rubrike','Rubrike',1],['uporabniki','Uporabniki',1],['nastavitve','Nastavitve',1],['orodja','Orodja',1]];
const editor=()=>import('./editor.js').then(m=>m.renderEditor);
const VIEWS={
  '':()=>import('./articles.js').then(m=>m.renderOverview),
  clanki:()=>import('./articles.js').then(m=>m.renderArticles),
  nov:editor,'nova-stran':editor,uredi:editor,
  postavitev:()=>import('./layout.js').then(m=>m.renderLayout),
  komentarji:()=>import('./comments.js').then(m=>m.renderComments),
  vprasanja:()=>import('./questions.js').then(m=>m.renderQuestions),
  slovarcek:()=>import('./glossary.js').then(m=>m.renderGlossary),
  novicnik:()=>import('./newsletter.js').then(m=>m.renderNewsletter),
  rubrike:()=>import('./categories.js').then(m=>m.renderCategories),
  uporabniki:()=>import('./users.js').then(m=>m.renderUsers),
  nastavitve:()=>import('./settings.js').then(m=>m.renderSettings),
  orodja:()=>import('./tools.js').then(m=>m.renderTools)
};
const IN={nov:'clanki','nova-stran':'clanki',uredi:'clanki'},OLD={uvoz:'orodja',testni:'orodja'};
let user=null,role='',main=null,nav=null,shown='',dirty=null,first=true;

function gate(title,text,action){
  main=null;
  const m=el('main','wrap'),b=el('div','a-gate');m.id='main';m.tabIndex=-1;
  b.append(el('h1','h-display',title),el('p',null,text),...(action?[action]:[]));m.append(b);root.replaceChildren(m);
}
async function frame(){
  const w=el('div','a-shell'),side=el('div','a-side'),live=el('p','a-live');
  nav=el('nav','a-nav');nav.setAttribute('aria-label','Nadzorna plošča');live.setAttribute('role','status');
  nav.append(...NAV.filter(x=>role==='admin'||!x[2]).map(([h,t])=>{const a=link(t,'#/'+h);a.dataset.h=h;return a}));
  main=el('main','a-content');main.id='main';main.tabIndex=-1;
  side.append(nav,live);w.append(side,main);root.replaceChildren(w);
  const api=await import('./api.js');
  let t=0;api.onLive(s=>{live.textContent=s;clearTimeout(t);if(!/…$/.test(s))t=setTimeout(()=>{live.textContent=''},8000)});
  api.server('/api/kopija',{delo:'naredi'}).catch(e=>console.warn('kopija:',e)); // varnostna kopija, če današnje še ni
  await api.loadCats().catch(e=>console.warn('rubrike:',e));
}
async function route(){
  if(!main)return;
  const hash=location.hash||'#/';
  if(dirty&&hash!==shown&&dirty()&&!confirm('Spremembe še niso shranjene. '+(IN[shown.slice(2).split('/')[0]]?'Vseeno zapustim članek? Kopija ostane v tem brskalniku.':'Vseeno zapustim stran?')+'')){history.replaceState(null,'',shown);return}
  dirty=null;shown=hash;
  const [path,qs]=hash.slice(2).split('?'),[name,arg]=path.split('/'),at=IN[name]||name;
  if(OLD[name]){location.replace('#/'+OLD[name]);return} // zaznamki iz prejšnje različice
  const known=NAV.find(x=>x[0]===at);
  if(!VIEWS[name]||!known||(known[2]&&role!=='admin')){location.replace('#/');return}
  nav.querySelectorAll('a').forEach(a=>{
    if(a.dataset.h!==at){a.removeAttribute('aria-current');return}
    a.setAttribute('aria-current','page');nav.scrollLeft=a.offsetLeft-(nav.clientWidth-a.offsetWidth)/2; // na telefonu je meni v eni vrstici
  });
  document.title=known[1]+' | Nadzorna plošča';
  // vsaka stran riše v svoj element, zato prepočasen odgovor prejšnje strani ne prepiše nove
  const page=el('div');page.append(el('p','a-dim','Nalagam …'));main.replaceChildren(page);scrollTo(0,0);
  try{
    const view=await VIEWS[name]();
    if(!page.isConnected)return;
    page.replaceChildren();
    await view(page,{name,arg,params:new URLSearchParams(qs||''),user,role,guard:fn=>{if(page.isConnected)dirty=fn}});
    if(!first&&page.isConnected&&document.activeElement===document.body)main.focus({preventScroll:true}); // bralnik zaslona prebere novo stran
    first=false;
  }catch(e){
    console.warn(e);
    page.replaceChildren(el('h1',null,known[1]),el('p','a-dim',errText(e)),btn('Poskusi znova','solid',()=>{shown='';return route()}));
  }
}
/** Naslov se zamenja brez ponovnega nalaganja strani (nov članek dobi ID). */
export function rename(hash){shown=hash;history.replaceState(null,'',hash)}
addEventListener('hashchange',route);
addEventListener('beforeunload',e=>{if(dirty&&dirty()){e.preventDefault();e.returnValue=true}}); // returnValue za starejše brskalnike

gate('Nadzorna plošča','Nalagam …');
loadAuth().then(A=>A.onUser(async(u,r)=>{
  if(main&&u&&user&&u.uid===user.uid&&r===role){user=u;return} // sprememba profila ne zapre odprtega članka
  user=u;role=r;
  if(!u)return gate('Nadzorna plošča','Prijavi se z računom urednika.',btn('Prijava','solid',()=>openAuth('in')));
  if(!r)return gate('Ni dostopa',u.email&&!u.emailVerified?'Potrdi e-poštni naslov in osveži stran.':'Ta račun nima pravic urednika.',link('Nazaj na stran','/','btn'));
  await frame();route();
})).catch(e=>{console.warn(e);gate('Nadzorna plošča','Prijave ni bilo mogoče naložiti. Preveri internet.',btn('Poskusi znova','solid',()=>location.reload()))});
