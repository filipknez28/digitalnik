// Čistilec HTML z dovoljenim seznamom (članki). Vse, kar ni naštetega, se odstrani ali odvije.
const ALLOWED=new Set(['P','BR','H2','H3','H4','STRONG','B','EM','I','U','A','UL','OL','LI','BLOCKQUOTE','FIGURE','FIGCAPTION','IMG','IFRAME','DIV','HR']);
const DROP=new Set(['SCRIPT','STYLE','OBJECT','EMBED','LINK','META','TEMPLATE','NOSCRIPT','FORM','INPUT','BUTTON','TEXTAREA','SELECT','SVG','MATH']);
// bloki: div, ki jih vsebuje, samo odvijemo; div z navadnim besedilom (vrstica iz urejevalnika) postane odstavek
const BLOCK=new Set(['P','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','FIGURE','IFRAME','DIV','HR']);
const YT=/^https:\/\/(www\.youtube-nocookie\.com|www\.youtube\.com|player\.vimeo\.com)\/(embed\/|video\/)[\w-]+(\?[\w=&%-]*)?$/;

function safeUrl(u,{mail=false}={}){
  u=(u||'').trim();
  if(/^https?:\/\//i.test(u)||(mail&&/^mailto:/i.test(u))||u.startsWith('/')&&!u.startsWith('//')||u.startsWith('#'))return u;
  return null;
}

function clean(node){
  [...node.childNodes].forEach(ch=>{
    if(ch.nodeType===3)return;
    if(ch.nodeType!==1){ch.remove();return}
    const tag=ch.tagName;
    if(DROP.has(tag.toUpperCase())){ch.remove();return}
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
      const s=ch.getAttribute('src')||'';
      if(!YT.test(s)){ch.remove();return}
      keep.src=s;keep.title=ch.getAttribute('title')||'Video';keep.loading='lazy';keep.allowfullscreen='';
      keep.referrerpolicy='strict-origin-when-cross-origin';
    }else if(tag==='DIV'){
      if(ch.classList.contains('vidwrap'))keep.class='vidwrap';
      else if([...ch.children].some(c=>BLOCK.has(c.tagName))){ch.replaceWith(...ch.childNodes);return}
      else{const p=ch.ownerDocument.createElement('p');p.append(...ch.childNodes);ch.replaceWith(p);return}
    }
    [...ch.attributes].forEach(a=>ch.removeAttribute(a.name));
    Object.keys(keep).forEach(k=>ch.setAttribute(k,keep[k]));
  });
}

/** Besedilo in vrstične oznake neposredno v korenu (npr. prva vrstica iz urejevalnika) ovije v <p>. */
function wrapLoose(root){
  let run=[];
  const flush=()=>{
    if(run.some(n=>n.nodeType!==3||n.textContent.trim())){const p=root.ownerDocument.createElement('p');run[0].before(p);p.append(...run)}
    run=[];
  };
  [...root.childNodes].forEach(n=>{if(n.nodeType===3||!BLOCK.has(n.tagName))run.push(n);else flush()});
  flush();
}

/** Vrne očiščen HTML niz. */
export function sanitizeHTML(html){
  const doc=new DOMParser().parseFromString('<body>'+(html||'')+'</body>','text/html');
  clean(doc.body);
  wrapLoose(doc.body);
  return doc.body.innerHTML;
}

/** Vrne <div class="prose"> z očiščeno vsebino. Navadno besedilo brez oznak postane odstavki. */
export function proseNode(html){
  const d=document.createElement('div');d.className='prose';
  const h=html||'';
  if(/<[a-z][\s\S]*>/i.test(h))d.innerHTML=sanitizeHTML(h);
  else h.split(/\n+/).forEach(t=>{if(t.trim()){const p=document.createElement('p');p.textContent=t.trim();d.appendChild(p)}});
  return d;
}
