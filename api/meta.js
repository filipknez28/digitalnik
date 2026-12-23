// Strani člankov in rubrik: isti HTML kot clanek.html / kategorija.html, a z pravimi meta oznakami,
// kanoničnim URL-jem, strukturiranimi podatki in naslovom že v HTML (za Google, Facebook, WhatsApp …).
// Vsebino še vedno izriše JS; če baza ne odgovori, pošljemo nespremenjeno predlogo.
const L=require('./_lib.js');

const TZ='Europe/Ljubljana';
const fmtDate=iso=>{try{return new Date(iso).toLocaleDateString('sl-SI',{day:'numeric',month:'long',year:'numeric',timeZone:TZ})}catch(e){return ''}};
const cap=s=>s?s.charAt(0).toUpperCase()+s.slice(1):'';
const readMin=t=>Math.max(1,Math.round(((t||'').match(/\S+/g)||[]).length/200));
const INKS=['meta','roza','koral','limona','nebo','sivka','papir']; // iste kot v js/slika.js
/** Naslov s piko iz logotipa; enako kot withDot() v js/cards.js. */
function titleHTML(title){
  const t=String(title||'').trim();
  if(/[?!…]$/.test(t))return L.esc(t);
  const words=t.replace(/\.$/,'').split(' '),last=words.pop();
  return (words.length?L.esc(words.join(' '))+' ':'')+`<span class="drzi">${L.esc(last)}<i class="pika" aria-hidden="true"></i></span>`;
}
const PUBLISHER={'@type':'NewsMediaOrganization',name:'Digitalnik',url:L.ORIGIN+'/',logo:{'@type':'ImageObject',url:L.ORIGIN+'/icon-512.png',width:512,height:512}};

function send(res,status,html,maxAge){
  res.statusCode=status;
  res.setHeader('content-type','text/html; charset=utf-8');
  res.setHeader('cache-control',`public, max-age=0, s-maxage=${maxAge}, stale-while-revalidate=86400`);
  res.end(html);
}

