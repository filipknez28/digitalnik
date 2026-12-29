// Dodatki na javnih straneh. HTML je že izdelan na strežniku, zato stran deluje tudi brez njih.
import {el,relTime,store} from './util.js';
import {ICON} from './render.mjs';
import {openDialog,shell} from './shell.js';
import './saved.js';

/* ------- slike: brez znanih mer in slike, ki se ne naložijo ------- */
function fit(i){ // okvir dobi razmerje slike
  const r=Math.min(3.4,Math.max(.72,i.naturalWidth/i.naturalHeight)),s=i.closest('.slika'),p=i.closest('.plosca,.glavna,.art-cover');
  if(s)s.style.setProperty('--r',r.toFixed(4));
  if(p)p.style.setProperty('--r',r.toFixed(4));
}
function gone(i){ // slike ni več: novica ostane brez nje, namesto da bi kazala prazen okvir
  const p=i.closest('.plosca,.glavna'),a=i.closest('.plosca-img,.glavna-img,.art-cover,figure');
  if(a)a.remove();else i.remove();
  if(p){p.classList.remove('ob-sliki','nad-sliko','pokoncna');p.classList.add('brez')}
}
function images(root){
  root.querySelectorAll('main img').forEach(i=>{
    if(i.complete){if(!i.naturalWidth)gone(i);else if('izmeri' in i.dataset)fit(i);return}
    i.addEventListener('error',()=>gone(i),{once:true});
    if('izmeri' in i.dataset)i.addEventListener('load',()=>fit(i),{once:true});
  });
}

/* ------- čas objave (stran je lahko nekaj minut v predpomnilniku) ------- */
const times=()=>document.querySelectorAll('time.when').forEach(t=>{const x=relTime(t.dateTime);if(x&&t.textContent!==x)t.textContent=x});

/* ------- nova vsebina iz drugih strani: »Starejši članki« in iskanje ------- */
async function page(url,signal){
  const r=await fetch(url,{signal});if(!r.ok)throw new Error(r.status);
  return new DOMParser().parseFromString(await r.text(),'text/html');
}
document.addEventListener('click',async e=>{
  const a=e.target.closest('a[data-vec]');
  if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;
  e.preventDefault();
  if(a.getAttribute('aria-busy'))return;
  const label=a.textContent;a.setAttribute('aria-busy','true');a.textContent='Nalagam …';
  try{
    const d=await page(a.href),list=document.getElementById('list'),old=list.lastElementChild;
    const items=[...d.querySelectorAll('#list > *')].map(n=>document.adoptNode(n));
    // arhiv: isti mesec se nadaljuje v obstoječem seznamu
    const months=list.querySelectorAll('.mesec'),m=months[months.length-1];
    if(m&&items[0]&&items[0].className==='mesec'&&items[0].textContent===m.textContent){items.shift();old.append(...items.shift().children)}
    list.append(...items);
    const next=d.querySelector('a[data-vec]');
    if(next){a.href=next.getAttribute('href');a.textContent=label;a.removeAttribute('aria-busy')}else a.closest('.vec').remove();
    images(document);times();
  }catch(err){console.warn(err);location.href=a.href}
});

const form=document.getElementById('sForm');
if(form){
  const q=document.getElementById('q'),out=document.getElementById('results');let timer=0,call=null;
  const run=async()=>{
    clearTimeout(timer);if(call)call.abort();
    const v=q.value.trim(),url='/iskanje'+(v?'?q='+encodeURIComponent(v):''),c=call=new AbortController();
    if(url===location.pathname+location.search)return;
    try{
      const d=await page(url,c.signal);
      out.replaceChildren(...[...d.getElementById('results').childNodes].map(n=>document.adoptNode(n)));
      history.replaceState(null,'',url);document.title=d.title;images(document);
    }catch(e){if(e.name!=='AbortError'&&!c.signal.aborted)out.replaceChildren(el('p','search-status','Iskanje trenutno ni na voljo. Poskusi čez nekaj trenutkov.'))}
  };
  q.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(run,220)});
  form.addEventListener('submit',e=>{e.preventDefault();run();if(!matchMedia('(pointer:fine)').matches)q.blur()});
  if(!q.value&&matchMedia('(pointer:fine)').matches)q.focus();
}

