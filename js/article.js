// Stran članka
import {el,catName,fmtDate,toDate,pathSlug,setMeta,articleUrl,noindex} from './util.js';
import {bySlug,latest,loadCats} from './data.js';
import {proseNode} from './sanitize.js';
import {coverImg,cardMedium,empty} from './cards.js';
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
  root.innerHTML='';root.removeAttribute('aria-busy');if(!ssr)root.classList.add('fade-in');
  if(!a){
    document.title='Članek ni najden | Digitalnik';noindex();
    const b=el('a','btn','Nazaj na naslovnico');b.href='/';
    root.appendChild(empty('Tega članka ni več ali povezava ni pravilna.',b));return;
  }
  const desc=a.dek||plain(a.body).slice(0,160);
  setMeta(a.title,desc,a.cover&&a.cover.url,articleUrl(a));

  const head=el('header','art-head');
  const c=el('a','cat',catName(a.category)||'Novice');c.href=a.category?'/kategorija/'+a.category:'/';
  head.appendChild(c);
  head.appendChild(el('h1','h-display',a.title||''));
  if(a.dek)head.appendChild(el('p','dek',a.dek));
  const by=el('div','byline');
  by.appendChild(el('b',null,a.author||'Uredništvo'));
  if(a.publishedAt){const t=el('time',null,fmtDate(a.publishedAt));const d=toDate(a.publishedAt);if(d)t.dateTime=d.toISOString();by.appendChild(t)}
  by.appendChild(el('span',null,readMin(plain(a.body))+' min branja'));
  head.appendChild(by);
  root.appendChild(head);

  if(a.cover&&a.cover.url){
    const f=el('figure','art-cover');
    const ci=coverImg(a,{w:1600});ci.loading='eager';ci.fetchPriority='high';f.appendChild(ci);
    const parts=[];
    if(a.cover.caption)parts.push(document.createTextNode(a.cover.caption));
    if(a.cover.credit){
      const s=el('span');s.appendChild(document.createTextNode('Vir: '));
      if(/^https?:\/\//i.test(a.cover.credit)){const l=el('a',null,a.cover.credit.replace(/^https?:\/\//,'').replace(/\/$/,''));l.href=a.cover.credit;l.target='_blank';l.rel='noopener noreferrer';s.appendChild(l)}
      else s.appendChild(document.createTextNode(a.cover.credit));
      parts.push(s);
    }
    if(parts.length){const cap=el('figcaption');parts.forEach((p,i)=>{if(i)cap.appendChild(document.createTextNode(' '));cap.appendChild(p)});f.appendChild(cap)}
    root.appendChild(f);
  }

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
      const s=el('section','sect art-more');
      const h=el('div','sect-head');h.appendChild(el('h2',null,'Več iz rubrike'));s.appendChild(h);
      const g=el('div','grid3');rel.forEach(x=>g.appendChild(cardMedium(x)));s.appendChild(g);root.appendChild(s);
    }
  }catch(e){}
}
main();
