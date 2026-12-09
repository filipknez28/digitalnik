import {el,CATS,catName,pathSlug,setMeta} from './util.js';
import {latest,loadCats} from './data.js';
import {cardMedium,empty} from './cards.js';

await loadCats();
const slug=pathSlug();
const cat=CATS.find(c=>c.slug===slug);
const list=document.getElementById('list');
if(!cat){
  document.getElementById('catTitle').textContent='Rubrike ni';
  list.style.display='block';
  const a=el('a','btn','Nazaj na naslovnico');a.href='/';
  list.appendChild(empty('Take rubrike ne poznamo.',a));
}else{
  document.getElementById('catTitle').textContent=cat.name;
  setMeta(cat.name,'Najnovejši članki v rubriki '+cat.name+' na Digitalniku.');
  latest(36,cat.slug).then(items=>{
    if(!items.length){list.style.display='block';list.appendChild(empty('V rubriki '+cat.name+' še ni člankov.'));return}
    items.forEach(a=>list.appendChild(cardMedium(a)));
  }).catch(e=>{console.warn(e);list.style.display='block';list.appendChild(empty('Člankov trenutno ni mogoče naložiti.'))});
}
