// Skupni prikaz: čiste funkcije, ki iz podatkov naredijo HTML. Brez DOM in brez uvozov, zato jih uporabljata
// strežnik (api/page.mjs) in brskalnik (rezervni prikaz, predogled v urejevalniku). Novica je povsod enaka.
// ctx = {cats:[{slug,name}], now:ms}

export const ORIGIN='https://www.digitalnik.top';
const TZ='Europe/Ljubljana';

/* ------- besedilo, datumi, naslovi povezav ------- */
const ENT={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
export const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>ENT[c]);
export const plain=html=>String(html||'').replace(/<\/(p|h\d|li|td|th|figcaption|blockquote)>|<br>/gi,' ').replace(/<[^>]*>/g,'')
  .replace(/&nbsp;|\u00a0/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
export const clip=(s,n)=>s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+' …':s;
/** Čas branja (približno 200 besed na minuto). */
export const readMin=text=>Math.max(1,Math.round(((text||'').match(/\S+/g)||[]).length/200));
export function slugify(t){
  return String(t||'').toLowerCase().replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'');
}
/** Besedilo za iskanje: male črke brez strešic. */
export const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
/** Slovenska množina: sklon(3,'zadetek','zadetka','zadetki','zadetkov') → »3 zadetki«. */
export function sklon(n,ena,dva,tri,pet){const m=n%100;return n+' '+(m===1?ena:m===2?dva:m===3||m===4?tri:pet)}

export function toDate(ts){
  if(!ts)return null;
  if(ts.toDate)return ts.toDate();
  const d=ts instanceof Date?ts:new Date(ts);return isNaN(d)?null:d;
}
export const iso=ts=>{const d=toDate(ts);return d?d.toISOString():''};
export function fmtDate(ts){
  const d=toDate(ts);
  return d?d.toLocaleDateString('sl-SI',{day:'numeric',month:'long',year:'numeric',timeZone:TZ}):'';
}
export function fmtDateTime(ts){
  const d=toDate(ts);
  return d?d.toLocaleString('sl-SI',{day:'numeric',month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:TZ}):'';
}
export function relTime(ts,now=Date.now()){
  const d=toDate(ts);if(!d)return'';
  const s=(now-d.getTime())/1000;
  if(s<-60)return fmtDateTime(d);
  if(s<60)return'pravkar';
  const m=Math.floor(s/60);if(m<60)return'pred '+m+' min';
  const h=Math.floor(m/60);if(h<24)return'pred '+h+' h';
  const n=Math.floor(h/24);
  return n<7?'pred '+n+(n===1?' dnevom':n===2?' dnevoma':' dnevi'):fmtDate(d);
}

export const articleUrl=a=>(a.kind==='page'?'/stran/':'/clanek/')+encodeURIComponent(a.slug||a.id);
export const catUrl=slug=>'/kategorija/'+encodeURIComponent(slug);
export const tagUrl=t=>'/oznaka/'+encodeURIComponent(slugify(t)||'x');
export const authorUrl=n=>'/avtor/'+encodeURIComponent(slugify(n)||'x');
const catOf=(ctx,slug)=>(slug&&ctx.cats||[]).find(c=>c.slug===slug)||null;
/** Članek je viden, ko je objavljen ali načrtovan in je njegov čas objave že mimo. */
export function isLive(a,now=Date.now()){const d=toDate(a.publishedAt);return !!d&&d.getTime()<=now&&(!a.status||a.status==='published'||a.status==='scheduled')}
export const LABELS=['Mnenje','Analiza','Intervju','Recenzija','Vodič','Oglasna vsebina'];
export const isAd=a=>a.label==='Oglasna vsebina';

