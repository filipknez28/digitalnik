// Stran /iskanje: zadetki se pokažejo že med tipkanjem, brez ponovnega nalaganja strani.
import {el,param} from './util.js';
import {hit,empty} from './cards.js';
import {getPool,find} from './searchcore.js';

const form=document.getElementById('sForm'),q=document.getElementById('q'),out=document.getElementById('results');
let seq=0,timer=0;

function setUrl(v){
  const url=v?'?q='+encodeURIComponent(v):location.pathname;
  history.replaceState(null,'',url);
  document.title=(v?v+' · ':'')+'Iskanje | Digitalnik';
}
async function run(raw){
  const v=String(raw||'').trim();
  const my=++seq;
  if(!v){out.innerHTML='';out.appendChild(empty('Vpiši, kar iščeš.'));return}
  let pool;
  try{
    const p=getPool();
    // »Iščem …« pokažemo le, če nabor še ni naložen (sicer bi utripalo ob vsakem znaku)
    const slow=setTimeout(()=>{if(my===seq){out.innerHTML='';out.appendChild(el('p','search-status','Iščem …'))}},120);
    pool=await p;clearTimeout(slow);
  }catch(e){console.warn(e);if(my===seq){out.innerHTML='';out.appendChild(empty('Iskanje trenutno ni na voljo. Poskusi čez nekaj trenutkov.'))}return}
  if(my!==seq)return;
  const hits=find(pool,v);
  if(!hits.length){out.innerHTML='';out.appendChild(empty('Za »'+v+'« ni zadetkov. Poskusi krajšo ali drugačno besedo.'));return}
  const nodes=await Promise.all(hits.slice(0,40).map(hit));
  if(my!==seq)return;
  out.innerHTML='';
  const wrap=el('div','zadetki');
  wrap.appendChild(el('p','search-count',hits.length===1?'1 zadetek':hits.length+(hits.length===2?' zadetka':hits.length<5?' zadetki':' zadetkov')));
  wrap.append(...nodes);
  out.appendChild(wrap);
}
form.addEventListener('submit',e=>{
  e.preventDefault();
  clearTimeout(timer);
  setUrl(q.value.trim());run(q.value);
  // na telefonu po potrditvi skrij tipkovnico, da se vidijo zadetki
  if(!matchMedia('(pointer:fine)').matches)q.blur();
});
q.addEventListener('input',()=>{
  clearTimeout(timer);
  timer=setTimeout(()=>{setUrl(q.value.trim());run(q.value)},180);
});

const init=param('q');
if(init){q.value=init;setUrl(init);run(init)}
else{
  getPool().catch(()=>{}); // nabor naložimo vnaprej, da je prvi zadetek takojšen
  if(matchMedia('(pointer:fine)').matches)q.focus();
}
