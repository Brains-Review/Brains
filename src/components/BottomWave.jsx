import React from 'react';

const BottomWave = () => {
  return (
    <div className="w-full leading-[0] pointer-events-none mt-auto">
      <svg 
        viewBox="0 0 1440 320" 
        preserveAspectRatio="none" 
        className="w-full h-[23vh] md:h-[135px]"
      >
        {/* 1. Base Gold Layer (matches drawRect(gold) in Kotlin) */}
        <rect width="100%" height="100%" fill="#ca9833" fillOpacity="0" />
        
        {/* 2. Dark Green Wave (Layer 1) */}
        <path 
          fill="#14522E" 
          d="M0,64L80,96C160,128,320,192,480,186.7C640,181,800,107,960,90.7C1120,75,1280,117,1360,138.7L1440,160L1440,320L1360,320C1280,320,1120,320,960,320C800,320,640,320,480,320C320,320,160,320,80,320L0,320Z"
        ></path>
        
        {/* 3. Light Green Wave (Layer 2) */}
        <path 
          fill="#76A54C" 
          fillOpacity="0.8" 
          d="M0,224L80,213.3C160,203,320,181,480,181.3C640,181,800,203,960,213.3C1120,224,1280,224,1360,224L1440,224L1440,320L1360,320C1280,320,1120,320,960,320C800,320,640,320,480,320C320,320,160,320,80,320L0,320Z"
        ></path>

        {/* 4. Top Accent Wave (matches the final drawPath in Kotlin) */}
        <path 
          fill="#8b292a" 
          fillOpacity="1" 
          d="M0,288L120,266.7C240,245,480,203,720,202.7C960,203,1200,245,1320,266.7L1440,288L1440,320L1320,320C1200,320,960,320,720,320C480,320,240,320,120,320L0,320Z"
        ></path>
      </svg>
    </div>
  );
};

export default BottomWave;