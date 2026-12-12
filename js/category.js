import {el,CATS,catName,pathSlug,setMeta,noindex} from './util.js';
import {latest,loadCats} from './data.js';
import {cardMedium,empty} from './cards.js';

const slug=pathSlug();
// ime rubrike pokažemo takoj iz predpomnilnika (napolni ga shell.js), sveže podatke počakamo
const early=CATS.find(c=>c.slug===slug);
if(early)document.getElementById('catTitle').textContent=early.name;
await loadCats();
const cat=CATS.find(c=>c.slug===slug);
const list=document.getElementById('list');
const ready=()=>{list.innerHTML='';list.removeAttribute('aria-busy');list.classList.add('fade-in')};
if(!cat){
  document.getElementById('catTitle').textContent='Rubrike ni';noindex();
  ready();list.style.display='block';
  const a=el('a','btn','Nazaj na naslovnico');a.href='/';
  list.appendChild(empty('Take rubrike ne poznamo.',a));
}else{
  document.getElementById('catTitle').textContent=cat.name;
  setMeta(cat.name,'Najnovejši članki v rubriki '+cat.name+' na Digitalniku, slovenskem tehnološkem mediju.',null,'/kategorija/'+encodeURIComponent(cat.slug));
  latest(36,cat.slug).then(items=>{
    ready();
    if(!items.length){list.style.display='block';list.appendChild(empty('V rubriki '+cat.name+' še ni člankov.'));return}
    items.forEach(a=>list.appendChild(cardMedium(a)));
  }).catch(e=>{console.warn(e);ready();list.style.display='block';list.appendChild(empty('Člankov trenutno ni mogoče naložiti.'))});
}
