// Čistilec HTML z dovoljenim seznamom (članki). Vse, kar ni naštetega, se odstrani ali odvije.
// Poleg čiščenja uredi tudi zgradbo: urejevalnik (contenteditable) vrstice pogosto shrani kot <div> ali
// golo besedilo z &nbsp; in <br>; tu iz tega nastanejo pravi odstavki <p>, prazne vrstice pa izginejo.
const ALLOWED=new Set(['P','BR','H2','H3','H4','STRONG','B','EM','I','U','A','UL','OL','LI','BLOCKQUOTE','FIGURE','FIGCAPTION','IMG','IFRAME','DIV','HR']);
const DROP=new Set(['SCRIPT','STYLE','OBJECT','EMBED','LINK','META','TEMPLATE','NOSCRIPT','FORM','INPUT','BUTTON','TEXTAREA','SELECT','SVG','MATH']);
const BLOCK=new Set(['P','H2','H3','H4','UL','OL','BLOCKQUOTE','FIGURE','HR','DIV']);
const YT=/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]+(\?[\w=&%-]*)?$/; // samo način brez piškotkov (tako piše tudi politika zasebnosti)

function safeUrl(u,{mail=false}={}){
  u=(u||'').trim();
  if(/^https?:\/\//i.test(u)||(mail&&/^mailto:/i.test(u))||u.startsWith('/')&&!u.startsWith('//')||u.startsWith('#'))return u;
  return null;
}

function clean(node){
  [...node.childNodes].forEach(ch=>{
    if(ch.nodeType===3)return;
    if(ch.nodeType!==1){ch.remove();return}
    const tag=ch.tagName.toUpperCase();
    if(DROP.has(tag)){ch.remove();return}
    if(!ALLOWED.has(tag)){clean(ch);ch.replaceWith(...ch.childNodes);return}
    clean(ch);
    const keep={};
    if(tag==='A'){
      const h=safeUrl(ch.getAttribute('href'),{mail:true});
      if(!h){ch.replaceWith(...ch.childNodes);return}
      keep.href=h;
      if(/^https?:/i.test(h)){keep.target='_blank';keep.rel='noopener noreferrer nofollow'}
    }else if(tag==='IMG'){
      const s=safeUrl(ch.getAttribute('src'));
      if(!s){ch.remove();return}
      keep.src=s;keep.alt=ch.getAttribute('alt')||'';keep.loading='lazy';
    }else if(tag==='IFRAME'){
      const s=(ch.getAttribute('src')||'').replace(/^https:\/\/www\.youtube\.com\/embed\//,'https://www.youtube-nocookie.com/embed/');
      if(!YT.test(s)){ch.remove();return}
      keep.src=s;keep.title=ch.getAttribute('title')||'Video';keep.loading='lazy';keep.allowfullscreen='';
      keep.referrerpolicy='strict-origin-when-cross-origin';
    }else if(tag==='DIV'){
      if(ch.classList.contains('vidwrap'))keep.class='vidwrap';
      // navaden <div> iz urejevalnika je ena vrstica: ostane kot blok in postane odstavek v normalize()
    }
    [...ch.attributes].forEach(a=>ch.removeAttribute(a.name));
    Object.keys(keep).forEach(k=>ch.setAttribute(k,keep[k]));
  });
}

const isBlock=n=>n.nodeType===1&&BLOCK.has(n.tagName);
const isVid=n=>n.nodeType===1&&n.tagName==='DIV'&&n.classList.contains('vidwrap');
/** Ali vozlišče nima vidne vsebine (samo presledki, &nbsp;, <br>). */
function blank(n){
  if(n.nodeType===3)return !n.nodeValue.replace(/[\s ​]+/g,'');
  if(n.nodeType!==1)return true;
  if(/^(IMG|IFRAME|HR)$/.test(n.tagName)||n.querySelector('img,iframe,hr'))return false;
  return !n.textContent.replace(/[\s ​]+/g,'');
}
/** Odstavek razreži na več odstavkov pri dveh ali več zaporednih <br>. */
function splitBreaks(p,doc){
  const out=[];let cur=doc.createElement(p.tagName),brs=[];
  const flush=()=>{if(!blank(cur))out.push(cur);cur=doc.createElement(p.tagName)};
  [...p.childNodes].forEach(n=>{
    if(n.nodeType===1&&n.tagName==='BR'){brs.push(n);return}
    if(n.nodeType===3&&!n.nodeValue.replace(/[\s ]+/g,'')&&brs.length){return}
    if(brs.length>=2)flush();else brs.forEach(b=>cur.appendChild(b));
    brs=[];cur.appendChild(n);
  });
  flush();
  return out;
}
/** Zgradba: golo besedilo na vrhu → <p>, navaden <div> → <p>, prazni odstavki ven, &nbsp; → presledek. */
function normalize(body,doc){
  // 1) navadni <div> postanejo odstavki (če vsebujejo bloke, se odvijejo)
  body.querySelectorAll('div').forEach(d=>{
    if(isVid(d))return;
    if([...d.children].some(isBlock)){d.replaceWith(...d.childNodes);return}
    const p=doc.createElement('p');p.append(...d.childNodes);d.replaceWith(p);
  });
  // 2) golo besedilo in vrstični elementi na vrhu se združijo v odstavke
  let run=null;
  [...body.childNodes].forEach(n=>{
    if(isBlock(n)){run=null;return}
    if(!run){run=doc.createElement('p');body.insertBefore(run,n)}
    run.appendChild(n);
  });
  // 3) odstavki z <br><br> se razdelijo
  body.querySelectorAll('p').forEach(p=>{
    const parts=splitBreaks(p,doc);
    if(parts.length===1&&parts[0].childNodes.length===p.childNodes.length)return;
    p.replaceWith(...parts);
  });
  // 4) &nbsp; v besedilu → navaden presledek (sicer se vrstice ne lomijo lepo)
  const w=doc.createTreeWalker(body,4);let t;
  while((t=w.nextNode()))if(t.nodeValue.includes(' '))t.nodeValue=t.nodeValue.replace(/ /g,' ');
  // 5) prazni bloki ven, odvečni <br> na začetku in koncu odstavkov ven
  body.querySelectorAll('p,h2,h3,h4,li,blockquote,figcaption').forEach(b=>{
    const trim=(side)=>{
      let n=side?b.lastChild:b.firstChild;
      while(n&&((n.nodeType===1&&n.tagName==='BR')||(n.nodeType===3&&!n.nodeValue.trim()))){const x=n;n=side?n.previousSibling:n.nextSibling;x.remove()}
    };
    trim(0);trim(1);
    if(b.firstChild&&b.firstChild.nodeType===3)b.firstChild.nodeValue=b.firstChild.nodeValue.replace(/^\s+/,'');
    if(b.lastChild&&b.lastChild.nodeType===3)b.lastChild.nodeValue=b.lastChild.nodeValue.replace(/\s+$/,'');
  });
  body.querySelectorAll('p,h2,h3,h4,li,blockquote,ul,ol').forEach(b=>{if(blank(b))b.remove()});
  [...body.childNodes].forEach(n=>{if(n.nodeType===3&&!n.nodeValue.trim())n.remove()});
}

function parse(html){
  let h=String(html||'');
  // navadno besedilo brez oznak (stari uvozi): prazne vrstice ločijo odstavke, posamezne prelome ohranimo
  if(!/<[a-z][\s\S]*?>/i.test(h)){
    h=h.split(/\r?\n\s*\r?\n|\r?\n/).map(s=>s.trim()).filter(Boolean)
      .map(s=>'<p>'+s.replace(/</g,'&lt;')+'</p>').join('');
  }
  return new DOMParser().parseFromString('<body>'+h+'</body>','text/html');
}

/** Vrne očiščen HTML niz z urejenimi odstavki. */
export function sanitizeHTML(html){
  const doc=parse(html);
  clean(doc.body);
  normalize(doc.body,doc);
  return doc.body.innerHTML;
}

/** Vrne <div class="prose"> z očiščeno vsebino. */
export function proseNode(html){
  const d=document.createElement('div');d.className='prose';
  d.innerHTML=sanitizeHTML(html);
  return d;
}
