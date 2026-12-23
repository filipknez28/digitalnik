// Skupno za strežniške funkcije (Vercel): branje iz Firestore prek REST in meta oznake za iskalnike.
// Datoteke z začetnim »_« Vercel ne objavi kot končne točke.
const fs=require('fs'),path=require('path');

const ORIGIN='https://www.digitalnik.top';
const PROJECT='digitalnik-slovenia';
const KEY='AIzaSyD86GZCX1rihwubVVrDCBXJyWyxezsJpkw'; // javni spletni ključ (isti kot v js/firebase.js)
const DOCS=`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const OG_DEFAULT=ORIGIN+'/og.png?v=2';

function val(v){
  if(!v)return null;
  if('stringValue' in v)return v.stringValue;
  if('timestampValue' in v)return v.timestampValue;
  if('integerValue' in v)return Number(v.integerValue);
  if('doubleValue' in v)return v.doubleValue;
  if('booleanValue' in v)return v.booleanValue;
  if('nullValue' in v)return null;
  if('arrayValue' in v)return (v.arrayValue.values||[]).map(val);
  if('mapValue' in v)return fields(v.mapValue.fields||{});
  return null;
}
function fields(f){const o={};for(const k in f)o[k]=val(f[k]);return o}
function fromDoc(d){return {...fields(d.fields||{}),id:d.name.split('/').pop()}}

async function withTimeout(p,ms=4000){
  const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
  try{return await p(c.signal)}finally{clearTimeout(t)}
}
/** Poizvedba (structuredQuery) nad zbirko; vrne seznam dokumentov. */
async function query(sq){
  const r=await withTimeout(signal=>fetch(`${DOCS}:runQuery?key=${KEY}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({structuredQuery:sq}),signal}));
  if(!r.ok)throw new Error('firestore '+r.status);
  return (await r.json()).filter(x=>x.document).map(x=>fromDoc(x.document));
}
async function getDoc(pathName){
  const r=await withTimeout(signal=>fetch(`${DOCS}/${pathName}?key=${KEY}`,{signal}));
  if(r.status===404||r.status===403)return null;
  if(!r.ok)throw new Error('firestore '+r.status);
  return fromDoc(await r.json());
}
const eq=(f,v)=>({fieldFilter:{field:{fieldPath:f},op:'EQUAL',value:{stringValue:v}}});
const and=(...filters)=>({compositeFilter:{op:'AND',filters}});

/** Objavljeni članki, najnovejši najprej. */
function published(limit,select){
  const sq={from:[{collectionId:'articles'}],where:eq('status','published'),orderBy:[{field:{fieldPath:'publishedAt'},direction:'DESCENDING'}],limit};
  if(select)sq.select={fields:select.map(f=>({fieldPath:f}))};
  return query(sq);
}
async function articleBySlug(slug){
  const a=(await query({from:[{collectionId:'articles'}],where:and(eq('slug',slug),eq('status','published')),limit:1}))[0];
  if(a)return a;
  const d=await getDoc('articles/'+encodeURIComponent(slug)).catch(()=>null); // stare povezave z ID-jem
  return d&&d.status==='published'?d:null;
}
async function categories(){
  return query({from:[{collectionId:'categories'}],orderBy:[{field:{fieldPath:'order'},direction:'ASCENDING'}]})
    .then(l=>l.map(c=>({slug:c.slug||c.id,name:c.name||c.id})));
}

const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const plain=html=>String(html||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ').trim();
const clip=(s,n)=>s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+' …':s;
/** Cloudinary: obreži sliko na 1200×630 za predoglede na omrežjih. */
function ogImage(url){
  if(!url)return OG_DEFAULT;
  return /res\.cloudinary\.com\/.+\/upload\//.test(url)?url.replace('/upload/','/upload/c_fill,g_auto,w_1200,h_630,f_jpg,q_auto/'):url;
}
const articlePath=a=>'/clanek/'+encodeURIComponent(a.slug||a.id);

/** Blok meta oznak; isti format kot v statičnih HTML datotekah (med <!--seo--> in <!--/seo-->). */
function seoBlock({title,desc,url,image,type='website',robots='index,follow,max-image-preview:large',extra=''}){
  const img=image||OG_DEFAULT;
  return `<!--seo-->
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${url?`<link rel="canonical" href="${esc(url)}">\n`:''}<meta name="robots" content="${robots}">
<meta property="og:site_name" content="Digitalnik">
<meta property="og:locale" content="sl_SI">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title.replace(/ \| Digitalnik$/,''))}">
<meta property="og:description" content="${esc(desc)}">
${url?`<meta property="og:url" content="${esc(url)}">\n`:''}<meta property="og:image" content="${esc(img)}">
${img===OG_DEFAULT?'<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n':''}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title.replace(/ \| Digitalnik$/,''))}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
${extra}<!--/seo-->`;
}
const ldJson=o=>`<script type="application/ld+json">${JSON.stringify(o).replace(/</g,'\\u003c')}</script>\n`;

let tplCache={};
function template(name){
  if(tplCache[name])return tplCache[name];
  for(const p of [path.join(process.cwd(),name),path.join(__dirname,'..',name)]){
    try{return tplCache[name]=fs.readFileSync(p,'utf8')}catch(e){}
  }
  throw new Error('ni predloge '+name);
}
const replaceSeo=(html,block)=>html.replace(/<!--seo-->[\s\S]*?<!--\/seo-->/,()=>block);

module.exports={ORIGIN,OG_DEFAULT,published,articleBySlug,categories,getDoc,esc,plain,clip,ogImage,articlePath,seoBlock,ldJson,template,replaceSeo};
