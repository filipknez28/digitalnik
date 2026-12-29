// XML: sitemap.xml, sitemap-news.xml (Google News), rss.xml in podcast.xml; llms.txt za pomočnike z umetno inteligenco
import {ORIGIN,esc as escHtml,articleUrl,catUrl,tagUrl,authorUrl,slugify,iso,toDate,isAd,plain} from '../js/render.mjs';
import {ogImage,SQUARE,TAG_MIN,TERMS_MIN} from './_html.mjs';
import {SITE} from '../js/site.js';

const XML='<?xml version="1.0" encoding="UTF-8"?>\n';
const ABOUT='Slovenski tehnološki medij: AI, telefoni, igre in internet. Tehnologija, ki jo razumeš.';
/** XML ne pozna krmilnih znakov, ki pridejo z lepljenjem iz Worda ali PDF-ja; en sam bi pokvaril celo datoteko. */
const esc=s=>escHtml(s).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,'');
const abs=u=>new URL(u,ORIGIN).href;
const rfc=ts=>{const d=toDate(ts);return d?d.toUTCString():''};
const time=ts=>{const d=toDate(ts);return d?d.getTime():0};
const changed=a=>time(a.revisedAt)>time(a.publishedAt)?a.revisedAt:a.publishedAt;
const nameOf=(d,slug)=>{const c=d.cats.find(c=>c.slug===slug);return c?c.name:''};

