// src/App.jsx
import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Capacitor } from '@capacitor/core';
import { MdDesktopAccessDisabled, MdPhoneIphone, MdWarning } from 'react-icons/md';
import { PrivacyScreen } from '@capacitor-community/privacy-screen';

// Screens
import LoginScreen from './screens/LoginScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import SubjectSelectionScreen from './screens/SubjectSelectionScreen';
import TopicSelectionScreen from './screens/TopicSelectionScreen';
import DifficultySelectionScreen from './screens/DifficultySelectionScreen';
import PerformanceHistoryScreen from './screens/PerformanceHistoryScreen';
import QuestionChoicesScreen from './screens/QuestionChoicesScreen';

// Components
import AppHeader from './components/AppHeader';

/**
 * DeviceGuard: Prevents desktop users from accessing the app.
 */
function DeviceGuard({ children }) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkDevice = () => {
      const isTouchDevice =
        navigator.maxTouchPoints > 0 ||
        window.matchMedia('(pointer: coarse)').matches;
      setIsMobile(isTouchDevice);
    };

    checkDevice();
    window.addEventListener('resize', checkDevice);
    window.addEventListener('orientationchange', checkDevice);
    return () => {
      window.removeEventListener('resize', checkDevice);
      window.removeEventListener('orientationchange', checkDevice);
    };
  }, []);

  if (!isMobile) {
    return (
      <div className="min-h-screen bg-[#072b06] flex flex-col items-center justify-center p-8 text-center">
        <div className="bg-[#ca9833] p-10 rounded-[3rem] shadow-2xl max-w-md border-4 border-white/20 animate-in zoom-in-95 duration-300">
          <div className="bg-white/20 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <MdDesktopAccessDisabled className="text-white text-6xl" aria-hidden="true" />
          </div>
          <h1 className="font-heading text-3xl font-black text-white uppercase tracking-tighter mb-4">
            Touch Device Required
          </h1>
          <p className="font-body text-white font-bold text-lg leading-relaxed mb-8">
            Open this app on a phone or tablet browser.
          </p>
          <div className="flex items-center gap-2 bg-black/20 px-6 py-3 rounded-full text-white mx-auto w-fit">
            <MdPhoneIphone aria-hidden="true" />
            <span className="font-body text-xs font-black uppercase tracking-widest">Open on phone or tablet</span>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

/**
 * PrivacyGuard: Detects if the user switches apps or takes a screenshot
 * (loses focus) and shows a warning overlay.
 */
function PrivacyGuard({ children }) {
  const [isBlurred, setIsBlurred] = useState(false);

  useEffect(() => {
    const handleBlur = () => {
      // Small delay to ensure the OS/Browser UI has actually triggered
      setTimeout(() => setIsBlurred(true), 100);
    };

    const handleFocus = () => {
      setIsBlurred(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsBlurred(true);
      }
    };

    // Listen for window blur/focus (triggered by screenshots on many devices)
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    // Listen for tab/app switching
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Prevent PrintScreen key on desktop PWA
    const handleKeyDown = (e) => {
      if (e.key === 'PrintScreen') {
        setIsBlurred(true);
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="relative">
      {/* Warning Overlay */}
      {isBlurred && (
        <div className="fixed inset-0 z-[9999] bg-black/95 flex flex-col items-center justify-center p-6 text-center backdrop-blur-sm">
          <div className="bg-[#ca9833] p-8 rounded-3xl shadow-2xl max-w-xs border-2 border-white/20">
            <div className="bg-white/20 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
              <MdWarning className="text-white text-4xl" />
            </div>
            <h2 className="text-xl font-black text-white uppercase mb-2">
              Privacy Protected
            </h2>
            <p className="text-white text-sm font-bold opacity-90 leading-tight">
              Screenshots and recordings are prohibited to protect exam integrity.
            </p>
            <button 
              onClick={() => setIsBlurred(false)}
            className="mt-6 bg-white text-[#072b06] font-black py-2 px-6 rounded-full text-xs uppercase tracking-widest active:scale-95 transition-transform"
            >
              Back to Exam
            </button>
          </div>
        </div>
      )}
      
      {/* Blurred Content */}
      <div className={isBlurred ? "blur-md pointer-events-none select-none" : ""}>
        {children}
      </div>
    </div>
  );
}

/**
 * Protected Route: Handles auth check + shared layout
 */
function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-[#072b06]"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <AppHeader />
      <main className="bg-[#FAF9F6]">
        {children}
      </main>
    </>
  );
}

function RootRedirect() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-[#072b06]"></div>
      </div>
    );
  }

  return isAuthenticated
    ? <Navigate to="/subjects" replace />
    : <Navigate to="/login" replace />;
}

function App() {
  useEffect(() => {
    const enablePrivacy = async () => {
      if (!Capacitor.isNativePlatform()) return;
      try {
        await PrivacyScreen.enable();
      } catch (error) {
        console.error('Failed to enable privacy screen:', error);
      }
    };
    enablePrivacy();
  }, []);

  return (
    <AuthProvider>
      <DeviceGuard> {/* Wrapper for device restriction */}
        <PrivacyGuard> {/* Privacy protection overlay */}
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginScreen />} />
              <Route path="/forgot-password" element={<ForgotPasswordScreen />} />

              <Route path="/subjects" element={<ProtectedRoute><SubjectSelectionScreen /></ProtectedRoute>} />
              <Route path="/topics/:subjectId" element={<ProtectedRoute><TopicSelectionScreen /></ProtectedRoute>} />
              <Route path="/difficulties/:subjectId/:topicId" element={<ProtectedRoute><DifficultySelectionScreen /></ProtectedRoute>} />
              <Route path="/performance-history" element={<ProtectedRoute><PerformanceHistoryScreen /></ProtectedRoute>} />
              <Route path="/question-choices/:subjectId/:topicId/:difficulty" element={<ProtectedRoute><QuestionChoicesScreen /></ProtectedRoute>}/>

              <Route path="/" element={<RootRedirect />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </BrowserRouter>
        </PrivacyGuard>
      </DeviceGuard>
    </AuthProvider>
  );
}

export default App;
