// Vse javne strani (naslovnica, članek, rubrika, oznaka, avtor, arhiv, iskanje, stalne strani), XML in podatki za brskalnik.
// Bralec dobi že izdelan HTML: hitro, vidno iskalnikom in brez branja baze ob vsakem obisku.
// Naslove na to funkcijo usmeri vercel.json (?t=vrsta&slug=…).
import * as R from '../js/render.mjs';
import {cleanHTML} from '../js/clean.mjs';
import {around,reviewData} from '../js/boxes.mjs';
import {mark,glossaryList} from '../js/glossary.mjs';
import {SITE} from '../js/site.js';
import {getDoc,query,q,configured,purger,json} from './_db.mjs';
import {load,full,WRITES} from './_index.mjs';
import {page,broken,shellData,ogImage,PUBLISHER,SQUARE,TAG_MIN,TERMS_MIN} from './_html.mjs';
import {open,isEarly} from './_posta.mjs';
import {tick,later} from './_poslji.mjs';
import {askText} from './bralci.mjs';
import * as feeds from './_feeds.mjs';

const {ORIGIN,esc}=R;
const PER=24,PER_ARCHIVE=100;
// CDN hrani stran eno minuto, nato jo osveži v ozadju; če strežnik ali baza ne odgovori, bralci še teden dni dobijo zadnjo različico
const cache=(s,swr)=>`public, max-age=0, must-revalidate, s-maxage=${s}, stale-while-revalidate=${swr}, stale-if-error=604800`;

function send(res,status,type,body,cc){
  res.statusCode=status;
  res.setHeader('content-type',type+'; charset=utf-8');
  res.setHeader('cache-control',cc);
  res.setHeader('vercel-cache-tag','digitalnik'); // api/refresh.mjs s to oznako počisti predpomnilnik
  res.end(body);
}
const moved=to=>({status:308,to});
/** Številka strani iz ?stran=; null, če ni veljavna. */
function pageNo(p){const v=p.get('stran');if(v===null)return 1;return /^[1-9]\d{0,3}$/.test(v)?+v:null}
const withPage=(path,n)=>n>1?`${path}?stran=${n}`:path;

