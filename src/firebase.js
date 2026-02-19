// src/firebase.js
import { initializeApp } from "firebase/app";
import { getAuth, setPersistence, browserLocalPersistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// ────────────────────────────────────────────────
// Config from .env (Vite exposes as import.meta.env)
// NEVER hard-code these values!
// ────────────────────────────────────────────────
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  // measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID, // optional
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);   // ← fixed: was "firebase" (undefined)

// Export services
export const auth = getAuth(app);
export const db = getFirestore(app);

// Explicitly set persistence to LOCAL (across app/browser closure)
setPersistence(auth, browserLocalPersistence)
  .catch((error) => {
    console.error("Error setting Firebase persistence:", error);
  });

// Optional: Add console warning if env vars are missing (helps during dev)
if (!firebaseConfig.apiKey) {
  console.warn(
    "%c[Firebase Warning] Missing API key — check your .env file!",
    "background: #ca9833; color: #14532d; font-weight: bold; padding: 4px 8px; border-radius: 4px;"
  );
}