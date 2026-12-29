// Urejevalnik članka in stalnih strani
import {el,esc,CATS,slugify,toDate,fmtDateTime,LABELS,store,articleUrl,ORIGIN} from '../util.js';
import {cleanHTML} from '../clean.mjs';
import {upload} from '../upload.js';
import {article,articleCover,pageHead,plain} from '../render.mjs';
import {around,lines,reviewOf,compareOf} from '../boxes.mjs';
import {mark,termsOf} from '../glossary.mjs';
import {db,doc,updateDoc,getArticle,saveArticle,uniqueSlug,versions,trash,withdraw,duplicate,changed,site,one,stateOf,STATE,ms,Timestamp,serverTimestamp,deleteField} from './api.js';
import {server} from './api.js';
import {btn,link,busy,field,toast,errText,preview,copy,articles} from './ui.js';
import {mountBody} from './body.js';
import {mountReview,mountCompare} from './boxes.js';
import {rename} from './main.js';

/** Datum za polje datetime-local (v času te naprave). */
export function localInput(ts){
  const d=toDate(ts),p=n=>String(n).padStart(2,'0');
  return d?`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`:'';
}
const slugOk=/^[a-z0-9]+(-[a-z0-9]+)*$/;
const box=(title,...kids)=>{const b=el('section','a-box');b.append(el('h2','a-h',title),...kids);return b};
const fold=(title,open,...kids)=>{const d=el('details','a-box');d.open=open;d.append(el('summary','a-h',title),...kids);return d};

