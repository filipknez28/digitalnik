// Pravne strani: vstavi podatke izdajatelja. Osnova je js/site.js, spremeniš jih v Nadzorna plošča → Nastavitve.
import {SITE} from './site.js';
import {shell,shellReady} from './shell.js';

function fill(site){
  const p=(site&&site.publisher)||{},v={izdajatelj:p.name||SITE.izdajatelj,naslov:p.address||SITE.naslov,email:p.email||SITE.email,stetje:!!(site&&site.stats)};
  document.querySelectorAll('[data-opt]').forEach(o=>{o.hidden=!v[o.dataset.opt]}); // neobvezni podatki se skrijejo skupaj z ločilom, odstavek o štetju ogledov pa, dokler je izklopljeno
  document.querySelectorAll('[data-site]').forEach(e=>{e.textContent=v[e.dataset.site]||''});
}
document.querySelectorAll('[data-datum]').forEach(e=>{e.textContent=SITE.datum});
fill(shell.site);
shellReady.then(s=>fill(s.site));
