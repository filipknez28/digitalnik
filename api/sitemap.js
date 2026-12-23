// /sitemap.xml: naslovnica, rubrike, pravne strani in vsi objavljeni članki (iz Firestore).
const L=require('./_lib.js');
const x=s=>L.esc(s);

module.exports=async(req,res)=>{
  const urls=[{loc:L.ORIGIN+'/',freq:'hourly',prio:'1.0'}];
  try{
    const [cats,arts]=await Promise.all([
      L.categories().catch(()=>[]),
      L.published(5000,['slug','publishedAt','updatedAt','test']).then(l=>l.filter(a=>!a.test))
    ]);
    if(arts[0])urls[0].lastmod=arts[0].publishedAt;
    cats.forEach(c=>urls.push({loc:L.ORIGIN+'/kategorija/'+encodeURIComponent(c.slug),freq:'daily',prio:'0.7'}));
    arts.forEach(a=>urls.push({loc:L.ORIGIN+L.articlePath(a),lastmod:a.updatedAt||a.publishedAt,prio:'0.8'}));
  }catch(e){console.error('sitemap:',e)}
  ['/pogoji','/zasebnost','/piskotki'].forEach(p=>urls.push({loc:L.ORIGIN+p,freq:'yearly',prio:'0.2'}));
  const body='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(u=>`<url><loc>${x(u.loc)}</loc>${u.lastmod?`<lastmod>${x(u.lastmod)}</lastmod>`:''}${u.freq?`<changefreq>${u.freq}</changefreq>`:''}${u.prio?`<priority>${u.prio}</priority>`:''}</url>`).join('\n')+
    '\n</urlset>\n';
  res.statusCode=200;
  res.setHeader('content-type','application/xml; charset=utf-8');
  res.setHeader('cache-control','public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
  res.end(body);
};
