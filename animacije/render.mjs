// Izriše animacijo in iz nje naredi ../posta-pismo.gif. Zagon v tej mapi: npm install, nato npm run gif (potrebuje ffmpeg).
import {execFileSync} from 'node:child_process';
import {bundle} from '@remotion/bundler';
import {selectComposition,renderFrames} from '@remotion/renderer';

const dir=import.meta.dirname,browser={browserExecutable:process.env.CHROME||undefined,chromeMode:'chrome-for-testing'};
const serveUrl=await bundle({entryPoint:dir+'/src/index.jsx'});
const composition=await selectComposition({serveUrl,id:'Pismo',...browser});
await renderFrames({composition,serveUrl,outputDir:dir+'/out',imageFormat:'png',inputProps:{},...browser,onStart(){},onFrameUpdate(){}});
// malo barv in brez rastriranja: majhna datoteka, zelena pa ostane natanko takšna kot plošča pod sliko; predvaja se dvakrat
execFileSync('ffmpeg',['-v','error','-y','-framerate','25','-i',dir+'/out/element-%03d.png','-vf','split[a][b];[a]palettegen=max_colors=24:stats_mode=full:reserve_transparent=0[p];[b][p]paletteuse=dither=none:diff_mode=rectangle','-loop','1','-final_delay','300',dir+'/../posta-pismo.gif'],{stdio:'inherit'});
