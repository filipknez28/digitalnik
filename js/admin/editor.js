// Urejevalnik članka
import {el,esc,escA,CATS,slugify,toDate,fmtDate,catName} from '../util.js';
import {sanitizeHTML,proseNode} from '../sanitize.js';
import {getArticle,saveArticle,uniqueSlug,removeArticle,Timestamp,serverTimestamp} from './api.js';
import {cldUpload} from './upload.js';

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
      <select class="in" id="eCat"><option value="">Izberi rubriko</option>${CATS.map(c=>`<option value="${c.slug}">${c.name}</option>`).join('')}</select>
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
      <button type="button" class="btn small danger ed-del" id="eCoverDel" hidden>Odstrani sliko</button>
    </div>
    <div class="a-box">
      <h3>Podcast</h3>
      <div id="eAudPrev"></div>
      <input type="file" id="eAud" accept="audio/*">
      <button type="button" class="btn small danger ed-del" id="eAudDel" hidden>Odstrani zvok</button>
    </div>
    ${id?'<button type="button" class="btn danger small" id="eDelete">Izbriši članek</button>':''}
  </aside>
  <div class="ed-prev" id="ePrevBox" hidden></div>`;
  host.appendChild(form);
  const $=i=>form.querySelector('#'+i);

  /* stanje */
  let cover=null,audio=null; // cover: URL-niz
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
    cover=s.cover||null;audio=s.audio||null;
    paintMedia();
  }
  function snapshot(){
    return {title:$('eTitle').value,dek:$('eDek').value,body:$('eBody').innerHTML,status:$('eStatus').value,date:$('eDate').value,
      author:$('eAuthor').value,category:$('eCat').value,slug:$('eSlug').value,tags:$('eTags').value,
      caption:$('eCapt').value,credit:$('eCred').value,cover,audio};
  }
  function paintMedia(){
    const cp=$('eCoverPrev');cp.innerHTML='';
    if(cover){const i=document.createElement('img');i.src=cover;i.alt='Naslovna slika';cp.appendChild(i)}
    $('eCoverDel').hidden=!cover;
    const ap=$('eAudPrev');ap.innerHTML='';
    if(audio){const p=document.createElement('audio');p.controls=true;p.src=audio;ap.appendChild(p)}
    $('eAudDel').hidden=!audio;
  }
  fill({
    title:a&&a.title,dek:a&&a.dek,body:a&&a.body,status:a&&a.status,date:a&&a.publishedAt?localInput(toDate(a.publishedAt)):'',
    author:a&&a.author,category:a&&a.category,slug:a&&a.slug,tags:a&&(a.tags||[]).join(', '),
    caption:a&&a.cover&&a.cover.caption,credit:a&&a.cover&&a.cover.credit,cover:a&&a.cover&&a.cover.url?a.cover.url:null,audio:a&&a.audio
  });

  /* lokalni osnutek (samodejno shranjevanje v brskalnik) */
  const initial=JSON.stringify(snapshot());
  try{
    const stored=JSON.parse(localStorage.getItem(key)||'null');
    if(stored&&JSON.stringify(stored.data)!==initial){
      restore.hidden=false;
      restore.append(document.createTextNode('V brskalniku je neshranjena različica ('+new Date(stored.t).toLocaleString('sl-SI')+'). '));
      const r=el('button','linkbtn','Obnovi');r.type='button';
      r.addEventListener('click',()=>{fill(stored.data);restore.hidden=true;slugTouched=!!stored.data.slug});
      const d=el('button','linkbtn','Zavrzi');d.type='button';
      d.addEventListener('click',()=>{localStorage.removeItem(key);restore.hidden=true});
      restore.append(r,d);
    }
  }catch(e){}
  let saved=initial,last=initial; // saved = stanje v bazi, last = zadnja kopija v brskalniku
  const auto=setInterval(()=>{
    if(!document.body.contains(form)){clearInterval(auto);document.removeEventListener('selectionchange',keepRange);return}
    const cur=JSON.stringify(snapshot());
    if(cur!==last&&cur!==saved){last=cur;try{localStorage.setItem(key,JSON.stringify({t:Date.now(),data:JSON.parse(cur)}))}catch(e){}}
  },4000);
  window.onbeforeunload=()=>JSON.stringify(snapshot())!==saved?'Neshranjene spremembe.':undefined;

  /* slug iz naslova */
  $('eTitle').addEventListener('input',()=>{if(!slugTouched)$('eSlug').value=slugify($('eTitle').value)});
  $('eSlug').addEventListener('input',()=>{slugTouched=true});
  $('eSlug').addEventListener('blur',()=>{$('eSlug').value=slugify($('eSlug').value)});

  /* orodna vrstica */
  const body=$('eBody');
  // Enter naj ustvari <p>, ne <div> (Chrome privzeto), sicer se vrstice ob čiščenju zlepijo
  document.execCommand('defaultParagraphSeparator',false,'p');
  // zadnji izbor v besedilu: gumbi, prompt() in nalaganje slike ga sicer izgubijo
  let range=null;
  const keepRange=()=>{const s=getSelection();if(s.rangeCount&&body.contains(s.anchorNode))range=s.getRangeAt(0).cloneRange()};
  document.addEventListener('selectionchange',keepRange);
  const restoreRange=()=>{
    body.focus();
    if(range&&body.contains(range.startContainer)){const s=getSelection();s.removeAllRanges();s.addRange(range)}
  };
  $('eTools').addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()}); // fokus ostane v besedilu
  $('eTools').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    restoreRange();
    if(b.dataset.cmd){document.execCommand(b.dataset.cmd);return}
    const act=b.dataset.act;
    if(act==='link'){const u=prompt('Naslov povezave (https://…):');if(u){restoreRange();document.execCommand('createLink',false,u.trim())}}
    else if(act==='h2')document.execCommand('formatBlock',false,'h2');
    else if(act==='h3')document.execCommand('formatBlock',false,'h3');
    else if(act==='quote')document.execCommand('formatBlock',false,'blockquote');
    else if(act==='list')document.execCommand('insertUnorderedList');
    else if(act==='clear'){document.execCommand('removeFormat');document.execCommand('formatBlock',false,'p')}
    else if(act==='img')$('eImgFile').click();
    else if(act==='video'){
      const idv=ytId(prompt('Prilepi YouTube povezavo:'));
      if(idv){restoreRange();document.execCommand('insertHTML',false,'<div class="vidwrap"><iframe src="https://www.youtube-nocookie.com/embed/'+escA(idv)+'" title="Video" allowfullscreen loading="lazy"></iframe></div><p><br></p>')}
    }
  });
  body.addEventListener('paste',e=>{ // prilepi samo čisto besedilo, brez tujega oblikovanja
    e.preventDefault();
    const t=(e.clipboardData||window.clipboardData).getData('text/plain');
    document.execCommand('insertText',false,t);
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
      restoreRange();document.execCommand('insertHTML',false,h);msg('');
    }catch(e){msg('Nalaganje slike ni uspelo: '+e.message,'err')}
  });
  $('eCover').addEventListener('change',async function(){
    const f=this.files[0];this.value='';if(!f)return;
    msg('Nalagam naslovno sliko …');
    try{cover=await cldUpload(f,'slika');paintMedia();msg('')}catch(e){msg('Nalaganje ni uspelo: '+e.message,'err')}
  });
  $('eCoverDel').addEventListener('click',()=>{cover=null;paintMedia()});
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
    const h=el('header','art-head');
    h.appendChild(el('span','cat',catName($('eCat').value)||'Novice'));
    h.appendChild(el('h1','h-display',$('eTitle').value||'Naslov članka'));
    if($('eDek').value)h.appendChild(el('p','dek',$('eDek').value));
    const by=el('div','byline');by.appendChild(el('b',null,$('eAuthor').value||'Uredništvo'));by.appendChild(el('span',null,fmtDate(new Date())));h.appendChild(by);
    box.appendChild(h);
    if(cover){const f=el('figure','art-cover');const i=document.createElement('img');i.src=cover;i.alt='';f.appendChild(i);if($('eCapt').value||$('eCred').value)f.appendChild(el('figcaption',null,[$('eCapt').value,$('eCred').value&&('Vir: '+$('eCred').value)].filter(Boolean).join(' ')));box.appendChild(f)}
    const col=el('div','art-col');const b=el('div','art-body');b.appendChild(proseNode(body.innerHTML));col.appendChild(b);box.appendChild(col);
    box.hidden=false;$('ePrev').textContent='Skrij predogled';box.scrollIntoView({behavior:'smooth'});
  });

  /* shranjevanje */
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const title=$('eTitle').value.trim();
    const status=$('eStatus').value;
    if(!title){msg('Manjka naslov.','err');$('eTitle').focus();return}
    if(status==='published'&&!$('eCat').value){msg('Za objavo izberi rubriko.','err');$('eCat').focus();return}
    const html=sanitizeHTML(body.innerHTML);
    if(status==='published'&&!html.replace(/<[^>]*>/g,'').trim()&&!/<(img|iframe)/.test(html)){msg('Besedilo je prazno.','err');body.focus();return}
    const btn=$('eSave');btn.disabled=true;msg('Shranjujem …');
    try{
      const slug=await uniqueSlug($('eSlug').value||title,id);
      const data={
        title,slug,dek:$('eDek').value.trim(),body:html,category:$('eCat').value,
        tags:$('eTags').value.split(',').map(t=>t.trim()).filter(Boolean).slice(0,10),
        author:$('eAuthor').value.trim()||'Uredništvo',status,
        cover:cover?{url:cover,caption:$('eCapt').value.trim(),credit:$('eCred').value.trim()}:null,
        audio:audio||null
      };
      const d=$('eDate').value;
      if(d)data.publishedAt=Timestamp.fromDate(new Date(d));
      else if(status==='published'&&!(a&&a.publishedAt))data.publishedAt=serverTimestamp();
      else if(!(a&&a.publishedAt))data.publishedAt=null;
      const newId=await saveArticle(id,data);
      $('eSlug').value=slug;
      localStorage.removeItem(key);saved=last=JSON.stringify(snapshot());
      msg(status==='published'?'Objavljeno.':'Osnutek shranjen.','ok');
      state.textContent=status==='published'?'Objavljeno':'Osnutek';state.className='a-badge '+status;
      if(!id){window.onbeforeunload=null;sessionStorage.setItem('dgFlash',status==='published'?'Objavljeno.':'Osnutek shranjen.');location.hash='#/uredi/'+newId}
    }catch(err){console.warn(err);msg('Shranjevanje ni uspelo ('+(err.code||err.message)+').','err')}
    btn.disabled=false;
  });
  const del=$('eDelete');
  if(del)del.addEventListener('click',async()=>{
    if(!confirm('Res izbrišem članek »'+$('eTitle').value+'«? Tega ni mogoče razveljaviti.'))return;
    try{await removeArticle(id);localStorage.removeItem(key);window.onbeforeunload=null;location.hash='#/clanki'}catch(e){msg('Brisanje ni uspelo.','err')}
  });
}
