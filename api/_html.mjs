// Sestavi celo stran: glava dokumenta z meta oznakami, glava strani, vsebina in noga.
import {ORIGIN,esc,header,footer,notice,isCld} from '../js/render.mjs';
import {open} from './_posta.mjs';

export const OG_DEFAULT=ORIGIN+'/og.png?v=2';
/** Kvadratna slika za sličico ob zadetku v Googlu; iz široke bi izrezal sredino in odrezal besedilo. */
export const SQUARE={'@type':'ImageObject',url:ORIGIN+'/kvadrat.png',width:1200,height:1200};
export const PUBLISHER={'@type':'NewsMediaOrganization','@id':ORIGIN+'/#org',name:'Digitalnik',url:ORIGIN+'/',logo:{'@type':'ImageObject',url:ORIGIN+'/icon-512.png',width:512,height:512}};
/** Cloudinary: obreži sliko na 1200×630 za predoglede na omrežjih. */
export const ogImage=(url,h=630)=>!url?OG_DEFAULT:isCld(url)?url.replace('/upload/',`/upload/c_fill,g_auto,w_1200,h_${h},f_jpg,q_auto/`):new URL(url,ORIGIN).href;
/** Stran oznake gre v iskalnike in sitemap šele s toliko članki; z manj je skoraj prazna. */
export const TAG_MIN=3;
/** Enako velja za slovarček. */
export const TERMS_MIN=5;
const safeJson=o=>JSON.stringify(o).replace(/</g,'\\u003c').replace(/\u2028|\u2029/g,'');

/** Blok meta oznak; isti format kot v statičnih HTML datotekah. */
function seo({title,desc,path,image,type='website',index=true,ld,extra=''}){
  const img=image||OG_DEFAULT,url=path?ORIGIN+path:'',og=esc(title.replace(/ \| Digitalnik$/,'')),d=esc(desc);
  return `<title>${esc(title)}</title>
<meta name="description" content="${d}">
${url?`<link rel="canonical" href="${esc(url)}">\n`:''}<meta name="robots" content="${index?'index,follow,max-snippet:-1,max-image-preview:large,max-video-preview:-1':'noindex,follow'}">
<meta property="og:site_name" content="Digitalnik">
<meta property="og:locale" content="sl_SI">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${og}">
<meta property="og:description" content="${d}">
${url?`<meta property="og:url" content="${esc(url)}">\n`:''}<meta property="og:image" content="${esc(img)}">
${image&&!isCld(image)?'':'<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'}<meta name="twitter:card" content="summary_large_image">
${extra}${ld?`<script type="application/ld+json">${safeJson(ld)}</script>\n`:''}`;
}
const HEAD=`<link rel="alternate" type="application/rss+xml" title="Digitalnik" href="/rss.xml">
<link rel="manifest" href="/site.webmanifest">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon-96.png" sizes="96x96" type="image/png">
<link rel="icon" href="/favicon-192.png" sizes="192x192" type="image/png">
<link rel="icon" href="/favicon.svg" sizes="any" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#0b1f17">
<meta name="color-scheme" content="dark">
<link rel="modulepreload" href="/js/shell.js">
<link rel="modulepreload" href="/js/util.js">
<link rel="modulepreload" href="/js/render.mjs">
<link rel="preload" href="/fonts/bricolage-normal-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/fonts.css">
<link rel="stylesheet" href="/css/base.css">
<link rel="stylesheet" href="/css/portal.css">`;

/** Podatki, ki jih potrebuje skripta v brskalniku (meni, prijava, komentarji) in statične strani. */
export const shellData=(d,pages)=>({
  cats:d.cats.map(({slug,name,showInHeader})=>({slug,name,showInHeader})),
  pages:pages.map(p=>({kind:'page',slug:p.slug,title:p.title})),
  site:{social:d.site.social||{},notice:d.site.notice||null,comments:d.site.comments!==false,stats:d.site.stats===true,publisher:d.site.publisher||null,newsletter:open(d.site),questions:d.site.questions!==false,glossary:!!(d.terms&&d.terms.length)}
});
export function page({meta,main,here='',shell,top='',now}){
  return `<!DOCTYPE html>
<html lang="sl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
${seo(meta)}${main.includes('//res.cloudinary.com/')?'<link rel="preconnect" href="https://res.cloudinary.com">\n':''}${HEAD}
</head>
<body>
${header(shell.cats,here)}
${notice(shell.site,now)}${top}
<main class="wrap" id="main" tabindex="-1">${main}</main>
${footer(shell)}
<script type="application/json" id="dg-data">${safeJson(shell)}</script>
<script type="module" src="/js/shell.js"></script>
<script type="module" src="/js/enhance.js"></script>
</body>
</html>
`;
}
/** Stran, kadar podatkov ni mogoče prebrati in tudi zadnjega stanja ni v pomnilniku. */
export const broken=()=>page({now:Date.now(),shell:{cats:[],pages:[],site:{}},
  meta:{title:'Digitalnik se ne odziva | Digitalnik',desc:'Vsebine trenutno ni mogoče naložiti.',index:false,extra:'<meta http-equiv="refresh" content="20">\n'},
  main:'<header class="page-head"><h1 class="h-display">Samo trenutek</h1><p>Vsebine trenutno ni mogoče naložiti. Stran bo čez 20 sekund poskusila znova.</p></header>'});
