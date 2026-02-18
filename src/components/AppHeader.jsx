// src/components/AppHeader.jsx
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, LogOut, User, BookOpen, BarChart2 } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';

// Internal Imports
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import logo from '../assets/logo.png';
import BottomWave from './BottomWave';

// Constants
const HEADER_HEIGHT = "h-17";
const PRIMARY_GREEN = "#14532d";
const ACCENT_GOLD = "#ca9833";

const AppHeader = () => {
  // --- Hooks & Routing ---
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isGuest, logout } = useAuth();

  // --- State ---
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showPopover, setShowPopover] = useState(false);
  const [profile, setProfile] = useState({ displayName: null, email: null });

  // --- Memos ---
  const navItems = useMemo(() => [
    { label: 'Subjects', path: '/subjects', icon: BookOpen },
    { label: 'Performance', path: '/performance-history', icon: BarChart2 },
  ], []);

  // --- Callbacks & Handlers ---
  const isActive = useCallback((path) => location.pathname === path, [location.pathname]);

  const handleLogout = useCallback(async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setIsDrawerOpen(false);
    }
  }, [logout, navigate]);

  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);

  // --- Effects ---
  
  // Fetch Firestore Profile Data
  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      if (!user?.uid || isGuest) return;
      try {
        const userRef = doc(db, "users", user.uid);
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
    document.body.style.overflow = isDrawerOpen ? 'hidden' : 'unset';
    return () => { document.body.style.overflow = 'unset'; };
  }, [isDrawerOpen]);

  // --- Render Helpers ---
  const renderLogo = () => (
    <div
      className="flex items-center gap-3 cursor-pointer group h-full py-2"
      onClick={() => navigate('/subjects')}
      aria-label="Go to Home"
    >
      <img
        src={logo}
        alt="Brains Logo"
        className="h-full w-auto object-contain transition-transform duration-300 group-hover:scale-105"
      />
    </div>
  );

  return (
    <>
      {/* Fixed Top Bar */}
      <header className={`fixed top-0 left-0 right-0 z-50 bg-[${ACCENT_GOLD}] shadow-md backdrop-blur-sm`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className={`flex justify-between items-center ${HEADER_HEIGHT}`}>
            
            {/* Logo Section */}
            {renderLogo()}

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-6 h-full">
              <nav className="flex items-center gap-1 h-full">
                {navItems.map((item) => (
                  <button
                    key={item.path}
                    onClick={() => navigate(item.path)}
                    className={`px-4 h-full font-black uppercase tracking-widest text-[10px] transition-all relative flex items-center ${
                      isActive(item.path)
                        ? `text-[${PRIMARY_GREEN}]`
                        : `text-[${PRIMARY_GREEN}]/70 hover:text-[${PRIMARY_GREEN}]`
                    }`}
                  >
                    {item.label}
                    {isActive(item.path) && (
                      <span className={`absolute bottom-0 left-0 right-0 h-1 bg-[${PRIMARY_GREEN}] rounded-t-full animate-in fade-in slide-in-from-bottom-1`} />
                    )}
                  </button>
                ))}
              </nav>

              {/* User Actions */}
              <div className={`flex items-center gap-4 pl-6 border-l border-[${PRIMARY_GREEN}]/20 h-8`}>
                <div className={`flex items-center gap-2 text-[${PRIMARY_GREEN}] bg-white px-3 py-1.5 rounded-full`}>
                  <User size={14} strokeWidth={3} />
                  <span className="text-[10px] font-black uppercase truncate max-w-[120px]">
                    {isGuest ? 'Guest' : (profile.displayName || user?.email?.split('@')[0] || 'User')}
                  </span>
                </div>

                <button
                  onClick={handleLogout}
                  className={`p-2 text-[${PRIMARY_GREEN}] hover:bg-red-500 hover:text-white rounded-xl transition-all duration-300`}
                  title="Sign out"
                >
                  <LogOut size={20} strokeWidth={2} />
                </button>
              </div>
            </div>

            {/* Mobile Burger Button */}
            <button
              className={`md:hidden p-2 text-[${PRIMARY_GREEN}] hover:bg-white rounded-xl transition-colors`}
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
        className={`fixed inset-0 z-[100] md:hidden transition-all duration-500 ${
          isDrawerOpen ? 'visible' : 'invisible'
        }`}
      >
        {/* Backdrop */}
        <div
          className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-500 ${
            isDrawerOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={closeDrawer}
        />

        {/* Drawer Panel */}
        <div
          className={`absolute top-0 bottom-0 right-0 w-[85%] max-w-sm bg-white shadow-[-10px_0_30px_rgba(0,0,0,0.2)] transform transition-transform duration-500 cubic-bezier(0.4, 0, 0.2, 1) ${
            isDrawerOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex flex-col h-full">
            {/* Drawer Header */}
            <div className={`bg-[${ACCENT_GOLD}] p-6 flex items-center justify-between shadow-lg`}>
              <div className="flex flex-col leading-none">
                <h2 className="text-black font-black text-[15px] sm:text-[17px] uppercase tracking-[0.27em] leading-tight">
                  CIVIL SERVICE EXAM
                </h2>
                <p className="text-black/85 font-bold text-[10.5px] sm:text-[11.5px] uppercase tracking-[0.35em] mt-1">
                  Reviewer App
                </p>
              </div>
              <button
                onClick={closeDrawer}
                className={`text-black hover:rotate-90 hover:scale-110 active:scale-90 transition-all duration-300 p-2 rounded-full hover:bg-black/5`}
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
                    key={item.path}
                    onClick={() => {
                      navigate(item.path);
                      closeDrawer();
                    }}
                    className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${
                      active
                        ? `bg-[${PRIMARY_GREEN}] text-white shadow-lg shadow-[${PRIMARY_GREEN}]/20 translate-x-1`
                        : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                  >
                    <Icon size={18} strokeWidth={active ? 3 : 2} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Drawer Footer */}
            <div className="p-6 bg-white-50/80 border-t border-white">
              <div className="flex items-center gap-4 mb-3 p-4 bg-white rounded-2xl shadow-sm border border-gray-100">
                <div className="relative">
                  <div
                    className={`flex items-center gap-2.5 text-[${PRIMARY_GREEN}] bg-white/20 px-3 py-1.5 rounded-full cursor-pointer select-none active:bg-white/30 transition-colors`}
                    onTouchStart={(e) => {
                      const timer = setTimeout(() => setShowPopover(true), 400);
                      e.currentTarget.dataset.timer = timer;
                    }}
                    onTouchEnd={(e) => {
                      clearTimeout(e.currentTarget.dataset.timer);
                      setShowPopover(false);
                    }}
                    onMouseEnter={() => setShowPopover(true)}
                    onMouseLeave={() => setShowPopover(false)}
                  >
                    <User size={18} strokeWidth={2.5} />
                    <span className="text-[11px] font-black uppercase truncate max-w-[150px]">
                      {isGuest ? 'Guest' : (profile.displayName || user?.email?.split('@')[0] || 'User')}
                    </span>
                  </div>

                  {/* Profile Popover */}
                  {showPopover && (
                    <div 
                      className="absolute bottom-full right-0 mb-3 w-64 bg-white rounded-2xl shadow-2xl border border-gray-200 p-4 z-[9999] animate-in fade-in zoom-in-95 duration-150"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div className={`w-10 h-10 rounded-full bg-[${PRIMARY_GREEN}]/10 flex items-center justify-center text-[${PRIMARY_GREEN}]`}>
                          <User size={20} />
                        </div>
                        <div>
                          <p className={`font-black text-[${PRIMARY_GREEN}] text-sm`}>
                            {profile.displayName || 'Full Name Not Set'}
                          </p>
                          <p className="text-xs text-gray-600 truncate">
                            {profile.email || user?.email || 'No email linked'}
                          </p>
                        </div>
                      </div>
                      <div className="text-xs text-gray-500 space-y-1">
                        <p>Account: <span className={`font-medium text-[${PRIMARY_GREEN}]`}>{isGuest ? 'Guest' : 'Registered'}</span></p>
                        <p>Status: <span className="font-medium text-green-600">Active</span></p>
                      </div>
                      <div className="absolute bottom-[-6px] right-4 w-3 h-3 bg-white rotate-45 border-r border-b border-gray-200" />
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="group relative w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl font-black text-xs uppercase tracking-[0.25em] text-red-600 bg-white border border-gray-100 shadow-sm hover:border-red-200 hover:shadow-lg hover:shadow-red-500/10 active:scale-[0.97] transition-all duration-300"
              >
                <LogOut size={18} strokeWidth={2.5} className="group-hover:translate-x-1 group-hover:scale-110 transition-all" />
                <span>Logout Account</span>
              </button>
            </div>
            
            <div className="h-40 -mt-15">
              <BottomWave />
            </div>
          </div>
        </div>
      </div>

      {/* Content spacer */}
      <div className="h-8" />
    </>
  );
};

export default React.memo(AppHeader);
