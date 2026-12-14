// src/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_API_KEY,
  authDomain: import.meta.env.VITE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_APP_ID,
};

// Google Cloud Fraud Defense (formerly reCAPTCHA Enterprise) score-based *site* key for
// App Check. It's public by design (it's visible in the page either way). Classic
// reCAPTCHA v3 is no longer accepted by App Check. Empty = App Check off.
const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY || "6LdhdEcuAAAAAF3qsW7f0Zr2OrhtghaHXzPe6MVI";

const app = initializeApp(firebaseConfig);

// App Check proves requests come from this website (not scripts or bots).
// Must start before any Firestore/Auth calls.
if (RECAPTCHA_SITE_KEY) {
  if (import.meta.env.DEV) {
    // On localhost, Firebase prints a debug token in the console; register it under
    // App Check → Apps → Manage debug tokens to use the app locally once enforcement is on.
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.error("App Check failed to start:", err);
  }
}

export const db = getFirestore(app);
export const auth = getAuth(app);
