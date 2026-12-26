// Urejevalnik: polja za oceno izdelka in primerjavo dveh izdelkov (prikaz: js/boxes.mjs)
import {el} from '../util.js';
import {lines,score,scoreText} from '../boxes.mjs';
import {upload} from '../upload.js';
import {btn,field,toast,errText} from './ui.js';

const pair=(...n)=>{const d=el('div','a-fields');d.append(...n);return d};

/** Ocena: {node,get,set}. get vrne zapis za bazo ali null, če je vse prazno. */
export function mountReview(){
  const F={
    name:field({label:'Izdelek',max:120,placeholder:'npr. Samsung Galaxy S26'}),
    score:field({label:'Ocena od 1 do 10',max:4,placeholder:'npr. 8,5',hint:'Na pol točke natančno.'}),
    price:field({label:'Cena',max:60,placeholder:'npr. 899 €'}),
    pros:field({label:'Prednosti (vsaka v svojo vrstico)',type:'textarea',rows:4,max:2000}),
    cons:field({label:'Slabosti (vsaka v svojo vrstico)',type:'textarea',rows:4,max:2000}),
    verdict:field({label:'Sklep (en ali dva stavka)',type:'textarea',rows:2,max:400})
  },node=el('div');
  F.score.input.inputMode='decimal';
  F.score.input.addEventListener('blur',()=>{const n=score(F.score.value);if(n)F.score.value=scoreText(n)});
  node.append(pair(F.name.node,F.score.node,F.price.node),pair(F.pros.node,F.cons.node),F.verdict.node);
  return {node,
    get(){
      const r={cons:lines(F.cons.value),name:F.name.value,price:F.price.value,pros:lines(F.pros.value),score:score(F.score.value),verdict:F.verdict.value};
      return r.name||r.score||r.price||r.verdict||r.pros.length||r.cons.length?r:null;
    },
    set(r){r=r||{};for(const k of ['name','price','verdict'])F[k].value=r[k];F.score.value=r.score?scoreText(r.score):'';F.pros.value=lines(r.pros).join('\n');F.cons.value=lines(r.cons).join('\n')}
  };
}

/** Primerjava: {node,get,set}. onInput pokliče ob spremembah, ki niso tipkanje; onLoad(±1) med nalaganjem slike. */
export function mountCompare({onInput,onLoad}){
  const node=el('div'),sides=el('div','a-fields'),table=el('div','cmp');let img={a:null,b:null},rows=[];
  const names={a:field({label:'Prvi izdelek',max:80}),b:field({label:'Drugi izdelek',max:80})},pics={};
  const verdict=field({label:'Kateri je za koga (en ali dva stavka)',type:'textarea',rows:2,max:400});
  for(const k of ['a','b']){
    const box=el('div'),pic=pics[k]=el('div','cmp-img'),f=el('input');f.type='file';f.accept='image/*';f.hidden=true;
    f.addEventListener('change',async()=>{
      const x=f.files[0];f.value='';if(!x)return;
      onLoad(1);pic.replaceChildren(el('span','a-dim','Nalagam sliko …'));
      try{const u=await upload(x,'slika',{max:1200});img[k]={h:u.h,url:u.url,w:u.w}}catch(e){toast(errText(e),'err')}
      onLoad(-1);paint(k);onInput();
    });
    pic.pick=()=>f.click();box.append(names[k].node,pic,f);sides.append(box);
  }
  function paint(k){
    const i=img[k];
    if(!i){pics[k].replaceChildren(btn('Dodaj sliko','small',pics[k].pick));return}
    const p=el('img');p.src=i.url;p.alt='';pics[k].replaceChildren(p,btn('Odstrani','small',()=>{img[k]=null;paint(k);onInput()}));
  }
  function row(r={}){
    const d=el('div','cmp-row'),inp=(l,v,max)=>{const i=el('input','in');i.value=v||'';i.maxLength=max;i.placeholder=l;i.setAttribute('aria-label',l);return i};
    const x={d,k:inp('Kaj (npr. Zaslon)',r.k,80),a:inp('Prvi',r.a,200),b:inp('Drugi',r.b,200),win:el('select','in')};
    x.win.setAttribute('aria-label','Kateri je boljši');[['','Izenačeno'],['a','Boljši prvi'],['b','Boljši drugi']].forEach(([v,t])=>{const o=el('option',null,t);o.value=v;x.win.append(o)});x.win.value=/^[ab]$/.test(r.win)?r.win:'';
    d.append(x.k,x.a,x.b,x.win,btn('✕','ico',()=>{rows=rows.filter(y=>y!==x);d.remove();onInput()},'Odstrani vrstico'));
    x.k.addEventListener('paste',e=>{ // več vrstic iz Excela ali Google Preglednic: kaj, prvi, drugi
      const t=e.clipboardData.getData('text/plain').replace(/\r/g,'').split('\n').filter(l=>l.includes('\t')).map(l=>l.split('\t').map(c=>c.trim()));
      if(!t.length)return;
      e.preventDefault();const add=t.slice(0,40-rows.length+1).map(([k,a,b])=>row({k,a,b}));
      if(!add.length)return;
      d.after(...add.map(y=>y.d));rows.splice(rows.indexOf(x)+1,0,...add);
      if(!x.k.value&&!x.a.value&&!x.b.value){rows=rows.filter(y=>y!==x);d.remove()}
      onInput();
    });
    return x;
  }
  const add=btn('Dodaj vrstico','small',()=>{if(rows.length>=40)throw new Error('V primerjavi je lahko največ 40 vrstic.');const x=row();rows.push(x);table.append(x.d);x.k.focus()});
  node.append(sides,el('span','f-label','Podatki'),table,add,el('p','a-hint','Vrstice lahko tudi prilepiš iz Excela: v prvo polje prilepi tri stolpce (podatek, prvi, drugi).'),verdict.node);
  return {node,
    get(){
      const l=rows.map(x=>({a:x.a.value.trim(),b:x.b.value.trim(),k:x.k.value.trim(),win:x.win.value})).filter(r=>r.k||r.a||r.b);
      const c={a:{img:img.a,name:names.a.value},b:{img:img.b,name:names.b.value},rows:l,verdict:verdict.value};
      return c.a.name||c.b.name||img.a||img.b||l.length||c.verdict?c:null;
    },
    set(c){
      c=c||{};const pic=i=>i&&i.url?{h:i.h||0,url:i.url,w:i.w||0}:null;
      for(const k of ['a','b']){names[k].value=(c[k]||{}).name;img[k]=pic((c[k]||{}).img);paint(k)}
      verdict.value=c.verdict;rows=(c.rows&&c.rows.length?c.rows:[{},{},{}]).map(row);table.replaceChildren(...rows.map(x=>x.d));
    }
  };
}
