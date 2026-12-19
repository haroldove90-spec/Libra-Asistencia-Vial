import React, {useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {AppRole, ROLE_LABELS} from '../types/libra';
import {useLibra} from '../services/LibraContext';
import {PWAInstallButton} from './PWAInstallButton';
import {requestBrowserNotificationPermission} from '../utils/sound';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{className?: string}>;
  badgeCount?: number;
}

interface AppShellProps {
  role: AppRole;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onLogout: () => void;
  onSwitchRole: (role: AppRole) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  role,
  navItems,
  activeTab,
  onSelectTab,
  onLogout,
  children,
}) => {
  const {soundEnabled, setSoundEnabled, pushNotification} = useLibra();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoSrc, setLogoSrc] = useState('https://appdesignproyectos.com/libralogo.png');

  const handleToggleSound = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      await requestBrowserNotificationPermission();
      pushNotification(
        'Alertas con sonido activas',
        'Recibirás notificaciones emergentes y tono de aviso en tiempo real.',
        'info'
      );
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC] text-black">
      {/* Unified Institutional Header */}
      <header className="sticky top-0 z-30 h-14 w-full bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Unencapsulated Logo */}
          <img
            src={logoSrc}
            onError={() => setLogoSrc('/libralogo.png')}
            referrerPolicy="no-referrer"
            alt="Libra Asistencia Víal"
            className="h-8 sm:h-9 w-auto object-contain shrink-0 select-none"
          />
          <span className="h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />
          <span className="text-sm sm:text-base font-bold text-[#004B9A] truncate">
            {ROLE_LABELS[role]}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleSound}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#004B9A] transition-colors cursor-pointer"
            title={soundEnabled ? 'Silenciar alertas' : 'Activar alertas con sonido'}
            aria-label={soundEnabled ? 'Silenciar alertas' : 'Activar alertas con sonido'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[#004B9A]" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white text-black text-xs sm:text-sm font-semibold hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Body: Collapsible Desktop Sidebar + Full-Width Content */}
      <div className="flex-1 w-full flex min-h-[calc(100vh-3.5rem)]">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden lg:flex flex-col bg-white border-r border-slate-200 shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? 'w-20' : 'w-64'
          }`}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            {!sidebarCollapsed && (
              <span className="text-xs font-semibold text-slate-500 truncate">
                Módulos · {ROLE_LABELS[role]}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-black transition-colors cursor-pointer ml-auto"
              aria-label={sidebarCollapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="flex-1 p-3 space-y-1.5" aria-label="Navegación principal">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#004B9A] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-black'
                  } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="flex-1 text-left truncate">{item.label}</span>
                  )}
                  {!sidebarCollapsed && item.badgeCount && item.badgeCount > 0 ? (
                    <span
                      className={`text-xs font-mono tabular-nums font-bold ${
                        isActive ? 'text-blue-100' : 'text-[#0088DC]'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onLogout}
              className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-black transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-2' : ''
              }`}
              title="Cambiar rol / Cerrar sesión"
            >
              <LogOut className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Cambiar rol / Salir</span>}
            </button>
          </div>
        </aside>

        {/* Full-Width Workspace Canvas */}
        <main className="flex-1 min-w-0 w-full pb-20 lg:pb-6">
          <div className="w-full p-4 sm:p-6">{children}</div>
        </main>
      </div>

      {/* Mobile & Tablet Fixed Bottom Bar */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Barra de navegación móvil"
      >
        <div
          className="grid items-center h-16"
          style={{gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))`}}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative min-h-[48px] h-full flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[#004B9A]' : 'text-slate-500 hover:text-black'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                <span className="text-[11px] font-semibold leading-none truncate max-w-full">
                  {item.label}
                </span>
                {item.badgeCount && item.badgeCount > 0 ? (
                  <span className="absolute top-1.5 right-1/4 text-[10px] font-mono font-bold text-[#0088DC]">
                    {item.badgeCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
