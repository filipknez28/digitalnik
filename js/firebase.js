// Ena točka za Firebase: init + ponovni izvoz funkcij, da jih drugi moduli uvozijo od tu.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {getFirestore} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export * from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
export * from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig={
  apiKey:'AIzaSyD86GZCX1rihwubVVrDCBXJyWyxezsJpkw',
  authDomain:'digitalnik-slovenia.firebaseapp.com',
  projectId:'digitalnik-slovenia',
  appId:'1:47956296237:web:f12ebc9ff0bb997183eea4'
};
export const app=initializeApp(firebaseConfig);
export const auth=getAuth(app);
export const db=getFirestore(app);
auth.languageCode='sl';