export async function renderEditor(page,{name,arg,user,role,guard}){
  let id=name==='uredi'?arg:null,a=null;
  if(id){a=await getArticle(id);if(!a||a.status==='version'){page.append(el('h1',null,'Članka ni'),el('p','a-dim','Morda je bil za vedno izbrisan.'),link('Vsi članki','#/clanki','btn'));return}}
  a=a||{status:'draft'};
  const isPage=(id?a.kind:name==='nova-stran'?'page':'')==='page',word=isPage?'Stran':'Članek';
  let key='dg-draft-'+(id||(isPage?'stran':'new')),base=id?ms(a.updatedAt):null;

  /* ------- vrstica na vrhu ------- */
  const bar=el('div','ed-bar'),badge=el('span','a-badge'),msg=el('span','msg'),acts=el('div','ed-acts');
  msg.setAttribute('role','status');bar.append(badge,msg,acts);
  const say=(t,k)=>{msg.className='msg '+(k||'');msg.replaceChildren(...[].concat(t))};
  const note=el('div','a-note');note.hidden=true;

  /* ------- glavni stolpec ------- */
  const grid=el('div','ed'),left=el('div','ed-main'),side=el('aside','ed-side');
  const F={
    title:field({label:'Naslov',type:'textarea',rows:1,max:140}),
    dek:field({label:'Povzetek (en ali dva stavka)',type:'textarea',rows:2,max:300,hint:'Prikaže se pod naslovom, na naslovnici in v Googlu.'}),
    short:field({label:'Na kratko (vsak stavek v svojo vrstico)',type:'textarea',rows:3,max:1200,hint:'Trije stavki za tiste, ki nimajo časa. Pokažejo se na vrhu članka. Prazno polje okvir skrije.'}),
    date:field({label:'Datum in ura objave',type:'datetime-local',hint:'Prazno pomeni takoj. Z datumom v prihodnosti se članek objavi sam.'}),
    author:field({label:'Avtor',max:60}),
    label:field({label:'Vrsta',type:'select',options:[['','Novica'],...LABELS.map(l=>[l,l])]}),
    category:field({label:'Rubrika',type:'select',options:[['','Brez rubrike'],...CATS.map(c=>[c.slug,c.name])]}),
    tags:field({label:'Oznake (loči jih z vejico)',max:200}),
    slug:field({label:'Povezava',max:80}),
    alt:field({label:'Kaj je na sliki',max:300,hint:'Za slepe bralce in za Google. Če pustiš prazno, velja napis.'}),
    caption:field({label:'Napis pod sliko',max:300}),
    credit:field({label:'Vir slike (ime ali povezava)',max:300}),
    revised:field({label:'Bralcem pokaži, da je članek posodobljen',type:'checkbox',hint:'Pod naslovom se izpiše »Posodobljeno« z današnjim datumom. Za popravek tipkarske napake tega ne potrebuješ.'}),
    correction:field({label:'Popravek (opombo bralci vidijo pod člankom)',type:'textarea',rows:2,max:600}),
    seoTitle:field({label:'Drugačen naslov za Google',max:70,hint:'Prazno: velja naslov članka.'}),
    comments:field({label:'Bralci lahko komentirajo',type:'checkbox',value:true}),
    noindex:field({label:'Skrij pred Googlom in RSS',type:'checkbox'}),
    order:field({label:'Vrstni red v nogi',type:'number',hint:'Manjša številka je višje.'})
  };
  F.title.input.classList.add('big');F.title.input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();F.dek.input.focus()}});
  const grow=()=>{for(const t of left.querySelectorAll('textarea.in')){if(!t.offsetParent)continue;t.style.height='auto';t.style.height=t.scrollHeight+3+'px'}};
  const text=el('div','ed-text');left.append(F.title.node,F.dek.node,...(isPage?[]:[F.short.node]),el('span','f-label','Besedilo'),text);
  const review=mountReview(),compare=mountCompare({onInput:()=>touched(),onLoad:n=>{loads+=n;touched()}});
  const cmpBox=fold('Primerjava dveh izdelkov',false,el('p','a-hint','Pokaže se pod besedilom, ko vpišeš obe imeni in vsaj eno vrstico.'),compare.node),revBox=fold('Ocena izdelka',false,el('p','a-hint','Pokaže se na koncu članka, ko vpišeš ime izdelka in oceno.'),review.node);
  if(!isPage)left.append(cmpBox,revBox);
  for(const d of [cmpBox,revBox])d.addEventListener('toggle',()=>grow());
  F.label.input.addEventListener('change',()=>{if(F.label.value==='Recenzija')revBox.open=true});

  /* ------- slika in zvok ------- */
  let cover=null,audio=null; // {url,w,h} in {url,sec,bytes}
  const file=(accept,fn)=>{const i=el('input');i.type='file';i.accept=accept;i.hidden=true;i.addEventListener('change',()=>{const f=i.files[0];i.value='';if(f)fn(f)});return i};
  const coverBox=el('div','cover-prev'),audioBox=el('div');let loads=0;
  async function load(f,folder,done){
    loads++;say(folder==='slika'?'Nalagam sliko …':'Nalagam zvok …');
    try{done(await upload(f,folder));say('')}catch(e){say(errText(e),'err')}
    loads--;paint();touched();
  }
  const setCover=f=>{if(f.type.startsWith('image/'))return load(f,'slika',u=>{cover={url:u.url,w:u.w,h:u.h}})};
  const coverIn=file('image/*',setCover),audioIn=file('audio/*',f=>load(f,'podcast',u=>{audio={url:u.url,sec:u.sec,bytes:u.bytes}}));
  function paint(){
    if(cover){
      const i=el('img');i.alt='Naslovna slika';i.src=cover.url;
      i.addEventListener('load',()=>{if(cover&&!cover.w&&i.naturalWidth)cover={...cover,w:i.naturalWidth,h:i.naturalHeight}});
      coverBox.replaceChildren(i,btn('Zamenjaj','small',()=>coverIn.click()),btn('Odstrani','small danger',()=>{cover=null;paint();touched()}));
    }else coverBox.replaceChildren(btn('Izberi sliko','',()=>coverIn.click()),el('p','a-hint','Lahko jo tudi povlečeš sem. Slika bo vedno prikazana cela.'));
    for(const k of ['alt','caption','credit'])F[k].node.hidden=!cover;
    if(audio){
      const p=el('audio');p.controls=true;p.preload='none';p.src=audio.url;
      audioBox.replaceChildren(p,btn('Zamenjaj','small',()=>audioIn.click()),btn('Odstrani','small danger',()=>{audio=null;paint();touched()}));
    }else audioBox.replaceChildren(btn('Izberi zvočni posnetek','',()=>audioIn.click()),el('p','a-hint','MP3 ali M4A do 100 MB. Pokaže se v članku in v podcastu (digitalnik.top/podcast.xml).'));
  }

  /* ------- stranski stolpec ------- */
  const tips=el('ul','ed-tips'),tagBox=el('div','a-chips'),slugHint=el('div','a-hint'),names=el('datalist'),hist=el('div');
  names.id='avtorji';F.author.input.setAttribute('list','avtorji');F.slug.node.append(slugHint);
  F.date.node.append(btn('Zdaj','small',()=>{F.date.value=localInput(new Date());touched()}));
  const pub=box('Objava',F.date.node,...(isPage?[F.order.node]:[F.author.node,names,F.label.node]),F.revised.node,tips);
  /* obvestilo naročnikom novičnika: nastavi ga lahko samo lastnik (api/pisma.mjs) */
  const N={on:field({label:'Kdaj ga dobijo',type:'select',options:[['','Ne pošlji'],['0','Ob objavi'],['1','Pred objavo']]}),h:field({label:'Koliko ur pred objavo',type:'number',value:24})},nHint=el('p','a-hint'),nSec=box('Obvestilo naročnikom',N.on.node,N.h.node,nHint);
  let notice=null,nBase='';nSec.hidden=true;N.h.input.min=1;N.h.input.max=720;
  const lead=()=>N.on.value===''?null:N.on.value==='0'?0:Math.round(Math.min(720,Math.max(0,+N.h.value||0))*60);
  const nDirty=()=>!!notice&&!notice.sent&&String(lead())!==nBase;
  function takeNotice(r){
    const l=r.letter;notice={...notice,...r,sent:!!l&&l.state!=='caka'};
    N.on.value=!l?'':l.prej?'1':'0';if(l&&l.prej)N.h.value=l.prej/60;nBase=String(lead());
    N.on.input.disabled=N.h.input.disabled=notice.sent;nSec.hidden=false;paintState();
  }
  /** Kdaj bi šlo obvestilo: čas ali 0, če takoj ob shranjevanju. */
  const noticeAt=()=>{const d=when(),t=d&&d.getTime()-(lead()||0)*6e4;return t>Date.now()?t:0};
  function paintNotice(){
    if(!notice)return;
    N.h.node.hidden=N.on.value!=='1';
    const l=notice.letter,m=lead(),t=noticeAt(),many=notice.n>100?` Na dan gre največ 100 sporočil, zato bo pošiljanje trajalo približno ${Math.ceil(notice.n/100)} dni.`:'';
    nHint.textContent=notice.sent?(l.state==='poslano'?`Obvestilo je bilo poslano ${fmtDateTime(l.sentAt)}, prejemnikov: ${l.sent}.`:`Pošiljanje poteka: ${l.sent} od ${l.total}.`)+' O vsakem članku gre samo eno.':
      m===null?'Naročniki o članku ne dobijo e-pošte.':!notice.ready?'Pošiljanje še ni vklopljeno (Novičnik).':
      (t?`Dobijo ga okoli ${fmtDateTime(t)}.`:m&&!future()?'Za pošiljanje pred objavo zgoraj vpiši datum v prihodnosti. Sicer gre obvestilo takoj ob objavi.':m?'Pošlje se takoj, ko shraniš, ker je do objave manj časa.':stateOf(a)==='published'?'Članek je že objavljen, zato se pošlje takoj, ko shraniš.':'Pošlje se takoj ob objavi.')+(m&&future()?' Članek lahko do objave odprejo samo s povezavo iz e-pošte.':'')+` Naročnikov: ${notice.n}.`+many;
  }
  const coverSec=box('Naslovna slika',coverBox,coverIn,F.alt.node,F.caption.node,F.credit.node);
  const more=fold('Dodatno',false,F.seoTitle.node,...(isPage?[]:[F.correction.node,F.comments.node]),F.noindex.node);
  const past=fold('Prejšnje različice',false,hist);
  const tail=el('div','a-actions');
  F.tags.node.append(tagBox);
  side.append(pub,nSec,box('Razvrstitev',...(isPage?[]:[F.category.node,F.tags.node]),F.slug.node),coverSec,...(isPage?[]:[fold('Podcast',!!a.audio,audioBox,audioIn)]),more,past,tail);
  coverSec.addEventListener('dragover',e=>e.preventDefault());
  coverSec.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files[0])setCover(e.dataTransfer.files[0])});
  grid.append(left,side);
  page.append(el('h1','sr',id?'Uredi: '+(a.title||word):isPage?'Nova stran':'Nov članek'),bar,note,grid);
  const body=mountBody(text,{onInput:touched});

  /* ------- stanje obrazca ------- */
  const KEYS=['title','dek','short','date','author','label','category','tags','slug','alt','caption','credit','correction','seoTitle','comments','noindex','order'];
  const fromDoc=d=>({title:d.title,dek:d.dek,short:lines(d.short).join('\n'),review:d.review||null,compare:d.compare||null,body:d.body,date:localInput(d.publishedAt),author:d.author||(id?'':store.get('dg-avtor')||user.displayName||'Uredništvo'),label:d.label||'',category:d.category||'',
    tags:(d.tags||[]).join(', '),slug:d.slug||'',alt:d.cover&&d.cover.alt,caption:d.cover&&d.cover.caption,credit:d.cover&&d.cover.credit,correction:d.correction,seoTitle:d.seoTitle,comments:d.comments!==false,noindex:!!d.test,order:d.order,
    cover:d.cover&&d.cover.url?{url:d.cover.url,w:d.cover.w||0,h:d.cover.h||0}:null,audio:d.audio?{url:d.audio,...(d.audioMeta||{})}:null});
  const snapshot=()=>({...Object.fromEntries(KEYS.map(k=>[k,F[k].value])),body:body.get(),cover,audio,review:review.get(),compare:compare.get()});
  const same=s=>JSON.stringify({...s,cover:s.cover&&s.cover.url,audio:s.audio&&s.audio.url});
  let slugTouched=!!a.slug;
  function fill(s){
    for(const k of KEYS)F[k].value=s[k];
    if(s.category&&F.category.input.value!==s.category){const o=el('option',null,s.category+' (izbrisana rubrika)');o.value=s.category;F.category.input.append(o);F.category.value=s.category}
    // kopije iz starejše različice urejevalnika imajo samo povezavo
    cover=typeof s.cover==='string'?{url:s.cover}:s.cover||null;audio=typeof s.audio==='string'?{url:s.audio}:s.audio||null;
    review.set(s.review);compare.set(s.compare);if(s.review)revBox.open=true;if(s.compare)cmpBox.open=true;
    body.set(s.body||'');slugTouched=!!s.slug;paint();
  }
  fill(fromDoc(a));
  let clean=same(snapshot()),timer=0;
  const dirty=()=>loads>0||nDirty()||same(snapshot())!==clean;
  guard(dirty);

  function touched(){
    grow();clearTimeout(timer);
    timer=setTimeout(()=>{ // sprotna kopija v brskalniku
      if(!page.isConnected)return;
      paintState();
      const s=snapshot();
      if(same(s)===clean){store.set(key,null);return}
      if(!store.set(key,{t:Date.now(),base,data:s})&&!note.dataset.full){note.dataset.full=1;toast('Brskalnik ne more shraniti sprotne kopije. Shranjuj sproti.','err')}
    },700);
  }
  grid.addEventListener('input',e=>{if(!text.contains(e.target))touched()});
  F.title.input.addEventListener('input',()=>{if(!slugTouched)F.slug.value=slugify(F.title.value)});
  F.slug.input.addEventListener('input',()=>{slugTouched=!!F.slug.value});
  F.slug.input.addEventListener('blur',()=>{F.slug.value=slugify(F.slug.value||F.title.value);paintState()});

  /* neshranjena kopija */
  const saved=store.get(key);
  if(saved&&saved.data&&(saved.data.title||saved.data.body||saved.data.dek)&&same({...fromDoc({}),...saved.data})!==clean){
    note.hidden=false;
    note.append(`V tem brskalniku je neshranjena različica (${fmtDateTime(saved.t)})${id&&saved.base&&saved.base!==base?', članek pa je bil od takrat že spremenjen':''}. `,
      btn('Obnovi','small solid',()=>{fill({...fromDoc({}),...saved.data});note.hidden=true;touched()}),' ',btn('Zavrzi','small',()=>{store.set(key,null);note.hidden=true}));
  }

  /* ------- gumbi in namigi glede na stanje ------- */
  const when=()=>F.date.value?new Date(F.date.value):null;
  const future=()=>{const d=when();return !!d&&d.getTime()>Date.now()+30000};
  let painted='';
  function paintState(){
    const st=stateOf(a),live=st==='published'||st==='scheduled',go=future()?'Načrtuj objavo':'Objavi';
    badge.className='a-badge '+st;badge.textContent=st==='scheduled'?'Načrtovano za '+fmtDateTime(a.publishedAt):STATE[st];
    const now=[st,go,id].join();
    if(now!==painted){
      painted=now;
      acts.replaceChildren(btn('Predogled','',show),
        ...(st==='trash'?[btn('Vrni med osnutke','solid',()=>save('draft'))]:live?[btn('Shrani spremembe','solid',()=>save('keep'))]:[btn('Shrani osnutek','',()=>save('draft')),btn(go,'solid',()=>save('publish'))]));
      tail.replaceChildren(...(!id?[]:[
        ...(st==='published'?[link('Odpri na strani',articleUrl(a),'btn small',true)]:[]),
        ...(st==='draft'||st==='scheduled'?[btn('Povezava za predogled','small',sharePreview)]:[]),
        ...(st==='scheduled'?[btn('Objavi zdaj','small',()=>{F.date.value='';return save('publish')})]:[]),
        ...(live?[btn('Umakni med osnutke','small',async()=>{if(!confirm(word+' umaknem s strani?'))return;await withdraw(a);await reload();toast('Bralci ga ne vidijo več.')})]:[]),
        btn('Podvoji','small',async()=>{if(dirty()&&!confirm('Podvojim zadnjo shranjeno različico?'))return;location.hash='#/uredi/'+await duplicate(a)}),
        ...(st==='trash'?[]:[btn('V koš','small danger',async()=>{if(!confirm(`${word} dam v koš?${live?' Bralci ga ne bodo več videli.':''}`))return;await trash(a);store.set(key,null);guard(null);location.hash='#/clanki';toast(word+' je v košu.')})])]));
      past.hidden=!id;F.revised.node.hidden=st!=='published';
    }
    paintNotice();
    const n=F.title.value.length,t=[];
    if(!cover&&!isPage)t.push('Naslovne slike še ni.');
    if(!F.dek.value)t.push('Povzetka še ni.');
    if(!isPage&&CATS.length&&!F.category.value)t.push('Rubrika ni izbrana.');
    if(n>80)t.push(`Naslov ima ${n} znakov. V Googlu bo prikazanih približno 60.`);
    if(F.dek.value.length>160)t.push(`Povzetek ima ${F.dek.value.length} znakov. Google jih pokaže približno 160, zato naj bo bistvo na začetku.`);
    if(!isPage){
      const html=body.get(),words=(plain(html).match(/\S+/g)||[]).length;
      if(words>400&&!/<h2/.test(html))t.push('Dolgo besedilo razdeli s podnaslovi, ki povedo, kaj sledi.');
      if(words>150&&!/<a href="https?:/.test(html))t.push('Dodaj povezavo do vira.');
      if(words>150&&!/<a href="\/(clanek|kategorija|oznaka)\//.test(html))t.push('Dodaj povezavo do sorodnega članka na Digitalniku.');
      if(/<img[^>]* alt=""/.test(html))t.push('Slika v besedilu nima opisa.');
    }
    if(!isPage){
      const r=review.get(),c=compare.get(),n=lines(F.short.value).length;
      if(n>5)t.push(`Na kratko ima ${n} vrstic, prikazanih in shranjenih bo prvih pet.`);
      if(r&&!reviewOf({review:r}))t.push('Ocena se bralcem še ne pokaže: vpiši ime izdelka in oceno od 1 do 10.');
      if(c&&!compareOf({compare:c}))t.push('Primerjava se bralcem še ne pokaže: vpiši obe imeni in vsaj eno vrstico s podatkom.');
    }
    if(cover&&!F.alt.value&&!F.caption.value)t.push('Opiši, kaj je na sliki, ali dodaj napis.');
    if(st==='draft'&&a.publishedAt&&F.date.value===localInput(a.publishedAt)&&!future())t.push(`Ob objavi ostane datum ${fmtDateTime(a.publishedAt)}. Za nov datum klikni »Zdaj«.`);
    if(live&&F.date.value!==localInput(a.publishedAt)&&future())t.push('Bralci članka do novega datuma ne bodo videli.');
    tips.replaceChildren(...t.map(x=>el('li',null,x)));
    const s=F.slug.value;slugHint.textContent=`${ORIGIN.replace('https://www.','')}/${isPage?'stran':'clanek'}/${s||'…'}`+(live&&a.slug&&s!==a.slug?'. Stara povezava bo še vedno delovala.':'');
  }

  /* ------- shranjevanje ------- */
  let saving=false;
  async function save(next,force){
    if(saving)return;
    const title=F.title.value;
    if(notice&&!notice.sent&&notice.n&&lead()!==null&&next!=='draft'&&!noticeAt()&&(next==='publish'||nDirty()||stateOf(a)==='scheduled')&&!force&&!confirm(`Obvestilo o članku gre takoj na e-pošto naročnikov (${notice.n}) in ga ni mogoče preklicati. Nadaljujem?`))return;
    if(!title){say('Manjka naslov.','err');F.title.input.focus();return}
    if(loads){say('Počakaj, da se slika ali zvok naloži.','err');return}
    saving=true;say('Shranjujem …');
    try{
      await body.ready();
      const html=body.get(),st=stateOf(a),d=when(),live=next==='publish'||next==='keep'&&(st==='published'||st==='scheduled');
      if(live&&!plain(html)&&!/<(img|iframe|table)/.test(html)){say('Besedilo je prazno.','err');body.focus();return}
      if(!d&&F.date.input.value===''&&F.date.input.validity.badInput){say('Datum ni popoln.','err');return}
      const status=live?(future()?'scheduled':'published'):'draft';
      if(st==='published'&&status==='scheduled'&&!confirm('Članek je že objavljen. Z datumom v prihodnosti ga bralci do takrat ne bodo videli. Nadaljujem?')){say('');return}
      const slug=slugOk.test(F.slug.value)&&F.slug.value===a.slug?a.slug:await uniqueSlug(F.slug.value||title,id);
      const data={
        title,slug,dek:F.dek.value,body:html,status,seoTitle:F.seoTitle.value,test:F.noindex.value,
        cover:cover?{url:cover.url,w:cover.w||0,h:cover.h||0,caption:F.caption.value,credit:F.credit.value,alt:F.alt.value}:null,
        ...(isPage?{kind:'page',order:+F.order.value||99,author:'Uredništvo'}:{
          author:F.author.value||'Uredništvo',label:F.label.value,category:F.category.value,correction:F.correction.value,comments:F.comments.value,short:lines(F.short.value,5),review:review.get(),compare:compare.get(),
          tags:[...new Map(F.tags.value.split(',').map(t=>t.trim().slice(0,40)).filter(t=>slugify(t)).map(t=>[slugify(t),t])).values()].slice(0,10),
          audio:audio?audio.url:null,audioMeta:audio&&(audio.sec||audio.bytes)?{sec:audio.sec||0,bytes:audio.bytes||0}:null})
      };
      // datum: spremenjen v polju, zdaj (prazno polje ob objavi) ali pa ostane, kot je bil
      if(F.date.value!==localInput(a.publishedAt))data.publishedAt=d?Timestamp.fromDate(d):live?serverTimestamp():null;
      else if(!a.publishedAt)data.publishedAt=live?serverTimestamp():null;
      if(status==='published'&&st==='published'&&F.revised.value)data.revisedAt=serverTimestamp();
      // stara povezava po spremembi še naprej deluje
      if(id&&a.slug&&a.slug!==slug&&(a.publishedAt||a.oldSlugs))data.oldSlugs=[...new Set([...(a.oldSlugs||[]),a.slug])].filter(s=>s!==slug).slice(-20);
      if(id&&live&&a.previewKey)data.previewKey=deleteField();
      const fresh=!id,mail=nDirty(),m=lead();
      a=await saveArticle(id,data,force?null:base);
      id=a.id;base=ms(a.updatedAt);store.set(key,null);key='dg-draft-'+id;
      if(!isPage)store.set('dg-avtor',a.author);
      F.slug.value=a.slug;F.date.value=localInput(a.publishedAt);F.revised.value=false;F.tags.value=(a.tags||[]).join(', ');slugTouched=true;
      clean=same(snapshot());note.hidden=true;
      if(fresh)rename('#/uredi/'+id);
      // članek je shranjen; obvestilo nastavimo pred osvežitvijo strani, ker ga ta tudi pošlje
      const failed=mail?await server('/api/pisma',{delo:'nastavi',clanek:id,prej:m}).then(r=>{takeNotice(r);return ''},errText):'';
      if(live||st==='published'||st==='scheduled')await changed();
      if(failed)toast('Članek je shranjen, obvestilo naročnikom pa ni nastavljeno. '+failed,'err');
      paintState();if(past.open)history();
      say(status==='scheduled'?`Načrtovano za ${fmtDateTime(a.publishedAt)}.`:status==='published'?[st==='published'?'Spremembe so objavljene. ':'Objavljeno. ',link('Odpri na strani',articleUrl(a),'a-link',true)]:'Osnutek je shranjen.','ok');
    }catch(e){
      if(e.code!=='conflict')console.warn(e);
      if(e.code==='conflict'){
        say(`${word} je bil medtem spremenjen (${fmtDateTime(e.at)}).`,'err');
        if(confirm(`${word} je bil medtem spremenjen v drugem oknu ali pri drugem uredniku (${fmtDateTime(e.at)}).\n\nShranim svojo različico? Druga ostane med prejšnjimi različicami.`)){saving=false;return await save(next,true)}
      }else say(errText(e)+' Besedilo je varno v tem brskalniku.','err');
    }finally{saving=false}
  }
  async function reload(){a=await getArticle(id);base=ms(a.updatedAt);painted='';paintState()}

  /* ------- predogled, različice, predlogi ------- */
  function current(){
    const s=snapshot(),d=when();
    return {...a,id:id||'novo',title:s.title||'Naslov',dek:s.dek,slug:s.slug||'x',category:s.category,label:s.label,author:s.author,correction:s.correction,tags:s.tags.split(',').map(t=>t.trim()).filter(Boolean),publishedAt:d||a.publishedAt||new Date(),
      short:lines(s.short,5),review:s.review,compare:s.compare,
      cover:cover?{...cover,caption:s.caption,credit:s.credit,alt:s.alt}:null,audio:audio&&audio.url,html:cleanHTML(s.body,{show:true,ad:s.label==='Oglasna vsebina'})};
  }
  let terms=null;
  async function show(){
    terms=terms||await one('layout/slovar').then(termsOf).catch(e=>{console.warn('slovarček:',e);return []});
    const x=current(),c={cats:CATS,now:Date.now()};
    preview(`<main class="wrap" id="main">${isPage?`<article class="stalna">${pageHead(x.title,x.dek)}${articleCover(x)}<div class="art-col"><div class="art-body"><div class="prose">${x.html}</div></div></div></article>`:`<article id="article">${article({...x,comments:false},mark(x.html,terms),c,around(x))}</article>`}</main>`);
  }
  async function sharePreview(){
    if(dirty()&&!confirm('Povezava pokaže zadnjo shranjeno različico. Nadaljujem?'))return;
    if(!a.previewKey){
      const k=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join('');
      await updateDoc(doc(db,'articles',id),{previewKey:k});a.previewKey=k;
    }
    await copy(`${location.origin}/clanek/${a.slug}?predogled=${id}.${a.previewKey}`,'Povezava je kopirana. Odpre jo lahko vsak, ki mu jo pošlješ, dokler članka ne objaviš.');
  }
  async function history(){
    const l=await versions(id);
    if(!l.length){hist.replaceChildren(el('p','a-dim','Različic še ni. Nastanejo, ko shranjeni članek spremeniš.'));return}
    hist.replaceChildren(...l.map(v=>{
      const r=el('div','ed-ver');r.append(el('span',null,fmtDateTime(v.savedAt)),el('span','a-dim',`${(plain(v.body||'').match(/\S+/g)||[]).length} besed`),btn('Obnovi','small',()=>{
        if(dirty()&&!confirm('Trenutne spremembe še niso shranjene. Jih zamenjam s to različico?'))return;
        fill({...snapshot(),...fromDoc({...a,...v})});touched();toast('Različica je v urejevalniku. Shrani jo, če jo želiš obdržati.');
      }));return r;
    }));
  }
  past.addEventListener('toggle',()=>{if(past.open)history().catch(e=>hist.replaceChildren(el('p','a-dim',errText(e))))});
  if(!isPage&&role==='admin')server('/api/pisma',{delo:'obvestilo',clanek:id||'nov'}).then(takeNotice).catch(e=>console.warn('obvestilo:',e));
  if(!isPage)Promise.all([articles('',150),site()]).then(([l,s])=>{ // avtorji in pogoste oznake za enotno pisanje
    const by=new Map(),tag=new Map();
    Object.values(s.authors||{}).forEach(x=>by.set(x.name,1));l.forEach(x=>{if(x.author)by.set(x.author,1);(x.tags||[]).forEach(t=>tag.set(t,(tag.get(t)||0)+1))});
    names.innerHTML=[...by.keys()].map(x=>`<option value="${esc(x)}"></option>`).join('');
    tagBox.replaceChildren(...[...tag].filter(([t])=>t!=='test').sort((x,y)=>y[1]-x[1]).slice(0,10).map(([t])=>btn(t,'small',()=>{
      const cur=F.tags.value.split(',').map(x=>x.trim()).filter(Boolean);if(!cur.some(x=>slugify(x)===slugify(t)))F.tags.value=[...cur,t].join(', ');touched();
    })));
  }).catch(e=>console.warn(e));

  const keys=e=>{ // Ctrl+S
    if(!page.isConnected){removeEventListener('keydown',keys);return}
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='s'){e.preventDefault();const b=acts.querySelectorAll('button')[1];if(b&&!document.querySelector('dialog[open]'))busy(b,()=>save(stateOf(a)==='draft'||stateOf(a)==='trash'?'draft':'keep'))}
  };
  addEventListener('keydown',keys);
  /* odprta tipkovnica na telefonu: gumbi pri dnu se umaknejo, da ostane prostor za besedilo */
  const vv=window.visualViewport;let full=0,wide=0;
  const room=()=>{
    if(!page.isConnected){vv.removeEventListener('resize',room);document.documentElement.classList.remove('tipkovnica');return}
    if(wide!==innerWidth){wide=innerWidth;full=0} // zasuk telefona
    const h=vv.height*vv.scale;full=Math.max(full,h,document.documentElement.clientHeight);
    document.documentElement.classList.toggle('tipkovnica',full-h>160);
  };
  if(vv){vv.addEventListener('resize',room);room()}
  paint();paintState();grow();document.fonts&&document.fonts.ready.then(grow);
  if(!id)F.title.input.focus();
}
