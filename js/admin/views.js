// Ogledi člankov: številke s strežnika (api/ogled.mjs) in prikaz na Pregledu
import {el,sklon} from '../util.js';
import {auth,site} from './api.js';
import {link} from './ui.js';

const num=n=>n.toLocaleString('sl-SI');
export const viewsText=n=>sklon(n,'ogled','ogleda','ogledi','ogledov').replace(/^\d+/,num(n));
const date=(d,opt={day:'numeric',month:'numeric'})=>new Date(d+'T12:00:00').toLocaleDateString('sl-SI',opt);

let seen=null;
/** {days:[[dan,število]×30],top:[{id,title,n}],all:{id:število}} ali null, če je štetje izklopljeno. Velja minuto. */
export async function views(){
  if(!(await site()).stats)return null;
  if(!seen||Date.now()-seen.t>6e4){
    const p=(async()=>{
      const r=await fetch('/api/ogled',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:await auth.currentUser.getIdToken()})});
      if(!r.ok)throw new Error('ogledi '+r.status);
      return r.json();
    })();
    seen={t:Date.now(),p};p.catch(()=>{seen=null});
  }
  return seen.p;
}

/** Stolpci za 30 dni: vrednost se pokaže ob prehodu z miško ali dotiku, vse so tudi v tabeli pod grafom. */
function chart(days){
  const max=Math.max(...days.map(d=>d[1])),at=days.findIndex(d=>d[1]===max);
  const f=el('figure','graf'),g=el('div','graf-okno'),tip=el('div','graf-opis'),cap=el('figcaption');
  g.setAttribute('role','img');g.setAttribute('aria-label',`Ogledi po dnevih, zadnjih 30 dni. Največ: ${viewsText(max)}, ${date(days[at][0])}.`);
  days.forEach(([,n],i)=>{
    const c=el('i');c.style.setProperty('--v',max?(n/max).toFixed(4):0);if(n)c.className='ima';
    if(i===at&&max){const b=el('b',null,num(n));b.className=i<3?'levo':i>26?'desno':'';c.append(b)}
    g.append(c);
  });
  tip.hidden=true;g.append(tip);
  const hide=()=>{tip.hidden=true;g.querySelector('.tu')?.classList.remove('tu')};
  const show=e=>{
    const r=g.getBoundingClientRect(),i=Math.min(29,Math.max(0,Math.floor((e.clientX-r.left)/r.width*30))),c=g.children[i];
    hide();c.classList.add('tu');tip.hidden=false;tip.replaceChildren(el('b',null,viewsText(days[i][1])),el('span',null,date(days[i][0],{weekday:'long',day:'numeric',month:'long'})));
    const w=tip.offsetWidth;tip.style.left=Math.min(r.width-w,Math.max(0,(i+.5)*r.width/30-w/2))+'px';
  };
  g.addEventListener('pointermove',show);g.addEventListener('pointerdown',show);g.addEventListener('pointerleave',hide);
  cap.append(el('span',null,date(days[0][0])),el('span',null,date(days[15][0])),el('span',null,'danes'));
  const t=el('details','graf-tabela'),tab=el('table'),body=el('tbody');
  tab.innerHTML='<thead><tr><th scope="col">Dan</th><th scope="col">Ogledi</th></tr></thead>';
  [...days].reverse().forEach(([d,n])=>{const tr=el('tr');tr.append(el('td',null,date(d,{weekday:'short',day:'numeric',month:'numeric'})),el('td',null,num(n)));body.append(tr)});
  tab.append(body);t.append(el('summary',null,'Po dnevih'),tab);f.append(g,cap,t);return f;
}
/** Razdelek na Pregledu. */
export async function viewsBox(role){
  const v=await views();
  if(!v&&role!=='admin')return null;
  const b=el('section','a-box');b.append(el('h2','a-h','Ogledi'));
  if(!v){const p=el('p','a-hint','Štetje ogledov je izklopljeno. Deluje brez piškotkov in brez podatkov o bralcih. ');p.append(link('Vklopi v nastavitvah','#/nastavitve','a-link'));b.append(p);return b}
  const total=n=>v.days.slice(-n).reduce((s,d)=>s+d[1],0),dl=el('dl','graf-stevila');
  [['Danes',1],['7 dni',7],['30 dni',30]].forEach(([t,n])=>{const d=el('div');d.append(el('dt',null,t),el('dd',null,num(total(n))));dl.append(d)});
  b.append(dl);
  if(!total(30)){b.append(el('p','a-hint','Ogledov še ni. Prvi se pokaže, ko je članek pri bralcu odprt osem sekund. Tvojih ogledov ne štejemo.'));return b}
  b.append(chart(v.days));
  if(v.top.length){
    const l=el('ol','a-list graf-naj');b.append(el('h3','a-h3','Najbolj brano v zadnjih 7 dneh'),l);
    v.top.forEach(a=>{const li=el('li');li.append(link(a.title||'(brez naslova)','#/uredi/'+a.id,'a-title'),el('span','a-dim',viewsText(a.n)));l.append(li)});
  }
  return b;
}
