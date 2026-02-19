// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react';
import { auth } from '../firebase';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
// 1. Import the session manager
import { sessionManager } from '../services/SingleDeviceSessionManager';

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [deviceError, setDeviceError] = useState(null); // Optional: track session errors

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setLoading(true);
      setDeviceError(null);

      if (currentUser) {
        // Handle Guest Logic vs Authenticated User
        const wasGuest = localStorage.getItem('isGuestMode') === 'true';

        if (wasGuest || currentUser.isAnonymous) {
          // Skip device validation for Guest/Anonymous users
          setIsGuest(true);
          setUser(currentUser);
          setLoading(false);
          return;
        }

        // 2. Trigger Device Validation for Registered Users
        const validation = await sessionManager.validateOrRegister();
        
        if (!validation.success) {
          // If validation fails, manager.js already called auth.signOut()
          // We just set the error message for the UI to display
          setDeviceError(validation.message);
          setUser(null);
          setLoading(false);
          return;
        }

        setUser(currentUser);
        setIsGuest(false);
        localStorage.removeItem('isGuestMode');
      } else {
        // Handle Guest Logic or Logout
        const wasGuest = localStorage.getItem('isGuestMode') === 'true';
        setIsGuest(wasGuest);
        setUser(null);
      }
      
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInAsGuest = async () => {
    try {
      setLoading(true);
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
      await auth.signOut();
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

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};