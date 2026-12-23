// /rss.xml: zadnjih 30 objavljenih člankov (bralniki novic, agregatorji).
const L=require('./_lib.js');
const x=s=>L.esc(s);

module.exports=async(req,res)=>{
  let items=[];
  try{items=(await L.published(40)).filter(a=>!a.test).slice(0,30)}catch(e){console.error('rss:',e)}
  const date=s=>s?new Date(s).toUTCString():'';
  const body=`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Digitalnik</title>
<link>${L.ORIGIN}/</link>
<description>Slovenski tehnološki medij: AI, telefoni, igre in internet. Tehnologija, ki jo razumeš.</description>
<language>sl</language>
<atom:link href="${L.ORIGIN}/rss.xml" rel="self" type="application/rss+xml"/>
${items[0]?`<lastBuildDate>${date(items[0].publishedAt)}</lastBuildDate>\n`:''}${items.map(a=>{
  const url=L.ORIGIN+L.articlePath(a);
  const desc=L.clip(a.dek||L.plain(a.body),300);
  const img=a.cover&&a.cover.url?`<enclosure url="${x(L.ogImage(a.cover.url))}" type="image/jpeg" length="0"/>`:'';
  return `<item><title>${x(a.title||'')}</title><link>${x(url)}</link><guid isPermaLink="true">${x(url)}</guid>${a.publishedAt?`<pubDate>${date(a.publishedAt)}</pubDate>`:''}${a.category?`<category>${x(a.category)}</category>`:''}<description>${x(desc)}</description>${img}</item>`;
}).join('\n')}
</channel>
</rss>
`;
  res.statusCode=200;
  res.setHeader('content-type','application/rss+xml; charset=utf-8');
  res.setHeader('cache-control','public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
  res.end(body);
};
