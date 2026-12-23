// Urejevalnik članka
import {el,esc,escA,CATS,slugify,toDate} from '../util.js';
import {sanitizeHTML,proseNode} from '../sanitize.js';
import {getArticle,saveArticle,uniqueSlug,removeArticle,Timestamp,serverTimestamp} from './api.js';
import {cldUpload} from './upload.js';
import {INKS,okInk,hashInk,measureUrl} from '../slika.js';
import {articleHead,articleCover} from '../cards.js';

function ytId(u){const m=(u||'').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);return m?m[1]:(/^[\w-]{11}$/.test((u||'').trim())?u.trim():null)}
function localInput(d){
  if(!d)return'';
  const p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes());
}

export async function renderEditor(host,id,user){
  host.innerHTML='<p class="a-dim">Nalagam …</p>';
  let a=null;
  if(id){a=await getArticle(id);if(!a){host.innerHTML='';host.appendChild(el('p','a-dim','Članka ni.'));return}}
  const key='dg-draft-'+(id||'new');
  host.innerHTML='';

  const bar=el('div','a-bar');
  bar.appendChild(el('h1',null,id?'Uredi članek':'Nov članek'));
  const state=el('span','a-badge '+((a&&a.status)||'draft'),a&&a.status==='published'?'Objavljeno':'Osnutek');
  bar.appendChild(state);
  host.appendChild(bar);

  const restore=el('div','a-note');restore.hidden=true;host.appendChild(restore);

  const form=el('form','ed');form.noValidate=true;
  form.innerHTML=`
  <div class="ed-main">
    <label class="f" for="eTitle">Naslov</label>
    <input class="in big" id="eTitle" maxlength="140" autocomplete="off">
    <label class="f" for="eDek">Povzetek (en do dva stavka)</label>
    <textarea class="in" id="eDek" rows="2" maxlength="300"></textarea>
    <label class="f" id="eBodyLbl">Besedilo</label>
    <div class="tools" id="eTools" role="toolbar" aria-label="Oblikovanje">
      <button type="button" data-cmd="bold" title="Odebeljeno"><b>B</b></button>
      <button type="button" data-cmd="italic" title="Poševno"><i>I</i></button>
      <button type="button" data-act="link">Povezava</button>
      <button type="button" data-act="h2">Naslov</button>
      <button type="button" data-act="h3">Podnaslov</button>
      <button type="button" data-act="quote">Citat</button>
      <button type="button" data-act="list">Seznam</button>
      <button type="button" data-act="img">Slika</button>
      <button type="button" data-act="video">Video</button>
      <button type="button" data-act="clear">Počisti oblikovanje</button>
    </div>
    <div class="body-edit prose" id="eBody" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="eBodyLbl" data-ph="Piši tukaj. Označi besedilo in uporabi gumbe zgoraj."></div>
    <input type="file" id="eImgFile" accept="image/*" hidden>
  </div>
  <aside class="ed-side">
    <div class="a-box">
      <h3>Objava</h3>
      <label class="f" for="eStatus">Stanje</label>
      <select class="in" id="eStatus"><option value="draft">Osnutek (viden samo tebi)</option><option value="published">Objavljeno</option></select>
      <label class="f" for="eDate">Datum objave</label>
      <input class="in" id="eDate" type="datetime-local">
      <div class="a-hint">Prazno = ob objavi se vstavi trenutni čas.</div>
      <label class="f" for="eAuthor">Avtor</label>
      <input class="in" id="eAuthor" maxlength="60">
      <div class="a-actions">
        <button type="submit" class="btn solid" id="eSave">Shrani</button>
        <button type="button" class="btn" id="ePrev">Predogled</button>
      </div>
      <div class="msg" id="eMsg" role="status" aria-live="polite"></div>
    </div>
    <div class="a-box">
      <h3>Podatki</h3>
      <label class="f" for="eCat">Rubrika</label>
      <select class="in" id="eCat"><option value="">Brez rubrike</option>${CATS.map(c=>`<option value="${escA(c.slug)}">${esc(c.name)}</option>`).join('')}</select>
      <label class="f" for="eSlug">Povezava (slug)</label>
      <input class="in" id="eSlug" maxlength="80" autocomplete="off">
      <div class="a-hint" id="eSlugHint"></div>
      <label class="f" for="eTags">Oznake (z vejicami)</label>
      <input class="in" id="eTags" autocomplete="off">
    </div>
    <div class="a-box">
      <h3>Naslovna slika</h3>
      <div id="eCoverPrev" class="cover-prev"></div>
      <input type="file" id="eCover" accept="image/*">
      <label class="f" for="eCapt">Napis pod sliko</label>
      <input class="in" id="eCapt" maxlength="200">
      <label class="f" for="eCred">Vir slike (ime ali povezava)</label>
      <input class="in" id="eCred" maxlength="200">
      <button type="button" class="btn small danger" id="eCoverDel" hidden style="margin-top:12px">Odstrani sliko</button>
    </div>
    <div class="a-box">
      <h3>Barva novice</h3>
      <div class="a-hint" id="eInkHint"></div>
      <div class="inks" id="eInks" role="radiogroup" aria-label="Barva novice">
        <button type="button" role="radio" data-ink="" class="auto">Samodejno</button>
        ${Object.keys(INKS).map(k=>`<button type="button" role="radio" data-ink="${k}" class="ink-${k}" aria-label="${INKS[k].name}" title="${INKS[k].name}"></button>`).join('')}
      </div>
    </div>
    <div class="a-box">
      <h3>Podcast</h3>
      <div id="eAudPrev"></div>
      <input type="file" id="eAud" accept="audio/*">
      <button type="button" class="btn small danger" id="eAudDel" hidden style="margin-top:12px">Odstrani zvok</button>
    </div>
    ${id?'<button type="button" class="btn danger small" id="eDelete">Izbriši članek</button>':''}
  </aside>
  <div class="ed-prev" id="ePrevBox" hidden></div>`;
  host.appendChild(form);
  const $=i=>form.querySelector('#'+i);

  /* stanje */
  let cover=null,audio=null; // cover: URL-niz
  let size=null,autoInk=null,ink=''; // mere slike, barva iz slike, ročno izbrana barva ('' = samodejno)
  const inkNow=()=>okInk(ink)||autoInk||hashInk({slug:$('eSlug').value||$('eTitle').value});
  function paintInk(){
    const now=inkNow();
    $('eInks').querySelectorAll('button').forEach(b=>b.setAttribute('aria-checked',b.dataset.ink===ink));
    $('eInkHint').textContent=ink?'Izbral si '+INKS[ink].name.toLowerCase()+'.':(autoInk?'Iz slike: ':'Brez slike: ')+INKS[now].name.toLowerCase()+'.';
  }
  /** Izmeri naslovno sliko: razmerje in prevladujočo barvo. */
  async function readCover(){
    const url=cover;size=null;autoInk=null;paintInk();
    if(!url)return;
    const m=await measureUrl(url,{max:2400,ms:15000});
    if(url!==cover||!m)return; // slika se je medtem zamenjala
    if(m.w&&m.h)size={w:m.w,h:m.h};
    autoInk=m.ink;paintInk();
  }
  let reading=Promise.resolve();
  const measureCover=()=>{reading=readCover().catch(e=>console.warn('slika:',e))};
  let slugTouched=!!(a&&a.slug);

  function fill(s){
    $('eTitle').value=s.title||'';
    $('eDek').value=s.dek||'';
    $('eBody').innerHTML=sanitizeHTML(s.body||'');
    $('eStatus').value=s.status||'draft';
    $('eDate').value=s.date||'';
    $('eAuthor').value=s.author||user.displayName||'Uredništvo';
    $('eCat').value=s.category||'';
    $('eSlug').value=s.slug||'';
    $('eTags').value=s.tags||'';
    $('eCapt').value=s.caption||'';
    $('eCred').value=s.credit||'';
    cover=s.cover||null;audio=s.audio||null;ink=okInk(s.ink)||'';
    paintMedia();measureCover();
  }
  function snapshot(){
    return {title:$('eTitle').value,dek:$('eDek').value,body:$('eBody').innerHTML,status:$('eStatus').value,date:$('eDate').value,
      author:$('eAuthor').value,category:$('eCat').value,slug:$('eSlug').value,tags:$('eTags').value,
      caption:$('eCapt').value,credit:$('eCred').value,cover,audio,ink};
  }
  function paintMedia(){
    const cp=$('eCoverPrev');cp.innerHTML='';
    if(cover){const i=document.createElement('img');i.src=cover;i.alt='Naslovna slika';cp.appendChild(i)}
    $('eCoverDel').hidden=!cover;
    const ap=$('eAudPrev');ap.innerHTML='';
    if(audio){const p=document.createElement('audio');p.controls=true;p.src=audio;p.style.width='100%';p.style.marginBottom='8px';ap.appendChild(p)}
    $('eAudDel').hidden=!audio;
  }
  fill({
    title:a&&a.title,dek:a&&a.dek,body:a&&a.body,status:a&&a.status,date:a&&a.publishedAt?localInput(toDate(a.publishedAt)):'',
    author:a&&a.author,category:a&&a.category,slug:a&&a.slug,tags:a&&(a.tags||[]).join(', '),
    caption:a&&a.cover&&a.cover.caption,credit:a&&a.cover&&a.cover.credit,cover:a&&a.cover&&a.cover.url?a.cover.url:null,audio:a&&a.audio,
    ink:a&&a.inkManual?a.ink:''
  });

  /* lokalni osnutek (samodejno shranjevanje v brskalnik) */
  const initial=JSON.stringify(snapshot());
  try{
    const saved=JSON.parse(localStorage.getItem(key)||'null');
    if(saved&&JSON.stringify(saved.data)!==initial){
      restore.hidden=false;
      restore.append(document.createTextNode('V brskalniku je neshranjena različica ('+new Date(saved.t).toLocaleString('sl-SI')+'). '));
      const r=el('button','linkbtn','Obnovi');r.type='button';
      r.addEventListener('click',()=>{fill(saved.data);restore.hidden=true;slugTouched=!!saved.data.slug});
      const d=el('button','linkbtn','Zavrzi');d.type='button';d.style.marginLeft='12px';
      d.addEventListener('click',()=>{localStorage.removeItem(key);restore.hidden=true});
      restore.append(r,d);
    }
  }catch(e){}
  let last=initial;
  const auto=setInterval(()=>{
    if(!document.body.contains(form)){clearInterval(auto);return}
    const cur=JSON.stringify(snapshot());
    if(cur!==last&&cur!==initial){last=cur;try{localStorage.setItem(key,JSON.stringify({t:Date.now(),data:snapshot()}))}catch(e){}}
  },4000);
  window.onbeforeunload=()=>JSON.stringify(snapshot())!==last&&JSON.stringify(snapshot())!==initial?'Neshranjene spremembe.':undefined;

  /* slug iz naslova */
  $('eTitle').addEventListener('input',()=>{if(!slugTouched)$('eSlug').value=slugify($('eTitle').value)});
  $('eSlug').addEventListener('input',()=>{slugTouched=true});
  $('eSlug').addEventListener('blur',()=>{$('eSlug').value=slugify($('eSlug').value)});

  /* orodna vrstica */
  const body=$('eBody');
  $('eTools').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    body.focus();
    if(b.dataset.cmd){document.execCommand(b.dataset.cmd);return}
    const act=b.dataset.act;
    if(act==='link'){const u=prompt('Naslov povezave (https://…):');if(u)document.execCommand('createLink',false,u)}
    else if(act==='h2')document.execCommand('formatBlock',false,'h2');
    else if(act==='h3')document.execCommand('formatBlock',false,'h3');
    else if(act==='quote')document.execCommand('formatBlock',false,'blockquote');
    else if(act==='list')document.execCommand('insertUnorderedList');
    else if(act==='clear'){document.execCommand('removeFormat');document.execCommand('formatBlock',false,'p')}
    else if(act==='img')$('eImgFile').click();
    else if(act==='video'){
      const idv=ytId(prompt('Prilepi YouTube povezavo:'));
      if(idv)document.execCommand('insertHTML',false,'<div class="vidwrap"><iframe src="https://www.youtube-nocookie.com/embed/'+escA(idv)+'" title="Video" allowfullscreen loading="lazy"></iframe></div><p><br></p>');
    }
  });
  // nove vrstice naj bodo odstavki <p> (brskalnik sicer piše <div>, kar se na strani zlepi v eno kepo)
  try{document.execCommand('defaultParagraphSeparator',false,'p')}catch(e){}
  const ensureP=()=>{if(!body.textContent.trim()&&!body.querySelector('img,iframe'))body.innerHTML='<p><br></p>'};
  body.addEventListener('focus',ensureP);
  body.addEventListener('paste',e=>{ // prilepi samo čisto besedilo, brez tujega oblikovanja; vsaka vrstica je odstavek
    e.preventDefault();
    const t=((e.clipboardData||window.clipboardData).getData('text/plain')||'').replace(/\r/g,'').replace(/\u00a0/g,' ');
    const paras=t.split(/\n+/).map(s=>s.replace(/[ \t]+/g,' ').trim()).filter(Boolean);
    if(!paras.length)return;
    if(paras.length===1){document.execCommand('insertText',false,paras[0]);return}
    document.execCommand('insertHTML',false,paras.map(s=>'<p>'+esc(s)+'</p>').join(''));
  });
  const msg=(t,kind)=>{const m=$('eMsg');m.textContent=t||'';m.className='msg '+(kind||'')};
  const flash=sessionStorage.getItem('dgFlash');if(flash){sessionStorage.removeItem('dgFlash');msg(flash,'ok')}
  $('eImgFile').addEventListener('change',async function(){
    const f=this.files[0];this.value='';if(!f)return;
    msg('Nalagam sliko …');
    try{
      const url=await cldUpload(f,'slika');
      const cap=prompt('Napis pod sliko (lahko prazno):')||'';
      const vir=prompt('Vir slike: povezava ali ime (lahko prazno):')||'';
      let h='<figure><img src="'+escA(url)+'" alt="'+escA(cap)+'">';
      const parts=[];
      if(cap)parts.push(esc(cap));
      if(vir)parts.push(/^https?:\/\//i.test(vir)?'vir: <a href="'+escA(vir)+'">'+esc(vir.replace(/^https?:\/\//,''))+'</a>':'vir: '+esc(vir));
      if(parts.length)h+='<figcaption>'+parts.join(' ')+'</figcaption>';
      h+='</figure><p><br></p>';
      body.focus();document.execCommand('insertHTML',false,h);msg('');
    }catch(e){msg('Nalaganje slike ni uspelo: '+e.message,'err')}
  });
  $('eCover').addEventListener('change',async function(){
    const f=this.files[0];this.value='';if(!f)return;
    msg('Nalagam naslovno sliko …');
    try{cover=await cldUpload(f,'slika');paintMedia();measureCover();msg('')}catch(e){msg('Nalaganje ni uspelo: '+e.message,'err')}
  });
  $('eCoverDel').addEventListener('click',()=>{cover=null;paintMedia();measureCover()});
  $('eInks').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;ink=b.dataset.ink;paintInk()});
  $('eAud').addEventListener('change',async function(){
    const f=this.files[0];this.value='';if(!f)return;
    msg('Nalagam zvok …');
    try{audio=await cldUpload(f,'podcast');paintMedia();msg('')}catch(e){msg('Nalaganje ni uspelo: '+e.message,'err')}
  });
  $('eAudDel').addEventListener('click',()=>{audio=null;paintMedia()});

  /* predogled v pravem videzu */
  $('ePrev').addEventListener('click',()=>{
    const box=$('ePrevBox');
    if(!box.hidden){box.hidden=true;$('ePrev').textContent='Predogled';return}
    box.innerHTML='';
    const words=(body.textContent.match(/\S+/g)||[]).length;
    const art={title:$('eTitle').value||'Naslov članka',dek:$('eDek').value,category:$('eCat').value,author:$('eAuthor').value,
      publishedAt:$('eDate').value?new Date($('eDate').value):new Date(),cover:{caption:$('eCapt').value,credit:$('eCred').value}};
    box.appendChild(articleHead(art,inkNow(),Math.max(1,Math.round(words/200))));
    const cv=cover&&articleCover(art,{url:cover,w:size?size.w:0,h:size?size.h:0,r:size?size.w/size.h:1.5});
    if(cv)box.appendChild(cv);
    const col=el('div','art-col');const b=el('div','art-body');b.appendChild(proseNode(body.innerHTML));col.appendChild(b);box.appendChild(col);
    box.hidden=false;$('ePrev').textContent='Skrij predogled';box.scrollIntoView({behavior:'smooth'});
  });

  /* shranjevanje */
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const title=$('eTitle').value.trim();
    const status=$('eStatus').value;
    if(!title){msg('Manjka naslov.','err');$('eTitle').focus();return}
    const html=sanitizeHTML(body.innerHTML);
    if(status==='published'&&!html.replace(/<[^>]*>/g,'').trim()&&!/<(img|iframe)/.test(html)){msg('Besedilo je prazno.','err');body.focus();return}
    const btn=$('eSave');btn.disabled=true;msg('Shranjujem …');
    try{
      await reading;
      const slug=await uniqueSlug($('eSlug').value||title,id);
      const data={
        title,slug,dek:$('eDek').value.trim(),body:html,category:$('eCat').value,
        tags:$('eTags').value.split(',').map(t=>t.trim()).filter(Boolean).slice(0,10),
        author:$('eAuthor').value.trim()||'Uredništvo',status,
        cover:cover?{url:cover,caption:$('eCapt').value.trim(),credit:$('eCred').value.trim(),...(size||{})}:null,
        ink:okInk(ink)||autoInk||(cover?null:hashInk({slug})),inkManual:!!ink,
        audio:audio||null
      };
      const d=$('eDate').value;
      if(d)data.publishedAt=Timestamp.fromDate(new Date(d));
      else if(status==='published'&&!(a&&a.publishedAt))data.publishedAt=serverTimestamp();
      else if(!(a&&a.publishedAt))data.publishedAt=null;
      const newId=await saveArticle(id,data);
      localStorage.removeItem(key);last=JSON.stringify(snapshot());window.onbeforeunload=null;
      msg(status==='published'?'Objavljeno.':'Osnutek shranjen.','ok');
      state.textContent=status==='published'?'Objavljeno':'Osnutek';state.className='a-badge '+status;
      $('eSlug').value=slug;
      if(!id){sessionStorage.setItem('dgFlash',status==='published'?'Objavljeno.':'Osnutek shranjen.');location.hash='#/uredi/'+newId}
    }catch(err){console.warn(err);msg('Shranjevanje ni uspelo ('+(err.code||err.message)+').','err')}
    btn.disabled=false;
  });
  const del=$('eDelete');
  if(del)del.addEventListener('click',async()=>{
    if(!confirm('Res izbrišem članek »'+$('eTitle').value+'«? Tega ni mogoče razveljaviti.'))return;
    try{await removeArticle(id);localStorage.removeItem(key);window.onbeforeunload=null;location.hash='#/clanki'}catch(e){msg('Brisanje ni uspelo.','err')}
  });
}
