// Pravne strani: vstavi podatke izdajatelja iz js/site.js; manjkajoče označi.
import {SITE} from './site.js';
document.querySelectorAll('[data-site]').forEach(e=>{
  const k=e.dataset.site,v=SITE[k];
  if(v)e.textContent=v;
  else{e.textContent='[dopolni: '+({izdajatelj:'ime izdajatelja',naslov:'naslov',email:'e-naslov',maticna:'matična št.'}[k]||k)+']';e.className='todo'}
});
document.querySelectorAll('[data-datum]').forEach(e=>e.textContent=SITE.datum);
