import React from 'react';
import {BellRing, CheckCircle2, Info, X} from 'lucide-react';
import {useLibra} from '../services/LibraContext';

export const NotificationCenter: React.FC = () => {
  const {notifications, dismissNotification} = useLibra();

  if (notifications.length === 0) return null;

  return (
    <div
      className="fixed top-16 right-3 left-3 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      {notifications.map((n) => {
        const isAlert = n.tone === 'alert';
        const isSuccess = n.tone === 'success';
        return (
          <div
            key={n.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl p-3.5 shadow-xl border animate-slide-up ${
              isAlert
                ? 'bg-[#004B9A] text-white border-[#0088DC]'
                : isSuccess
                  ? 'bg-white text-black border-emerald-200'
                  : 'bg-white text-black border-slate-200'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {isAlert ? (
                <BellRing className="w-5 h-5 text-[#7AD3FF]" />
              ) : isSuccess ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <Info className="w-5 h-5 text-[#0088DC]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-bold leading-snug ${isAlert ? 'text-white' : 'text-black'}`}>
                {n.title}
              </p>
              <p
                className={`mt-0.5 text-xs leading-relaxed ${
                  isAlert ? 'text-blue-100' : 'text-slate-600'
                }`}
              >
                {n.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismissNotification(n.id)}
              className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                isAlert
                  ? 'text-blue-100 hover:bg-white/10'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-black'
              }`}
              aria-label="Cerrar notificación"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
