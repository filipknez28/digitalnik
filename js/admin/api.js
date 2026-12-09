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
export {Timestamp,serverTimestamp};
