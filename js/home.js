// Naslovnica: postavitev iz layout/home, sicer samo najnovejši članki
import {el,CATS,catName,articleUrl,relTime} from './util.js';
import {latest,getLayout,resolve} from './data.js';
import {cardLarge,cardMedium,cardRow,cardSide,coverImg,catLink} from './cards.js';

const hero=document.getElementById('hero');
const rest=document.getElementById('home-rest');
const breaking=document.getElementById('breaking');

function heroBlock(a){
  const t=el('div','hero-text');
  t.appendChild(catLink(a));
  const h=el('h1','h-display hero-title');
  const l=el('a',null,a.title||'');l.href=articleUrl(a);h.appendChild(l);
  t.appendChild(h);
  if(a.dek)t.appendChild(el('p','hero-dek',a.dek));
  t.appendChild(el('span','when',relTime(a.publishedAt)));
  const art=el('a','hero-art');art.href=articleUrl(a);art.setAttribute('aria-label',a.title||'');
  const im=coverImg(a,{w:900});
  if(im){im.loading='eager';art.appendChild(im)}else art.appendChild(el('span','fill',catName(a.category)||'D.'));
  return [t,art];
}
function nowBlock(list){
  const n=el('aside','now');n.setAttribute('aria-label','Zdaj');
  n.appendChild(el('h2',null,'Zdaj'));
  list.forEach(a=>n.appendChild(cardRow(a,{showCat:false})));
  return n;
}
function section(title,href,linkText){
  const s=el('section','sect');
  const h=el('div','sect-head');h.appendChild(el('h2',null,title));
  if(href){const a=el('a',null,linkText||'Vse');a.href=href;h.appendChild(a)}
  s.appendChild(h);return s;
}

async function main(){
  let all=[],layout={};
  try{[all,layout]=await Promise.all([latest(40),getLayout()])}
  catch(e){console.warn(e);hero.innerHTML='';hero.appendChild(el('p','empty','Člankov trenutno ni mogoče naložiti. Osveži stran čez nekaj trenutkov.'));return}

  if(!all.length){
    hero.innerHTML='';
    hero.classList.add('solo');
    const t=el('div','hero-text');
    t.appendChild(el('h1','h-display hero-title','Kmalu prva novica'));
    t.appendChild(el('p','hero-dek','Digitalnik se pripravlja. Novice bodo tukaj, takoj ko jih urednik objavi.'));
    hero.appendChild(t);
    return;
  }

  const used=new Set();
  const take=a=>{used.add(a.id);return a};
  const heroA=(await resolve(layout.hero?[layout.hero]:[],all))[0]||all[0];
  take(heroA);

  // udarno
  if(layout.breaking){
    const b=(await resolve([layout.breaking],all))[0];
    if(b){
      breaking.className='breaking';breaking.hidden=false;
      breaking.innerHTML='<div class="wrap"><b>Udarno</b></div>';
      const a=el('a',null,b.title||'');a.href=articleUrl(b);
      breaking.firstChild.appendChild(a);
    }
  }

  // hero + Zdaj
  hero.innerHTML='';
  const [txt,art]=heroBlock(heroA);
  const nowList=all.filter(a=>a.id!==heroA.id).slice(0,5);
  hero.append(txt,art,nowBlock(nowList));

  // izpostavljeno
  let feat=await resolve(layout.featured,all);
  feat=feat.filter(a=>!used.has(a.id)).slice(0,4);
  if(feat.length<4)feat=feat.concat(all.filter(a=>!used.has(a.id)&&!feat.includes(a)).slice(0,4-feat.length));
  if(feat.length){
    const s=el('section','sect');
    const g=el('div','featured');
    g.appendChild(cardLarge(take(feat[0])));
    const side=el('div');
    feat.slice(1).forEach(a=>side.appendChild(cardSide(take(a))));
    g.appendChild(side);s.appendChild(g);rest.appendChild(s);
  }

  // urednik priporoča
  const picks=(await resolve(layout.picks,all)).slice(0,3);
  if(picks.length){
    const s=el('section','sect');
    const p=el('div','picks');
    const l=el('div');l.appendChild(el('h2',null,'Urednik priporoča'));l.appendChild(el('p','sub','Trije članki, ki se jih splača prebrati do konca.'));
    const list=el('div','picks-list');
    picks.forEach(a=>{
      const x=el('article','pick');
      x.appendChild(catLink(a));
      const h=el('h3','c-title');const k=el('a',null,a.title||'');k.href=articleUrl(a);h.appendChild(k);x.appendChild(h);
      x.appendChild(el('span','when',relTime(a.publishedAt)));
      list.appendChild(x);
    });
    p.append(l,list);s.appendChild(p);rest.appendChild(s);
  }

  // rubrike
  CATS.forEach(c=>{
    const items=all.filter(a=>a.category===c.slug).slice(0,3);
    if(!items.length)return;
    const s=section(c.name,'/kategorija/'+c.slug,'Vse v rubriki');
    const g=el('div','grid3');items.forEach(a=>g.appendChild(cardMedium(a)));
    s.appendChild(g);rest.appendChild(s);
  });
}
main();

/* novičnik: pošlji v ozadju, da bralec ostane na strani */
const nl=document.querySelector('#novicnik form');
if(nl){
  const out=el('div','nl-msg');out.setAttribute('role','status');out.setAttribute('aria-live','polite');
  nl.after(out);
  nl.addEventListener('submit',async e=>{
    e.preventDefault();
    const btn=nl.querySelector('button');btn.disabled=true;out.textContent='Pošiljam …';
    try{
      const r=await fetch(nl.action,{method:'POST',headers:{Accept:'application/json'},body:new FormData(nl)});
      const j=await r.json().catch(()=>({}));
      if(!r.ok||!j.success)throw new Error(j.message||r.status);
      nl.reset();out.textContent='Hvala! Prijava je zabeležena.';
    }catch(err){console.warn('novičnik:',err);out.textContent='Prijava ni uspela. Poskusi znova čez trenutek.'}
    btn.disabled=false;
  });
}
