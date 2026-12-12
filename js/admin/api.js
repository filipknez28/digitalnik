// Skupni klici admin plošče
import {db,collection,doc,getDoc,getDocs,setDoc,addDoc,updateDoc,deleteDoc,query,where,orderBy,limit,serverTimestamp,Timestamp} from '../firebase.js';
import {slugify} from '../util.js';

const norm=d=>({...d.data(),id:d.id});
export const articlesCol=()=>collection(db,'articles');

export async function listArticles(){
  return (await getDocs(query(articlesCol(),orderBy('updatedAt','desc'),limit(300)))).docs.map(norm);
}
export async function getArticle(id){
  const d=await getDoc(doc(db,'articles',id));
  return d.exists()?norm(d):null;
}
export async function publishedList(n=150){
  return (await getDocs(query(articlesCol(),where('status','==','published'),orderBy('publishedAt','desc'),limit(n)))).docs.map(norm);
}
/** Poišče prost slug (doda -2, -3 …), id je članek, ki ga trenutno urejamo. */
export async function uniqueSlug(base,id){
  base=slugify(base)||'clanek';
  let s=base,i=2;
  for(;;){
    const r=await getDocs(query(articlesCol(),where('slug','==',s),limit(2)));
    if(r.docs.every(d=>d.id===id))return s;
    s=base+'-'+i++;
  }
}
export async function saveArticle(id,data){
  data.updatedAt=serverTimestamp();
  if(id){await updateDoc(doc(db,'articles',id),data);return id}
  data.createdAt=serverTimestamp();
  return (await addDoc(articlesCol(),data)).id;
}
export const removeArticle=id=>deleteDoc(doc(db,'articles',id));
export const setStatus=(id,status,extra={})=>updateDoc(doc(db,'articles',id),{status,updatedAt:serverTimestamp(),...extra});
/** Blokada računa: bans/{uid} (obstane, tudi če uporabnik izbriše profil) + zastavica v users za prikaz. */
export async function setBan(uid,on){
  if(on)await setDoc(doc(db,'bans',uid),{createdAt:serverTimestamp()});
  else await deleteDoc(doc(db,'bans',uid));
  try{await updateDoc(doc(db,'users',uid),{banned:!!on})}catch(e){/* profil je morda izbrisan */}
}
export async function isBannedUid(uid){
  try{if((await getDoc(doc(db,'bans',uid))).exists())return true}catch(e){}
  try{const s=await getDoc(doc(db,'users',uid));return !!(s.exists()&&s.data().banned)}catch(e){return false}
}
export {Timestamp,serverTimestamp};
