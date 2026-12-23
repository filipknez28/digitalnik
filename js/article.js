// Stran članka
import {el,pathSlug,setMeta,articleUrl,noindex} from './util.js';
import {bySlug,latest,loadCats} from './data.js';
import {proseNode} from './sanitize.js';
import {wall,articleHead,articleCover,empty} from './cards.js';
import {measure} from './slika.js';
import {mountComments} from './comments.js';

const root=document.getElementById('article');

function plain(html){const d=document.createElement('div');d.innerHTML=html||'';return d.textContent.replace(/[\s\u00a0]+/g,' ').trim()}
/** Čas branja (približno 200 besed na minuto). */
export function readMin(text){const n=(text.match(/\S+/g)||[]).length;return Math.max(1,Math.round(n/200))}

async function main(){
  await loadCats();
  const slug=pathSlug();
  let a=null;
  try{a=await bySlug(slug)}catch(e){console.warn(e);root.innerHTML='';root.appendChild(empty('Članka trenutno ni mogoče naložiti. Osveži stran čez nekaj trenutkov.'));return}
  // glavo članka strežnik že vpiše v HTML; takrat ne animiramo, da naslov ne utripne
  const ssr=!!root.querySelector('.art-head:not([aria-hidden])');
  if(!a){
    root.innerHTML='';root.removeAttribute('aria-busy');
    document.title='Članek ni najden | Digitalnik';noindex();
    const b=el('a','btn','Nazaj na naslovnico');b.href='/';
    root.appendChild(empty('Tega članka ni več ali povezava ni pravilna.',b));return;
  }
  const desc=a.dek||plain(a.body).slice(0,160);
  setMeta(a.title,desc,a.cover&&a.cover.url,articleUrl(a));

  const m=await measure(a);
  root.innerHTML='';root.removeAttribute('aria-busy');if(!ssr)root.classList.add('fade-in');
  root.appendChild(articleHead(a,m.ink,readMin(plain(a.body))));
  const cover=articleCover(a,m);if(cover)root.appendChild(cover);

  const col=el('div','art-col');
  const body=el('div','art-body');body.appendChild(proseNode(a.body));col.appendChild(body);
  if(a.audio){
    const au=el('div','art-audio');au.appendChild(el('b',null,'Poslušaj podcast'));
    const p=document.createElement('audio');p.controls=true;p.preload='none';p.src=a.audio;au.appendChild(p);col.appendChild(au);
  }
  const foot=el('div','art-foot');
  const tags=el('div','tags');
  (a.tags||[]).forEach(t=>{const x=el('a','tag',t);x.href='/iskanje?q='+encodeURIComponent(t);tags.appendChild(x)});
  foot.appendChild(tags);
  const share=el('button','btn small','Kopiraj povezavo');
  share.addEventListener('click',async()=>{
    const url=location.origin+articleUrl(a);
    try{if(navigator.share){await navigator.share({title:a.title,url});return}await navigator.clipboard.writeText(url);share.textContent='Kopirano'}
    catch(e){share.textContent=url}
  });
  foot.appendChild(share);col.appendChild(foot);

  const com=el('section','comments');com.id='komentarji';col.appendChild(com);
  root.appendChild(col);
  mountComments(com,a.id);

  // sorodno
  try{
    const rel=(await latest(8,a.category)).filter(x=>x.id!==a.id).slice(0,3);
    if(rel.length){
      const s=el('section','sklop');
      s.appendChild(el('h2','sklop-h','Več iz rubrike'));root.appendChild(s);
      await wall(s,rel,{targets:[3.7]});
    }
  }catch(e){}
}
main();
