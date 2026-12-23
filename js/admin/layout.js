// Postavitev prve strani: udarno, glavna novica, izpostavljeni članki in priporočila, s pravim predogledom
import {el,CATS,relTime} from '../util.js';
import {home} from '../render.mjs';
import {db,doc,setDoc,one,ms,site,changed,listArticles,Timestamp,serverTimestamp} from './api.js';
import {head,btn,link,field,busy,pick,articles,frame,sizes,toast} from './ui.js';
import {localInput} from './editor.js';

const HOUR=36e5;
export async function renderLayout(page,{guard}){
  page.append(head('Prva stran',link('Odpri prvo stran','/','btn',true)),el('p','a-dim','Izberi, kaj je na vrhu. Kar pustiš prazno, se samo zapolni z najnovejšimi članki.'));
  const [cur,items,plan]=await Promise.all([one('layout/home').then(d=>d||{}),articles('',300),listArticles('nacrtovano').then(r=>r.rows)]);
  const all=new Map([...plan,...items].map(a=>[a.id,a]));
  const until=t=>t&&ms(t)>Date.now()?localInput(t):'',over=t=>t&&ms(t)<=Date.now();
  const st={breaking:over(cur.breakingUntil)?'':cur.breaking||'',breakingUntil:until(cur.breakingUntil),hero:over(cur.heroUntil)?'':cur.hero||'',heroUntil:until(cur.heroUntil),
    featured:[...(cur.featured||[])],picks:[...(cur.picks||[])]};
  // članek, ki ga ni več, iz izbora odpade
  for(const k of ['breaking','hero'])if(!all.has(st[k]))st[k]='';
  for(const k of ['featured','picks'])st[k]=st[k].filter(i=>all.has(i));
  let clean=JSON.stringify(st);guard(()=>JSON.stringify(st)!==clean);

  const wrap=el('div','lay'),left=el('div'),right=el('aside','lay-prev'),view=el('div','lay-view');
  right.append(sizes(view),view);wrap.append(left,right);page.append(wrap);
  const box=(title,hint)=>{const b=el('section','a-box');b.append(el('h2','a-h',title),el('p','a-hint',hint));left.append(b);return b};
  const label=a=>{const s=el('span','t',a.title);if(ms(a.publishedAt)>Date.now())s.append(el('span','a-dim',' · od '+relTime(a.publishedAt)));return s};
  const choose=async title=>{const a=await pick(title,plan);if(a)all.set(a.id,a);return a};

  function single(title,hint,key,hours){
    const b=box(title,hint),row=el('div','a-order'),end=field({label:'Prikazuj do',type:'datetime-local',hint:'Prazno pomeni, dokler ne spremeniš.'});b.append(row,end.node);
    end.input.addEventListener('change',()=>{st[key+'Until']=end.value;draw()});
    const paint=()=>{
      const a=all.get(st[key]);end.node.hidden=!a;end.value=st[key+'Until'];
      row.replaceChildren(...(a?[label(a),btn('Zamenjaj','small',set),btn('✕','ico',()=>{st[key]=st[key+'Until']='';paint();draw()},'Odstrani')]:[el('span','t a-dim',key==='hero'?'Samodejno: najnovejši članek.':'Ni izbrano.'),btn('Izberi','small',set)]));
    };
    const set=async()=>{const a=await choose(title);if(!a)return;st[key]=a.id;if(hours&&!st[key+'Until'])st[key+'Until']=localInput(new Date(Math.max(Date.now(),ms(a.publishedAt))+hours*HOUR));paint();draw()};
    paint();
  }
  function multi(title,hint,key,max){
    const b=box(title,hint),ul=el('ol','a-orders'),add=btn('Dodaj članek','small',async()=>{const a=await choose(title);if(!a)return;if(st[key].includes(a.id)){toast('Ta članek je že izbran.');return}st[key].push(a.id);paint();draw()});b.append(ul,add);
    const paint=()=>{
      const l=st[key],go=(i,j)=>{[l[i],l[j]]=[l[j],l[i]];paint();draw()};
      ul.replaceChildren(...(l.length?l.map((id,i)=>{
        const li=el('li','a-order'),up=btn('↑','ico',()=>go(i,i-1),'Premakni više'),dn=btn('↓','ico',()=>go(i,i+1),'Premakni niže');up.disabled=!i;dn.disabled=i===l.length-1;
        li.append(label(all.get(id)),up,dn,btn('✕','ico',()=>{l.splice(i,1);paint();draw()},'Odstrani'));return li;
      }):[el('li','a-dim',key==='featured'?'Samodejno: najnovejši članki.':'Ni izbrano, zato razdelka ni.')]));
      add.hidden=l.length>=max;
    };
    paint();
  }
  single('Udarno','Rožnata vrstica čisto na vrhu, za nujne novice. Po enem dnevu izgine sama.','breaking',24);
  single('Glavna novica','Največji naslov in slika.','hero');
  multi('Izpostavljeno','Do šest člankov takoj pod glavno novico, v tem vrstnem redu.','featured',6);
  multi('Urednik priporoča','Do trije članki v svojem razdelku.','picks',3);

  const save=btn('Shrani postavitev','solid',async()=>{
    const t=v=>v?Timestamp.fromDate(new Date(v)):null;
    await setDoc(doc(db,'layout','home'),{breaking:st.breaking||null,breakingUntil:t(st.breakingUntil),hero:st.hero||null,heroUntil:t(st.heroUntil),featured:st.featured,picks:st.picks,updatedAt:serverTimestamp()});
    clean=JSON.stringify(st);await changed();toast('Prva stran je shranjena.');
  }),row=el('div','a-actions');row.append(save);left.append(row);

  let timer=0;
  function draw(){ // predogled nariše ista koda kot pravo stran
    clearTimeout(timer);timer=setTimeout(()=>{
      const h=home({items,home:st},{cats:CATS,now:Date.now()}),f=frame(`${h.breaking}<main class="wrap">${`<div id="hero">${h.hero}</div>`}${h.rest}</main>`,'Predogled prve strani');
      view.replaceChildren(f);
    },150);
  }
  draw();
}