/* ------- slike: okvir ima razmerje slike, zato ni kaj obrezati ------- */
export const isCld=url=>/^https:\/\/res\.cloudinary\.com\/.+\/upload\//.test(url||'');
/** Cloudinary: manjša datoteka za hitrejše nalaganje; c_limit majhnih slik ne napihuje. Ostale povezave pustimo. */
export const thumb=(url,w)=>isCld(url)?url.replace('/upload/','/upload/c_limit,f_auto,q_auto,w_'+w+'/'):url;
export function srcset(url,max){
  if(!isCld(url))return'';
  const w=[400,800,1200,1600,2000].filter(x=>!max||x<max);
  if(max&&max<=2000)w.push(max);
  return w.length>1?w.map(x=>esc(thumb(url,x))+' '+x+'w').join(', '):'';
}
export const hasCover=a=>!!(a.cover&&a.cover.url);
const ratio=(a,lo,hi)=>{const c=a.cover;return Math.min(hi,Math.max(lo,c.w>0&&c.h>0?c.w/c.h:1.5))};
const maxW=c=>c.w>0?Math.round(c.w<800?c.w*1.5:c.w*2)+'px':''; // drobnih slik ne napihujemo čez mero
function picture(a,{w=800,lo=.72,hi=3.4,eager=false,full=false,sizes='(max-width:700px) 100vw, 45vw'}={}){
  const c=a.cover,set=srcset(c.url,c.w);
  return `<span class="slika" style="--r:${ratio(a,lo,hi).toFixed(4)}"><img src="${esc(thumb(c.url,w))}"${set?` srcset="${set}" sizes="${sizes}"`:''} alt="${esc(c.alt||c.caption||'')}" decoding="async"${eager?' fetchpriority="high"':' loading="lazy"'}${c.w>0&&c.w<480?` style="max-width:${Math.round(c.w*1.5)}px"`:''}${c.w>0?'':' data-izmeri'}${full?` data-polna="${esc(c.url)}"`:''}></span>`;
}

/* ------- drobni gradniki ------- */
/** Naslov s piko iz logotipa. Naslovi z lastnim ločilom je ne dobijo; zadnja beseda in pika ostaneta skupaj. */
export function withDot(title,pika=true){
  const t=String(title||'').trim();
  return !pika||!t||/[?!…]$/.test(t)?esc(t):endDot(t.replace(/\.$/,''));
}
function endDot(t){
  const words=String(t||'').trim().split(' '),last=words.pop();
  return (words.length?esc(words.join(' '))+' ':'')+`<span class="drzi">${esc(last)}<i class="pika" aria-hidden="true"></i></span>`;
}
const link=(a,pika)=>`<a href="${esc(articleUrl(a))}">${withDot(a.title,pika)}</a>`;
function kicker(a,ctx){
  const c=catOf(ctx,a.category);
  return (c?`<a class="cat" href="${esc(catUrl(c.slug))}">${esc(c.name)}</a>`:'<a class="cat" href="/arhiv">Novice</a>')+
    (a.label?`<span class="vrsta-vsebine">${esc(a.label)}</span>`:'');
}
const when=(a,ctx)=>`<time class="when" datetime="${iso(a.publishedAt)}">${esc(relTime(a.publishedAt,ctx.now))}</time>`;
const dek=a=>a.dek?`<p class="povzetek">${esc(a.dek)}</p>`:'';
const sizeOf=t=>{const n=String(t||'').length;return n<=42?'kratek':n<=78?'srednji':'dolg'};

/* ------- plošča: ena novica ------- */
function plosca(a,ctx,h){
  const img=hasCover(a),r=img?ratio(a,.72,3.4):1.15;
  return {r,html:`<article class="plosca${img?'':' brez'}${r<1?' pokoncna':''}" style="--r:${r.toFixed(4)}">`+
    (img?`<a class="plosca-img" href="${esc(articleUrl(a))}" tabindex="-1" aria-hidden="true">${picture(a)}</a>`:'')+
    `<div class="plosca-txt"><${h} class="naslov">${link(a,!img)}</${h}>${dek(a)}<p class="podpis">${kicker(a,ctx)}${when(a,ctx)}</p></div></article>`};
}
/* ------- zid: širino stolpcev določajo slike -------
   Vsaka vrsta se napolni do ciljne vsote razmerij; plošče dobijo širino v razmerju svojih slik,
   zato so vse slike v vrsti enako visoke in nobena ni obrezana. */
export function pack(items,targets,max){
  const rows=[];let cur=[],sum=0;
  const goal=()=>targets[Math.min(rows.length,targets.length-1)];
  const push=()=>{rows.push({items:cur,sum,goal:goal()});cur=[];sum=0};
  items.forEach(it=>{
    if(cur.length&&(cur.length>=max||sum+it.r/2>goal()))push();
    cur.push(it);sum+=it.r;
  });
  if(cur.length){
    const prev=rows[rows.length-1];
    // ostanek raje pridružimo prejšnji vrsti, kot da visi sam
    if(prev&&sum<goal()*.55&&prev.items.length+cur.length<=max){prev.items.push(...cur);prev.sum+=sum}
    else push();
  }
  return rows;
}
/** Zid ima vpisani dve razporeditvi: za široko okno (l) in tablico (m). Pravo izbere CSS glede na širino zidu
    (.lom prelomi vrsto), zato se stran ne premakne in JS ni potreben. Na telefonu gredo plošče ena pod drugo. */
