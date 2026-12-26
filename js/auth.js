// Računi: e-pošta in geslo, Google, potrditev e-pošte, novo geslo, izvoz in izbris podatkov
import {
  auth,db,doc,getDoc,setDoc,serverTimestamp,updateDoc,
  GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut,
  createUserWithEmailAndPassword,signInWithEmailAndPassword,updateProfile,updatePassword,
  sendEmailVerification,sendPasswordResetEmail,deleteUser,reauthenticateWithPopup,reauthenticateWithCredential,EmailAuthProvider,
  collection,query,where,getDocs,deleteDoc
} from './firebase.js';
import {POLICY_VERSION} from './site.js';

// Lastnik strani: SHA-256 njegovega e-naslova, da naslov ni javno zapisan v kodi (enako v api/_db.mjs).
// Prave pravice določajo pravila baze; tu gre samo za to, kaj pokažemo.
const CHIEF='6309a967fa53c9196d2feb5d8f3886b72675a156d08c227549c18402b8e19b23';
const sha256=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');

export {auth};
const listeners=new Set();
let user,role='',profile=null,ready; // user: undefined = še ne vemo
export const authReady=new Promise(r=>{ready=r});
export const currentUser=()=>auth.currentUser;
/** Profil prijavljenega bralca (users/{uid}) ali null. */
export const myProfile=()=>profile;
export const hasPassword=u=>(u.providerData||[]).some(p=>p.providerId==='password');
/** fn(uporabnik|null, vloga) – vloga je 'admin', 'urednik' ali ''. */
export function onUser(fn){listeners.add(fn);if(user!==undefined)fn(user,role);return()=>listeners.delete(fn)}
const notify=()=>listeners.forEach(fn=>{try{fn(user,role)}catch(e){console.error(e)}});

let turn=0;
async function identify(u){
  const my=++turn;let p=null,r='';
  if(u){
    // naslov, potrjen v drugem oknu ali na telefonu: žeton tega še ne ve, baza pa verjame samo žetonu
    if(u.emailVerified)await u.getIdTokenResult().then(t=>t.claims.email_verified||u.getIdToken(true)).catch(e=>console.warn('žeton:',e));
    if(u.emailVerified&&u.email&&await sha256(u.email.toLowerCase())===CHIEF)r='admin';
    try{p=await ensureProfile(u)}catch(e){console.warn('profil:',e)}
    if(!r&&u.emailVerified&&p&&p.role==='urednik'&&p.email===u.email)r='urednik';
  }
  if(my!==turn)return; // medtem se je prijavil ali odjavil nekdo drug
  user=u||null;role=r;profile=p;ready();notify();
}
onAuthStateChanged(auth,identify);

const fresh=u=>({email:u.email,displayName:u.displayName||'Bralec',photoURL:u.photoURL||null,banned:false,createdAt:serverTimestamp(),consentAt:serverTimestamp(),policyVersion:POLICY_VERSION});
async function ensureProfile(u){
  const ref=doc(db,'users',u.uid),s=await getDoc(ref);
  if(s.exists())return s.data();
  const p=fresh(u);await setDoc(ref,p);return p;
}

export function authError(e){
  const m={
    'auth/invalid-email':'E-poštni naslov ni veljaven.',
    'auth/missing-email':'Vpiši e-poštni naslov.',
    'auth/user-not-found':'Računa s tem naslovom ni. Ustvari ga na zavihku Registracija.',
    'auth/user-disabled':'Ta račun je onemogočen. Piši nam (glej Pogoje uporabe).',
    'auth/wrong-password':'Geslo ni pravilno.',
    'auth/invalid-credential':'E-pošta ali geslo ni pravilno.',
    'auth/invalid-login-credentials':'E-pošta ali geslo ni pravilno.',
    'auth/email-already-in-use':'Račun s tem naslovom že obstaja. Prijavi se ali ponastavi geslo.',
    'auth/weak-password':'Geslo naj ima vsaj 8 znakov.',
    'auth/too-many-requests':'Preveč poskusov. Počakaj nekaj minut in poskusi znova.',
    'auth/network-request-failed':'Ni povezave z internetom.',
    'auth/popup-blocked':'Brskalnik je blokiral okno za prijavo. Dovoli pojavna okna za to stran.',
    'auth/requires-recent-login':'Zaradi varnosti se odjavi, prijavi znova in poskusi še enkrat.',
    'auth/unauthorized-domain':'Ta domena še ni dovoljena v Firebase (Authentication → Authorized domains).',
    'auth/operation-not-allowed':'Ta način prijave še ni vklopljen v Firebase.'
  };
  return m[e&&e.code]||'Nekaj je šlo narobe. Poskusi znova.';
}
export const wasCancelled=e=>/popup-closed-by-user|cancelled-popup-request/.test(e&&e.code||'');

