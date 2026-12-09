// Registrirani bralci
import {el,fmtDateTime} from '../util.js';
import {db,collection,getDocs,query,orderBy,limit,updateDoc,doc} from '../firebase.js';

export async function renderUsers(host){
  host.innerHTML='';
  const bar=el('div','a-bar');bar.appendChild(el('h1',null,'Uporabniki'));host.appendChild(bar);
  const box=el('div','a-table');host.appendChild(box);
  let users=[];
  try{users=(await getDocs(query(collection(db,'users'),orderBy('createdAt','desc'),limit(300)))).docs.map(d=>({...d.data(),id:d.id}))}
  catch(e){console.warn(e);box.appendChild(el('p','a-dim','Uporabnikov ni bilo mogoče naložiti ('+(e.code||e.message)+').'));return}
  if(!users.length){box.appendChild(el('div','a-empty','Še ni registriranih bralcev.'));return}
  const t=document.createElement('table');
  t.innerHTML='<thead><tr><th>Ime</th><th>E-pošta</th><th>Registracija</th><th>Komentiranje</th></tr></thead>';
  const tb=document.createElement('tbody');
  users.forEach(u=>{
    const tr=document.createElement('tr');
    tr.appendChild(el('td',null,u.displayName||'—'));
    tr.appendChild(el('td','a-dim',u.email||''));
    tr.appendChild(el('td','a-dim nowrap',fmtDateTime(u.createdAt)));
    const td=document.createElement('td');
    const b=el('button','btn small'+(u.banned?' danger':''),u.banned?'Blokiran: odblokiraj':'Dovoljeno: blokiraj');
    b.addEventListener('click',async()=>{
      if(!u.banned&&!confirm('Blokiram uporabnika '+(u.email||'')+'?'))return;
      b.disabled=true;
      try{
        await updateDoc(doc(db,'users',u.id),{banned:!u.banned});u.banned=!u.banned;
        b.textContent=u.banned?'Blokiran: odblokiraj':'Dovoljeno: blokiraj';b.className='btn small'+(u.banned?' danger':'');
      }catch(e){console.warn(e);alert('Ni uspelo ('+(e.code||e.message)+').')}
      b.disabled=false;
    });
    td.appendChild(b);tr.appendChild(td);tb.appendChild(tr);
  });
  t.appendChild(tb);box.appendChild(t);
}
