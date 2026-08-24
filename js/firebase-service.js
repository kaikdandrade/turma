import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  browserLocalPersistence,
  setPersistence,
  signInWithPopup,
  signInAnonymously,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  onDisconnect,
  push,
  serverTimestamp,
  runTransaction
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const configLooksReady = !Object.values(firebaseConfig).some((value) => String(value).includes("COLE_") || String(value).includes("SEU_PROJETO"));

if (!configLooksReady) {
  console.warn("Study Arena: configure js/firebase-config.js antes de usar o Firebase.");
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

await setPersistence(auth, browserLocalPersistence);

export {
  auth,
  db,
  googleProvider,
  configLooksReady,
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  onDisconnect,
  push,
  serverTimestamp,
  runTransaction,
  signOut,
  onAuthStateChanged
};

export function isGoogleUser(user = auth.currentUser) {
  if (!user || user.isAnonymous) return false;
  return user.providerData.some((provider) => provider.providerId === "google.com");
}

export async function loginWithGoogle() {
  if (auth.currentUser?.isAnonymous) {
    await signOut(auth);
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function ensureGuestSession() {
  if (auth.currentUser) return auth.currentUser;
  const result = await signInAnonymously(auth);
  return result.user;
}
