import React, { useState, useEffect } from 'react';
import { MdPhoneIphone, MdDesktopAccessDisabled } from 'react-icons/md';

const DeviceGuard = ({ children }) => {
  const [isMobile, setIsMobile] = useState(true);

  useEffect(() => {
    const checkDevice = () => {
      // Regular expression to detect mobile devices
      const ua = navigator.userAgent;
      const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
      
      // Also check screen width as a secondary fallback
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
        <div className="bg-[#ca9833] p-10 rounded-[3rem] shadow-2xl max-w-md border-4 border-white/20 animate-in zoom-in-95 duration-300">
          <div className="bg-white/20 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <MdDesktopAccessDisabled className="text-white text-6xl" />
          </div>
          
          <h1 className="text-3xl font-black text-white uppercase tracking-tighter mb-4">
            Mobile Only App
          </h1>
          
          <p className="text-white font-bold text-lg leading-relaxed mb-8">
            The <span className="underline decoration-white/50">Brains CSE Reviewer</span> is optimized for mobile devices only. 
          </p>
          
          <div className="flex flex-col items-center gap-4 text-white/90">
            <div className="flex items-center gap-2 bg-black/20 px-4 py-2 rounded-full">
              <MdPhoneIphone />
              <span className="text-xs font-black uppercase tracking-widest">Open on Android or iOS</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return children;
};

export default DeviceGuard;