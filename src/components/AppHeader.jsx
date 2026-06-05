// src/components/AppHeader.jsx
import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, LogOut, User, BookOpen, BarChart2, KeyRound } from 'lucide-react';
import { getDoc } from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';

// Internal Imports
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../firebase';
import logo from '../assets/logo.png';
import BottomWave from './BottomWave';
import { appUserDoc } from '../services/firestorePaths';

// Constants
const HEADER_HEIGHT = '4.25rem';
const ACCENT_GOLD = '#ca9833';
const DEEP_GREEN = '#072b06';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/30';
const TOUCH_POLISH = 'touch-manipulation select-none';
const DRAWER_PANEL_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';
const DRAWER_WAVE_STYLE = {
  marginTop: '-3.75rem',
};

const AppHeader = () => {
  // --- Hooks & Routing ---
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isGuest, logout } = useAuth();

  // --- State ---
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showPopover, setShowPopover] = useState(false);
  const [showResetTooltip, setShowResetTooltip] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [profile, setProfile] = useState({ displayName: null, email: null });
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [canHover, setCanHover] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }

    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  });
  const popoverTimerRef = useRef(null);
  const profilePopoverRef = useRef(null);
  const resetTooltipRef = useRef(null);

  // --- Memos ---
  const navItems = useMemo(() => [
    { label: 'Subjects', path: '/subjects', icon: BookOpen },
    { label: 'Performance', path: '/performance-history', icon: BarChart2 },
  ], []);

  // --- Callbacks & Handlers ---
  const isActive = useCallback((path) => location.pathname === path, [location.pathname]);

  const clearPopoverTimer = useCallback(() => {
    if (popoverTimerRef.current) {
      clearTimeout(popoverTimerRef.current);
      popoverTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    auth.useDeviceLanguage();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const updateHoverCapability = () => setCanHover(mediaQuery.matches);

    updateHoverCapability();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updateHoverCapability);
      return () => mediaQuery.removeEventListener('change', updateHoverCapability);
    }

    mediaQuery.addListener(updateHoverCapability);
    return () => mediaQuery.removeListener(updateHoverCapability);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setIsDrawerOpen(false);
      setShowPopover(false);
      setShowResetTooltip(false);
      setShowLogoutConfirm(false);
      clearPopoverTimer();
    }
  }, [logout, navigate, clearPopoverTimer]);

  const handleResetPassword = useCallback(async () => {
    const targetEmail = (profile.email || user?.email || '').trim();

    if (!targetEmail) {
      navigate('/forgot-password');
      setIsDrawerOpen(false);
      setShowPopover(false);
      setShowResetTooltip(false);
      setShowLogoutConfirm(false);
      clearPopoverTimer();
      return;
    }

    setIsResettingPassword(true);

    try {
      await sendPasswordResetEmail(auth, targetEmail, {
        url: `${window.location.origin}/login?reset=1`,
        handleCodeInApp: false,
      });

      window.alert(`We sent a password reset link to ${targetEmail}. Check your inbox to continue.`);
    } catch (err) {
      console.error('Password reset failed:', err.code, err.message);

      switch (err.code) {
        case 'auth/too-many-requests':
          window.alert('Too many requests. Please try again later.');
          break;
        case 'auth/invalid-email':
          window.alert('The email address is badly formatted.');
          break;
        case 'auth/unauthorized-continue-uri':
          window.alert('Reset link configuration is not authorized for this app.');
          break;
        case 'auth/network-request-failed':
          window.alert('Network error. Check your connection and try again.');
          break;
        default:
          window.alert('Failed to send reset email. Please check your connection.');
      }
    } finally {
      setIsResettingPassword(false);
      setIsDrawerOpen(false);
      setShowPopover(false);
      setShowResetTooltip(false);
      setShowLogoutConfirm(false);
      clearPopoverTimer();
    }
  }, [clearPopoverTimer, navigate, profile.email, user?.email]);

  const closeDrawer = useCallback(() => {
    setIsDrawerOpen(false);
    setShowPopover(false);
    setShowResetTooltip(false);
    setShowLogoutConfirm(false);
    clearPopoverTimer();
  }, [clearPopoverTimer]);
  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);

  const openLogoutConfirm = useCallback(() => {
    setShowLogoutConfirm(true);
    setShowPopover(false);
    setShowResetTooltip(false);
    clearPopoverTimer();
  }, [clearPopoverTimer]);

  const cancelLogout = useCallback(() => {
    setShowLogoutConfirm(false);
  }, []);

  // --- Effects ---

  // Fetch Firestore Profile Data
  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      if (!user?.uid || isGuest) {
        setProfile({ displayName: null, email: null });
        return;
      }
      try {
        const userRef = appUserDoc(user.uid);
        const snap = await getDoc(userRef);
        if (snap.exists() && isMounted) {
          const data = snap.data();
          setProfile({
            displayName: data.displayName || null,
            email: data.email || user.email
          });
        }
      } catch (err) {
        console.error("Failed to fetch user profile:", err);
      }
    };
    fetchProfile();
    return () => { isMounted = false; };
  }, [user, isGuest]);

  // Prevent background scroll when drawer is open
  useEffect(() => {
    if (!isDrawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isDrawerOpen]);

  useEffect(() => {
    if (!isDrawerOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeDrawer();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, closeDrawer]);

  useEffect(() => () => clearPopoverTimer(), [clearPopoverTimer]);

  useEffect(() => {
    if (!isDrawerOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event.target;
      const clickedProfile = profilePopoverRef.current?.contains(target);
      const clickedReset = resetTooltipRef.current?.contains(target);

      if (!clickedProfile) {
        setShowPopover(false);
      }

      if (!clickedReset) {
        setShowResetTooltip(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isDrawerOpen]);

  // --- Render Helpers ---
  const renderLogo = () => (
    <button
      type="button"
      className={`flex items-center gap-3 cursor-pointer group h-full py-2 bg-transparent border-0 p-0 transition-transform active:scale-95 ${FOCUS_RING}`}
      onClick={() => navigate('/subjects')}
      aria-label="Go to Subjects"
    >
      <img
        src={logo}
        alt="BRAINS App 2 Logo"
        className={`h-full w-auto object-contain transition-transform duration-300 ${
          canHover ? 'group-hover:scale-105' : ''
        }`}
      />
    </button>
  );

  return (
    <>
      {/* Fixed Top Bar */}
      <header
        className="fixed top-0 left-0 right-0 z-50 shadow-md backdrop-blur-sm"
        style={{ backgroundColor: ACCENT_GOLD }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center" style={{ height: HEADER_HEIGHT }}>

            {/* Logo Section */}
            {renderLogo()}

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-6 h-full">
              <nav className="flex items-center gap-1 h-full">
                {navItems.map((item) => (
                  <button
                    type="button"
                    key={item.path}
                    onClick={() => navigate(item.path)}
                    className={`px-4 h-full font-black uppercase tracking-widest text-[10px] transition-all relative flex items-center ${FOCUS_RING} ${isActive(item.path)
                        ? 'text-[#072b06]'
                        : `text-[#072b06]/70 ${canHover ? 'hover:text-[#072b06]' : 'active:text-[#072b06]'}`
                      }`}
                  >
                    {item.label}
                    {isActive(item.path) && (
                      <span
                        className="absolute bottom-0 left-0 right-0 h-1 rounded-t-full"
                        style={{ backgroundColor: DEEP_GREEN }}
                      />
                    )}
                  </button>
                ))}
              </nav>

              {/* User Actions */}
              <div className="flex items-center gap-4 pl-6 border-l border-[#072b06]/20 h-8">
                <div className="group relative inline-flex min-w-[240px] items-center justify-center gap-3 px-6 py-4 rounded-2xl font-black text-xs uppercase tracking-[0.25em] text-[#072b06] bg-white border border-gray-300 shadow-sm transition-all duration-300">
                  <User
                    size={18}
                    strokeWidth={2.5}
                    className={`transition-all ${canHover ? 'group-hover:scale-110' : ''}`}
                  />
                  <span className="font-body font-black uppercase tracking-[0.1em] whitespace-nowrap">
                    {isGuest ? 'Guest' : (profile.displayName || user?.email?.split('@')[0] || 'User')}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className={`p-2 text-[#072b06] rounded-xl transition-all duration-300 ${
                    canHover ? 'hover:bg-[#811312] hover:text-white' : 'active:bg-[#811312] active:text-white'
                  } ${FOCUS_RING}`}
                  title="Sign out"
                >
                  <LogOut size={20} strokeWidth={2} />
                </button>
              </div>
            </div>

            {/* Mobile Burger Button */}
            <button
              type="button"
              className={`md:hidden p-2 text-[#072b06] rounded-xl transition-colors ${
                canHover ? 'hover:bg-white' : 'active:bg-white/80'
              } ${FOCUS_RING} ${TOUCH_POLISH}`}
              onClick={openDrawer}
              aria-expanded={isDrawerOpen}
              aria-label="Toggle navigation menu"
            >
              <Menu size={28} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer System */}
      <div
        className={`fixed inset-0 z-[100] md:hidden transition-all duration-500 ${isDrawerOpen ? 'visible' : 'invisible'
          }`}
      >
        {/* Backdrop */}
        <div
          className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-500 ${isDrawerOpen ? 'opacity-100' : 'opacity-0'
            }`}
          onClick={closeDrawer}
        />

        {/* Drawer Panel */}
        <div
          className={`absolute top-0 bottom-0 right-0 w-[85%] max-w-sm bg-white shadow-[-10px_0_30px_rgba(0,0,0,0.2)] transform transition-transform duration-500 ${isDrawerOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
          style={{ transitionTimingFunction: DRAWER_PANEL_EASING }}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div className="flex flex-col h-full">
            {/* Drawer Header */}
            <div
              className="relative overflow-hidden flex items-center justify-between px-6 py-5 sm:px-7 sm:py-6 border-b border-black/10 shadow-[0_14px_30px_rgba(0,0,0,0.16)]"
              style={{
                backgroundImage: 'linear-gradient(135deg, #d7ae47 0%, #ca9833 55%, #b7821c 100%)',
              }}
            >
              <div className="flex flex-col leading-none pr-4">
                <h2
                  className="text-black font-black text-[14px] sm:text-[16px] uppercase tracking-[0.35em] leading-[1.05] drop-shadow-[0_1px_0_rgba(255,255,255,0.18)]"
                  style={{ WebkitTextStroke: '0.45px #000' }}
                >
                  BRAINS APP 2
                </h2>
                <p className="mt-2 text-black/80 font-black text-[10px] sm:text-[11px] uppercase tracking-[0.45em]">
                  {isGuest ? 'Trial Mode' : 'Student App'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close navigation menu"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white/18 text-black shadow-[0_4px_16px_rgba(0,0,0,0.08)] backdrop-blur-sm transition-all duration-300 ${
                  canHover
                    ? 'hover:-translate-y-0.5 hover:rotate-90 hover:scale-110 hover:bg-white/28'
                    : 'active:scale-95 active:bg-white/28'
                } ${FOCUS_RING} ${TOUCH_POLISH}`}
              >
                <X size={24} strokeWidth={3} />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 px-4 py-8 space-y-2 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <button
                    type="button"
                    key={item.path}
                    onClick={() => {
                      navigate(item.path);
                      closeDrawer();
                    }}
                    className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${FOCUS_RING} ${TOUCH_POLISH} ${active
                        ? 'bg-[#072b06] text-white shadow-lg translate-x-1'
                        : `text-[#072b06]/70 ${
                            canHover ? 'hover:bg-[#FAF9F6] hover:text-[#072b06]' : 'active:bg-[#FAF9F6] active:text-[#072b06]'
                          }`
                      }`}
                  >
                    <Icon size={18} strokeWidth={active ? 3 : 2} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Drawer Footer */}
            <div className="p-6 bg-white/80 border-t border-white">
              <div className="mb-3 flex flex-row items-stretch gap-3">
                <div
                  className={`group relative flex-1 rounded-2xl border border-gray-300 bg-white shadow-sm transition-all duration-300 ${
                    canHover ? 'hover:shadow-md hover:border-[#ca9833]' : 'active:border-[#ca9833]'
                  }`}
                >
                  <div ref={profilePopoverRef} className="relative w-full">
                      <button
                        type="button"
                        className={`flex h-11 w-full min-w-0 items-center gap-2.5 rounded-2xl px-4 text-[#072b06] transition-colors ${
                          canHover ? 'group-hover:bg-white/30' : 'active:bg-white/30'
                        } ${FOCUS_RING} ${TOUCH_POLISH}`}
                        aria-haspopup="dialog"
                        aria-expanded={showPopover}
                        onMouseEnter={canHover ? () => {
                          clearPopoverTimer();
                          setShowPopover(true);
                        } : undefined}
                        onMouseLeave={canHover ? () => {
                          clearPopoverTimer();
                          setShowPopover(false);
                        } : undefined}
                        onClick={() => {
                          if (!canHover) {
                            setShowPopover((current) => !current);
                          }
                        }}
                        onFocus={() => {
                          if (canHover) {
                            clearPopoverTimer();
                            setShowPopover(true);
                          }
                        }}
                        onBlur={() => {
                          if (canHover) {
                            clearPopoverTimer();
                            setShowPopover(false);
                          }
                        }}
                      >
                        <User size={18} strokeWidth={2.5} />
                        <span className="text-[11px] font-body font-black uppercase whitespace-nowrap tracking-[0.1em]">
                          {isGuest ? 'Guest' : (profile.displayName || user?.email?.split('@')[0] || 'User')}
                        </span>
                      </button>
                      {showPopover && (
                        <div
                          className="absolute left-0 bottom-full mb-3 w-64 bg-white rounded-2xl shadow-2xl border border-gray-300 p-4 z-[9999] transition-all duration-150"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 rounded-full bg-[#072b06]/10 flex items-center justify-center text-[#072b06]">
                              <User size={20} />
                            </div>
                            <div>
                              <p className="font-black text-[#072b06] text-sm">
                                {profile.displayName || 'Full Name Not Set'}
                              </p>
                              <p className="text-xs text-[#072b06]/70 truncate">
                                {profile.email || user?.email || 'No email linked'}
                              </p>
                            </div>
                          </div>
                          <div className="text-xs text-[#072b06]/55 space-y-1">
                            <p>Account: <span className="font-medium text-[#072b06]">{isGuest ? 'Guest' : 'Registered'}</span></p>
                            <p>Status: <span className="font-medium text-[#072b06]">Active</span></p>
                          </div>
                          <div className="absolute bottom-[-6px] left-8 w-3 h-3 bg-white rotate-45 border-r border-b border-gray-300" />
                        </div>
                      )}
                  </div>
                  </div>
                  {!isGuest && (
                    <div ref={resetTooltipRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          if (canHover) {
                            handleResetPassword();
                            return;
                          }

                          if (showResetTooltip) {
                            handleResetPassword();
                            return;
                          }

                          e.preventDefault();
                          setShowResetTooltip(true);
                        }}
                        aria-label="Send password reset link"
                        aria-expanded={showResetTooltip}
                        disabled={isResettingPassword}
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#072b06] border border-gray-300 shadow-sm transition-all duration-300 disabled:opacity-60 disabled:cursor-not-allowed ${
                          canHover
                            ? 'hover:bg-[#FAF9F6] hover:shadow-md'
                            : 'active:bg-[#FAF9F6] active:scale-95'
                        } ${FOCUS_RING} ${TOUCH_POLISH}`}
                        onMouseEnter={canHover ? () => setShowResetTooltip(true) : undefined}
                        onMouseLeave={canHover ? () => setShowResetTooltip(false) : undefined}
                        onFocus={canHover ? () => setShowResetTooltip(true) : undefined}
                        onBlur={canHover ? () => setShowResetTooltip(false) : undefined}
                      >
                        <KeyRound size={16} strokeWidth={2.5} className={isResettingPassword ? 'animate-pulse' : ''} />
                      </button>
                      {showResetTooltip && (
                        <div className="absolute right-0 bottom-full mb-2 whitespace-nowrap rounded-full bg-[#072b06] px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-white shadow-lg z-[9999]">
                          Send reset link
                        </div>
                      )}
                    </div>
                  )}
              </div>

              <button
                type="button"
                onClick={openLogoutConfirm}
                className={`group relative w-full flex items-center justify-center gap-3 h-11 px-6 rounded-2xl font-black text-xs uppercase tracking-[0.25em] text-[#811312] bg-white border border-gray-300 shadow-sm transition-all duration-300 ${
                  canHover
                    ? 'hover:border-[#811312] hover:shadow-lg'
                    : 'active:border-[#811312] active:scale-[0.97]'
                } ${FOCUS_RING} ${TOUCH_POLISH}`}
              >
                <LogOut
                  size={18}
                  strokeWidth={2.5}
                  className={`transition-all ${
                    canHover ? 'group-hover:translate-x-1 group-hover:scale-110' : ''
                  }`}
                />
                <span className="font-body font-black uppercase tracking-[0.1em]">
                  {isGuest ? 'Exit Trial' : 'Logout Account'}
                </span>
              </button>
            </div>

            <div style={DRAWER_WAVE_STYLE}>
              <BottomWave />
              <div className="h-3 w-full bg-[#811312] border-t border-black/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" />
            </div>
          </div>
        </div>
      </div>

      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4"
          onClick={cancelLogout}
          role="presentation"
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-gray-300"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-dialog-title"
            aria-describedby="logout-dialog-description"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="w-11 h-11 rounded-full bg-[#811312]/10 text-[#811312] flex items-center justify-center shrink-0">
                <LogOut size={20} strokeWidth={2.5} />
              </div>
              <div className="min-w-0">
                <h3 id="logout-dialog-title" className="text-lg font-black text-[#072b06] uppercase tracking-[0.1em] leading-tight">
                  Log out now?
                </h3>
                <p id="logout-dialog-description" className="mt-1 text-sm text-[#072b06]/70 font-body leading-relaxed">
                  You will be logged out of your current session and returned to the login screen.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF9F6] border border-gray-300 px-4 py-3 text-xs text-[#072b06]/70 font-body leading-relaxed">
              You can always sign back in again after logging out.
            </div>

            <div className="flex items-center gap-3 mt-5">
              <button
                type="button"
                onClick={cancelLogout}
                className={`flex-1 rounded-2xl border border-gray-300 bg-white px-4 py-3 text-xs font-black uppercase tracking-[0.18em] text-[#072b06]/70 transition-all duration-300 ${
                  canHover ? 'hover:bg-[#FAF9F6]' : 'active:bg-[#FAF9F6]'
                } ${FOCUS_RING} ${TOUCH_POLISH}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className={`flex-1 rounded-2xl border border-[#811312] bg-[#811312] px-4 py-3 text-xs font-black uppercase tracking-[0.18em] text-white shadow-sm transition-all duration-300 ${
                  canHover ? 'hover:bg-[#203b05] hover:shadow-md' : 'active:bg-[#203b05] active:shadow-md'
                } ${FOCUS_RING} ${TOUCH_POLISH}`}
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content spacer */}
      <div style={{ height: HEADER_HEIGHT }} />
    </>
  );
};

export default React.memo(AppHeader);
