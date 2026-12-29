// Pregled in seznam člankov
import {el,CATS,catName,fmtDateTime,articleUrl,sklon,store} from '../util.js';
import {search as match} from '../render.mjs';
import {db,collection,where,count,one,many,limit,query,listArticles,stateOf,STATE,publish,withdraw,trash,erase,duplicate,patch,serverTimestamp,serverInfo,ms,changed} from './api.js';
import {btn,link,head,busy,toast,errText,articles} from './ui.js';
import {newQuestions} from './questions.js';
import {views,viewsBox,viewsText} from './views.js';

/* ------- pregled ------- */
export async function renderOverview(page,{role}){
  page.append(head('Pregled',link('Nov članek','#/nov','btn solid')));
  const warn=el('div'),stats=el('div','a-stats'),cont=el('div');page.append(warn,stats,cont);
  const stat=(label,val,href)=>{const c=link('',href,'a-stat');c.append(el('b',null,String(val)),el('span',null,label));stats.append(c)};
  const note=(text,href,go)=>{const n=el('div','a-note');n.append(text+' ',link(go,href,'a-link'));warn.append(n)};
  const A=collection(db,'articles'),C=collection(db,'comments');
  const safe=p=>p.catch(e=>{console.warn(e);return '–'});
  const [all,pages,plan,drafts,com,rep,hid,usr]=await Promise.all([
    count(A,where('status','==','published')),listArticles('strani').then(r=>r.rows),listArticles('nacrtovano').then(r=>r.rows),listArticles('osnutki').then(r=>r.rows),
    safe(count(C,where('status','==','visible'))),safe(count(C,where('reports','>',0))),safe(count(C,where('status','==','hidden'))),
    role==='admin'?safe(count(collection(db,'users'))):null
  ]);
  const pub=Math.max(0,all-pages.filter(p=>p.status==='published').length); // stalne strani niso članki
  stat('Objavljeno',pub,'#/clanki');stat('Načrtovano',plan.length,'#/clanki?z=nacrtovano');stat('Osnutki',drafts.length,'#/clanki?z=osnutki');
  stat('Komentarji',com,'#/komentarji');stat('Prijavljeni komentarji',rep,'#/komentarji?f=prijavljeni');stat('Skriti komentarji',hid,'#/komentarji?f=skriti');
  if(usr!==null)stat('Registrirani bralci',usr,'#/uporabniki');

  newQuestions().then(n=>{if(n)stat('Nova vprašanja',n,'#/vprasanja')}).catch(e=>console.warn('vprašanja:',e)); // ne zadržuje strani

  const list=(title,rows)=>{
    if(!rows.length)return;
    const b=el('section','a-box');b.append(el('h2','a-h',title));
    const ul=el('ul','a-list');rows.slice(0,6).forEach(a=>{const li=el('li');li.append(link(a.title||'(brez naslova)','#/uredi/'+a.id,'a-title'),el('span','a-dim',fmtDateTime(stateOf(a)==='scheduled'?a.publishedAt:a.updatedAt)));ul.append(li)});
    b.append(ul);cont.append(b);
  };
  const seen=el('div');cont.append(seen);viewsBox(role).then(b=>{if(b)seen.append(b)}).catch(e=>console.warn(e)); // ne zadržuje strani
  list('Načrtovane objave',plan.filter(a=>stateOf(a)==='scheduled'));list('Nedokončani osnutki',drafts);

  if(store.get('dg-draft-new'))note('V tem brskalniku je članek, ki še ni shranjen.','#/nov','Nadaljuj');
  if(rep>0)note(`${sklon(rep,'komentar čaka','komentarja čakata','komentarji čakajo','komentarjev čaka')} na pregled, ker so ga prijavili bralci.`,'#/komentarji?f=prijavljeni','Preglej');
  if(role!=='admin')return;
  if(!CATS.length)note('Rubrik še ni, zato v glavi strani ni menija.','#/rubrike','Dodaj rubrike');
  // počasnejši pregledi ne zadržujejo strani
  many(A,where('test','==',true),limit(20)).then(l=>{if(l.some(a=>/^test-/.test(a.id)&&a.status==='published'))note('Na strani so še testni članki.','#/orodja','Odstrani jih')}).catch(()=>{});
  one('layout/kopija').then(k=>{
    const days=k&&k.at?Math.floor((Date.now()-ms(k.at))/864e5):null;
    if(pub>=10&&(days===null||days>60))note(days===null?'Varnostne kopije člankov še ni.':`Zadnja varnostna kopija je stara ${sklon(days,'dan','dneva','dni','dni')}.`,'#/orodja','Naredi kopijo');
  }).catch(()=>{});
  serverInfo().then(s=>{if(!s.ok||!s.own)note('Strežnik ne bere baze, kot bi moral. Stran medtem deluje iz rezerve.','#/orodja','Preveri')}).catch(()=>{});
}

