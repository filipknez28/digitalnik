// Novičnik: pošiljanje prek storitve Resend (en klic HTTP, brez paketov) in podpisane povezave v sporočilih.
// Naročniki in pisma so v naši bazi; ponudnika zamenjaš tako, da popraviš samo funkcijo post().
import crypto from 'node:crypto';
import {getDoc,commit,timed,sha256} from './_db.mjs';
import {WRITES} from './_index.mjs';
import {ORIGIN} from '../js/render.mjs';

const FROM=process.env.NOVICNIK_OD||'Digitalnik <novice@digitalnik.top>';
/** Ali je ključ za pošiljanje nastavljen (RESEND_API_KEY, glej README). */
export const ready=()=>!!process.env.RESEND_API_KEY;
/** Obrazec se pokaže, ko pošiljanje deluje; v predogledih vej vedno, da se vidi videz. */
export const open=site=>(ready()||!WRITES)&&site.newsletter!==false&&site.newsletter!=='';

export const EMAIL=/^[^\s@<>"',;:\\()[\]]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
export const clean=s=>{const m=typeof s==='string'?s.trim().toLowerCase():'';return m.length<=200&&EMAIL.test(m)?m:''};
export const idOf=email=>sha256('novicnik:'+email).slice(0,40);

let key='';
async function secret(){
  if(key)return key;
  const d=await getDoc('sistem/novicnik');
  if(d)return key=d.kljuc;
  const k=crypto.randomBytes(32).toString('hex');
  try{await commit([{path:'sistem/novicnik',create:true,data:{kljuc:k}}]);return key=k}
  catch(e){const other=await getDoc('sistem/novicnik');if(other)return key=other.kljuc;throw e} // hkrati ga je naredil drug strežnik
}
/** Podpis povezave; delo: potrdi ali odjava. Povezave za odjavo v starih pismih veljajo, dokler je ključ v bazi. */
const sign=(k,delo,id)=>crypto.createHmac('sha256',k).update(delo+':'+id).digest('hex').slice(0,40);
/** Vrne funkcijo (delo,id) → naslov povezave. */
export async function linker(){const k=await secret();return (delo,id)=>`${ORIGIN}/novicnik?delo=${delo}&id=${id}&z=${sign(k,delo,id)}`}
export async function valid(delo,id,z){
  if(!/^(potrdi|odjava)$/.test(delo)||!/^[0-9a-f]{40}$/.test(id)||!/^[0-9a-f]{40}$/.test(z))return false;
  return crypto.timingSafeEqual(Buffer.from(z),Buffer.from(sign(await secret(),delo,id)));
}

/** Povezava do načrtovanega članka, ki jo dobijo samo naročniki; ob objavi vodi na običajen naslov. */
export async function early(a){return `${ORIGIN}/clanek/${a.slug}?prej=${a.id}.${sign(await secret(),'prej',a.id)}`}
export async function isEarly(id,z){return crypto.timingSafeEqual(Buffer.from(z),Buffer.from(sign(await secret(),'prej',id)))}

/** Pošlje do 100 sporočil [{to,subject,html,text,reply,off}]. Isti ključ once v enem dnevu ne pošlje dvakrat.
    Vrne '' ob uspehu, sicer razlog: kvota, nastavitev ali zacasno. */
export async function post(list,once){
  const r=await timed('https://api.resend.com/emails/batch',{method:'POST',
    headers:{authorization:'Bearer '+process.env.RESEND_API_KEY,'content-type':'application/json',...(once?{'idempotency-key':once}:{})},
    body:JSON.stringify(list.map(m=>({from:FROM,to:[m.to],subject:m.subject,html:m.html,text:m.text,...(m.reply?{reply_to:m.reply}:{}),
      ...(m.off?{headers:{'List-Unsubscribe':`<${m.off}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}}:{})})))},12000)
    .catch(e=>{console.warn('pošta:',e.message);return null});
  if(!r)return 'zacasno';
  if(r.ok)return '';
  const e=await r.json().catch(()=>({}));
  if(e.name==='invalid_idempotent_request')return ''; // ta skupina je že bila sprejeta, le seznam se je medtem spremenil
  console.warn('pošta:',r.status,e.name,e.message);
  return /quota/.test(e.name||'')?'kvota':r.status===429||r.status===409||r.status>=500?'zacasno':'nastavitev';
}
