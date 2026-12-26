// Shranjeni članki. Brez prijave je seznam samo v tem brskalniku; prijavljeni bralec ga ima v računu, zato je na vseh napravah enak
// (nekateri brskalniki, na primer Safari, zapise strani po tednu brez obiska izbrišejo). Strežnik: api/bralci.mjs.
import {el,store,CATS} from './util.js';
import {hit} from './render.mjs';
import {openAuth,whenAccount} from './shell.js';

const KEY='dg-shranjeno',MAX=100,FRESH=6e5; // FRESH: kako dolgo velja seznam iz računa brez novega branja
const list=document.getElementById('shranjeno');
/** {ids:[najnovejši prvi], u: račun, iz katerega je seznam, t: čas zadnjega branja} */
function read(){const d=store.get(KEY);return d&&Array.isArray(d.ids)?d:{ids:[]}}
let user=null,turn=0;
const has=id=>read().ids.includes(id);
if(read().u&&!store.get('dg-who'))store.set(KEY,null); // odjava: seznam iz računa ne ostane na napravi

async function call(delo,data){
  const r=await fetch('/api/bralci',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({delo,...data,idToken:await user.getIdToken()})}),j=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error('shranjeno '+r.status),{full:j.error==='polno'});
  return j.ids;
}
/** Prvič po prijavi seznam iz brskalnika doda v račun, nato velja tisti iz računa. */
async function sync(){
  const s=read(),mine=s.u===user.uid,my=++turn;
  if(mine&&!list&&Date.now()-(s.t||0)<FRESH)return;
  try{
    const ids=await(mine||(!s.u&&!s.ids.length)?call('shranjeno'):call('zdruzi',{ids:s.u?[]:s.ids}));
    if(my!==turn)return; // medtem je bralec seznam spremenil
    store.set(KEY,{ids,u:user.uid,t:Date.now()});paint();
  }catch(e){console.warn(e)}
}
whenAccount(A=>A.onUser(u=>{
  const was=user;user=u;
  if(u){if(!was||was.uid!==u.uid)sync()}
  else if(read().u){turn++;store.set(KEY,null);paint()}
  if(list)note();
}));

/** Doda ali odstrani članek; vrne besedilo napake ali ''. */
async function toggle(id,on){
  const s=read();
  if(on&&s.ids.length>=MAX)return `Na seznamu je že ${MAX} člankov. Najprej katerega odstrani.`;
  turn++;
  if(!store.set(KEY,{...s,ids:on?[id,...s.ids.filter(x=>x!==id)]:s.ids.filter(x=>x!==id)}))return 'Brskalnik ne dovoli shranjevanja.';
  paint();
  if(!user)return '';
  if(read().u!==user.uid){await sync();return ''}
  try{const my=turn,ids=await call(on?'shrani':'odstrani',{ids:[id]});if(my===turn){store.set(KEY,{ids,u:user.uid,t:Date.now()});paint()}return ''}
  catch(e){
    console.warn(e);const x=read();turn++;
    store.set(KEY,{...x,ids:on?x.ids.filter(y=>y!==id):[id,...x.ids.filter(y=>y!==id)]});paint();
    return e.full?`Na seznamu je že ${MAX} člankov. Najprej katerega odstrani.`:'Shranjevanje ni uspelo. Poskusi znova.';
  }
}

/* ------- gumbi pri članku ------- */
const buttons=[...document.querySelectorAll('[data-shrani]')];
function paint(){
  for(const b of buttons){
    const on=has(b.dataset.shrani);
    b.textContent=on?'Shranjeno':'Shrani za pozneje';b.setAttribute('aria-pressed',on);b.hidden=false;
    let a=b.nextElementSibling;
    if(!a||!a.matches('.shrani-seznam')){a=el('a','shrani-seznam','Odpri seznam');a.href='/shranjeno';b.after(a)}
    a.hidden=!on;
  }
  if(list)draw();
}
buttons.forEach(b=>b.addEventListener('click',async()=>{
  const bad=await toggle(b.dataset.shrani,!has(b.dataset.shrani));
  if(bad){const m=el('span','shrani-napaka',bad);m.setAttribute('role','alert');b.after(m);setTimeout(()=>m.remove(),5000)}
}));
addEventListener('storage',e=>{if(e.key===KEY)paint()}); // sprememba v drugem zavihku

/* ------- stran /shranjeno ------- */
const info=list&&el('p','dim shranjeno-opis'),box=list&&el('div','zadetki');let items=new Map(),asked='',shown=null;
function note(){
  if(user){info.replaceChildren('Seznam je v tvojem računu in je enak na vseh napravah.');return}
  const b=el('button','linkbtn','Prijavi se');b.type='button';b.addEventListener('click',()=>openAuth('in'));
  info.replaceChildren('Seznam je samo v tem brskalniku. ',b,', da ga ne izgubiš in ga imaš na vseh napravah.');
}
async function draw(){
  const ids=read().ids,key=[...ids].sort().join();
  if(ids.some(i=>!items.has(i))&&key!==asked){
    asked=key;
    try{
      const r=await fetch('/api/page?t=izbrani&ids='+key);if(!r.ok)throw new Error(r.status);
      const l=(await r.json()).items;items=new Map(ids.map(i=>[i,null]));l.forEach(a=>items.set(a.id,a));
    }catch(e){
      console.warn(e);asked='';
      const b=el('button','btn small','Poskusi znova');b.type='button';b.addEventListener('click',draw);
      const p=el('p','empty','Seznama trenutno ni mogoče naložiti. ');p.append(b);box.replaceChildren(p);shown=null;return;
    }
    return draw();
  }
  const l=ids.map(i=>items.get(i)).filter(Boolean),now=l.map(a=>a.id).join();
  if(now===shown)return;shown=now;
  if(!l.length){
    const e=el('div','empty'),a=el('a','btn','Vsi članki');a.href='/arhiv';e.append(el('p',null,'Tu še ni člankov. Shraniš jih z gumbom »Shrani za pozneje« pri članku.'),a);box.replaceChildren(e);return;
  }
  const c={cats:CATS,now:Date.now()};
  box.innerHTML=l.map(a=>hit(a,c)).join('');
  [...box.children].forEach((n,i)=>{
    const b=el('button','linkbtn','Odstrani');b.type='button';b.setAttribute('aria-label','Odstrani s seznama: '+l[i].title);
    b.addEventListener('click',async()=>{const bad=await toggle(l[i].id,false);if(bad)alert(bad);else list.focus()});
    n.querySelector('.podpis').append(b);
  });
}
if(list){list.tabIndex=-1;list.replaceChildren(info,box);note()}
paint();
