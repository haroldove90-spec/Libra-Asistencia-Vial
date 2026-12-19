import React, {useEffect, useState} from 'react';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({onFinish}) => {
  const [fading, setFading] = useState(false);
  const [logoSrc, setLogoSrc] = useState('https://appdesignproyectos.com/libralogo.png');

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 850);
    const doneTimer = window.setTimeout(() => onFinish(), 1150);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-white transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <img
        src={logoSrc}
        onError={() => setLogoSrc('/libralogo.png')}
        referrerPolicy="no-referrer"
        alt="Libra Asistencia Víal"
        className="w-56 sm:w-64 md:w-72 h-auto object-contain select-none"
      />
      <div className="mt-8 h-1 w-36 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full w-1/2 bg-[#004B9A] rounded-full animate-pulse" />
      </div>
    </div>
  );
};
