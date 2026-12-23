// Stran 404: pokaži najnovejše članke, da se bralec ne ustavi v slepi ulici.
import {shellReady} from './shell.js';
import {flow} from './render.mjs';

shellReady.then(s=>{
  if(s.latest.length)document.getElementById('zadnje').innerHTML='<h2 class="sklop-h">Najnovejše</h2>'+flow(s.latest);
});
