// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react';
import { auth, authPersistenceReady } from '../firebase';
import { onAuthStateChanged, signInAnonymously, signOut } from 'firebase/auth';
// 1. Import the session manager
import { sessionManager } from '../services/SingleDeviceSessionManager';
import { syncUserProfile } from '../services/userService';

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [deviceError, setDeviceError] = useState(null); // Optional: track session errors

  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;

    const startAuthListener = async () => {
      await authPersistenceReady;
      if (cancelled) return;

      unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
        setLoading(true);

        if (currentUser) {
          // User should remain authenticated across app restarts.
          // Logout should only happen for explicit logout,
          // device mismatch, account lock, or invalid auth state.
          if (currentUser.isAnonymous) {
            // Anonymous auth is the source of truth for guest mode.
            setIsGuest(true);
            setUser(currentUser);
            localStorage.setItem('isGuestMode', 'true');
            setLoading(false);
            return;
          }

          // Registered users must pass device validation.
          const validation = await sessionManager.validateOrRegister();
          
          if (!validation.success) {
            if (validation.shouldSignOut) {
              const message = validation.message;
              setDeviceError(message);
              localStorage.setItem('deviceError', message);
              setUser(null);
              setIsGuest(false);
              localStorage.removeItem('isGuestMode');
              await signOut(auth);
              setDeviceError(message);
              localStorage.setItem('deviceError', message);
              setLoading(false);
              return;
            }

            // Non-blocking validation failures should not force a logout.
            console.warn('Device validation failed non-fatally:', validation.message);
          }

          await syncUserProfile(currentUser);

          setDeviceError(null);
          localStorage.removeItem('deviceError');
          setUser(currentUser);
          setIsGuest(false);
          localStorage.removeItem('isGuestMode');
        } else {
          setIsGuest(false);
          setUser(null);
          localStorage.removeItem('isGuestMode');
        }
        
        setLoading(false);
      });
    };

    startAuthListener();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const signInAsGuest = async () => {
    try {
      setLoading(true);
      await authPersistenceReady;
      await signInAnonymously(auth);
      setIsGuest(true);
      localStorage.setItem('isGuestMode', 'true');
    } catch (err) {
      console.error('Guest login failed:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      // 3. Clear session on Firestore before signing out
      if (user) {
        await sessionManager.clearSession();
      }
      await signOut(auth);
      setIsGuest(false);
      localStorage.removeItem('isGuestMode');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const value = {
    user,
    loading,
    isGuest,
    deviceError, // Exposed so your Login screen can show why they were kicked
    isAuthenticated: !!user || isGuest,
    signInAsGuest,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
