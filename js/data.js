// Branje člankov in postavitve iz Firestore (javni del)
import {db,collection,doc,getDoc,getDocs,query,where,orderBy,limit} from './firebase.js';
import {setCats} from './util.js';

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

/** Rubrike iz baze (najprej hiter lokalni predpomnilnik, nato sveži podatki). */
let catsPromise=null;
export function cachedCats(){try{return JSON.parse(localStorage.getItem('dg-cats')||sessionStorage.getItem('dg-cats')||'[]')}catch(e){return []}}
export function loadCats(force){
  if(catsPromise&&!force)return catsPromise;
  catsPromise=(async()=>{
    try{
      const s=await getDocs(query(collection(db,'categories'),orderBy('order','asc')));
      const list=s.docs.map(d=>({id:d.id,slug:d.data().slug||d.id,name:d.data().name||d.id,order:d.data().order||0,showInHeader:d.data().showInHeader!==false}));
      setCats(list);
      try{localStorage.setItem('dg-cats',JSON.stringify(list))}catch(e){}
      return list;
    }catch(e){console.warn('rubrike:',e);const c=cachedCats();setCats(c);return c}
  })();
  return catsPromise;
}