export function wall(list,ctx,{h='h3',targets=[2.7,3.7,3.1]}={}){
  if(!list.length)return'';
  const it=list.map(a=>({...plosca(a,ctx,h),cls:'',end:''}));
  for(const [k,f,max] of [['l',1,4],['m',.68,3]]){
    const rows=pack(it,targets.map(t=>t*f),max);
    rows.forEach((r,i)=>{
      // premalo slik za polno vrsto: slika gre ob besedilo, da ni ogromna
      if(r.items.length===1||r.sum<r.goal*.62)r.items.forEach(x=>{x.cls+=` ${k}${Math.min(r.items.length,3)}`});
      if(i<rows.length-1)r.items[r.items.length-1].end+=`<i class="lom ${k}"></i>`;
    });
  }
  return `<div class="zid"><div class="zid-in">${it.map(x=>x.html.replace('class="plosca','class="plosca'+x.cls)+x.end).join('')}</div></div>`;
}

/* ------- glavna novica ------- */
export function hero(a,ctx){
  const img=hasCover(a),r=img?ratio(a,.3,3.4):0,w=img?maxW(a.cover):'';
  return `<article class="glavna pas ${sizeOf(a.title)} ${!img?'brez':r<1.15?'ob-sliki':'nad-sliko'}"${img?` style="--r:${r.toFixed(4)}${w?';--w:'+w:''}"`:''}>`+
    `<h1 class="naslov">${link(a,true)}</h1><div class="glavna-txt">${dek(a)}<p class="podpis">${kicker(a,ctx)}${when(a,ctx)}</p></div>`+
    (img?`<a class="glavna-img" href="${esc(articleUrl(a))}" tabindex="-1" aria-hidden="true">${picture(a,{w:1600,lo:.3,hi:3.4,eager:true,sizes:'(max-width:760px) 100vw, 66vw'})}</a>`:'')+'</article>';
}
export function emptyHero(title,text){
  return `<article class="glavna pas brez kratek"><h1 class="naslov">${esc(title)}</h1><div class="glavna-txt"><p class="povzetek">${esc(text)}</p></div></article>`;
}

/* ------- kratke novice: naslovi v enem toku, ločeni s piko ------- */
export const flow=list=>`<ul class="tok">${list.map(a=>`<li><a href="${esc(a.url||articleUrl(a))}">${endDot(a.title)}</a></li>`).join(' ')}</ul>`;

/* ------- zadetek iskanja ------- */
export function hit(a,ctx){
  return `<article class="zadetek"><a class="zadetek-img" href="${esc(articleUrl(a))}" tabindex="-1" aria-hidden="true">${hasCover(a)?picture(a,{w:400,lo:.5,hi:3,sizes:'200px'}):''}</a>`+
    `<div><h2 class="naslov">${link(a,false)}</h2>${dek(a)}<p class="podpis">${kicker(a,ctx)}${when(a,ctx)}</p></div></article>`;
}

/* ------- naslovnica -------
   Vsak članek se na strani pojavi enkrat (izjema sta »Udarno« in izbor urednika). */