export function sitemap(d,list,pages){
  const url=(path,mod,img)=>`<url><loc>${esc(ORIGIN+path)}</loc>${mod?`<lastmod>${iso(mod)}</lastmod>`:''}${img?`<image:image><image:loc>${esc(abs(img))}</image:loc></image:image>`:''}</url>`;
  const last=list[0]&&list[0].publishedAt;
  const out=[url('/',last,SQUARE.url),url('/arhiv',last)];
  d.cats.forEach(c=>{const n=list.find(a=>a.category===c.slug);if(n)out.push(url(catUrl(c.slug),n.publishedAt))});
  const groups=(keys,path,min)=>{ // seznam je urejen po datumu, zato je prvi članek najnovejši
    const m=new Map();
    list.forEach(a=>new Set(keys(a).map(path)).forEach(u=>{const g=m.get(u);if(g)g.n++;else m.set(u,{n:1,at:a.publishedAt})}));
    m.forEach((g,u)=>{if(g.n>=min)out.push(url(u,g.at))});
  };
  groups(a=>[a.author||'Uredništvo'],authorUrl,1);
  groups(a=>(a.tags||[]).filter(t=>slugify(t)),tagUrl,TAG_MIN);
  pages.forEach(p=>out.push(url(articleUrl(p),changed(p))));
  list.forEach(a=>out.push(url(articleUrl(a),changed(a),a.cover&&a.cover.url)));
  if(d.site.questions!==false)out.push(url('/vprasaj'));
  if((d.terms||[]).length>=TERMS_MIN)out.push(url('/slovarcek'));
  ['/pogoji','/zasebnost','/piskotki'].forEach(p=>out.push(url(p)));
  return `${XML}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${out.join('\n')}\n</urlset>\n`;
}
/** Google News: samo članki zadnjih dveh dni, brez oglasnih vsebin. */
export function news(d,list,_,now){
  const l=list.filter(a=>!isAd(a)&&now-time(a.publishedAt)<1728e5).slice(0,1000);
  return `${XML}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${l.map(a=>
    `<url><loc>${esc(ORIGIN+articleUrl(a))}</loc><news:news><news:publication><news:name>Digitalnik</news:name><news:language>sl</news:language></news:publication><news:publication_date>${iso(a.publishedAt)}</news:publication_date><news:title>${esc(a.title)}</news:title></news:news></url>`).join('\n')}\n</urlset>\n`;
}
export function rss(d,list){
  const l=list.slice(0,30);
  return `${XML}<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
<channel>
<title>Digitalnik</title>
<link>${ORIGIN}/</link>
<description>${ABOUT}</description>
<language>sl</language>
<atom:link href="${ORIGIN}/rss.xml" rel="self" type="application/rss+xml"/>
<image><url>${ORIGIN}/icon-512.png</url><title>Digitalnik</title><link>${ORIGIN}/</link></image>
${l[0]?`<lastBuildDate>${rfc(changed(l[0]))}</lastBuildDate>\n`:''}${l.map(a=>{
  const u=esc(ORIGIN+articleUrl(a)),cat=nameOf(d,a.category);
  return `<item><title>${esc(a.title)}</title><link>${u}</link><guid isPermaLink="false">${esc(a.id)}</guid><pubDate>${rfc(a.publishedAt)}</pubDate><dc:creator>${esc(a.author||'Uredništvo')}</dc:creator>${cat?`<category>${esc(cat)}</category>`:''}<description>${esc(a.dek)}</description>${a.cover?`<media:content url="${esc(ogImage(a.cover.url))}" medium="image"/>`:''}</item>`;
}).join('\n')}
</channel>
</rss>
`;
}
/** Podcast za Spotify, Apple Podcasts …: članki z zvočnim posnetkom. */
export function podcast(d,list){
  const l=list.filter(a=>a.audio).slice(0,300),mail=esc((d.site.publisher||{}).email||SITE.email),who=esc((d.site.publisher||{}).name||SITE.izdajatelj);
  const img=`${ORIGIN}/podcast.png`;
  const type=u=>({mp3:'audio/mpeg',m4a:'audio/mp4',mp4:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',wav:'audio/wav'})[(/\.(\w+)(?:\?|$)/.exec(u)||[])[1]]||'audio/mpeg';
  return `${XML}<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
<channel>
<title>Digitalnik</title>
<link>${ORIGIN}/</link>
<description>${ABOUT}</description>
<language>sl</language>
<atom:link href="${ORIGIN}/podcast.xml" rel="self" type="application/rss+xml"/>
<image><url>${img}</url><title>Digitalnik</title><link>${ORIGIN}/</link></image>
<itunes:image href="${img}"/>
<itunes:author>Digitalnik</itunes:author>
<itunes:owner><itunes:name>${who}</itunes:name><itunes:email>${mail}</itunes:email></itunes:owner>
<itunes:category text="Technology"/>
<itunes:explicit>false</itunes:explicit>
<itunes:type>episodic</itunes:type>
${l.map(a=>`<item><title>${esc(a.title)}</title><link>${esc(ORIGIN+articleUrl(a))}</link><guid isPermaLink="false">${esc(a.id)}</guid><pubDate>${rfc(a.publishedAt)}</pubDate><description>${esc(a.dek||plain(a.title))}</description><enclosure url="${esc(a.audio.url)}" length="${+a.audio.bytes||0}" type="${type(a.audio.url)}"/>${a.audio.sec?`<itunes:duration>${Math.round(a.audio.sec)}</itunes:duration>`:''}<itunes:explicit>false</itunes:explicit></item>`).join('\n')}
</channel>
</rss>
`;
}
/** llms.txt: kratek pregled strani v Markdownu. Google ga ne uporablja, drugi pomočniki ga lahko. */
export function llms(d,list,pages){
  const line=s=>String(s||'').replace(/\s+/g,' ').replace(/[[\]]/g,'').trim();
  const li=(t,path,desc)=>`- [${line(t)}](${ORIGIN+path})${desc?': '+line(desc):''}`;
  const part=(title,l)=>l.length?`\n## ${title}\n\n${l.join('\n')}\n`:'';
  const mail=(d.site.publisher||{}).email||SITE.email;
  return `# Digitalnik\n\n> ${ABOUT}\n\nVsebina je v slovenščini in brez plačila. Pri povzemanju navedi Digitalnik in povezavo do članka. Stik: ${mail}\n`+
    part('Rubrike',d.cats.filter(c=>list.some(a=>a.category===c.slug)).map(c=>li(c.name,catUrl(c.slug),c.desc)))+
    part('Najnovejši članki',list.filter(a=>!isAd(a)).slice(0,50).map(a=>li(a.title,articleUrl(a),`${a.dek?line(a.dek)+' ':''}(${iso(a.publishedAt).slice(0,10)})`)))+
    part('O strani',[...pages.map(p=>li(p.title,articleUrl(p),p.dek)),li('Pogoji uporabe','/pogoji'),li('Politika zasebnosti','/zasebnost')])+
    part('Viri',[li('Vsi članki','/arhiv'),...((d.terms||[]).length>=TERMS_MIN?[li('Slovarček','/slovarcek','preproste razlage tehnoloških izrazov')]:[]),li('RSS','/rss.xml'),li('Sitemap','/sitemap.xml')]);
}