/* ------- deljenje ------- */
async function copy(text){
  try{await navigator.clipboard.writeText(text);return true}catch(e){}
  const t=el('textarea');t.value=text;t.style.cssText='position:fixed;opacity:0';document.body.append(t);t.select();
  let ok=false;try{ok=document.execCommand('copy')}catch(e){}
  t.remove();return ok;
}
document.querySelectorAll('[data-deli]').forEach(b=>{
  const url=b.dataset.url,title=document.querySelector('h1')?.textContent||document.title,phone=matchMedia('(pointer:coarse)').matches&&!!navigator.share;
  if(phone)b.textContent='Deli';
  let back=0;
  b.addEventListener('click',async()=>{
    if(phone){try{await navigator.share({title,url});return}catch(e){if(e.name==='AbortError')return}}
    b.textContent=await copy(url)?'Kopirano':'Kopiranje ni uspelo';
    clearTimeout(back);back=setTimeout(()=>{b.textContent=phone?'Deli':'Kopiraj povezavo'},2500);
  });
});

/* ------- slika čez cel zaslon ------- */
let big=null;
function zoom(i){
  if(!big){
    big=el('dialog','polna');big.innerHTML=`<button type="button" class="icon-btn" aria-label="Zapri">${ICON.close}</button><img alt=""><p></p>`;
    big.addEventListener('click',()=>big.close());big.addEventListener('close',()=>{big.querySelector('img').removeAttribute('src')});
    document.body.append(big);
  }
  const cap=i.closest('figure')?.querySelector('figcaption'),m=big.querySelector('img'),full=i.dataset.polna;
  m.src=i.currentSrc||i.src;m.alt=i.alt; // najprej že naložena slika, nato v polni velikosti
  const h=new Image();h.onload=()=>{if(big.open&&m.alt===i.alt)m.src=h.src};h.src=full.replace('/upload/','/upload/c_limit,f_auto,q_auto,w_2400/');
  big.querySelector('p').textContent=cap?cap.textContent.trim():'';
  big.setAttribute('aria-label',i.alt||'Slika');openDialog(big,'slika');
}
document.querySelectorAll('img[data-polna]').forEach(i=>{
  if(i.closest('a'))return;
  i.tabIndex=0;i.setAttribute('role','button');i.setAttribute('aria-haspopup','dialog');
  if(!i.alt)i.alt=i.closest('figure')?.querySelector('figcaption')?.textContent.trim()||'Slika v članku';
  i.addEventListener('click',()=>zoom(i));
  i.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();zoom(i)}});
});

/* ------- slovarček: razlaga ob izrazu ------- */
const words=document.querySelectorAll('a.izraz');
if(words.length&&'popover' in HTMLElement.prototype){
  const tip=el('div','razlaga');let on=null;
  tip.popover='auto';tip.id='razlaga';tip.tabIndex=-1;tip.setAttribute('role','dialog');tip.setAttribute('aria-labelledby','razlaga-h');document.body.append(tip);
  const place=()=>{ // pod izrazom, če je tam dovolj prostora, sicer nad njim
    const r=on.getClientRects()[0],w=tip.offsetWidth,h=tip.offsetHeight,room=document.documentElement.clientWidth;
    tip.style.left=Math.max(12,Math.min(room-w-12,r.left+r.width/2-w/2))+'px';
    tip.style.top=(r.bottom+h+20>innerHeight&&r.top-h-10>0?r.top-h-10:r.bottom+10)+'px';
  };
  words.forEach(a=>{
    a.setAttribute('role','button');a.setAttribute('aria-haspopup','dialog');a.setAttribute('aria-expanded','false');
    const open=()=>{
      const t=el('b',null,a.dataset.izraz),all=el('a',null,'Cel slovarček');t.id='razlaga-h';all.href=a.getAttribute('href');
      tip.replaceChildren(t,el('p',null,a.dataset.razlaga),all);on=a;tip.showPopover();place();a.setAttribute('aria-expanded','true');tip.focus({preventScroll:true});
    };
    let was=false; // klik na odprt izraz ga zapre: brskalnik okno skrije že ob pritisku
    a.addEventListener('pointerdown',()=>{was=on===a&&tip.matches(':popover-open')});
    a.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;e.preventDefault();if(was){was=false;return}open()});
    a.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();open()}});
  });
  tip.addEventListener('toggle',e=>{if(e.newState==='closed'&&on)on.setAttribute('aria-expanded','false')});
  const follow=()=>{if(on&&tip.matches(':popover-open')){const r=on.getBoundingClientRect();r.bottom<0||r.top>innerHeight?tip.hidePopover():place()}};
  addEventListener('scroll',follow,{passive:true});addEventListener('resize',follow);
}

