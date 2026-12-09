// Enkratni uvoz starih novic (zbirka »novice«) v nove članke
import {el,CATS,slugify} from '../util.js';
import {db,collection,getDocs,query,orderBy,deleteDoc,doc} from '../firebase.js';
import {listArticles,saveArticle,uniqueSlug,serverTimestamp} from './api.js';
import {sanitizeHTML} from '../sanitize.js';

export async function renderMigrate(host){
  host.innerHTML='';
  const bar=el('div','a-bar');bar.appendChild(el('h1',null,'Uvoz starih novic'));host.appendChild(bar);
  host.appendChild(el('p','a-dim','Prenese novice iz stare zbirke med članke, da se pokažejo v novem videzu. Uvoz lahko ponoviš: že uvožene preskoči.'));
  const box=el('div','a-box');host.appendChild(box);
  box.appendChild(el('p','a-dim','Nalagam …'));
  let old=[],imported=new Set();
  try{
    old=(await getDocs(query(collection(db,'novice'),orderBy('ts','desc')))).docs.map(d=>({...d.data(),id:d.id}));
    (await listArticles()).forEach(a=>{if(a.legacyId)imported.add(a.legacyId)});
  }catch(e){console.warn(e);box.innerHTML='';box.appendChild(el('p','a-dim','Nalaganje ni uspelo ('+(e.code||e.message)+').'));return}
  box.innerHTML='';
  let todo=old.filter(n=>!imported.has(n.id));
  box.appendChild(el('p',null,'Starih novic: '+old.length+'. Še neuvoženih: '+todo.length+'.'));
  if(!old.length)return;
  const lab=el('label','f','Rubrika za uvožene članke');lab.htmlFor='mCat';
  const sel=document.createElement('select');sel.id='mCat';sel.className='in';
  sel.innerHTML=CATS.map(c=>`<option value="${c.slug}">${c.name}</option>`).join('');
  box.append(lab,sel);
  const msg=el('div','msg');msg.setAttribute('role','status');
  const act=el('div','a-actions');
  const go=el('button','btn solid','Uvozi '+todo.length+' novic');go.disabled=!todo.length;
  go.addEventListener('click',async()=>{
    go.disabled=true;let n=0;
    for(const o of todo){
      try{
        const slug=await uniqueSlug(slugify(o.naslov)||'novica',null);
        await saveArticle(null,{
          title:o.naslov||'Brez naslova',slug,dek:o.dek||'',body:sanitizeHTML(o.body||''),category:sel.value,tags:[],author:'Uredništvo',status:'published',
          cover:o.slika?{url:o.slika,caption:'',credit:''}:null,audio:o.audio||null,publishedAt:o.ts||serverTimestamp(),legacyId:o.id
        });
        imported.add(o.id);n++;msg.className='msg';msg.textContent='Uvoženo: '+n+' / '+todo.length;
      }catch(e){
        console.warn(e);todo=todo.filter(x=>!imported.has(x.id));go.disabled=false;go.textContent='Uvozi '+todo.length+' novic';
        msg.className='msg err';msg.textContent='Napaka pri »'+(o.naslov||'')+'« ('+(e.code||e.message)+'). Uvoz ustavljen.';return;
      }
    }
    todo=[];go.textContent='Vse je uvoženo';
    msg.className='msg ok';msg.textContent='Končano. Uvoženo: '+n+'. Stare novice lahko zdaj izbrišeš.';
  });
  const wipe=el('button','btn danger','Izbriši stare novice');
  wipe.addEventListener('click',async()=>{
    if(todo.length&&!confirm('Še niso vse uvožene. Vseeno izbrišem stare novice?'))return;
    if(!confirm('Trajno izbrišem '+old.length+' starih novic?'))return;
    wipe.disabled=go.disabled=true;
    try{
      for(const o of old)await deleteDoc(doc(db,'novice',o.id));
      msg.className='msg ok';msg.textContent='Stare novice so izbrisane.';
    }catch(e){console.warn(e);msg.className='msg err';msg.textContent='Brisanje ni uspelo ('+(e.code||e.message)+').';wipe.disabled=false}
  });
  act.append(go,wipe);box.append(act,msg);
}
