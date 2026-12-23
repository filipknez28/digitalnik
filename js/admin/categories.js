// Rubrike: dodajanje, ime, opis, vrstni red, prikaz v glavi in izbris s selitvijo člankov
import {el,CATS,slugify,sklon} from '../util.js';
import {db,doc,collection,setDoc,updateDoc,deleteDoc,where,many,serverTimestamp,writeBatch,loadCats,changed,site,saveSite,inBatches} from './api.js';
import {head,btn,field,busy,ask,toast,errText} from './ui.js';

const START=['AI','Telefoni','Igre','Internet'];
const ref=id=>doc(db,'categories',id);

export async function renderCategories(page){
  page.append(head('Rubrike'),el('p','a-dim','Rubrike so v meniju, v nogi in na naslovnici. V glavi naj jih bo največ šest, da ostane pregledna.'));
  const add=el('form','a-box'),name=field({label:'Nova rubrika',max:30,placeholder:'npr. Kripto'}),go=el('button','btn solid','Dodaj'),msg=el('div','msg'),box=el('div','a-box');
  msg.setAttribute('role','status');go.type='submit';name.node.append(go);name.node.classList.add('a-addrow');add.append(name.node,msg);page.append(add,box);
  const say=t=>{msg.className='msg err';msg.textContent=t||''};

  async function create(names){
    let order=CATS.length?Math.max(...CATS.map(c=>c.order||0))+1:0;
    const b=writeBatch(db),slugs=names.map(slugify);
    names.forEach((n,i)=>b.set(ref(slugs[i]),{name:n,slug:slugs[i],desc:'',order:order++,showInHeader:true,createdAt:serverTimestamp()}));
    await b.commit();
    const s=await site(); // rubrika z imenom nekdanje ne sme več preusmerjati drugam
    if(s.redirects&&slugs.some(x=>x in s.redirects))await saveSite({redirects:Object.fromEntries(Object.entries(s.redirects).filter(([k])=>!slugs.includes(k)))});
    await loadCats();await changed();draw();
  }
  add.addEventListener('submit',e=>{
    e.preventDefault();say();
    const n=name.value,s=slugify(n);
    if(!s)return say('Vpiši ime rubrike.');
    if(CATS.some(c=>c.slug===s))return say('Taka rubrika že obstaja.');
    busy(go,async()=>{await create([n]);name.value='';name.input.focus()});
  });

  const save=async(c,data)=>{await updateDoc(ref(c.id),data);Object.assign(c,data);await changed()};
  function draw(){
    box.replaceChildren(el('h2','a-h','Tvoje rubrike'));
    if(!CATS.length){box.append(el('p','a-dim','Rubrik še ni.'),btn('Dodaj AI, Telefoni, Igre in Internet','',()=>create(START)));return}
    const ul=el('ul','a-cats');ul.append(...CATS.map(row));box.append(ul);
  }
  function row(c,i){
    const li=el('li'),n=el('input','in'),d=el('input','in'),l=el('label','a-check'),k=el('input'),ops=el('div','a-row-actions');
    n.value=c.name;n.maxLength=30;n.setAttribute('aria-label','Ime rubrike');
    d.value=c.desc||'';d.maxLength=160;d.placeholder='Opis (na strani rubrike in v Googlu)';d.setAttribute('aria-label','Opis rubrike '+c.name);
    const live=(i,key,need)=>i.addEventListener('change',()=>busy(i,async()=>{const v=i.value.trim();if(need&&!v){i.value=c[key];return}await save(c,{[key]:v});toast('Shranjeno.')}));
    live(n,'name',true);live(d,'desc');
    k.type='checkbox';k.checked=c.showInHeader;l.append(k,' V glavi');k.addEventListener('change',()=>busy(k,()=>save(c,{showInHeader:k.checked})));
    const swap=async j=>{ // vrstni red zapišemo na novo, da je pravilen tudi po izbrisih
      const l=[...CATS];[l[i],l[j]]=[l[j],l[i]];const b=writeBatch(db);l.forEach((x,o)=>b.update(ref(x.id),{order:o}));
      await b.commit();await loadCats();await changed();draw();
    };
    const up=btn('↑','ico',()=>swap(i-1),'Premakni više'),down=btn('↓','ico',()=>swap(i+1),'Premakni niže');up.disabled=!i;down.disabled=i===CATS.length-1;
    ops.append(up,down,btn('Izbriši','small danger',()=>remove(c)));
    li.append(n,d,l,ops);return li;
  }
  async function remove(c){
    const own=await many(collection(db,'articles'),where('category','==',c.slug)),l=own.filter(a=>a.status!=='version');
    const v=await ask({title:`Izbrišem rubriko »${c.name}«?`,danger:true,ok:'Izbriši rubriko',text:l.length?`V njej ${sklon(l.length,'je članek','sta članka','so članki','je člankov').replace(/^(\d+) (je|sta|so) /,'$2 $1 ')}. Ostanejo objavljeni, povezave na staro rubriko pa bodo preusmerjene.`:'V njej ni člankov.',
      fields:l.length?{to:{label:'Članke premakni v',type:'select',options:[['','Brez rubrike'],...CATS.filter(x=>x!==c).map(x=>[x.slug,x.name])]}}:{}});
    if(!v)return;
    const to=v.to||'';
    await inBatches(own,(b,a)=>b.update(doc(db,'articles',a.id),a.status==='version'?{category:to}:{category:to,updatedAt:serverTimestamp()}));
    const s=await site(),r={...(s.redirects||{}),[c.slug]:to};
    for(const k in r)if(r[k]===c.slug)r[k]=to; // starejše preusmeritve kažejo naravnost na novo rubriko
    await saveSite({redirects:r});
    await deleteDoc(ref(c.id));await loadCats();await changed();draw();toast('Rubrika je izbrisana.');
  }
  draw();
}
