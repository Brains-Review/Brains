import React, { useState, useEffect } from 'react';
import { MdPhoneIphone, MdDesktopAccessDisabled } from 'react-icons/md';
import { useAuth } from '../contexts/AuthContext';

const DeviceGuard = ({ children }) => {
  const [isMobile, setIsMobile] = useState(false);
  const [isContentHidden, setIsContentHidden] = useState(false);
  const [lastViolation, setLastViolation] = useState('');
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const { user, isGuest } = useAuth();
  const watermarkName =
    isGuest
      ? 'Guest User'
      : user?.email || user?.displayName || 'Registered User';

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

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const hideContent = (reason) => {
      setLastViolation(reason);
      setIsContentHidden(true);
    };

    const showContent = () => {
      setIsContentHidden(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        hideContent('Tab switch detected');
      } else {
        showContent();
      }
    };

    const handleBlur = () => {
      hideContent('Window focus lost');
    };

    const handleFocus = () => {
      showContent();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  useEffect(() => {
    const preventDefault = (event) => {
      event.preventDefault();
    };

    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase();

      const blockedCtrlKeys =
        (event.ctrlKey || event.metaKey) &&
        ['c', 'x', 'v', 'p', 's', 'a'].includes(key);

      if (blockedCtrlKeys) {
        event.preventDefault();
      }
    };

    document.addEventListener('copy', preventDefault);
    document.addEventListener('cut', preventDefault);
    document.addEventListener('paste', preventDefault);
    document.addEventListener('contextmenu', preventDefault);
    document.addEventListener('dragstart', preventDefault);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('copy', preventDefault);
      document.removeEventListener('cut', preventDefault);
      document.removeEventListener('paste', preventDefault);
      document.removeEventListener('contextmenu', preventDefault);
      document.removeEventListener('dragstart', preventDefault);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    return () => {
      document.body.style.userSelect = previousUserSelect;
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
          
          <div className="flex flex-col items-center gap-4 text-white/90">
            <div className="flex items-center gap-2 bg-black/20 px-4 py-2 rounded-full">
              <MdPhoneIphone aria-hidden="true" />
              <span className="font-body text-xs font-black uppercase tracking-widest">Open on phone or tablet</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen select-none">
      <div className={isContentHidden ? 'blur-sm opacity-0 pointer-events-none' : ''}>
        {children}
      </div>

      <div
        className="pointer-events-none fixed inset-0 z-[9998] opacity-[0.08] select-none"
        aria-hidden="true"
      >
        <div className="absolute inset-0 grid grid-cols-2 gap-10 rotate-[-18deg] text-[#072b06] font-body font-black text-xs uppercase tracking-widest">
          {Array.from({ length: 24 }).map((_, index) => (
            <span key={index} className="flex items-center justify-center whitespace-nowrap">
              {watermarkName} | {currentTime.toLocaleString()}
            </span>
          ))}
        </div>
      </div>

      {isContentHidden && (
        <div
          className="fixed inset-0 z-[9999] bg-[#072b06] text-white flex flex-col items-center justify-center p-8 text-center"
          role="alert"
          aria-live="assertive"
        >
          <h2 className="font-heading text-2xl font-black uppercase tracking-widest mb-3">
            Content Hidden
          </h2>
          <p className="font-body text-white/85 max-w-sm leading-relaxed">
            Please return to the app window to continue.
          </p>
          {lastViolation && (
            <p className="mt-4 font-mono text-xs text-[#ca9833] uppercase tracking-widest">
              {lastViolation}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default DeviceGuard;
