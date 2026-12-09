// Rubrike: dodajanje, preimenovanje, vrstni red, prikaz v glavi
import {el,CATS,slugify} from '../util.js';
import {db,collection,doc,setDoc,updateDoc,deleteDoc,serverTimestamp} from '../firebase.js';
import {loadCats} from '../data.js';

export async function renderCategories(host){
  host.innerHTML='';
  const bar=el('div','a-bar');bar.appendChild(el('h1',null,'Rubrike'));host.appendChild(bar);
  host.appendChild(el('p','a-dim','Dodaj rubrike po želji. S kljukico določiš, katere se pokažejo v glavi strani. Vse rubrike so na voljo pri pisanju člankov.'));
  let list=await loadCats(true);

  const add=el('form','a-box');
  add.innerHTML='<h3>Nova rubrika</h3><label class="f" for="cName">Ime</label><div class="a-addrow"><input class="in" id="cName" maxlength="30" autocomplete="off" placeholder="npr. Kripto"><button class="btn solid" type="submit">Dodaj</button></div><div class="msg" id="cMsg" role="status"></div>';
  host.appendChild(add);
  const box=el('div','a-box');host.appendChild(box);
  const msg=t=>{const m=add.querySelector('#cMsg');m.textContent=t||'';m.className='msg '+(t?'err':'')};

  add.addEventListener('submit',async e=>{
    e.preventDefault();msg('');
    const name=add.querySelector('#cName').value.trim();
    const slug=slugify(name);
    if(!name||!slug){msg('Vpiši ime rubrike.');return}
    if(list.some(c=>c.slug===slug)){msg('Taka rubrika že obstaja.');return}
    try{
      await setDoc(doc(db,'categories',slug),{name,slug,order:list.length?Math.max(...list.map(c=>c.order))+1:0,showInHeader:true,createdAt:serverTimestamp()});
      add.querySelector('#cName').value='';list=await loadCats(true);draw();
    }catch(err){console.warn(err);msg('Dodajanje ni uspelo ('+(err.code||err.message)+').')}
  });

  function draw(){
    box.innerHTML='';
    box.appendChild(el('h3',null,'Tvoje rubrike'));
    if(!list.length){box.appendChild(el('p','a-dim','Še ni rubrik. Dodaj prvo zgoraj.'));return}
    const ul=el('ul','a-cats');
    list.forEach((c,i)=>{
      const li=el('li');
      const inp=el('input','in');inp.value=c.name;inp.maxLength=30;inp.setAttribute('aria-label','Ime rubrike');
      inp.addEventListener('change',async()=>{
        const v=inp.value.trim();if(!v){inp.value=c.name;return}
        await updateDoc(doc(db,'categories',c.id),{name:v});c.name=v;await loadCats(true);
      });
      const lab=el('label','a-check');
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=c.showInHeader;
      cb.addEventListener('change',async()=>{await updateDoc(doc(db,'categories',c.id),{showInHeader:cb.checked});c.showInHeader=cb.checked;await loadCats(true)});
      lab.append(cb,document.createTextNode(' V glavi'));
      const mk=(t,l,fn,dis)=>{const b=el('button','a-ico',t);b.type='button';b.setAttribute('aria-label',l);b.disabled=!!dis;b.addEventListener('click',fn);return b};
      const swap=async j=>{
        const o=list[j];
        await Promise.all([updateDoc(doc(db,'categories',c.id),{order:o.order}),updateDoc(doc(db,'categories',o.id),{order:c.order})]);
        list=await loadCats(true);draw();
      };
      const del=el('button','btn small danger','Izbriši');
      del.addEventListener('click',async()=>{
        if(!confirm('Izbrišem rubriko »'+c.name+'«? Članki ostanejo, vendar nimajo več te rubrike.'))return;
        await deleteDoc(doc(db,'categories',c.id));list=await loadCats(true);draw();
      });
      li.append(inp,lab,mk('↑','Više',()=>swap(i-1),i===0),mk('↓','Niže',()=>swap(i+1),i===list.length-1),del);
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }
  draw();
}
