import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, GithubAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";

const firebaseConfig = {
  apiKey: "AIzaSyAL9qakfFpZpMkaqomBwbDw0NXIAWv6R-E", 
  authDomain: "exam-final-adamb-6aec7.firebaseapp.com",
  projectId: "exam-final-adamb-6aec7",
  storageBucket: "exam-final-adamb-6aec7.firebasestorage.app",
  messagingSenderId: "564716170726",
  appId: "1:564716170726:web:95ce4a1183ac3ae1117a27"
};

const app = initializeApp(firebaseConfig);


if (location.hostname === "localhost") {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const githubProvider = new GithubAuthProvider();
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);

// Initialisation App Check
if (typeof window !== "undefined") {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider("6LcKvC4sAAAAAFAR0e0vrVpfpXMA6mwPYWgM_J4D"),
    isTokenAutoRefreshEnabled: true,
  });
}