export function home({items,home:lay={},top:read=[]},ctx){
  const byId=new Map(items.map(a=>[a.id,a])),now=ctx.now||Date.now();
  const valid=until=>!until||toDate(until).getTime()>now;
  const pick=ids=>(ids||[]).map(i=>byId.get(i)).filter(Boolean);
  const used=new Set(),take=l=>{l.forEach(a=>used.add(a.id));return l},free=()=>items.filter(a=>!used.has(a.id));
  if(!items.length)return {breaking:'',hero:emptyHero('Kmalu prva novica','Digitalnik se pripravlja. Novice bodo tukaj, takoj ko jih urednik objavi.'),rest:''};

  const brk=valid(lay.breakingUntil)&&byId.get(lay.breaking);
  const first=valid(lay.heroUntil)&&byId.get(lay.hero)||items[0];take([first]);
  // zid: najprej urednikov izbor, nato najnovejše
  const feat=pick(lay.featured).filter(a=>!used.has(a.id));
  const queue=feat.concat(free().filter(a=>!feat.includes(a)));
  // kratke novice potrebujejo vsaj štiri naslove; manjši ostanek gre raje v zid, da nobena novica ne izgine
  const left=queue.length-6,top=take(queue.slice(0,left>0&&left<4?6+left:6));
  let rest=top.length?`<section class="sklop prvi" aria-label="Najnovejše">${wall(top,ctx,{h:'h2'})}</section>`:'';
  const more=take(free().slice(0,7));
  if(more.length)rest+=`<section class="sklop"><h2 class="sklop-h">Še na hitro</h2>${flow(more)}</section>`;
  const picks=pick(lay.picks).slice(0,3);
  if(picks.length)rest+=`<section class="izbor pas"><h2 class="sklop-h">Urednik priporoča</h2><div class="izbor-list">${picks.map(a=>`<article><h3 class="naslov"><a href="${esc(articleUrl(a))}">${esc(a.title)}</a></h3>${dek(a)}${when(a,ctx)}</article>`).join('')}</div></section>`;
  // najbolj brano (če je vklopljeno v nastavitvah in je ogledov dovolj)
  const most=pick(read).filter(a=>!isAd(a)&&!a.test).slice(0,5);
  if(most.length>2)rest+=`<section class="sklop"><h2 class="sklop-h">Najbolj brano</h2><ol class="brano">${most.map(a=>`<li><h3 class="naslov"><a href="${esc(articleUrl(a))}">${esc(a.title)}</a></h3>${when(a,ctx)}</li>`).join('')}</ol></section>`;
  // rubrike: kar še ni bilo na strani
  for(const c of ctx.cats||[]){
    const l=free().filter(a=>a.category===c.slug).slice(0,4);
    if(l.length<2)continue;
    take(l);
    rest+=`<section class="sklop"><h2 class="sklop-h"><a href="${esc(catUrl(c.slug))}">${esc(c.name)}</a></h2>${wall(l,ctx,{targets:[3.7]})}</section>`;
  }
  if(items.length>7)rest+='<p class="vsi"><a class="btn" href="/arhiv">Vsi članki</a></p>';
  return {breaking:brk?`<div class="breaking"><div class="wrap"><b>Udarno</b><a href="${esc(articleUrl(brk))}">${esc(brk.title)}</a></div></div>`:'',hero:hero(first,ctx),rest};
}

/* ------- članek ------- */
/** Gumb »Shrani za pozneje«; pokaže ga saved.js, brez skript ne bi deloval. */
const saveBtn=a=>`<button class="btn small shrani" type="button" data-shrani="${esc(a.id)}" hidden>Shrani za pozneje</button>`;
export function articleHead(a,mins,ctx){
  const upd=toDate(a.revisedAt),pub=toDate(a.publishedAt);
  return `<header class="art-head pas ${sizeOf(a.title)}"><p class="art-kick">${kicker(a,ctx)}</p><h1 class="naslov">${withDot(a.title)}</h1>${a.dek?`<p class="dek">${esc(a.dek)}</p>`:''}`+
    `<div class="byline"><a class="avtor" href="${esc(authorUrl(a.author||'Uredništvo'))}">${esc(a.author||'Uredništvo')}</a>${pub?`<time datetime="${pub.toISOString()}">${esc(fmtDate(pub))}</time>`:''}`+
    `${upd&&(!pub||upd>pub)?`<time datetime="${upd.toISOString()}">Posodobljeno ${esc(fmtDateTime(upd))}</time>`:''}<span>${mins} min branja</span>${saveBtn(a)}</div></header>`;
}
/** Naslovna slika članka: cela, v svojem razmerju. */
export function articleCover(a){
  if(!hasCover(a))return'';
  const c=a.cover,w=maxW(c),cap=[];
  if(c.caption)cap.push(`<span>${esc(c.caption)}</span>`);
  if(c.credit){
    let v=esc(c.credit);
    if(/^https?:\/\//i.test(c.credit)){
      let host=c.credit;try{host=new URL(c.credit).hostname.replace(/^www\./,'')}catch(e){}
      v=`<a href="${esc(c.credit)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>`;
    }
    cap.push(`<span>Vir: ${v}</span>`);
  }
  return `<figure class="art-cover" style="--r:${ratio(a,.3,5).toFixed(4)}${w?';--w:'+w:''}">${picture(a,{w:1600,lo:.3,hi:5,eager:true,full:true,sizes:'(max-width:1080px) 100vw, 1080px'})}${cap.length?`<figcaption>${cap.join('')}</figcaption>`:''}</figure>`;
}
/** Cel članek. body je že očiščen HTML (clean.mjs); before in after sta okvirja pred besedilom in za njim (boxes.mjs). */
export function article(a,body,ctx,{related=[],email='',before='',after=''}={}){
  const url=ORIGIN+articleUrl(a),tags=(a.tags||[]).filter(t=>slugify(t));
  const mail=email?`mailto:${email}?subject=${encodeURIComponent('Napaka v članku: '+a.title)}&body=${encodeURIComponent(url+'\n\n')}`:'';
  return articleHead(a,readMin(plain(body)),ctx)+articleCover(a)+
    `<div class="art-col"><div class="art-body">${isAd(a)?'<p class="oglas-opis">To je plačana objava. Vsebino je naročil in plačal oglaševalec.</p>':''}${before}<div class="prose">${body}</div>${after}`+
    (a.correction?`<p class="popravek"><b>Popravek:</b> ${esc(a.correction)}</p>`:'')+'</div>'+
    (a.audio?`<div class="art-audio"><b>Poslušaj podcast</b><audio controls preload="none" src="${esc(a.audio)}"></audio></div>`:'')+
    `<div class="art-foot">${tags.length?`<div class="tags">${tags.map(t=>`<a class="tag" href="${esc(tagUrl(t))}">${esc(t)}</a>`).join('')}</div>`:''}`+
    `<div class="deli"><button class="btn small" type="button" data-deli="kopiraj" data-url="${esc(url)}">Kopiraj povezavo</button>${saveBtn(a)}<a class="btn small" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}" target="_blank" rel="noopener noreferrer">Facebook</a>${mail?`<a class="napaka" href="${esc(mail)}">Sporoči napako</a>`:''}</div></div>`+
    `<section class="comments" id="komentarji" data-clanek="${esc(a.id)}"${a.comments===false?' data-zaprto':''}><h2>Komentarji</h2></section></div>`+
    (related.length?`<section class="sklop"><h2 class="sklop-h">Preberi še</h2>${wall(related,ctx,{targets:[3.7]})}</section>`:'');
}
/** Sorodni članki: skupne oznake štejejo največ, nato ista rubrika, nato svežina. */
export function related(a,items,n=3){
  const tags=new Set((a.tags||[]).map(slugify));
  return items.filter(x=>x.id!==a.id&&!isAd(x)).map((x,i)=>({x,s:(x.tags||[]).filter(t=>tags.has(slugify(t))).length*3+(a.category&&x.category===a.category?2:0)-i/1e4}))
    .sort((p,q)=>q.s-p.s).slice(0,n).map(p=>p.x);
}

