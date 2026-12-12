// Računi: e-pošta + geslo, Google, ponastavitev gesla, potrditev e-pošte
import {
  auth,db,doc,getDoc,setDoc,serverTimestamp,updateDoc,
  GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut,
  createUserWithEmailAndPassword,signInWithEmailAndPassword,updateProfile,
  sendEmailVerification,sendPasswordResetEmail,deleteUser,reauthenticateWithPopup,reauthenticateWithCredential,EmailAuthProvider,
  collection,query,where,getDocs,deleteDoc
} from './firebase.js';
import {BOSS} from './util.js';
import {POLICY_VERSION} from './site.js';

export {auth,signOut};
export const isAdmin=u=>!!u&&u.email===BOSS&&u.emailVerified===true;

const listeners=new Set();
let current=undefined; // undefined = še ne vemo
let ready;
export const authReady=new Promise(r=>ready=r);

onAuthStateChanged(auth,async user=>{
  current=user||null;
  if(user)ensureProfile(user).catch(e=>console.warn('profil:',e));
  ready();
  listeners.forEach(fn=>fn(current));
});
export function onUser(fn){listeners.add(fn);if(current!==undefined)fn(current);return()=>listeners.delete(fn)}
export const currentUser=()=>auth.currentUser;

async function ensureProfile(user){
  const ref=doc(db,'users',user.uid);
  const snap=await getDoc(ref);
  if(!snap.exists()){
    await setDoc(ref,{email:user.email,displayName:user.displayName||(user.email||'').split('@')[0],photoURL:user.photoURL||null,banned:false,createdAt:serverTimestamp(),consentAt:serverTimestamp(),policyVersion:POLICY_VERSION});
  }
}
export async function getProfile(uid){
  const s=await getDoc(doc(db,'users',uid));
  return s.exists()?s.data():null;
}

export function authError(e){
  const m={
    'auth/invalid-email':'E-poštni naslov ni veljaven.',
    'auth/missing-email':'Vpiši e-poštni naslov.',
    'auth/user-not-found':'Računa s tem naslovom ni. Ustvari ga na zavihku Registracija.',
    'auth/wrong-password':'Geslo ni pravilno.',
    'auth/invalid-credential':'E-pošta ali geslo ni pravilno.',
    'auth/email-already-in-use':'Račun s tem naslovom že obstaja. Prijavi se ali ponastavi geslo.',
    'auth/weak-password':'Geslo naj ima vsaj 8 znakov.',
    'auth/too-many-requests':'Preveč poskusov. Počakaj nekaj minut in poskusi znova.',
    'auth/network-request-failed':'Ni povezave z internetom.',
    'auth/popup-blocked':'Brskalnik je blokiral okno za prijavo. Dovoli pojavna okna za to stran.',
    'auth/unauthorized-domain':'Ta domena še ni dovoljena v Firebase (Authentication → Authorized domains).',
    'auth/operation-not-allowed':'Ta način prijave še ni vklopljen v Firebase.'
  };
  return m[e&&e.code]||'Nekaj je šlo narobe. Poskusi znova.';
}

export async function registerEmail(name,email,pass){
  const cred=await createUserWithEmailAndPassword(auth,email,pass);
  await updateProfile(cred.user,{displayName:name});
  await sendEmailVerification(cred.user);
  // profil lahko že ustvari onAuthStateChanged (z imenom iz e-pošte): potem samo popravimo ime
  const ref=doc(db,'users',cred.user.uid);
  await setDoc(ref,{email,displayName:name,photoURL:null,banned:false,createdAt:serverTimestamp(),consentAt:serverTimestamp(),policyVersion:POLICY_VERSION})
    .catch(()=>updateDoc(ref,{displayName:name}))
    .catch(e=>console.warn('profil:',e));
  return cred.user;
}
export const loginEmail=(email,pass)=>signInWithEmailAndPassword(auth,email,pass);
export function loginGoogle(){return signInWithPopup(auth,new GoogleAuthProvider())}
export const resetPassword=email=>sendPasswordResetEmail(auth,email);
export const resendVerification=()=>sendEmailVerification(auth.currentUser);
/** Po kliku na potrditveno povezavo: osveži stanje in žeton. */
export async function refreshUser(){
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  listeners.forEach(fn=>fn(auth.currentUser));
  return auth.currentUser;
}
export async function renameSelf(name){
  await updateProfile(auth.currentUser,{displayName:name});
  await updateDoc(doc(db,'users',auth.currentUser.uid),{displayName:name});
  listeners.forEach(fn=>fn(auth.currentUser));
}
/** Profilna slika (URL ali null za odstranitev). */
export async function setPhoto(url){
  await updateProfile(auth.currentUser,{photoURL:url});
  await updateDoc(doc(db,'users',auth.currentUser.uid),{photoURL:url});
  listeners.forEach(fn=>fn(auth.currentUser));
}

/** Ponovna potrditev identitete (Firebase za izbris računa zahteva svežo prijavo). */
async function reauth(){
  const u=auth.currentUser;
  if((u.providerData||[]).some(p=>p.providerId==='google.com'))return reauthenticateWithPopup(u,new GoogleAuthProvider());
  const pw=prompt('Za potrditev vpiši svoje geslo:');
  if(!pw){const e=new Error('preklic');e.code='cancelled';throw e}
  return reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,pw));
}
/** Izbris računa: komentarji, profil, nato prijavni račun. */
export async function deleteAccount(){
  const u=auth.currentUser;
  await reauth();
  const cs=await getDocs(query(collection(db,'comments'),where('uid','==',u.uid)));
  await Promise.all(cs.docs.map(d=>deleteDoc(d.ref)));
  try{ // zgoščeni IP ob komentarjih (commentMeta), če obstajajo
    const ms=await getDocs(query(collection(db,'commentMeta'),where('uid','==',u.uid)));
    await Promise.all(ms.docs.map(d=>deleteDoc(d.ref)));
  }catch(e){console.warn(e)}
  await deleteDoc(doc(db,'users',u.uid));
  await deleteUser(u);
}
/** Izvoz vseh podatkov, ki jih imamo o uporabniku (pravica do dostopa in prenosljivosti). */
export async function exportMyData(){
  const u=auth.currentUser;
  const prof=await getDoc(doc(db,'users',u.uid));
  const cs=await getDocs(query(collection(db,'comments'),where('uid','==',u.uid)));
  const ser=o=>JSON.parse(JSON.stringify(o,(k,v)=>v&&v.toDate?v.toDate().toISOString():v));
  return {racun:{uid:u.uid,email:u.email,emailPotrjen:u.emailVerified,ime:u.displayName,slika:u.photoURL},
          profil:prof.exists()?ser(prof.data()):null,
          komentarji:cs.docs.map(d=>({id:d.id,...ser(d.data())}))};
}