/* ------- seznam ------- */
const TABS=[['objavljeno','Objavljeno'],['nacrtovano','Načrtovano'],['osnutki','Osnutki'],['strani','Stalne strani'],['kos','Koš']];
export async function renderArticles(page,{params,role}){
  const tab=TABS.some(t=>t[0]===params.get('z'))?params.get('z'):'objavljeno';
  page.append(head('Članki',tab==='strani'?link('Nova stran','#/nova-stran','btn solid'):link('Nov članek','#/nov','btn solid')));
  const tabs=el('nav','a-tabs');tabs.setAttribute('aria-label','Stanje člankov');
  TABS.forEach(([k,t])=>{const a=link(t,'#/clanki'+(k==='objavljeno'?'':'?z='+k));if(k===tab)a.setAttribute('aria-current','page');tabs.append(a)});
  page.append(tabs);
  if(tab==='strani')page.append(el('p','a-dim','Strani, ki niso novice, na primer O nas ali Oglaševanje. Povezave nanje so v nogi.'));
  if(tab==='kos')page.append(el('p','a-dim','Članki v košu bralcem niso vidni. Tu ostanejo, dokler jih '+(role==='admin'?'ne izbrišeš za vedno.':'lastnik strani ne izbriše za vedno.')));

  const bar=el('div','a-filters'),q=el('input','in'),cat=el('select','in');
  q.type='search';q.placeholder='Išči';q.maxLength=100;q.setAttribute('aria-label','Išči članke');
  cat.setAttribute('aria-label','Rubrika');[['','Vse rubrike'],...CATS.map(c=>[c.slug,c.name])].forEach(([v,t])=>{const o=el('option',null,t);o.value=v;cat.append(o)});
  bar.append(q,cat);if(tab==='strani')cat.hidden=true;
  const box=el('div'),more=el('p','a-more');page.append(bar,box,more);

  let rows=[],next=null,found=null,turn=0,timer=0,seen=null; // seen: število ogledov po člankih, če je štetje vklopljeno
  if(tab==='objavljeno')views().then(v=>{if(v){seen=v.all;if(rows.length)draw()}}).catch(e=>console.warn(e));
  async function load(reset){
    const my=++turn;
    if(reset){rows=[];next=null;box.replaceChildren(el('p','a-dim','Nalagam …'))}
    const r=await listArticles(tab,{cat:cat.value,after:next});
    if(my!==turn)return;
    rows.push(...r.rows);next=r.next;draw();
  }
  /** Objavljene išče strežnik po celem arhivu, ostale zavihke filtriramo tu. */
  async function search(){
    const my=++turn,v=q.value.trim();
    if(!v||tab!=='objavljeno'){found=null;draw();return}
    try{const l=await articles(v,100);if(my!==turn)return;found=l.map(a=>({...a,status:'published'}));draw()}
    catch(e){if(my===turn)box.replaceChildren(el('p','a-dim',errText(e)))}
  }
  function draw(){
    const v=q.value.trim(),hit=v&&new Set(match(rows,v,CATS).map(a=>a.id));
    const l=found?found.filter(a=>!cat.value||a.category===cat.value):tab==='objavljeno'?rows:rows.filter(a=>!v||hit.has(a.id));
    more.replaceChildren(...(next&&!found?[btn('Naloži starejše','',()=>load())]:[]));
    if(!l.length){
      const e=el('div','a-empty');e.append(el('p',null,v||cat.value?'Noben članek ne ustreza.':{objavljeno:'Še ni objavljenih člankov.',nacrtovano:'Ni načrtovanih objav. Pri članku nastavi datum v prihodnosti.',osnutki:'Ni osnutkov.',strani:'Ni še stalnih strani.',kos:'Koš je prazen.'}[tab]));
      box.replaceChildren(e);return;
    }
    const t=el('table'),b=el('tbody'),wrap=el('div','a-table');
    t.innerHTML=`<thead><tr><th>Naslov</th><th>${tab==='strani'?'Stanje':'Rubrika'}</th><th>${tab==='kos'?'V košu od':tab==='osnutki'?'Spremenjeno':'Objava'}</th>${seen?'<th>Ogledi</th>':''}<th><span class="sr">Dejanja</span></th></tr></thead>`;
    b.append(...l.map(line));t.append(b);wrap.append(t);box.replaceChildren(wrap);
  }
  function line(a){
    const tr=el('tr'),st=stateOf(a),td=(...x)=>{const c=el('td');c.append(...x);tr.append(c);return c};
    td(link(a.title||'(brez naslova)','#/uredi/'+a.id,'a-title'),...(a.label?[' ',el('span','a-badge',a.label)]:[]),...(a.test?[' ',el('span','a-badge','Skrit iskalnikom')]:[]));
    td(tab==='strani'?el('span','a-badge '+st,STATE[st]):catName(a.category)||'–');
    td(fmtDateTime(tab==='kos'?a.trashedAt:tab==='osnutki'?a.updatedAt:a.publishedAt)||'–').className='a-dim';
    if(seen)td(viewsText(seen[a.id]||0)).className='a-dim';
    const act=el('div','a-row-actions');td(act);
    const gone=()=>{rows=rows.filter(x=>x.id!==a.id);if(found)found=found.filter(x=>x.id!==a.id);draw()};
    const add=(t,cls,fn)=>act.append(btn(t,'small '+cls,fn));
    if(tab==='kos'){
      add('Obnovi','',async()=>{await patch(a,{status:'draft'});gone();toast('Članek je spet med osnutki.')});
      if(role==='admin')add('Izbriši za vedno','danger',async()=>{if(!confirm(`Za vedno izbrišem »${a.title||''}« z vsemi komentarji? Tega ni mogoče razveljaviti.`))return;await erase(a);gone();toast('Izbrisano.')});
      return tr;
    }
    if(st==='published')act.append(link('Odpri',articleUrl(a),'btn small',true));
    if(st==='draft')add('Objavi','solid',async()=>{if(!a.body){toast('Članek nima besedila. Odpri ga in dopolni.','err');return}if(!confirm(`Objavim »${a.title}«?`))return;await publish(a);if(a.kind==='page'){a.status='published';a.publishedAt=a.publishedAt||new Date();draw()}else gone();toast('Objavljeno.')});
    if(st==='scheduled')add('Objavi zdaj','solid',async()=>{if(!confirm(`»${a.title}« objavim takoj?`))return;await patch(a,{status:'published',publishedAt:serverTimestamp()});gone();toast('Objavljeno.')});
    if(st!=='draft')add('Umakni','',async()=>{if(!confirm(`»${a.title}« umaknem s strani? Članek ostane med osnutki.`))return;await withdraw(a);if(a.kind==='page'){a.status='draft';draw()}else gone();toast('Članek je med osnutki.')});
    add('Podvoji','',async()=>{const f=await import('./api.js').then(m=>m.getArticle(a.id));location.hash='#/uredi/'+await duplicate(f)});
    add('V koš','danger',async()=>{if(st!=='draft'&&!confirm(`»${a.title}« umaknem s strani in dam v koš?`))return;await trash(a);gone();toast('Članek je v košu.')});
    return tr;
  }
  q.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(search,200)});
  cat.addEventListener('change',()=>busy(cat,()=>load(true)));
  await load(true);
}
