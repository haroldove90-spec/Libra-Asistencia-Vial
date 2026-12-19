import React, {useState} from 'react';
import {Download, Share, Smartphone, Monitor, X, WifiOff} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0088DC] text-white font-semibold transition-colors hover:bg-[#004B9A] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-h-[38px] px-3 text-xs' : 'min-h-[40px] px-3.5 text-sm'
        }`}
        aria-label="Instalar Libra Asistencia Víal"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Instalar</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 animate-slide-up">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/libraicono.png"
                  alt="Icono Libra Asistencia Víal"
                  className="w-11 h-11 rounded-xl object-contain"
                />
                <div>
                  <h3 id="pwa-guide-title" className="text-base font-bold text-black">
                    Instalar Libra Asistencia Víal
                  </h3>
                  <p className="text-xs text-slate-500">
                    Acceso directo sin barra de navegador
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-black cursor-pointer"
                aria-label="Cerrar guía"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-700">
              {isIOS ? (
                <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 space-y-2.5">
                  <div className="flex items-center gap-2 font-semibold text-[#004B9A]">
                    <Share className="w-4 h-4" />
                    <span>En iPhone / iPad (Safari)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                    <li>
                      Toca el botón <strong>Compartir</strong> en la barra inferior de Safari.
                    </li>
                    <li>
                      Desliza hacia abajo y selecciona <strong>Agregar a inicio</strong>.
                    </li>
                    <li>
                      Confirma tocando <strong>Agregar</strong> en la esquina superior derecha.
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2 font-semibold text-[#004B9A]">
                      <Smartphone className="w-4 h-4" />
                      <span>En Android (Chrome / Edge)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Abre el menú del navegador (tres puntos) y toca{' '}
                      <strong>Instalar aplicación</strong> o{' '}
                      <strong>Agregar a la pantalla principal</strong>.
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2 font-semibold text-[#004B9A]">
                      <Monitor className="w-4 h-4" />
                      <span>En Computadora (Chrome / Edge)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Haz clic en el ícono de instalación ubicado a la derecha de la barra de
                      direcciones y confirma <strong>Instalar</strong>.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#004B9A] text-white text-sm font-semibold hover:bg-[#003a7a] transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Modo sin conexión — Usando datos almacenados localmente</span>
    </div>
  );
};
