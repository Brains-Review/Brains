// src/App.jsx
import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { MdDesktopAccessDisabled, MdPhoneIphone } from 'react-icons/md';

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
  const [isMobile, setIsMobile] = useState(true);

  useEffect(() => {
    const checkDevice = () => {
      const ua = navigator.userAgent;
      const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
      // Secondary check for screen width (common for tablet/desktop)
      const isSmallScreen = window.innerWidth <= 1024;
      setIsMobile(isMobileDevice || isSmallScreen);
    };

    checkDevice();
    window.addEventListener('resize', checkDevice);
    return () => window.removeEventListener('resize', checkDevice);
  }, []);

  if (!isMobile) {
    return (
      <div className="min-h-screen bg-[#14532d] flex flex-col items-center justify-center p-8 text-center">
        <div className="bg-[#ca9833] p-10 rounded-[3rem] shadow-2xl max-w-md border-4 border-white/20">
          <div className="bg-white/20 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <MdDesktopAccessDisabled className="text-white text-6xl" />
          </div>
          <h1 className="text-3xl font-black text-white uppercase tracking-tighter mb-4">
            Mobile Only App
          </h1>
          <p className="text-white font-bold text-lg leading-relaxed mb-8">
            The Brains CSE Reviewer is optimized for mobile devices only. Please open this link on your Android or iOS device.
          </p>
          <div className="flex items-center gap-2 bg-black/20 px-6 py-3 rounded-full text-white mx-auto w-fit">
            <MdPhoneIphone />
            <span className="text-xs font-black uppercase tracking-widest">Smartphone Required</span>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

/**
 * Protected Route: Handles auth check + shared layout
 */
function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-[#14532d]"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <AppHeader />
      <main className="min-h-screen pt-16 bg-gray-50">
        {children}
      </main>
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <DeviceGuard> {/* Wrapper for device restriction */}
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginScreen />} />
            <Route path="/forgot-password" element={<ForgotPasswordScreen />} />

            <Route path="/subjects" element={<ProtectedRoute><SubjectSelectionScreen /></ProtectedRoute>} />
            <Route path="/topics/:subjectId" element={<ProtectedRoute><TopicSelectionScreen /></ProtectedRoute>} />
            <Route path="/difficulties/:subjectId/:topicId" element={<ProtectedRoute><DifficultySelectionScreen /></ProtectedRoute>} />
            <Route path="/performance-history" element={<ProtectedRoute><PerformanceHistoryScreen /></ProtectedRoute>} />
            <Route path="/question-choices/:subjectId/:topicId/:difficulty" element={<ProtectedRoute><QuestionChoicesScreen /></ProtectedRoute>}/>

            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </DeviceGuard>
    </AuthProvider>
  );
}

export default App;