/* ------- seznami: rubrika, oznaka, avtor, arhiv ------- */
export const pageHead=(title,desc='')=>`<header class="page-head"><h1 class="h-display">${esc(title)}</h1>${desc?`<p>${esc(desc)}</p>`:''}</header>`;
export const empty=(text,btn='')=>`<div class="empty"><p>${esc(text)}</p>${btn}</div>`;
export const moreLink=(href,text='Starejši članki')=>href?`<p class="vec"><a class="btn" href="${esc(href)}" data-vec>${esc(text)}</a></p>`:'';
/** Arhiv: naslovi po mesecih, brez slik, da se ga hitro preleti. */
export function archive(list,ctx){
  let out='',month='';
  list.forEach(a=>{
    const d=toDate(a.publishedAt),m=d.toLocaleDateString('sl-SI',{month:'long',year:'numeric',timeZone:TZ});
    if(m!==month){out+=(month?'</ol>':'')+`<h2 class="mesec">${esc(m.charAt(0).toUpperCase()+m.slice(1))}</h2><ol class="arhiv">`;month=m}
    const c=catOf(ctx,a.category);
    out+=`<li><time datetime="${d.toISOString()}">${esc(d.toLocaleDateString('sl-SI',{day:'numeric',month:'numeric',timeZone:TZ}))}</time><a href="${esc(articleUrl(a))}">${esc(a.title)}</a><span>${esc([c&&c.name,a.label].filter(Boolean).join(' · '))}</span></li>`;
  });
  return out+(month?'</ol>':'');
}