export async function registerEmail(name,email,pass){
  const {user:u}=await createUserWithEmailAndPassword(auth,email,pass);
  await updateProfile(u,{displayName:name});
  // profil lahko medtem ustvari že identify() (brez imena), takrat popravimo samo ime
  const ref=doc(db,'users',u.uid);
  await setDoc(ref,fresh(u)).catch(()=>updateDoc(ref,{displayName:name})).catch(e=>console.warn('profil:',e));
  await sendEmailVerification(u).catch(e=>console.warn('potrditvena e-pošta:',e)); // pošlje se lahko še enkrat iz računa
  await identify(u);
}
export const loginEmail=(email,pass)=>signInWithEmailAndPassword(auth,email,pass);
export const loginGoogle=()=>signInWithPopup(auth,new GoogleAuthProvider());
export const logout=()=>signOut(auth);
export const resetPassword=email=>sendPasswordResetEmail(auth,email);
export const resendVerification=()=>sendEmailVerification(auth.currentUser);
/** Po kliku na potrditveno povezavo osveži stanje in žeton. */
export async function refreshUser(){
  const u=auth.currentUser;await u.reload();
  if(u.emailVerified){await u.getIdToken(true);await identify(u)}
  return u.emailVerified;
}
async function change(data){
  await updateProfile(auth.currentUser,'displayName' in data?{displayName:data.displayName}:{photoURL:data.photoURL||''});
  await updateDoc(doc(db,'users',auth.currentUser.uid),data);
  profile={...profile,...data};notify();
}
export const renameSelf=displayName=>change({displayName});
/** Profilna slika (URL ali null za odstranitev). */
export const setPhoto=photoURL=>change({photoURL});

/** Ponovna potrditev identitete (Firebase jo zahteva za izbris računa in novo geslo). */
async function reauth(password){
  const u=auth.currentUser;
  if(hasPassword(u))return reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,password||''));
  return reauthenticateWithPopup(u,new GoogleAuthProvider());
}
export async function changePassword(old,next){await reauth(old);await updatePassword(auth.currentUser,next)}

const mine=name=>getDocs(query(collection(db,name),where('uid','==',auth.currentUser.uid))).then(s=>s.docs);
export const myComments=async()=>(await mine('comments')).map(d=>({...d.data(),id:d.id}));
export const deleteComment=id=>deleteDoc(doc(db,'comments',id));
/** Zapis o zadnjem komentarju (omejitev hitrosti) baza dovoli izbrisati šele nekaj sekund po objavi, zato počakamo. */
async function erase(ref){
  for(let i=0;;i++)try{return await deleteDoc(ref)}
  catch(e){if(i>3||e.code!=='permission-denied'||!ref.id.startsWith('zadnji-'))throw e;await new Promise(r=>setTimeout(r,5000))}
}
/** Seznam shranjenih člankov je dostopen samo prek strežnika. */
async function savedList(delo){
  const r=await fetch('/api/bralci',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({delo,idToken:await auth.currentUser.getIdToken()})});
  if(!r.ok)throw new Error('shranjeno '+r.status);
  return (await r.json()).ids;
}
/** Izbris računa: shranjeni članki, komentarji, zapisi o njih, profil, nato prijavni račun. */
export async function deleteAccount(password){
  await reauth(password);
  await savedList('pozabi');
  const docs=[...await mine('comments'),...await mine('commentMeta')];
  while(docs.length)await Promise.all(docs.splice(0,50).map(d=>erase(d.ref)));
  await deleteDoc(doc(db,'users',auth.currentUser.uid));
  await deleteUser(auth.currentUser);
}
/** Izvoz vsega, kar imamo o uporabniku (pravica do dostopa in prenosljivosti). */
export async function exportMyData(){
  const u=auth.currentUser,ser=o=>JSON.parse(JSON.stringify(o,(k,v)=>v&&v.toDate?v.toDate().toISOString():v));
  const [p,c,m,s]=await Promise.all([getDoc(doc(db,'users',u.uid)),mine('comments'),mine('commentMeta'),savedList('shranjeno')]);
  return {racun:{uid:u.uid,email:u.email,emailPotrjen:u.emailVerified,ime:u.displayName,slika:u.photoURL},profil:p.exists()?ser(p.data()):null,
    komentarji:c.map(d=>({id:d.id,...ser(d.data())})),zapisiOObjavi:m.map(d=>({id:d.id,...ser(d.data())})),shranjeniClanki:s};
}
