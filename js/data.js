// Branje člankov in postavitve iz Firestore (javni del)
import {db,collection,doc,getDoc,getDocs,query,where,orderBy,limit} from './firebase.js';

const norm=d=>({...d.data(),id:d.id});
const A=()=>collection(db,'articles');

/** Zadnji objavljeni članki, po želji samo ena rubrika. */
export async function latest(n=40,cat){
  const q=cat
    ?query(A(),where('status','==','published'),where('category','==',cat),orderBy('publishedAt','desc'),limit(n))
    :query(A(),where('status','==','published'),orderBy('publishedAt','desc'),limit(n));
  return (await getDocs(q)).docs.map(norm);
}
export async function bySlug(slug){
  const s=await getDocs(query(A(),where('slug','==',slug),where('status','==','published'),limit(1)));
  if(!s.empty)return norm(s.docs[0]);
  // pod isto potjo poskusimo še ID (stari povezavi)
  try{const d=await getDoc(doc(db,'articles',slug));if(d.exists()&&d.data().status==='published')return norm(d)}catch(e){}
  return null;
}
export async function byId(id){
  try{const d=await getDoc(doc(db,'articles',id));return d.exists()&&d.data().status==='published'?norm(d):null}catch(e){return null}
}
export async function getLayout(){
  try{const d=await getDoc(doc(db,'layout','home'));return d.exists()?d.data():{}}catch(e){return {}}
}
/** Razreši seznam ID-jev v članke; najprej iz že naloženega nabora, sicer iz baze. */
export async function resolve(ids,pool){
  const m=new Map((pool||[]).map(a=>[a.id,a]));
  const out=await Promise.all((ids||[]).map(async id=>m.get(id)||await byId(id)));
  return out.filter(Boolean);
}
