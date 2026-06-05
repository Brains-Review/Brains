// src/services/userService.js
import { getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { appUserDoc } from './firestorePaths';

/**
 * Synchronizes the user profile with Firestore document `users/{uid}`.
 * Implements a "check-before-write" logic for persistent fields:
 * - createdAt: Set only once on document creation.
 * - displayName: Set only if missing or empty string in Firestore.
 * - email: Set only if missing or empty string in Firestore.
 * - isDisabled: Set only if missing from Firestore (defaults to false).
 * 
 * Volatile fields (lastActivity, updatedAt, status) are updated every time.
 * Skips for guest/anonymous users.
 * 
 * @param {import('firebase/auth').User|null} user - The Firebase Auth User object
 */
export const syncUserProfile = async (user) => {
  // 1. Return early if !user or user is guest/anonymous
  if (!user || user.isAnonymous) {
    return;
  }

  const uid = user.uid;
  const userRef = appUserDoc(uid);

  try {
    // 2. Get the current document snapshot
    const docSnap = await getDoc(userRef);
    const exists = docSnap.exists();
    const currentData = exists ? docSnap.data() : {};

    // 3. Prepare updates object with volatile fields (always updated)
    const updates = {
      lastActivity: serverTimestamp(),
      updatedAt: serverTimestamp(),
      status: currentData.status || "Active",
    };

    // 4. Check-before-write for createdAt (set only once)
    if (!exists) {
      updates.createdAt = serverTimestamp();
    }

    // 5. Check-before-write for displayName (set only if missing/empty)
    if (!currentData.displayName) {
      // Only write if we have a value from Auth, otherwise default to "STUDENT"
      updates.displayName = user.displayName || "STUDENT";
    }

    // 6. Check-before-write for email (set only if missing/empty)
    if (!currentData.email) {
      updates.email = user.email || "";
    }

    // 7. Check-before-write for isDisabled (set only if missing)
    if (currentData.isDisabled === undefined) {
      updates.isDisabled = false;
    }

    // 8. Use setDoc with merge for safety
    await setDoc(userRef, updates, { merge: true });
  } catch (error) {
    // 8. Silent fail: console.error only
    console.error("syncUserProfile failed:", error);
  }
};
