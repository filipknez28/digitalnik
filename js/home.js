// Naslovnica: postavitev iz layout/home, sicer samo najnovejši članki.
// Vsak članek se na strani pojavi enkrat (izjema so »Udarno« in izbor urednika).
import {el,CATS,articleUrl,relTime} from './util.js';
import {latest,getLayout,resolve,loadCats} from './data.js';
import {wall,heroNode,flow} from './cards.js';
import {measure} from './slika.js';

const hero=document.getElementById('hero');
const rest=document.getElementById('home-rest');
const breaking=document.getElementById('breaking');

function section(title,href){
  const s=el('section','sklop');
  const h=el('h2','sklop-h');
  if(href){const a=el('a',null,title);a.href=href;h.appendChild(a)}else h.textContent=title;
  s.appendChild(h);return s;
}
function setHero(...n){hero.removeAttribute('aria-busy');hero.replaceChildren(...n);hero.classList.add('fade-in')}

async function main(){
  let all=[],layout={};
  try{[all,layout]=await Promise.all([latest(40),getLayout(),loadCats()])}
  catch(e){console.warn(e);setHero(el('p','empty','Člankov trenutno ni mogoče naložiti. Osveži stran čez nekaj trenutkov.'));return}

  if(!all.length){
    const t=el('article','glavna pas brez kratek ink-meta');
    t.appendChild(el('h1','naslov','Kmalu prva novica'));
    const b=el('div','glavna-txt');b.appendChild(el('p','povzetek','Digitalnik se pripravlja. Novice bodo tukaj, takoj ko jih urednik objavi.'));
    t.appendChild(b);setHero(t);
    return;
  }

  const used=new Set();
  const take=list=>{list.forEach(a=>used.add(a.id));return list};
  const free=()=>all.filter(a=>!used.has(a.id));
  const [heroL,brk,featL,picks]=await Promise.all([
    resolve(layout.hero?[layout.hero]:[],all),resolve(layout.breaking?[layout.breaking]:[],all),
    resolve(layout.featured,all),resolve(layout.picks,all)
  ]);

  if(brk[0]){
    breaking.className='breaking';breaking.hidden=false;
    breaking.innerHTML='<div class="wrap"><b>Udarno</b></div>';
    const a=el('a',null,brk[0].title||'');a.href=articleUrl(brk[0]);
    breaking.firstChild.appendChild(a);
  }

  const heroA=heroL[0]||all[0];
  take([heroA]);
  setHero(await heroNode(heroA));

  // zid: najprej urednikov izbor, nato najnovejše
  const feat=featL.filter(a=>!used.has(a.id));
  const first=take(feat.concat(free().filter(a=>!feat.some(f=>f.id===a.id))).slice(0,6));
  if(first.length){
    const s=el('section','sklop prvi');s.setAttribute('aria-label','Najnovejše');rest.appendChild(s);
    await wall(s,first,{h:'h2'});
  }

  // kratke novice: samo če jih je dovolj, da tok teče
  const more=free().slice(0,7);
  if(more.length>=4){
    const s=section('Še na hitro');rest.appendChild(s);
    s.appendChild(await flow(more));
    take(more);
  }

  // urednik priporoča
  if(picks.length){
    const s=el('section','izbor pas');
    s.appendChild(el('h2','sklop-h','Urednik priporoča'));
    const g=el('div','izbor-list');
    const ms=await Promise.all(picks.map(measure));
    picks.slice(0,3).forEach((a,i)=>{
      const x=el('article','ink-'+ms[i].ink);
      const h=el('h3','naslov');const k=el('a',null,a.title||'');k.href=articleUrl(a);h.appendChild(k);x.appendChild(h);
      if(a.dek)x.appendChild(el('p','povzetek',a.dek));
      x.appendChild(el('span','when',relTime(a.publishedAt)));
      g.appendChild(x);
    });
    s.appendChild(g);rest.appendChild(s);
  }

  // rubrike: kar še ni bilo na strani
  for(const c of CATS){
    const items=free().filter(a=>a.category===c.slug).slice(0,4);
    if(items.length<2)continue;
    take(items);
    const s=section(c.name,'/kategorija/'+encodeURIComponent(c.slug));rest.appendChild(s);
    await wall(s,items,{targets:[3.7]});
  }
}
main();