/* ------- vprašanje za Digitalnik ------- */
document.querySelectorAll('form[data-vprasanje]').forEach(f=>f.addEventListener('submit',async e=>{
  e.preventDefault();
  const b=f.querySelector('button'),out=f.querySelector('.msg');
  if(b.getAttribute('aria-busy'))return;
  b.setAttribute('aria-busy','true');out.className='msg';out.textContent='Pošiljam …';
  try{
    const r=await fetch(f.getAttribute('action'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))}),j=await r.json();
    out.className='msg '+(r.ok?'ok':'err');out.replaceChildren(el('b',null,j.title+'.'),' '+j.text);
    if(r.ok)f.reset();
  }catch(err){console.warn(err);out.className='msg err';out.textContent='Povezava ne deluje. Preveri internet in poskusi znova.'}
  b.removeAttribute('aria-busy');
}));

/* ------- črta pod glavo: koliko članka je prebranega (do konca besedila, brez komentarjev in sorodnih člankov) ------- */
const text=document.querySelector('#article .art-body'),bar=document.querySelector('.site-head');
if(text&&bar){
  const line=el('i','napredek');line.setAttribute('aria-hidden','true');bar.append(line);
  let due=false;
  const draw=()=>{
    due=false;
    const way=text.getBoundingClientRect().bottom+scrollY-innerHeight; // toliko je treba prevrteti do konca besedila
    line.hidden=way<innerHeight; // pri kratki novici bi se napolnila skoraj takoj
    line.style.transform=`scaleX(${Math.min(1,Math.max(0,scrollY/way)).toFixed(4)})`;
  };
  const ask=()=>{if(!due){due=true;requestAnimationFrame(draw)}};
  addEventListener('scroll',ask,{passive:true});addEventListener('resize',ask);
  new ResizeObserver(ask).observe(text); // slike se naložijo pozneje
}

/* ------- komentarji: naložijo se, ko se bralec približa ------- */
const com=document.getElementById('komentarji');
if(com){
  let on=false;
  const start=()=>{
    if(on)return;on=true;
    import('./comments.js').then(m=>m.mountComments(com)).catch(e=>{
      console.warn(e);on=false;
      const b=el('button','btn small','Poskusi znova');b.type='button';b.addEventListener('click',()=>{b.parentNode.remove();start()});
      const p=el('p','dim','Komentarji se niso naložili. ');p.append(b);com.append(p);
    });
  };
  if(location.hash==='#komentarji'||!('IntersectionObserver' in window)||store.get('dg-who'))start();
  else new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();start()}},{rootMargin:'800px'}).observe(com);
}

/* ------- ogled: ko je članek na zaslonu osem sekund, strežniku sporočimo samo, kateri je (če je štetje vklopljeno v nastavitvah) ------- */
if(com&&shell.site.stats&&!(store.get('dg-who')||{}).u&&navigator.doNotTrack!=='1'&&!navigator.globalPrivacyControl&&navigator.sendBeacon){
  let s=0;const t=setInterval(()=>{
    if(document.hidden||++s<8)return;
    clearInterval(t);navigator.sendBeacon('/api/ogled',JSON.stringify({id:com.dataset.clanek}));
  },1000);
}

images(document);times();setInterval(times,60000);
addEventListener('pageshow',e=>{if(e.persisted)times()});

/* ------- prijava na novičnik ------- */
document.querySelectorAll('form[data-nl]').forEach(f=>f.addEventListener('submit',async e=>{
  e.preventDefault();
  const b=f.querySelector('button'),out=f.querySelector('.nl-odgovor'),v=Object.fromEntries(new FormData(f));
  if(b.getAttribute('aria-busy'))return;
  b.setAttribute('aria-busy','true');out.textContent='Pošiljam …';
  try{
    const r=await fetch(f.getAttribute('action'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(v)}),j=await r.json();
    out.replaceChildren(el('b',null,j.title+'.'),' '+j.text);
    if(r.ok){f.closest('.nl').classList.add(j.state);f.reset()}
  }catch(err){console.warn(err);out.textContent='Povezava ne deluje. Preveri internet in poskusi znova.'}
  b.removeAttribute('aria-busy');
}));
