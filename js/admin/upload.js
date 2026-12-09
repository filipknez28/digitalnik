// Nalaganje slik in zvoka v Cloudinary (unsigned preset, kot do zdaj)
const CLOUD='vdenuu6t',PRESET='digitalnik_unsigned';
export async function cldUpload(file,folder){
  const f=new FormData();
  f.append('file',file);
  f.append('upload_preset',PRESET);
  f.append('folder','digitalnik/'+folder);
  const r=await fetch('https://api.cloudinary.com/v1_1/'+CLOUD+'/auto/upload',{method:'POST',body:f});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.secure_url)throw new Error((j.error&&j.error.message)||'Nalaganje ni uspelo');
  return j.secure_url;
}
