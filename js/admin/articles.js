// Seznam člankov + pregled
import {el,CATS,catName,fmtDateTime,articleUrl} from '../util.js';
import {db,collection,getCountFromServer,query,where} from '../firebase.js';
import {listArticles,setStatus,removeArticle,serverTimestamp} from './api.js';

export async function renderOverview(host){
  host.innerHTML='';
  host.appendChild(el('h1',null,'Pregled'));
  const grid=el('div','a-stats');host.appendChild(grid);
  const stat=(label,val,href)=>{
    const c=href?el('a','a-stat'):el('div','a-stat');if(href)c.href=href;
    c.appendChild(el('b',null,String(val)));c.appendChild(el('span',null,label));grid.appendChild(c);
  };
  try{
    const cnt=async q=>(await getCountFromServer(q)).data().count;
    const A=collection(db,'articles'),C=collection(db,'comments'),U=collection(db,'users');
    const [pub,dr,com,rep,hid,usr]=await Promise.all([
      cnt(query(A,where('status','==','published'))),
      cnt(query(A,where('status','==','draft'))),
      cnt(query(C,where('status','==','visible'))),
      cnt(query(C,where('reports','>',0))),
      cnt(query(C,where('status','==','hidden'))),
      cnt(U)
    ]);
    stat('objavljenih člankov',pub,'#/clanki');
    stat('osnutkov',dr,'#/clanki');
    stat('komentarjev',com,'#/komentarji');
    stat('prijavljenih komentarjev',rep,'#/komentarji?f=prijavljeni');
    stat('skritih komentarjev',hid,'#/komentarji?f=skriti');
    stat('registriranih bralcev',usr,'#/uporabniki');
  }catch(e){console.warn(e);grid.appendChild(el('p','a-dim','Števil ni bilo mogoče naložiti ('+(e.code||e.message)+'). Preveri Firestore pravila in indekse.'))}
  const q=el('div','a-actions');
  const n=el('a','btn solid','Nov članek');n.href='#/nov';q.appendChild(n);
  const l=el('a','btn','Uredi prvo stran');l.href='#/postavitev';q.appendChild(l);
  host.appendChild(q);
}

export async function renderArticles(host){
  host.innerHTML='';
  const bar=el('div','a-bar');bar.appendChild(el('h1',null,'Članki'));
  const n=el('a','btn solid','Nov članek');n.href='#/nov';bar.appendChild(n);host.appendChild(bar);

  const filt=el('div','a-filters');
  filt.innerHTML=`<label class="sr" for="fq">Iskanje</label><input class="in" id="fq" placeholder="Išči po naslovu">
  <label class="sr" for="fs">Stanje</label><select class="in" id="fs"><option value="">Vsa stanja</option><option value="published">Objavljeno</option><option value="draft">Osnutek</option></select>
  <label class="sr" for="fc">Rubrika</label><select class="in" id="fc"><option value="">Vse rubrike</option>${CATS.map(c=>`<option value="${c.slug}">${c.name}</option>`).join('')}</select>`;
  host.appendChild(filt);
  const tbl=el('div','a-table');host.appendChild(tbl);
  tbl.appendChild(el('p','a-dim','Nalagam …'));

  let all=[];
  try{all=await listArticles()}catch(e){console.warn(e);tbl.innerHTML='';tbl.appendChild(el('p','a-dim','Članki se niso naložili ('+(e.code||e.message)+').'));return}

  /** Gumb med klicem onemogočen; ob napaki opozori, sicer znova izriše tabelo. */
  async function act(btn,fn){
    btn.disabled=true;
    try{await fn();draw()}
    catch(e){console.warn(e);alert('Ni uspelo ('+(e.code||e.message)+').');btn.disabled=false}
  }
  function draw(){
    const q=filt.querySelector('#fq').value.toLowerCase(),s=filt.querySelector('#fs').value,c=filt.querySelector('#fc').value;
    const rows=all.filter(a=>(!q||(a.title||'').toLowerCase().includes(q))&&(!s||a.status===s)&&(!c||a.category===c));
    tbl.innerHTML='';
    if(!rows.length){
      const e=el('div','a-empty');
      e.appendChild(el('p',null,all.length?'Noben članek ne ustreza filtrom.':'Še ni člankov. Napiši prvega.'));
      if(!all.length){const b=el('a','btn solid','Nov članek');b.href='#/nov';e.appendChild(b)}
      tbl.appendChild(e);return;
    }
    const t=document.createElement('table');
    t.innerHTML='<thead><tr><th>Naslov</th><th>Rubrika</th><th>Stanje</th><th>Objava</th><th></th></tr></thead>';
    const tb=document.createElement('tbody');
    rows.forEach(a=>{
      const tr=document.createElement('tr');
      const td0=document.createElement('td');
      const lk=el('a','a-title',a.title||'(brez naslova)');lk.href='#/uredi/'+a.id;td0.appendChild(lk);tr.appendChild(td0);
      tr.appendChild(el('td',null,catName(a.category)||'—'));
      const tds=document.createElement('td');tds.appendChild(el('span','a-badge '+a.status,a.status==='published'?'Objavljeno':'Osnutek'));tr.appendChild(tds);
      tr.appendChild(el('td','a-dim nowrap',a.publishedAt?fmtDateTime(a.publishedAt):'—'));
      const ta=el('div','a-row-actions');
      const ed=el('a','btn small','Uredi');ed.href='#/uredi/'+a.id;ta.appendChild(ed);
      if(a.status==='published'){
        const v=el('a','btn small','Odpri');v.href=articleUrl(a);v.target='_blank';v.rel='noopener';ta.appendChild(v);
        const u=el('button','btn small','Umakni');
        u.addEventListener('click',()=>act(u,async()=>{await setStatus(a.id,'draft');a.status='draft'}));
        ta.appendChild(u);
      }else{
        const p=el('button','btn small solid','Objavi');
        p.addEventListener('click',()=>{
          if(!a.category){alert('Najprej izberi rubriko v urejevalniku.');return}
          act(p,async()=>{
            await setStatus(a.id,'published',a.publishedAt?{}:{publishedAt:serverTimestamp()});
            a.status='published';if(!a.publishedAt)a.publishedAt=new Date();
          });
        });
        ta.appendChild(p);
      }
      const d=el('button','btn small danger','Izbriši');
      d.addEventListener('click',()=>{
        if(!confirm('Res izbrišem članek »'+(a.title||'')+'«? Tega ni mogoče razveljaviti.'))return;
        act(d,async()=>{await removeArticle(a.id);all=all.filter(x=>x.id!==a.id)});
      });
      ta.appendChild(d);
      const td=document.createElement('td');td.appendChild(ta);
      tr.appendChild(td);tb.appendChild(tr);
    });
    t.appendChild(tb);tbl.appendChild(t);
  }
  filt.addEventListener('input',draw);draw();
}