/** Glava strani avtorja: slika, opis in povezave (Nadzorna plošča → Nastavitve). */
export function authorHead(name,who,n){
  const photo=photoUrl(who.photo);
  return `<header class="page-head avtor-head">${photo?`<img src="${esc(photo)}" alt="" width="120" height="120">`:''}<div><h1 class="h-display">${esc(name)}</h1>${who.bio?`<p>${esc(who.bio)}</p>`:''}<p class="dim">${sklon(n,'članek','članka','članki','člankov')}${/^https:\/\//.test(who.url||'')?` · <a href="${esc(who.url)}" target="_blank" rel="noopener me">${esc(new URL(who.url).hostname.replace(/^www\./,''))}</a>`:''}</p></div></header>`;
}
/** Profilne slike: samo s strežnikov, kamor jih nalagamo (Cloudinary) ali jih da prijava z Google. */
export const photoUrl=u=>/^https:\/\/(res\.cloudinary\.com|[\w-]+\.googleusercontent\.com)\/[^\s"'<>]*$/.test(u||'')?u:'';
/** Stran ali članek, ki ga ni: iskanje in najnovejše. */
export function notFound(title,text,latest){
  return `${pageHead(title,text)}<form class="search-box" action="/iskanje" role="search"><label class="sr" for="q404">Išči članke</label><input class="in" id="q404" name="q" type="search" placeholder="Išči članke" maxlength="100"><button class="btn solid" type="submit">Išči</button></form>`+
    (latest.length?`<section class="sklop"><h2 class="sklop-h">Najnovejše</h2>${flow(latest)}</section>`:'')+'<p class="vsi"><a class="btn" href="/">Na naslovnico</a></p>';
}
/** Zadetki iskanja. */
export function results(hits,term,ctx,max=40){
  if(!term)return empty('Vpiši, kar iščeš.');
  if(!hits.length)return empty(`Za »${term}« ni zadetkov. Poskusi krajšo ali drugačno besedo.`);
  return `<div class="zadetki"><p class="search-count">${sklon(hits.length,'zadetek','zadetka','zadetki','zadetkov')}${hits.length>max?`, prikazanih je prvih ${max}`:''}</p>${hits.slice(0,max).map(a=>hit(a,ctx)).join('')}</div>`;
}

/* ------- iskanje po naslovu, povzetku, oznakah, rubriki in avtorju ------- */
const ENDS='ega|emu|ami|imi|emi|ama|oma|ema|ima|om|em|am|im|ah|eh|ih|ov|ev|mi|a|e|i|o|u';
/** Vzorec, ki najde besedo tudi v drugem sklonu, spolu ali številu: kava/kavo, igra/iger, pameten/pametnega, članek/članki, podjetje/podjetij. */
export function forms(w){
  if(!/^[a-z]{4,}$/.test(w))return null;
  const r=new Set([w]),cut=w.match(new RegExp('^([a-z]{3,}?)(?:'+ENDS+')$'));
  if(cut)r.add(cut[1]);
  for(const x of [...r]){
    const v=[x.replace(/([^aeiou])e([^aeiou])$/,'$1$2'),x.replace(/([^aeiou])([^aeiou])$/,'$1e$2'),x.replace(/([^aeiou])j$/,'$1ij'),x.replace(/([^aeiou])ij$/,'$1j')]; // neobstojni samoglasnik
    if(x.length>5)v.push(x.replace(/rj$/,'r')); // procesorja, procesor
    for(const y of v)if(y.length>2)r.add(y);
  }
  return new RegExp('\\b(?:'+[...r].join('|')+')(?:'+ENDS+')?\\b');
}
export function search(items,term,cats=[]){
  const words=fold(term).split(/\s+/).filter(Boolean).slice(0,8).map(w=>({w,f:forms(w)}));
  if(!words.length)return [];
  const name=s=>{const c=cats.find(c=>c.slug===s);return c?c.name:''};
  return items.map(a=>{
    const texts=[fold(a.title),fold((a.tags||[]).join(' ')+' '+name(a.category)),fold((a.dek||'')+' '+(a.author||''))];
    let s=0;
    for(const {w,f} of words){ // naslov šteje največ, enaka beseda malo več kot njena druga oblika
      const i=texts.findIndex(t=>t.includes(w)||(f&&f.test(t)));if(i<0)return null;
      s+=3-i-(texts[i].includes(w)?0:.5);
    }
    return {a,s};
  }).filter(Boolean).sort((x,y)=>y.s-x.s||toDate(y.a.publishedAt)-toDate(x.a.publishedAt)).map(x=>x.a);
}

/* ------- glava in noga ------- */
export const LOGO='<img class="logo-img" src="/logo.png" width="905" height="216" alt="Digitalnik">';
const ICON={
  search:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  menu:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
};
export {ICON};
const navLink=(href,name,here)=>`<a href="${esc(href)}"${here===href?' aria-current="page"':''}>${esc(name)}</a>`;
export function nav(cats,here=''){
  const l=(cats||[]).filter(c=>c.showInHeader!==false);
  return l.map(c=>navLink(catUrl(c.slug),c.name,here)).join('')+(l.length>4?'':navLink('/arhiv','Vsi članki',here));
}
export function header(cats,here){
  return `<a class="skok" href="#main">Preskoči na vsebino</a>
<header class="site-head">
  <div class="wrap">
    <a class="logo" href="/" aria-label="Digitalnik, domov">${LOGO}</a>
    <nav class="mainnav" aria-label="Rubrike">${nav(cats,here)}</nav>
    <div class="head-tools">
      <a class="icon-btn" id="searchBtn" href="/iskanje" aria-label="Iskanje">${ICON.search}</a>
      <div class="account" id="account"></div>
      <button class="icon-btn burger" id="burger" type="button" aria-label="Meni" aria-expanded="false" aria-controls="drawer">${ICON.menu}</button>
    </div>
  </div>
</header>`;
}
export const SOCIAL=[['facebook','Facebook'],['instagram','Instagram'],['tiktok','TikTok'],['youtube','YouTube'],['x','X'],['threads','Threads'],['linkedin','LinkedIn'],['spotify','Spotify']];
export const socialLinks=site=>SOCIAL.filter(([k])=>/^https:\/\//.test((site.social||{})[k]||'')).map(([k,n])=>[site.social[k],n]);
export function footer({cats=[],site={},pages=[]}={}){
  const li=(href,t,ext)=>`<li><a href="${esc(href)}"${ext?' target="_blank" rel="noopener me"':''}>${esc(t)}</a></li>`;
  const soc=socialLinks(site);
  return `<footer class="site-foot"><div class="wrap">
  <div class="foot-grid">
    <div><a class="logo" href="/" aria-label="Digitalnik, domov">${LOGO}</a><p>Slovenski tehnološki medij: AI, telefoni, igre in internet. Tehnologija, ki jo razumeš.</p></div>
    ${cats.length?`<div><p class="foot-h">Rubrike</p><ul>${cats.map(c=>li(catUrl(c.slug),c.name)).join('')}</ul></div>`:''}
    <div><p class="foot-h">Digitalnik</p><ul>${li('/arhiv','Vsi članki')}${li('/iskanje','Iskanje')}${li('/shranjeno','Shranjeni članki')}${site.questions?li('/vprasaj','Vprašaj Digitalnik'):''}${site.glossary?li('/slovarcek','Slovarček'):''}${site.newsletter?li('/novicnik','Novičnik'):''}${pages.map(p=>li(articleUrl(p),p.title)).join('')}${li('/profil','Moj račun')}</ul></div>
    <div><p class="foot-h">Spremljaj</p><ul>${soc.map(([u,n])=>li(u,n,1)).join('')}${li('/rss.xml','RSS')}</ul></div>
  </div>
  <div class="foot-end"><span>© ${new Date().getFullYear()} Digitalnik</span><span class="foot-legal"><a href="/zasebnost">Zasebnost</a><a href="/piskotki">Piškotki</a><a href="/pogoji">Pogoji uporabe</a></span><span>Izdelava strani: FK Digital</span></div>
</div></footer>`;
}
/** Obvestilo čez celo stran (Nadzorna plošča → Nastavitve). */
export function notice(site,now=Date.now()){
  const n=site&&site.notice;
  if(!n||!n.text||(n.until&&toDate(n.until).getTime()<=now))return'';
  // besedilo teče proti levi: dve enaki polovici, vsaka širša od zaslona, da se zanka ne vidi; bralnik zaslona prebere le prvo
  const url=/^(https:\/\/|\/)/.test(n.url||'')?esc(n.url):'',len=n.text.length*8.5+72,many=Math.min(60,Math.ceil(2600/len));
  const one=first=>`<span${first?'':' aria-hidden="true"'}>${url?`<a href="${url}"${first?'':' tabindex="-1"'}>${esc(n.text)}</a>`:esc(n.text)}</span>`;
  const half=first=>`<div>${one(first)}${one(false).repeat(many-1)}</div>`;
  return `<div class="obvestilo tece"><div class="trak" style="--cas:${Math.round(many*len/60)}s">${half(true)}${half(false)}</div></div>`;
}
/** Nabiralnik iz znaka v logotipu; po uspešni prijavi pismo zdrsne vanj (portal.css). */
const BOX=`<svg class="nl-box" viewBox="0 0 200 250" aria-hidden="true"><defs><clipPath id="nlReza"><path d="M0-60h200v182H0z"/></clipPath></defs><path d="M8 250V100a92 92 0 0 1 184 0v150z"/><circle class="nl-oko" cx="54" cy="202" r="22"/><path class="nl-reza" d="M40 118h120v8H40z"/><g clip-path="url(#nlReza)"><g class="nl-pismo"><path d="M50 34h100v88H50z"/><path class="nl-rob" d="m50 36 50 42 50-42"/><circle cx="100" cy="80" r="9"/></g></g></svg>`;
/** Plošča novičnika: naslov, besedilo, vsebina in nabiralnik. state pove, kaj naredi pismo (portal.css). */
export const mailCard=({title,text,body,state='',h='h1'})=>`<section class="sklop" id="novicnik"><div class="nl${state?' '+state:''}">
<div class="nl-uvod"><${h}>${withDot(title)}</${h}><p>${esc(text)}</p></div>${BOX}
${body}
</div></section>`;
/** Obrazec z e-naslovom. Brez skript odpre stran z odgovorom (api/novicnik.mjs). */
const mailForm=(kind,button,rest)=>`<form class="nl-form" action="/novicnik" method="post" data-nl>
<div class="nl-vrsta"><label class="sr" for="nlMail">E-poštni naslov</label><input id="nlMail" type="email" name="email" placeholder="tvoj@eposta.si" autocomplete="email" maxlength="200" required><button type="submit">${button}</button></div>
<input type="hidden" name="vrsta" value="${kind}"><input class="nl-past" type="text" name="splet" tabindex="-1" autocomplete="off" aria-hidden="true">
${rest}</form>`;
export function newsletter(on,opt={}){
  if(!on)return'';
  return mailCard({h:'h2',title:'Digitalnik v tvojem e-nabiralniku',text:'Ena novica, ki šteje, in nekaj kratkih. Tehnologija, ki jo razumeš.',...opt,body:mailForm('prijava','Naroči me',
`<label class="consent nl-consent"><input type="checkbox" name="soglasje" value="da" required><span>Strinjam se, da mi Digitalnik pošilja novičnik. Odjavim se lahko kadar koli.</span></label>
<p class="nl-odgovor" role="status"></p><small><a href="/novicnik?delo=odjava">Odjava od novičnika</a> <a href="/zasebnost">Politika zasebnosti</a></small>`)});
}
export const unsubscribe=()=>mailCard({title:'Odjava od novičnika',text:'Vpiši naslov, na katerega dobivaš pisma. Poslali ti bomo povezavo, s katero odjavo potrdiš, da te ne more odjaviti kdo drug.',
  body:mailForm('odjava','Naprej','<p class="nl-odgovor" role="status"></p><small>Hitreje gre s povezavo za odjavo na dnu vsakega pisma.</small>')});

/* ------- Vprašaj Digitalnik ------- */
/** Oznaka, ki jo dobijo članki z odgovori; po njej jih najde stran /vprasaj. */
export const ASK_TAG='Vprašaj Digitalnik';
/** Obrazec za vprašanje. Brez skript ga strežnik po oddaji vrne na /vprasaj?stanje=… (api/bralci.mjs). */
export const askForm=()=>`<form class="vpr-form" action="/api/bralci" method="post" data-vprasanje>
<label class="f" for="vprB">Tvoje vprašanje</label><textarea class="in" id="vprB" name="vprasanje" rows="4" minlength="10" maxlength="600" required></textarea>
<div class="vpr-vrsta"><div><label class="f" for="vprI">Ime (ni obvezno)</label><input class="in" id="vprI" name="ime" maxlength="60" autocomplete="given-name" aria-describedby="vprIh"><p class="vpr-namig" id="vprIh">Če ga vpišeš, ga lahko objavimo ob odgovoru.</p></div>
<div><label class="f" for="vprE">E-pošta (ni obvezno)</label><input class="in" id="vprE" type="email" name="eposta" maxlength="200" autocomplete="email" aria-describedby="vprEh"><p class="vpr-namig" id="vprEh">Samo da ti lahko odgovorimo. Ne objavimo je.</p></div></div>
<input class="nl-past" type="text" name="splet" tabindex="-1" autocomplete="off" aria-hidden="true"><input type="hidden" name="delo" value="vprasanje">
<button class="btn solid" type="submit">Pošlji vprašanje</button> <a class="vpr-namig" href="/zasebnost">Politika zasebnosti</a>
<p class="msg" role="status"></p></form>`;
/** Vabilo na naslovnici. */
export const askStrip=()=>`<section class="sklop"><div class="vpr-pas"><div><h2>Kaj te zanima?</h2><p>Pošlji vprašanje o tehnologiji. Iz najboljših naredimo članke.</p></div><a class="btn solid" href="/vprasaj">Vprašaj Digitalnik</a></div></section>`;
