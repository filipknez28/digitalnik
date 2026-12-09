// Iskanje po naslovu, povzetku in oznakah med zadnjimi 200 objavljenimi članki (dovolj za mlad medij)
import {el,param} from './util.js';
import {latest,loadCats} from './data.js';
import {cardSide,empty} from './cards.js';

const form=document.getElementById('sForm'),q=document.getElementById('q'),out=document.getElementById('results');
let pool=null;
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d');

async function run(term){
  out.innerHTML='';
  term=norm(term).trim();
  if(!term){out.appendChild(empty('Vpiši, kar iščeš.'));return}
  if(!pool){
    try{await loadCats();pool=await latest(200)}catch(e){console.warn(e);out.appendChild(empty('Iskanje trenutno ni na voljo.'));return}
  }
  const words=term.split(/\s+/);
  const hits=pool.filter(a=>{
    const hay=norm([a.title,a.dek,(a.tags||[]).join(' ')].join(' '));
    return words.every(w=>hay.includes(w));
  });
  if(!hits.length){out.appendChild(empty('Za »'+q.value.trim()+'« ni zadetkov. Poskusi krajšo ali drugačno besedo.'));return}
  const wrap=el('div');wrap.style.maxWidth='760px';
  hits.forEach(a=>wrap.appendChild(cardSide(a)));
  out.appendChild(wrap);
}
form.addEventListener('submit',e=>{
  e.preventDefault();
  history.replaceState(null,'','?q='+encodeURIComponent(q.value.trim()));
  run(q.value);
});
const init=param('q');
if(init){q.value=init;run(init)}
