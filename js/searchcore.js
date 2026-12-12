// Skupna logika iskanja (stran /iskanje in hitro iskanje v glavi).
// Iščemo po naslovu, povzetku in oznakah med zadnjimi 200 objavljenimi članki (dovolj za mlad medij).
import {latest,loadCats} from './data.js';

export const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d');

let poolPromise=null;
/** Nabor člankov naložimo enkrat na stran; ob napaki poskusimo znova ob naslednjem iskanju. */
export function getPool(){
  if(!poolPromise){
    poolPromise=Promise.all([loadCats(),latest(200)]).then(r=>r[1]);
    poolPromise.catch(()=>{poolPromise=null});
  }
  return poolPromise;
}
export function find(pool,term){
  const words=norm(term).trim().split(/\s+/).filter(Boolean);
  if(!words.length)return [];
  return pool.filter(a=>{
    const hay=norm([a.title,a.dek,(a.tags||[]).join(' ')].join(' '));
    return words.every(w=>hay.includes(w));
  });
}