async function article(slug){
  let html=L.template('clanek.html');
  const a=await L.articleBySlug(slug);
  if(!a){
    html=L.replaceSeo(html,L.seoBlock({title:'Članek ni najden | Digitalnik',desc:'Tega članka ni več ali povezava ni pravilna.',robots:'noindex,follow'}));
    return [404,html,60];
  }
  const cat=a.category?await L.getDoc('categories/'+encodeURIComponent(a.category)).catch(()=>null):null;
  const catName=(cat&&cat.name)||cap(a.category)||'Novice';
  const url=L.ORIGIN+L.articlePath(a);
  const desc=L.clip(a.dek||L.plain(a.body),160)||'Digitalnik: slovenski tehnološki medij.';
  const cover=a.cover&&a.cover.url;
  const img=L.ogImage(cover);
  const ld=[{
    '@context':'https://schema.org','@type':'NewsArticle',
    headline:L.clip(a.title||'',110),description:desc,
    image:cover?[img]:[L.OG_DEFAULT],
    datePublished:a.publishedAt||undefined,dateModified:a.updatedAt||a.publishedAt||undefined,
    author:a.author?{'@type':'Person',name:a.author}:{'@type':'Organization',name:'Uredništvo Digitalnika',url:L.ORIGIN+'/'},
    publisher:PUBLISHER,mainEntityOfPage:{'@type':'WebPage','@id':url},
    articleSection:catName,keywords:(a.tags||[]).join(', ')||undefined,inLanguage:'sl-SI'
  },{
    '@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
      {'@type':'ListItem',position:1,name:'Digitalnik',item:L.ORIGIN+'/'},
      ...(a.category?[{'@type':'ListItem',position:2,name:catName,item:L.ORIGIN+'/kategorija/'+encodeURIComponent(a.category)}]:[]),
      {'@type':'ListItem',position:a.category?3:2,name:a.title||''}
    ]
  }];
  let extra=`<meta property="article:published_time" content="${L.esc(a.publishedAt||'')}">\n`;
  if(a.updatedAt)extra+=`<meta property="article:modified_time" content="${L.esc(a.updatedAt)}">\n`;
  extra+=`<meta property="article:section" content="${L.esc(catName)}">\n`;
  (a.tags||[]).slice(0,6).forEach(t=>{extra+=`<meta property="article:tag" content="${L.esc(t)}">\n`});
  if(cover&&a.cover.caption)extra+=`<meta property="og:image:alt" content="${L.esc(a.cover.caption)}">\n`;
  extra+=L.ldJson(ld);
  html=L.replaceSeo(html,L.seoBlock({title:(a.title||'Članek')+' | Digitalnik',desc,url,image:img,type:'article',extra,...(a.test?{robots:'noindex,follow'}:{})}));
  // glava članka že v HTML: naslov se pokaže takoj, iskalniki ga vidijo brez JS
  const catHref=a.category?'/kategorija/'+encodeURIComponent(a.category):'/';
  const ink=INKS.includes(a.ink)?a.ink:'meta';
  const n=(a.title||'').length,size=n<=42?'kratek':n<=78?'srednji':'dolg';
  const head=`<header class="art-head pas ink-${ink} ${size}"><a class="cat" href="${L.esc(catHref)}">${L.esc(catName)}</a><h1 class="naslov">${titleHTML(a.title)}</h1>${a.dek?`<p class="dek">${L.esc(a.dek)}</p>`:''}<div class="byline"><b>${L.esc(a.author||'Uredništvo')}</b>${a.publishedAt?`<time datetime="${L.esc(a.publishedAt)}">${L.esc(fmtDate(a.publishedAt))}</time>`:''}<span>${readMin(L.plain(a.body))} min branja</span></div></header>`;
  // slika z znanimi merami je že v HTML, zato se začne nalagati takoj in stran ne poskoči
  const {w,h}=a.cover||{};
  let pic='';
  if(cover&&w>0&&h>0){
    const r=(w/h).toFixed(4),cld=/res\.cloudinary\.com\/.+\/upload\//.test(cover);
    const src=cld?cover.replace('/upload/','/upload/c_limit,f_auto,q_auto,w_1600/'):cover;
    pic=`<figure class="art-cover" style="--r:${r};--w:${Math.round(w<800?w*1.5:w*2)}px"><span class="slika" style="--r:${r}"><img src="${L.esc(src)}" alt="${L.esc(a.cover.caption||'')}"${cld?' crossorigin="anonymous"':''} fetchpriority="high"></span></figure>`;
  }
  html=html.replace(/<!--art-head-->[\s\S]*?<!--\/art-head-->/,()=>head+pic);
  return [200,html,300];
}

async function category(slug){
  let html=L.template('kategorija.html');
  const c=await L.getDoc('categories/'+encodeURIComponent(slug));
  if(!c){
    html=L.replaceSeo(html,L.seoBlock({title:'Rubrike ni | Digitalnik',desc:'Take rubrike ne poznamo.',robots:'noindex,follow'}));
    return [404,html,60];
  }
  const name=c.name||slug;
  const url=L.ORIGIN+'/kategorija/'+encodeURIComponent(c.slug||slug);
  const desc=`Najnovejši članki v rubriki ${name} na Digitalniku, slovenskem tehnološkem mediju.`;
  const extra=L.ldJson({'@context':'https://schema.org','@type':'CollectionPage',name:name+' | Digitalnik',url,description:desc,inLanguage:'sl-SI',isPartOf:{'@type':'WebSite',name:'Digitalnik',url:L.ORIGIN+'/'}});
  html=L.replaceSeo(html,L.seoBlock({title:name+' | Digitalnik',desc,url,extra}));
  html=html.replace(/<!--cat-title-->[\s\S]*?<!--\/cat-title-->/,()=>L.esc(name));
  return [200,html,300];
}

module.exports=async(req,res)=>{
  const u=new URL(req.url,'http://x');
  const t=u.searchParams.get('t'),slug=(u.searchParams.get('slug')||'').replace(/\.html$/,'');
  const file=t==='kategorija'?'kategorija.html':'clanek.html';
  try{
    const [status,html,age]=t==='kategorija'?await category(slug):await article(slug);
    send(res,status,html,age);
  }catch(e){
    console.error('meta:',e);
    try{send(res,200,L.template(file),30)}catch(e2){res.statusCode=500;res.end('Napaka')}
  }
};
