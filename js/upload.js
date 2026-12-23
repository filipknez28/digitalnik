// Nalaganje slik in zvoka v Cloudinary (nepodpisan preset). Velike fotografije pred tem pomanjšamo v brskalniku:
// hitrejše nalaganje, manj porabljenega prostora, poleg tega se odstranijo skriti podatki (kraj posnetka, naprava).
const CLOUD='vdenuu6t',PRESET='digitalnik_unsigned';

async function shrink(file,max){
  if(!/^image\/(jpeg|png|webp|heic|heif|avif)$/.test(file.type))return file; // SVG in GIF ostaneta, kot sta
  let bmp;
  try{bmp=await createImageBitmap(file,{imageOrientation:'from-image'})}catch(e){return file} // oblike, ki je brskalnik ne zna odpreti, uredi Cloudinary
  const k=Math.min(1,max/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
  const x=c.getContext('2d'),png=file.type==='image/png'||file.type==='image/webp';
  x.imageSmoothingQuality='high';x.drawImage(bmp,0,0,c.width,c.height);bmp.close();
  const blob=await new Promise(r=>c.toBlob(r,png?file.type:'image/jpeg',.9));
  if(!blob||(k===1&&blob.size>=file.size&&png))return file;
  return new File([blob],(file.name||'slika').replace(/\.\w+$/,'')+(png?file.name.match(/\.\w+$/)?.[0]||'':'.jpg'),{type:blob.type});
}
/** Naloži datoteko ali sliko z naslova (https://…); vrne {url,w,h,sec,bytes}. */
export async function upload(file,folder,{max=2400}={}){
  const image=typeof file!=='string'&&/^image\//.test(file.type);
  if(image)file=await shrink(file,max);
  if(file.size>(image?10e6:100e6))throw new Error(image?'Slika je prevelika (največ 10 MB).':'Datoteka je prevelika (največ 100 MB).');
  const f=new FormData();
  f.append('file',file);f.append('upload_preset',PRESET);f.append('folder','digitalnik/'+folder);
  let r;
  try{r=await fetch('https://api.cloudinary.com/v1_1/'+CLOUD+'/auto/upload',{method:'POST',body:f})}
  catch(e){throw new Error('Ni povezave s strežnikom za slike.')}
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.secure_url)throw new Error((j.error&&j.error.message)||'Strežnik za slike je zavrnil datoteko.');
  return {url:j.secure_url,w:j.width||0,h:j.height||0,sec:Math.round(j.duration||0),bytes:j.bytes||0};
}
