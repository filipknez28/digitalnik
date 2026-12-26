// Vprašanja bralcev: pregled, osnutek članka iz vprašanja in izbris (strežnik: api/bralci.mjs)
import {el,esc,fmtDateTime} from '../util.js';
import {ASK_TAG,clip} from '../render.mjs';
import {server,saveArticle,uniqueSlug} from './api.js';
import {head,btn,link,toast} from './ui.js';

const api=(delo,data)=>server('/api/bralci',{delo,...data});
export const newQuestions=()=>api('stevilo').then(r=>r.n);

export async function renderQuestions(page,{user}){
  page.append(head('Vprašanja',link('Odpri na strani','/vprasaj','btn',true)),
    el('p','a-dim',`Vprašanja, ki jih bralci pošljejo na strani Vprašaj Digitalnik. »Napiši članek« naredi osnutek z oznako »${ASK_TAG}«; ko ga objaviš, se pokaže tudi na tisti strani. E-naslovov ne objavljaj. Vprašanja se po enem letu izbrišejo sama.`));
  const box=el('div');page.append(box);
  let list=(await api('vprasanja')).list;
  async function write(x){
    const title=clip(x.text.replace(/\s+/g,' '),130),quote=x.text.split(/\n+/).map(p=>`<p>${esc(p)}</p>`).join('');
    const a=await saveArticle(null,{title,slug:await uniqueSlug(title),dek:'',status:'draft',body:`<blockquote>${quote}</blockquote>${x.name?`<p>Vprašanje: ${esc(x.name)}</p>`:''}<p></p>`,
      tags:[ASK_TAG],author:user.displayName||'Uredništvo',category:'',label:'',cover:null,publishedAt:null});
    await api('oznaci',{id:x.id,clanek:a.id}).catch(e=>{console.warn(e);toast('Osnutek je narejen, vprašanje pa ni označeno.','err')});
    location.hash='#/uredi/'+a.id;
  }
  function card(x){
    const b=el('article','a-comment'),top=el('div','a-ctop'),acts=el('div','a-row-actions'),done=x.state==='clanek';
    top.append(el('span','a-badge '+(done?'published':'flag'),done?'Članek':'Novo'),el('b',null,x.name||'Brez imena'),el('span','a-dim',fmtDateTime(x.at)));
    acts.append(...(done&&x.article?[link('Odpri članek','#/uredi/'+x.article,'btn small')]:[btn('Napiši članek','small solid',()=>write(x))]),
      ...(x.mail?[link('Odgovori po e-pošti',`mailto:${encodeURIComponent(x.mail)}?subject=${encodeURIComponent('Tvoje vprašanje za Digitalnik')}&body=${encodeURIComponent('\n\n> '+x.text.replace(/\n/g,'\n> '))}`,'btn small')]:[]),
      btn('Izbriši','small danger',async()=>{if(!confirm('Vprašanje izbrišem za vedno?'))return;await api('brisi',{id:x.id});list=list.filter(y=>y!==x);draw();toast('Izbrisano.')}));
    b.append(top,el('p','a-ctext',x.text),acts);return b;
  }
  function draw(){box.replaceChildren(...(list.length?list.map(card):[el('div','a-empty','Vprašanj še ni.')]))}
  draw();
}
