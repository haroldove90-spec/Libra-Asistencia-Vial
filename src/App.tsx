import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {AppRole, ProviderType} from './types/libra';
import {LibraProvider, useLibra} from './services/LibraContext';
import {ErrorBoundary} from './components/ErrorBoundary';
import {SplashScreen} from './components/SplashScreen';
import {RoleSelector} from './components/RoleSelector';
import {AppShell, NavItem} from './components/AppShell';
import {NotificationCenter} from './components/NotificationCenter';
import {OfflineIndicator} from './components/PWAInstallButton';
import {ADMIN_NAV_ITEMS, AdminModule} from './modules/AdminModule';
import {CLIENT_NAV_ITEMS, ClientModule} from './modules/ClientModule';
import {getProviderNavItems, ProviderModule} from './modules/ProviderModule';

const DEFAULT_TAB_FOR_ROLE: Record<AppRole, string> = {
  admin: 'mapa',
  client: 'solicitar',
  librador: 'radar',
  grua: 'radar',
  ambulancia: 'radar',
  abogado: 'radar',
};

const LibraWorkspace: React.FC = () => {
  const {services, getProviderForRole, setActiveViewRole} = useLibra();
  const [showSplash, setShowSplash] = useState(true);
  const [activeRole, setActiveRole] = useState<AppRole | null>(null);
  const [activeTab, setActiveTab] = useState<string>('mapa');

  useEffect(() => {
    setActiveViewRole(activeRole);
  }, [activeRole, setActiveViewRole]);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  const handleSelectRole = (role: AppRole) => {
    setActiveRole(role);
    setActiveTab(DEFAULT_TAB_FOR_ROLE[role]);
  };

  const handleLogout = () => {
    setActiveRole(null);
  };

  const navItems: NavItem[] = useMemo(() => {
    if (!activeRole) return [];
    if (activeRole === 'admin') {
      const pendingCount = services.filter((s) => s.status === 'pendiente').length;
      return ADMIN_NAV_ITEMS.map((item) =>
        item.id === 'servicios' ? {...item, badgeCount: pendingCount} : item
      );
    }
    if (activeRole === 'client') {
      return CLIENT_NAV_ITEMS;
    }
    const prov = getProviderForRole(activeRole);
    const matchingPending = services.filter(
      (s) =>
        s.serviceType === activeRole &&
        s.status === 'pendiente' &&
        !s.providerId &&
        (!prov || !s.rejectedProviderIds.includes(prov.id))
    ).length;

    return getProviderNavItems(activeRole).map((item) =>
      item.id === 'radar' ? {...item, badgeCount: matchingPending} : item
    );
  }, [activeRole, getProviderForRole, services]);

  return (
    <>
      {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
      {!activeRole ? (
        <RoleSelector onSelectRole={handleSelectRole} />
      ) : (
        <AppShell
          role={activeRole}
          navItems={navItems}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onLogout={handleLogout}
          onSwitchRole={handleSelectRole}
        >
          {activeRole === 'admin' && <AdminModule activeTab={activeTab} />}
          {activeRole === 'client' && (
            <ClientModule activeTab={activeTab} onSelectTab={setActiveTab} />
          )}
          {activeRole !== 'admin' && activeRole !== 'client' && (
            <ProviderModule
              role={activeRole as ProviderType}
              activeTab={activeTab}
              onSelectTab={setActiveTab}
            />
          )}
        </AppShell>
      )}
    </>
  );
};

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const appContent = (
    <ErrorBoundary>
      <LibraProvider>
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <LibraWorkspace />
        <NotificationCenter />
        <OfflineIndicator />
      </LibraProvider>
    </ErrorBoundary>
  );

  if (!mapsApiKey) {
    return appContent;
  }

  return (
    <APIProvider
      apiKey={mapsApiKey}
      language="es"
      region="MX"
      libraries={['marker', 'routes']}
    >
      {appContent}
    </APIProvider>
  );
}
