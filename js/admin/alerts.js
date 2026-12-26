// Gumb, ki na tej napravi vklopi ali izklopi obvestila o prijavljenih komentarjih (Web Push, strežnik: api/obvestila.mjs)
import {btn,toast} from './ui.js';
import {server} from './api.js';

const worker=()=>navigator.serviceWorker.getRegistration('/admin');
const current=async()=>{const r=await worker();return r?r.pushManager.getSubscription():null};
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));

async function on(){
  if(await Notification.requestPermission()!=='granted')throw new Error('Brskalnik obvestil ne dovoli. Vklopi jih v nastavitvah strani (ikona ob naslovu).');
  const {key}=await server('/api/obvestila',{delo:'kljuc'});
  await navigator.serviceWorker.register('/obvestila.js',{scope:'/admin'});
  const r=await worker();
  // naročiti se je mogoče šele, ko skripta teče
  if(!r.active)await new Promise(ok=>{const w=r.installing||r.waiting;w.addEventListener('statechange',()=>{if(w.state==='activated')ok()})});
  const s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(key)});
  try{await server('/api/obvestila',{delo:'vklopi',naslov:s.endpoint})}catch(e){await s.unsubscribe();throw e}
}
async function off(s){
  await server('/api/obvestila',{delo:'izklopi',naslov:s.endpoint});
  await s.unsubscribe();
}
export function alertButton(){
  const b=btn('Obveščaj me o prijavah','small',async()=>{
    if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window))
      throw new Error('Ta brskalnik obvestil ne podpira. Na iPhonu stran najprej dodaj na začetni zaslon in jo odpri od tam.');
    const s=await current();
    if(s){await off(s);toast('Obvestila na tej napravi so izklopljena.')}
    else{await on();toast('Ko bralec prijavi komentar, dobiš obvestilo na to napravo.')}
    draw(!s);
  });
  const draw=v=>{b.textContent=v?'Izklopi obvestila':'Obveščaj me o prijavah'};
  if('serviceWorker' in navigator)current().then(s=>draw(!!s)).catch(()=>{});
  return b;
}
