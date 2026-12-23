import {el,CATS,catName,pathSlug,setMeta,noindex} from './util.js';
import {latest,loadCats} from './data.js';
import {wall,empty} from './cards.js';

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
  ready();
  const a=el('a','btn','Nazaj na naslovnico');a.href='/';
  list.appendChild(empty('Take rubrike ne poznamo.',a));
}else{
  document.getElementById('catTitle').textContent=cat.name;
  setMeta(cat.name,'Najnovejši članki v rubriki '+cat.name+' na Digitalniku, slovenskem tehnološkem mediju.',null,'/kategorija/'+encodeURIComponent(cat.slug));
  latest(36,cat.slug).then(async items=>{
    ready();
    if(!items.length){list.appendChild(empty('V rubriki '+cat.name+' še ni člankov.'));return}
    await wall(list,items,{h:'h2'});
  }).catch(e=>{console.warn(e);ready();list.appendChild(empty('Člankov trenutno ni mogoče naložiti.'))});
}
