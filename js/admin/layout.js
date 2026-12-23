// Urejanje postavitve prve strani
import {el,catName,relTime} from '../util.js';
import {db,doc,getDoc,setDoc,serverTimestamp} from '../firebase.js';
import {publishedList} from './api.js';
import {okInk,hashInk} from '../slika.js';

export async function renderLayout(host){
  host.innerHTML='';
  const bar=el('div','a-bar');bar.appendChild(el('h1',null,'Postavitev prve strani'));host.appendChild(bar);
  host.appendChild(el('p','a-dim','Izberi, kaj bralci vidijo na vrhu. Kar pustiš prazno, se samodejno zapolni z najnovejšimi članki.'));
  host.appendChild(el('p','a-dim','Za izbiro so na voljo objavljeni članki.'));

  let arts=[],cur={};
  try{
    [arts,cur]=await Promise.all([publishedList(150),getDoc(doc(db,'layout','home')).then(d=>d.exists()?d.data():{})]);
  }catch(e){console.warn(e);host.appendChild(el('p','a-dim','Nalaganje ni uspelo ('+(e.code||e.message)+').'));return}
  const byId=new Map(arts.map(a=>[a.id,a]));
  const st={
    breaking:cur.breaking&&byId.has(cur.breaking)?cur.breaking:'',
    hero:cur.hero&&byId.has(cur.hero)?cur.hero:'',
    featured:(cur.featured||[]).filter(i=>byId.has(i)).slice(0,4),
    picks:(cur.picks||[]).filter(i=>byId.has(i)).slice(0,3)
  };

  const wrap=el('div','lay');host.appendChild(wrap);
  const left=el('div','lay-left'),right=el('aside','lay-prev');
  wrap.append(left,right);

  function single(label,hint,key){
    const b=el('div','a-box');b.appendChild(el('h3',null,label));
    if(hint)b.appendChild(el('div','a-hint',hint));
    const s=document.createElement('select');s.className='in';s.setAttribute('aria-label',label);
    s.innerHTML='<option value="">Samodejno / brez</option>';
    arts.forEach(a=>{const o=document.createElement('option');o.value=a.id;o.textContent=a.title;s.appendChild(o)});
    s.value=st[key];
    s.addEventListener('change',()=>{st[key]=s.value;preview()});
    b.appendChild(s);left.appendChild(b);
  }
  function multi(label,hint,key,max){
    const b=el('div','a-box');b.appendChild(el('h3',null,label+' (do '+max+')'));
    if(hint)b.appendChild(el('div','a-hint',hint));
    const ul=el('ol','a-order');b.appendChild(ul);
    const add=document.createElement('select');add.className='in';add.setAttribute('aria-label','Dodaj: '+label);
    function draw(){
      ul.innerHTML='';
      st[key].forEach((id,i)=>{
        const a=byId.get(id);const li=el('li');
        li.appendChild(el('span','t',a.title));
        const mk=(txt,lbl,fn,dis)=>{const x=el('button','a-ico',txt);x.type='button';x.setAttribute('aria-label',lbl);x.disabled=!!dis;x.addEventListener('click',fn);li.appendChild(x)};
        mk('↑','Premakni više',()=>{[st[key][i-1],st[key][i]]=[st[key][i],st[key][i-1]];draw();preview()},i===0);
        mk('↓','Premakni niže',()=>{[st[key][i+1],st[key][i]]=[st[key][i],st[key][i+1]];draw();preview()},i===st[key].length-1);
        mk('✕','Odstrani',()=>{st[key].splice(i,1);draw();preview()});
        ul.appendChild(li);
      });
      if(!st[key].length)ul.appendChild(el('li','a-dim','Samodejno: najnovejši članki.'));
      add.innerHTML='<option value="">Dodaj članek …</option>';
      arts.filter(a=>!st[key].includes(a.id)).forEach(a=>{const o=document.createElement('option');o.value=a.id;o.textContent=a.title;add.appendChild(o)});
      add.hidden=st[key].length>=max;
    }
    add.addEventListener('change',()=>{if(add.value&&st[key].length<max){st[key].push(add.value);draw();preview()}});
    b.appendChild(add);left.appendChild(b);draw();
  }
  single('Udarno','Rožnata vrstica na samem vrhu strani. Pusti prazno, če ni nič nujnega.','breaking');
  single('Glavna novica','Velik naslov in cela slika na barvnem pasu na vrhu.','hero');
  multi('Izpostavljeno','Prve plošče pod glavno novico, v tem vrstnem redu. Širino določi oblika slike.','featured',4);
  multi('Urednik priporoča','Trije izbrani članki.','picks',3);

  const act=el('div','a-actions');
  const save=el('button','btn solid','Shrani postavitev');save.type='button';
  const msg=el('div','msg');msg.setAttribute('role','status');
  const view=el('a','btn','Odpri prvo stran');view.href='/';view.target='_blank';view.rel='noopener';
  act.append(save,view);left.append(act,msg);
  save.addEventListener('click',async()=>{
    save.disabled=true;msg.className='msg';msg.textContent='Shranjujem …';
    try{
      await setDoc(doc(db,'layout','home'),{breaking:st.breaking||null,hero:st.hero||null,featured:st.featured,picks:st.picks,updatedAt:serverTimestamp()});
      msg.className='msg ok';msg.textContent='Shranjeno. Prva stran je posodobljena.';
    }catch(e){console.warn(e);msg.className='msg err';msg.textContent='Shranjevanje ni uspelo ('+(e.code||e.message)+').'}
    save.disabled=false;
  });

  function preview(){
    right.innerHTML='';
    right.appendChild(el('h3',null,'Tako bo izgledalo'));
    const mini=el('div','mini');right.appendChild(mini);
    const used=new Set();
    const heroA=byId.get(st.hero)||arts[0];
    if(st.breaking&&byId.get(st.breaking)){const b=el('div','m-break','Udarno: '+byId.get(st.breaking).title);mini.appendChild(b)}
    if(heroA){used.add(heroA.id);const h=el('div','m-hero ink-'+(okInk(heroA.ink)||hashInk(heroA)));h.appendChild(el('small',null,catName(heroA.category)||'Novice'));h.appendChild(el('b',null,heroA.title));mini.appendChild(h)}
    // enako kot v js/home.js: šest plošč, nato kratke novice
    let feat=st.featured.map(i=>byId.get(i)).filter(a=>!used.has(a.id));
    feat=feat.concat(arts.filter(a=>!used.has(a.id)&&!feat.includes(a))).slice(0,6);
    feat.forEach(a=>used.add(a.id));
    const f=el('div','m-feat');
    feat.forEach(a=>{const x=el('div','m-small ink-'+(okInk(a.ink)||hashInk(a)));x.textContent=a.title;f.appendChild(x)});
    mini.appendChild(f);
    const more=arts.filter(a=>!used.has(a.id)).slice(0,7);
    if(more.length>=4){const now=el('div','m-now');now.appendChild(el('small',null,'Še na hitro'));more.slice(0,3).forEach(a=>now.appendChild(el('span',null,a.title)));mini.appendChild(now)}
    if(st.picks.length){
      const p=el('div','m-picks');p.appendChild(el('small',null,'Urednik priporoča'));
      st.picks.forEach(i=>p.appendChild(el('span',null,byId.get(i).title)));mini.appendChild(p);
    }
  }
  preview();
}
