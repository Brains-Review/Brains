import { auth, db } from '../firebase';
import {
  updateDoc,
  deleteField,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { appUserSecuritySessionDoc } from './firestorePaths';

/**
 * Utility to get or create a persistent device ID in the browser.
 * For Capacitor apps, this can later be replaced with @capacitor/device.
 */
const getBrowserDeviceId = () => {
  let id = localStorage.getItem('brains_device_id');
  if (!id) {
    id = crypto.randomUUID?.() || Math.random().toString(36).substring(2) + Date.now().toString(36);
    localStorage.setItem('brains_device_id', id);
  }
  return id;
};

const getDeviceName = () => {
  const ua = navigator.userAgent;
  if (ua.includes('iPhone')) return 'iPhone';
  if (ua.includes('iPad')) return 'iPad';
  if (ua.includes('Android')) return 'Android Device';
  if (ua.includes('Windows')) return 'Windows PC';
  if (ua.includes('Macintosh')) return 'Mac';
  return 'Web Browser';
};

class SingleDeviceSessionManager {
  /**
   * Validates or registers the current device for the user.
   * Should be called immediately after a successful sign-in.
   *
   * User should remain authenticated across app restarts.
   * Logout should only happen for explicit logout,
   * device mismatch, account lock, or invalid auth state.
   */
  async validateOrRegister() {
    const user = auth.currentUser;
    if (!user) return { success: false, message: "Not authenticated" };

    try {
      const deviceId = getBrowserDeviceId();
      const deviceName = getDeviceName();
      const sessionRef = appUserSecuritySessionDoc(user.uid);

      const result = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(sessionRef);
        const data = snapshot.exists() ? snapshot.data() : null;

        const registeredId = data?.deviceId;

        // 1. Check Admin Lock
        if (data?.isLocked === true) {
          return {
            success: false,
            shouldSignOut: true,
            message: "This account has been locked by an administrator.",
          };
        }

        // 2. New Binding (First time or Reset)
        if (!data || !registeredId) {
          transaction.set(sessionRef, {
            deviceId: deviceId,
            deviceName: deviceName,
            lastLoginAt: serverTimestamp(),
            platform: 'web',
            isLocked: false,
          }, { merge: true });
          return { success: true };
        }
        // 3. Match (Allowed)
        else if (registeredId === deviceId) {
          transaction.update(sessionRef, {
            lastLoginAt: serverTimestamp()
          });
          return { success: true };
        }
        // 4. Mismatch (Blocked)
        else {
          return {
            success: false,
            shouldSignOut: true,
            message: "This account is already signed in on another device.",
          };
        }
      });

      return result;
    } catch (error) {
      console.error("Session validation error:", error);
      return { 
        success: false, 
        shouldSignOut: false,
        message: error.message || "Device validation failed" 
      };
    }
  }

  /**
   * Clears the device binding so the user can log in on a different device.
   */
  async clearSession() {
    const user = auth.currentUser;
    if (!user) return;

    const sessionRef = appUserSecuritySessionDoc(user.uid);

    try {
      await updateDoc(sessionRef, {
        deviceId: deleteField(),
        lastLoginAt: serverTimestamp()
      });
    } catch (e) {
      console.error("Failed to clear session:", e);
      // Fail silently to ensure logout proceeds
    }
  }
}

const sessionManagerInstance = new SingleDeviceSessionManager();
export { sessionManagerInstance as sessionManager };
export default sessionManagerInstance;