/* ------- strukturirani podatki ------- */
const LD={'@context':'https://schema.org'},WEBSITE={'@type':'WebSite','@id':ORIGIN+'/#website',name:'Digitalnik',url:ORIGIN+'/'};
/** Drobtinice: [[ime, pot], …]; naslovnica je vedno prva. */
const crumbs=l=>({...LD,'@type':'BreadcrumbList',itemListElement:[['Digitalnik','/'],...l].map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:ORIGIN+path}))});
/** Avtor s podatki iz nastavitev, da ga iskalniki povežejo z njegovim profilom drugje. */
function person(c,name){
  if(!name||/^uredništvo/i.test(name))return {'@type':'Organization',name:'Uredništvo Digitalnika',url:ORIGIN+'/'};
  const who=(c.site.authors||{})[R.slugify(name)]||{},url=ORIGIN+R.authorUrl(name);
  return {'@type':'Person','@id':url+'#avtor',name,url,description:who.bio||undefined,image:R.photoUrl(who.photo)||undefined,sameAs:/^https:\/\//.test(who.url||'')?[who.url]:undefined};
}

/* ------- članek ------- */
function articleMeta(a,body,c,now){
  const url=R.articleUrl(a),desc=R.clip(a.dek||R.plain(body),160)||'Digitalnik: slovenski tehnološki medij.',cover=R.hasCover(a);
  const cat=c.cats.find(x=>x.slug===a.category),upd=R.toDate(a.revisedAt)>R.toDate(a.publishedAt)?a.revisedAt:a.publishedAt;
  const cld=cover&&R.isCld(a.cover.url),sec=Math.round((a.audioMeta||{}).sec||0);
  const ld=[{
    ...LD,'@type':isType(a),'@id':ORIGIN+url+'#clanek',headline:R.clip(a.title||'',110),description:desc,abstract:Array.isArray(a.short)&&a.short.length?a.short.join(' '):undefined,image:cld?[675,900,1200].map(h=>ogImage(a.cover.url,h)):[cover?ogImage(a.cover.url):SQUARE.url], // 16:9, 4:3 in 1:1
    datePublished:R.iso(a.publishedAt)||undefined,dateModified:R.iso(upd)||undefined,
    author:person(c,a.author),
    publisher:PUBLISHER,mainEntityOfPage:{'@type':'WebPage','@id':ORIGIN+url},articleSection:cat?cat.name:'Novice',keywords:(a.tags||[]).join(', ')||undefined,
    inLanguage:'sl-SI',isAccessibleForFree:true,isPartOf:WEBSITE,
    wordCount:(R.plain(body).match(/\S+/g)||[]).length||undefined,correction:a.correction||undefined,
    audio:a.audio?{'@type':'AudioObject',contentUrl:a.audio,duration:sec?`PT${sec}S`:undefined}:undefined
  },crumbs([...(cat?[[cat.name,R.catUrl(cat.slug)]]:[]),[a.title,url]])];
  const rated=!R.isAd(a)&&reviewData(a,{author:person(c,a.author),publisher:PUBLISHER,image:cover?ogImage(a.cover.url):undefined});
  if(rated)ld.push(rated);
  const extra=`<meta name="author" content="${esc(a.author||'Uredništvo Digitalnika')}">\n<meta property="article:published_time" content="${R.iso(a.publishedAt)}">\n<meta property="article:modified_time" content="${R.iso(upd)}">\n<meta property="article:section" content="${esc(cat?cat.name:'Novice')}">\n`+
    (a.tags||[]).slice(0,6).map(t=>`<meta property="article:tag" content="${esc(t)}">\n`).join('')+
    (cover&&(a.cover.alt||a.cover.caption)?`<meta property="og:image:alt" content="${esc(a.cover.alt||a.cover.caption)}">\n`:'');
  return {title:(a.seoTitle||a.title||'Članek')+' | Digitalnik',desc,path:url,image:cover?ogImage(a.cover.url):'',type:'article',index:!a.test&&R.isLive(a,now),ld,extra};
}
const isType=a=>a.label==='Mnenje'?'OpinionNewsArticle':a.label==='Analiza'?'AnalysisNewsArticle':R.isAd(a)?'AdvertiserContentArticle':a.label==='Recenzija'?'ReviewNewsArticle':a.label==='Vodič'?'Article':'NewsArticle';

async function article(c,slug){
  const all=[...c.list,...c.pages];
  const item=all.find(a=>a.kind!=='page'&&a.slug===slug);
  if(!item){ // stari naslovi članka in povezave z ID-jem
    const old=all.find(a=>(a.oldSlugs||[]).includes(slug)||a.id===slug||a.slug===slug);
    return old?moved(R.articleUrl(old)):null;
  }
  const a=await full(item);
  if(!a||!R.isLive(a,c.now))return null;
  return articlePage(c,a);
}
function articlePage(c,a,top=''){
  const raw=cleanHTML(a.body),body=mark(cleanHTML(raw,{show:true,ad:R.isAd(a)}),c.terms);
  const email=(c.site.publisher||{}).email||SITE.email;
  return {meta:articleMeta(a,raw,c,c.now),here:a.category?R.catUrl(a.category):'',top,
    main:`<article id="article">${R.article({...a,comments:c.site.comments===false?false:a.comments},body,c,{related:R.related(a,c.list),email,...around(a)})}</article>`,
    cc:cache(60,600)};
}
/** Predogled osnutka: /clanek/karkoli?predogled=ID.ključ (povezavo naredi urejevalnik). */
let previews=[];
async function preview(c,key){
  const m=/^([\w-]{8,40})\.([0-9a-f]{24})$/.exec(key);
  previews=previews.filter(t=>c.now-t<6e4);
  if(!m||!configured()||previews.length>=40)return null; // omejitev, da nihče z ugibanjem ne porabi branj baze
  previews.push(c.now);
  const a=await getDoc('articles/'+m[1]);
  if(!a||a.previewKey!==m[2]||a.status==='trash'||a.status==='version')return null;
  const p=articlePage(c,{...a,publishedAt:a.publishedAt||new Date(c.now).toISOString()},'<div class="obvestilo"><div class="wrap">Predogled neobjavljenega članka. Povezave ne deli javno.</div></div>');
  return {...p,meta:{...p.meta,index:false},cc:'private, no-store'};
}

/** Članek pred objavo za naročnike novičnika: /clanek/…?prej=ID.podpis (povezavo pošlje samodejno obvestilo). */
async function sooner(c,d,key){
  const m=/^([\w-]{1,120})\.([0-9a-f]{40})$/.exec(key),item=m&&d.items.find(a=>a.id===m[1]&&a.kind!=='page');
  if(!item||!configured())return null;
  if(R.isLive(item,c.now))return {...moved(R.articleUrl(item)),status:302};
  if(!await isEarly(m[1],m[2]))return null;
  const a=await full(item);
  if(!a||!/^(scheduled|published)$/.test(a.status))return null;
  const p=articlePage(c,{...a,comments:false},`<div class="obvestilo"><div class="wrap">Naročniki ta članek berete prvi. Za vse bo objavljen ${esc(R.fmtDateTime(a.publishedAt))}.</div></div>`);
  return {...p,meta:{...p.meta,index:false},cc:'private, no-store'};
}

/* ------- seznami ------- */
function listing(c,{list,path,title,docTitle=title,desc,n,kick,min=1,ld,head}){
  const pages=Math.max(1,Math.ceil(list.length/PER));
  if(!n||n>pages)return null;
  const part=list.slice((n-1)*PER,n*PER);
  const main=(head||R.pageHead(title,desc))+(n>1?`<p class="stran-st">Stran ${n} od ${pages} · <a href="${esc(withPage(path,n-1))}">Novejši članki</a></p>`:'')+
    `<section id="list" aria-label="Članki">${part.length?R.wall(part,c,{h:'h2'}):R.empty(kick||'Tu še ni člankov.')}</section>${n<pages?R.moreLink(withPage(path,n+1)):''}`;
  // prazni seznami in seznami samih skritih člankov ne sodijo v iskalnike
  const open=a=>!a.test,index=list.filter(open).length>=min,url=ORIGIN+withPage(path,n);
  const data=ld||{'@type':'CollectionPage',name:title,description:desc,mainEntity:{'@type':'ItemList',itemListElement:part.filter(open).map((a,i)=>({'@type':'ListItem',position:(n-1)*PER+i+1,url:ORIGIN+R.articleUrl(a),name:a.title}))}};
  return {here:path,main,meta:{title:`${docTitle}${n>1?', stran '+n:''} | Digitalnik`,desc,path:withPage(path,n),index,ld:[{...LD,...data,url,inLanguage:'sl-SI',isPartOf:WEBSITE},crumbs([[title,path]])]}};
}
function category(c,slug,n){
  const cat=c.cats.find(x=>x.slug===slug);
  if(!cat){
    const to=(c.site.redirects||{})[slug];
    return to===undefined?null:moved(to&&c.cats.some(x=>x.slug===to)?R.catUrl(to):'/arhiv');
  }
  const path=R.catUrl(slug),desc=cat.desc||`Najnovejši članki v rubriki ${cat.name} na Digitalniku, slovenskem tehnološkem mediju.`;
  return listing(c,{list:c.list.filter(a=>a.category===slug),path,title:cat.name,docTitle:cat.name+': novice in članki',desc,n,head:R.pageHead(cat.name,cat.desc),kick:`V rubriki ${cat.name} še ni člankov.`});
}
function tag(c,slug,n){
  const list=c.list.filter(a=>(a.tags||[]).some(t=>R.slugify(t)===slug));
  if(!list.length)return null;
  const name=list[0].tags.find(t=>R.slugify(t)===slug),title=name.charAt(0).toUpperCase()+name.slice(1);
  return listing(c,{list,path:R.tagUrl(name),title,desc:`Vsi članki z oznako »${name}« na Digitalniku.`,n,min:TAG_MIN,head:R.pageHead(title,R.sklon(list.length,'članek','članka','članki','člankov')+' s to oznako.')});
}
function author(c,slug,n){
  const list=c.list.filter(a=>R.slugify(a.author||'Uredništvo')===slug),who=(c.site.authors||{})[slug];
  if(!list.length&&!who)return null;
  const name=(who&&who.name)||list[0].author||'Uredništvo',bio=(who&&who.bio)||'';
  return listing(c,{list,path:'/avtor/'+slug,title:name,desc:R.clip(bio||`Vsi članki na Digitalniku, avtor: ${name}.`,160),n,head:R.authorHead(name,who||{},list.length),
    ld:/^uredništvo/i.test(name)?undefined:{'@type':'ProfilePage',mainEntity:{...person(c,name),worksFor:PUBLISHER}}});
}
function archive(c,n){
  const pages=Math.max(1,Math.ceil(c.list.length/PER_ARCHIVE));
  if(!n||n>pages)return null;
  const part=c.list.slice((n-1)*PER_ARCHIVE,n*PER_ARCHIVE);
  return {here:'/arhiv',main:R.pageHead('Vsi članki','Vse, kar smo objavili, od najnovejšega do najstarejšega.')+
    (n>1?`<p class="stran-st">Stran ${n} od ${pages} · <a href="${withPage('/arhiv',n-1)}">Novejši članki</a></p>`:'')+
    `<section id="list" aria-label="Članki">${part.length?R.archive(part,c):R.empty('Tu še ni člankov.')}</section>${n<pages?R.moreLink(withPage('/arhiv',n+1)):''}`,
    meta:{title:`Vsi članki${n>1?', stran '+n:''} | Digitalnik`,desc:'Arhiv vseh člankov na Digitalniku, slovenskem tehnološkem mediju.',path:withPage('/arhiv',n)}};
}
function search(c,term){
  const hits=term?R.search(c.list,term,c.cats):[];
  return {here:'/iskanje',main:`<header class="page-head"><h1 class="h-display">Iskanje</h1><form class="search-box" id="sForm" action="/iskanje" role="search"><label class="sr" for="q">Išči članke</label><input class="in" id="q" name="q" type="search" value="${esc(term)}" placeholder="Naslov, tema ali oznaka" autocomplete="off" enterkeyhint="search" maxlength="100"><button class="btn solid" type="submit">Išči</button></form></header>
<section id="results" aria-live="polite">${R.results(hits,term,c)}</section>`,
    meta:{title:(term?term+' · ':'')+'Iskanje | Digitalnik',desc:'Išči med vsemi članki na Digitalniku.',path:'/iskanje',index:false}};
}
async function staticPage(c,slug){
  const item=c.pages.find(p=>p.slug===slug);
  if(!item){const old=[...c.pages,...c.list].find(p=>(p.oldSlugs||[]).includes(slug)||p.id===slug||p.slug===slug);return old?moved(R.articleUrl(old)):null}
  const a=await full(item);
  if(!a||!R.isLive(a,c.now))return null;
  const raw=cleanHTML(a.body),url=R.articleUrl(a),type={'o-nas':'AboutPage',kontakt:'ContactPage'}[a.slug]||'WebPage';
  return {here:url,main:`<article class="stalna">${R.pageHead(a.title,a.dek)}${R.articleCover(a)}<div class="art-col"><div class="art-body"><div class="prose">${cleanHTML(raw,{show:true})}</div></div></div></article>`,
    meta:{title:(a.seoTitle||a.title)+' | Digitalnik',desc:R.clip(a.dek||R.plain(raw),160)||a.title,path:url,image:R.hasCover(a)?ogImage(a.cover.url):'',index:!a.test,
      ld:[{...LD,'@type':type,name:a.title,url:ORIGIN+url,inLanguage:'sl-SI',isPartOf:WEBSITE,primaryImageOfPage:R.hasCover(a)?undefined:SQUARE,...(type==='WebPage'?{publisher:PUBLISHER}:{mainEntity:PUBLISHER})},crumbs([[a.title,url]])]},cc:cache(60,600)};
}
function home(c){
  const soc=R.socialLinks(c.site).map(l=>l[0]),h=R.home({items:c.list,home:c.home,top:c.top},c);
  const desc='Digitalnik je slovenski tehnološki medij: novice in mnenja o umetni inteligenci, telefonih, igrah in internetu. Tehnologija, ki jo razumeš.';
  return {here:'/',top:h.breaking,main:`<div id="hero">${h.hero}</div>\n${h.rest}${c.site.questions!==false?R.askStrip():''}${R.newsletter(open(c.site))}`,
    meta:{title:'Digitalnik | Tehnologija, ki jo razumeš.',desc,path:'/',ld:[
      {...LD,...WEBSITE,alternateName:'Digitalnik.top',inLanguage:'sl-SI',publisher:{'@id':ORIGIN+'/#org'},potentialAction:{'@type':'SearchAction',target:{'@type':'EntryPoint',urlTemplate:ORIGIN+'/iskanje?q={search_term_string}'},'query-input':'required name=search_term_string'}},
      {...LD,'@type':'WebPage','@id':ORIGIN+'/#stran',url:ORIGIN+'/',name:'Digitalnik',description:desc,inLanguage:'sl-SI',isPartOf:{'@id':WEBSITE['@id']},about:{'@id':PUBLISHER['@id']},primaryImageOfPage:SQUARE},
      {...LD,...PUBLISHER,description:'Slovenski tehnološki medij: AI, telefoni, igre in internet. Tehnologija, ki jo razumeš.',sameAs:soc.length?soc:undefined,
        email:(c.site.publisher||{}).email||SITE.email,knowsLanguage:'sl',areaServed:{'@type':'Country',name:'Slovenija'}}
    ]}};
}
/* ------- slovarček, vprašanja bralcev in shranjeni članki ------- */
function glossary(c){
  const l=c.terms,desc='Tehnološki izrazi, razloženi preprosto in na kratko.',url=ORIGIN+'/slovarcek';
  return {here:'/slovarcek',main:R.pageHead('Slovarček',desc)+(l.length?glossaryList(l):R.empty('Slovarček se še polni.')),
    meta:{title:'Slovarček tehnoloških izrazov | Digitalnik',desc,path:'/slovarcek',index:l.length>=TERMS_MIN,
      ld:[{...LD,'@type':'DefinedTermSet',name:'Slovarček Digitalnika',url,inLanguage:'sl-SI',hasDefinedTerm:l.map(e=>({'@type':'DefinedTerm',name:e.t,description:e.x,url:url+'#'+e.id,alternateName:e.o.length?e.o:undefined}))},crumbs([['Slovarček','/slovarcek']])]}};
}
function asking(c,state){
  const on=c.site.questions!==false,desc='Pošlji vprašanje o tehnologiji. Iz najboljših naredimo članke.',said=askText(state),tagged=R.slugify(R.ASK_TAG);
  const l=c.list.filter(a=>(a.tags||[]).some(t=>R.slugify(t)===tagged)).slice(0,PER);
  return {here:'/vprasaj',main:R.pageHead('Vprašaj Digitalnik',on?desc:'Vprašanj trenutno ne sprejemamo.')+(said?`<p class="vpr-odgovor" role="status"><b>${esc(said[0])}.</b> ${esc(said[1])}</p>`:'')+(on?R.askForm():'')+
      (l.length?`<section class="sklop"><h2 class="sklop-h">Že odgovorjeno</h2>${R.wall(l,c)}</section>`:''),
    meta:{title:'Vprašaj Digitalnik',desc,path:'/vprasaj',index:on&&!said,ld:[{...LD,'@type':'WebPage',name:'Vprašaj Digitalnik',description:desc,url:ORIGIN+'/vprasaj',inLanguage:'sl-SI',isPartOf:WEBSITE},crumbs([['Vprašaj Digitalnik','/vprasaj']])]}};
}
/** Seznam je v brskalniku ali v računu bralca, zato ga izriše saved.js. */
const savedPage=()=>({here:'/shranjeno',main:R.pageHead('Shranjeni članki')+'<div id="shranjeno"><noscript><p class="empty">Za seznam shranjenih člankov v brskalniku vklopi JavaScript.</p></noscript></div>',
  meta:{title:'Shranjeni članki | Digitalnik',desc:'Članki, ki si jih shraniš za pozneje.',path:'/shranjeno',index:false}});
const TEXTS={clanek:['Članka ni','Tega članka ni več ali povezava ni pravilna.'],kategorija:['Rubrike ni','Te rubrike ne poznamo.']};
function missing(c,t){
  const [title,text]=TEXTS[t]||['Strani ni','Te strani ni več ali povezava ni pravilna.'];
  return {status:404,main:R.notFound(title,text,c.list.slice(0,5)),meta:{title:title+' | Digitalnik',desc:text,index:false}};
}

/* ------- podatki za skripte v brskalniku ------- */
const comments=new Map();
/** Javni komentarji pod člankom. Prijavljenih trikrat ali več do pregleda ne pokažemo. */
async function commentList(id,fresh){
  if(!/^[\w-]{1,120}$/.test(id))return null;
  const c=comments.get(id);
  if(c&&Date.now()-c.t<(fresh?1500:15000))return c.l;
  const l=(await query(q('comments',[['articleId','==',id],['status','==','visible']],{order:'createdAt',limit:500}),{pub:!configured()})).filter(x=>!(x.reports>=3))
    .map(x=>({id:x.id,name:x.authorName||'Bralec',photo:R.photoUrl(x.photoURL),text:x.text||'',at:R.iso(x.createdAt),...(x.staff?{staff:true}:{}),...(x.parentId?{parent:x.parentId}:{})}));
  comments.delete(id);comments.set(id,{t:Date.now(),l});
  if(comments.size>200)comments.delete(comments.keys().next().value);
  return l;
}
function data(c,t,p){
  if(t==='lupina')return {...shellData(c,c.pages),latest:c.list.slice(0,5).map(a=>({url:R.articleUrl(a),title:a.title}))};
  if(t==='izbrani'){ // članki s seznama shranjenih
    const ids=new Set((p.get('ids')||'').split(',').slice(0,100));
    return {items:c.list.filter(a=>ids.has(a.id))};
  }
  const term=(p.get('q')||'').slice(0,100),hits=R.search(c.list,term,c.cats);
  if(t==='seznam'){const l=term?hits:c.list;return {total:l.length,items:l.slice(0,Math.min(300,+p.get('n')||30))}} // izbira članka v nadzorni plošči
  return {total:hits.length,hits:hits.slice(0,6).map(a=>({url:R.articleUrl(a),title:a.title,cat:(c.cats.find(x=>x.slug===a.category)||{}).name||'Novice',at:R.iso(a.publishedAt)}))};
}

export default async function handler(req,res){
  if(req.method!=='GET'&&req.method!=='HEAD')return json(res,405,{error:'method'});
  const p=new URL(req.url,'http://x').searchParams,t=p.get('t')||'domov',slug=(p.get('slug')||'').slice(0,200);
  try{
    if(t==='komentarji'){
      const l=await commentList(slug,p.has('sveze'));
      return l?json(res,200,l,p.has('sveze')?'no-store':cache(15,60)):json(res,400,{error:'id'});
    }
    const d=await load();later(tick(d));
    const now=Date.now(),live=d.items.filter(a=>R.isLive(a,now));
    const c={now,cats:d.cats,site:d.site,home:d.home,top:d.top,terms:d.terms||[],list:live.filter(a=>a.kind!=='page'),pages:live.filter(a=>a.kind==='page').sort((a,b)=>(a.order||99)-(b.order||99)||a.title.localeCompare(b.title,'sl'))};
    // za zunanji nadzor delovanja (glej README): 200, če baza dela, sicer 503
    if(t==='stanje')return json(res,d.ok?200:503,{ok:d.ok,racun:d.own,zapis:d.own&&WRITES,clanki:c.list.length,ciscenje:!!purger(),okolje:process.env.VERCEL_ENV||null,node:process.version});
    const life=cache(d.ok?60:15,300);
    if(/^(lupina|isci|seznam|izbrani)$/.test(t))return json(res,200,data(c,t,p),life);
    if(feeds[t])return send(res,200,t==='llms'?'text/plain':t==='rss'||t==='podcast'?'application/rss+xml':'application/xml',feeds[t](c,c.list.filter(a=>!a.test),c.pages.filter(a=>!a.test),now),cache(300,3600));
    const n=pageNo(p);
    const r=(p.has('prej')?await sooner(c,d,p.get('prej')||''):p.has('predogled')?await preview(c,p.get('predogled')||''):t==='domov'?home(c):t==='clanek'?await article(c,slug):t==='kategorija'?category(c,slug,n):t==='oznaka'?tag(c,slug,n):
      t==='avtor'?author(c,slug,n):t==='arhiv'?archive(c,n):t==='iskanje'?search(c,(p.get('q')||'').trim().slice(0,100)):t==='stran'?await staticPage(c,slug):t==='slovarcek'?glossary(c):t==='vprasaj'?asking(c,p.get('stanje')||''):t==='shranjeno'?savedPage():null)||missing(c,t);
    if(r.to){res.setHeader('location',r.to);return send(res,r.status,'text/plain','',life)}
    send(res,r.status||200,'text/html',page({meta:r.meta,main:r.main,here:r.here,top:r.top,now,shell:shellData(c,c.pages)}),r.cc&&d.ok?r.cc:life);
  }catch(e){
    console.error(t+':',e);
    res.setHeader('retry-after','30');
    if(/^(lupina|isci|seznam|izbrani|komentarji|stanje)$/.test(t))return json(res,503,{error:'server'});
    send(res,503,'text/html',broken(),'no-store');
  }
}
