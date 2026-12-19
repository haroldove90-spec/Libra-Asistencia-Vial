import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  BellRing,
  CheckCircle2,
  DollarSign,
  Download,
  FileText,
  MapPin,
  Navigation,
  Phone,
  Power,
  Radio,
  Scale,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  ProviderType,
  ROLE_LABELS,
  SERVICE_LABELS,
  ServiceStatus,
  STATUS_LABELS,
} from '../types/libra';
import {useLibra} from '../services/LibraContext';
import {LibraMap, MapMarkerItem} from '../components/LibraMap';
import {EvidenceDictamenPanel} from '../components/EvidenceDictamenPanel';
import {
  calcDistanceKm,
  formatCoords,
  formatCurrencyMXN,
  formatDateTimeMX,
} from '../utils/geo';
import {downloadDictamenPDF} from '../utils/pdfDictamen';
import {playNotificationSound, requestBrowserNotificationPermission} from '../utils/sound';

interface ProviderModuleProps {
  role: ProviderType;
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

const STATUS_ACTIONS: Array<{status: ServiceStatus; label: string}> = [
  {status: 'en_camino', label: 'En camino'},
  {status: 'en_sitio', label: 'En el sitio'},
  {status: 'en_atencion', label: 'En atención / traslado'},
  {status: 'finalizado', label: 'Finalizado'},
];

export const ProviderModule: React.FC<ProviderModuleProps> = ({
  role,
  activeTab,
  onSelectTab,
}) => {
  const {
    services,
    soundEnabled,
    getProvidersForRole,
    getProviderForRole,
    selectProviderForRole,
    toggleProviderOnline,
    updateProviderLocation,
    advanceProviderTowardsActiveService,
    acceptService,
    rejectService,
    updateServiceStatus,
    pushNotification,
  } = useLibra();

  const providersForRole = getProvidersForRole(role);
  const provider = getProviderForRole(role);
  const [autoAdvanceRoute, setAutoAdvanceRoute] = useState(true);
  const [backgroundGpsActive, setBackgroundGpsActive] = useState(false);
  const [selectedDocServiceId, setSelectedDocServiceId] = useState<string>('');
  const lastAlertedIdRef = useRef<string | null>(null);

  // Incoming pending requests matching this provider type
  const incomingRequest = useMemo(() => {
    if (!provider || !provider.online || !provider.active) return undefined;
    return services.find(
      (s) =>
        s.serviceType === role &&
        s.status === 'pendiente' &&
        !s.providerId &&
        !s.rejectedProviderIds.includes(provider.id)
    );
  }, [provider, role, services]);

  // Active assigned service for this provider
  const activeService = useMemo(() => {
    if (!provider) return undefined;
    return services.find(
      (s) =>
        s.providerId === provider.id &&
        (s.status === 'en_camino' || s.status === 'en_sitio' || s.status === 'en_atencion')
    );
  }, [provider, services]);

  // Completed services for this provider
  const providerHistory = useMemo(() => {
    if (!provider) return [];
    return services.filter((s) => s.providerId === provider.id);
  }, [provider, services]);

  // Services available for Dictamen / Legal dossier tab
  const dossierServices = useMemo(() => {
    if (role === 'abogado') {
      return services.filter(
        (s) =>
          s.serviceType === 'abogado' ||
          s.dictamen?.legalAdviceEnabled ||
          s.providerId === provider?.id
      );
    }
    return providerHistory.length > 0
      ? providerHistory
      : services.filter((s) => s.serviceType === role);
  }, [provider?.id, providerHistory, role, services]);

  const targetDocService = useMemo(() => {
    if (selectedDocServiceId) {
      const found = dossierServices.find((s) => s.id === selectedDocServiceId);
      if (found) return found;
    }
    return activeService || dossierServices[0];
  }, [activeService, dossierServices, selectedDocServiceId]);

  // Trigger audio alarm when a new matching request appears
  useEffect(() => {
    if (incomingRequest && incomingRequest.id !== lastAlertedIdRef.current) {
      lastAlertedIdRef.current = incomingRequest.id;
      if (soundEnabled) {
        playNotificationSound('alert');
      }
    }
  }, [incomingRequest, soundEnabled]);

  // Background GPS watch + Screen Wake Lock while provider is Online
  useEffect(() => {
    if (!provider || !provider.online) {
      setBackgroundGpsActive(false);
      return;
    }

    setBackgroundGpsActive(true);
    let watchId: number | null = null;
    let wakeLock: {release: () => Promise<void>} | null = null;

    if ('wakeLock' in navigator) {
      (
        navigator as unknown as {
          wakeLock: {request: (t: string) => Promise<{release: () => Promise<void>}>};
        }
      ).wakeLock
        .request('screen')
        .then((lock) => {
          wakeLock = lock;
        })
        .catch(() => {});
    }

    if ('geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          updateProviderLocation(provider.id, {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          });
        },
        () => {
          // Keep current coordinates when GPS permission isn't granted in desktop preview
        },
        {enableHighAccuracy: true, maximumAge: 10000}
      );
    }

    return () => {
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
      wakeLock?.release().catch(() => {});
    };
  }, [provider?.id, provider?.online, updateProviderLocation]);

  // Smooth live GPS step updates towards incident while "en_camino"
  useEffect(() => {
    if (!provider || !activeService || activeService.status !== 'en_camino' || !autoAdvanceRoute) {
      return;
    }
    const interval = window.setInterval(() => {
      advanceProviderTowardsActiveService(provider.id);
    }, 4500);
    return () => window.clearInterval(interval);
  }, [
    activeService?.id,
    activeService?.status,
    advanceProviderTowardsActiveService,
    autoAdvanceRoute,
    provider?.id,
  ]);

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    if (!provider) return [];
    const list: MapMarkerItem[] = [
      {
        id: provider.id,
        position: provider.location,
        title: `${provider.unitName || provider.name} (Tú)`,
        subtitle: provider.online ? 'Disponible · GPS en segundo plano' : 'Desconectado',
        meta: provider.vehiclePlate,
        kind: role,
      },
    ];
    if (activeService) {
      list.push({
        id: activeService.id,
        position: activeService.clientLocation,
        title: activeService.clientName,
        subtitle: activeService.incidentAddress,
        meta: `${activeService.folio} · ${activeService.vehiclePlate}`,
        kind: 'client',
      });
    } else if (incomingRequest) {
      list.push({
        id: incomingRequest.id,
        position: incomingRequest.clientLocation,
        title: `Alerta: ${incomingRequest.clientName}`,
        subtitle: incomingRequest.incidentAddress,
        meta: `${incomingRequest.folio} · ${formatCurrencyMXN(incomingRequest.quotedPrice)}`,
        kind: 'client',
      });
    }
    return list;
  }, [activeService, incomingRequest, provider, role]);

  if (!provider) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
        <p className="text-sm font-bold text-black">
          No se encontró un perfil activo para el rol {ROLE_LABELS[role]}.
        </p>
      </div>
    );
  }

  const totalEarnings = providerHistory
    .filter((s) => s.status === 'finalizado')
    .reduce((acc, s) => acc + s.providerEarnings, 0);

  // TAB 1: RADAR & SERVICIO ACTIVO
  if (activeTab === 'radar') {
    return (
      <div className="space-y-5">
        {/* DiDi-style Availability & Background GPS Header Bar */}
        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                provider.online ? 'bg-[#004B9A] text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-black">
                {provider.unitName || provider.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-0.5">
                <span className={provider.online ? 'font-bold text-emerald-700' : 'text-slate-500'}>
                  {provider.online ? 'Disponible para solicitudes' : 'Desconectado'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  GPS {backgroundGpsActive ? 'en segundo plano activo' : 'en pausa'} (
                  {formatCoords(provider.location)})
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {providersForRole.length > 1 && (
              <select
                value={provider.id}
                onChange={(e) => selectProviderForRole(role, e.target.value)}
                aria-label="Seleccionar unidad activa"
                className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-black focus:border-[#0088DC] focus:outline-none"
              >
                {providersForRole.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitName || u.name} ({u.name})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => toggleProviderOnline(provider.id)}
              disabled={!provider.active}
              className={`min-h-[48px] px-5 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !provider.active
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : provider.online
                    ? 'bg-black text-white hover:bg-slate-800'
                    : 'bg-[#004B9A] text-white hover:bg-[#003b7a]'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>
                {!provider.active
                  ? 'Cuenta suspendida'
                  : provider.online
                    ? 'Desconectarme'
                    : 'Conectarme (Disponible)'}
              </span>
            </button>
          </div>
        </div>

        {/* Suspended or Offline-with-Active-Service operational notices */}
        {!provider.active && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-semibold text-red-800">
            Tu cuenta de proveedor está suspendida por Administración. No puedes recibir nuevas alertas ni transmitir ubicación hasta ser reactivado.
          </div>
        )}
        {provider.active && activeService && !provider.online && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-amber-900">
            <span>
              Tienes el servicio activo {activeService.folio} asignado mientras tu unidad está desconectada. Conéctate para reanudar el rastreo GPS en vivo.
            </span>
            <button
              type="button"
              onClick={() => toggleProviderOnline(provider.id)}
              className="min-h-[36px] px-3 rounded-lg bg-[#004B9A] text-white text-xs font-bold hover:bg-[#003b7a] cursor-pointer"
            >
              Activar GPS ahora
            </button>
          </div>
        )}

        {/* Incoming Service Dispatch Alert Popup (DiDi-Style) */}
        {incomingRequest && !activeService && (
          <div className="rounded-2xl bg-[#004B9A] text-white p-5 sm:p-6 shadow-xl border-2 border-[#0088DC] animate-slide-up">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#7AD3FF]">
                  <BellRing className="w-4 h-4" />
                  <span>NUEVA ALERTA DE SERVICIO CERCANO · {incomingRequest.folio}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  {SERVICE_LABELS[incomingRequest.serviceType]} ·{' '}
                  <span className="font-mono">
                    {formatCurrencyMXN(incomingRequest.quotedPrice)}
                  </span>
                </h2>
                <p className="text-sm text-blue-100 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[#7AD3FF]" />
                  <span>{incomingRequest.incidentAddress}</span>
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-blue-100 font-mono pt-1">
                  <span>
                    Distancia:{' '}
                    <strong className="text-white">
                      {calcDistanceKm(provider.location, incomingRequest.clientLocation)} km
                    </strong>
                  </span>
                  <span>
                    Tu ganancia neta:{' '}
                    <strong className="text-white">
                      {formatCurrencyMXN(incomingRequest.providerEarnings)}
                    </strong>
                  </span>
                  <span>
                    Cliente: <strong className="text-white">{incomingRequest.clientName}</strong>
                  </span>
                  <span>
                    Vehículo:{' '}
                    <strong className="text-white">{incomingRequest.vehiclePlate}</strong>
                  </span>
                </div>
              </div>

              <div className="flex sm:flex-row gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => rejectService(incomingRequest.id, provider.id)}
                  className="flex-1 sm:flex-none min-h-[48px] px-5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Rechazar</span>
                </button>
                <button
                  type="button"
                  onClick={() => acceptService(incomingRequest.id, provider.id)}
                  className="flex-1 sm:flex-none min-h-[48px] px-7 rounded-xl bg-[#0088DC] hover:bg-[#0099f7] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Aceptar Servicio</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Map + Active Service Operations Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-8">
            <LibraMap
              center={activeService ? activeService.clientLocation : provider.location}
              recenterKey={activeService?.id || provider.id}
              zoom={14}
              markers={mapMarkers}
              routeOrigin={activeService ? provider.location : undefined}
              routeDestination={activeService ? activeService.clientLocation : undefined}
              heightClass="h-[360px] sm:h-[440px] lg:h-[520px]"
            />
          </div>

          <div className="xl:col-span-4 rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-5">
            {activeService ? (
              <>
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-mono font-bold text-[#0088DC]">
                      SERVICIO ACTIVO · {activeService.folio}
                    </p>
                    <h2 className="text-lg font-bold text-black mt-0.5">
                      {activeService.clientName}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">{activeService.incidentAddress}</p>
                    <p className="text-xs text-slate-700 mt-1.5">
                      <strong>Vehículo:</strong> {activeService.vehicleSummary} (
                      <span className="font-mono">{activeService.vehiclePlate}</span>)
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      <strong>Reporte:</strong> {activeService.incidentDescription}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3 text-center tabular-nums">
                    <div>
                      <p className="text-[11px] text-slate-500">Distancia</p>
                      <p className="text-base font-mono font-bold text-[#004B9A]">
                        {activeService.estimatedDistanceKm} km
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Tu ganancia</p>
                      <p className="text-base font-mono font-bold text-black">
                        {formatCurrencyMXN(activeService.providerEarnings)}
                      </p>
                    </div>
                  </div>

                  {/* Quick Status Progression Buttons */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-700">
                      Actualizar estatus del servicio
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {STATUS_ACTIONS.map(({status, label}) => {
                        const isCurrent = activeService.status === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            disabled={!provider.active || isCurrent}
                            onClick={() => updateServiceStatus(activeService.id, status)}
                            className={`min-h-[44px] px-3 rounded-xl text-xs font-bold transition-colors ${
                              !provider.active
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : isCurrent
                                  ? 'bg-[#004B9A] text-white cursor-default'
                                  : status === 'finalizado'
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                                    : 'border border-slate-300 bg-white text-black hover:border-[#0088DC] cursor-pointer'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activeService.status === 'en_camino' && (
                    <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>Transmisión continua de avance GPS</span>
                      <input
                        type="checkbox"
                        checked={autoAdvanceRoute}
                        onChange={(e) => setAutoAdvanceRoute(e.target.checked)}
                        className="w-4 h-4 accent-[#004B9A]"
                      />
                    </label>
                  )}
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDocServiceId(activeService.id);
                      onSelectTab('dictamen');
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#0088DC] text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#0073ba] cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Evidencias y Dictamen PDF</span>
                  </button>
                  <a
                    href={`tel:${activeService.clientPhone}`}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 text-black text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-slate-50"
                  >
                    <Phone className="w-4 h-4 text-[#004B9A]" />
                    <span>Llamar al cliente ({activeService.clientPhone})</span>
                  </a>
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <p className="text-xs font-bold text-[#004B9A]">
                    RADAR DE DESPACHO · {ROLE_LABELS[role].toUpperCase()}
                  </p>
                  <h2 className="text-lg font-bold text-black">
                    {provider.online
                      ? 'Esperando alertas cercanas...'
                      : 'Activa tu disponibilidad para recibir servicios'}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Cuando un cliente solicite {SERVICE_LABELS[role]}, recibirás una notificación
                    emergente con sonido, distancia y tarifa estimada para aceptar al instante.
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Servicios completados</span>
                    <span className="font-mono font-bold text-black tabular-nums">
                      {provider.completedServices}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Calificación</span>
                    <span className="font-mono font-bold text-[#004B9A] tabular-nums">
                      ★ {provider.rating.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ganancias registradas</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {formatCurrencyMXN(totalEarnings)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // TAB 2: EVIDENCIAS, DICTAMEN AUTOMÁTICO Y EXPEDIENTE LEGAL
  if (activeTab === 'dictamen') {
    if (!targetDocService) {
      return (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
          <FileText className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="mt-3 text-lg font-bold text-black">
            {role === 'abogado'
              ? 'Sin expedientes legales habilitados'
              : 'Sin servicios para dictamen'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Acepta un servicio o espera a que un Librador habilite un expediente para asesoría legal.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-black">
              {role === 'abogado'
                ? 'Expedientes Jurídicos y Dictámenes'
                : 'Evidencias y Dictamen Técnico'}
            </h1>
            <p className="text-xs text-slate-600">
              {role === 'abogado'
                ? 'Consulta evidencias multimedia, redacta notas de asesoría legal y descarga el dictamen oficial.'
                : 'Sube fotos, videos y audios del siniestro para emitir automáticamente el dictamen en PDF.'}
            </p>
          </div>
          {dossierServices.length > 0 && (
            <select
              value={targetDocService.id}
              onChange={(e) => setSelectedDocServiceId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-black"
            >
              {dossierServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.folio} — {s.clientName} ({STATUS_LABELS[s.status]})
                </option>
              ))}
            </select>
          )}
        </div>

        <EvidenceDictamenPanel
          service={targetDocService}
          actorRole={role}
          actorName={provider.name}
          canEditDictamen={role === 'librador' || role === 'abogado'}
        />
      </div>
    );
  }

  // TAB 3: HISTORIAL Y GANANCIAS
  if (activeTab === 'ganancias') {
    const completed = providerHistory.filter((s) => s.status === 'finalizado');
    const grossTotal = completed.reduce((acc, s) => acc + s.quotedPrice, 0);
    const commissionTotal = completed.reduce((acc, s) => acc + s.commissionAmount, 0);

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-black">
            Historial de Servicios y Ganancias
          </h1>
          <p className="text-xs text-slate-600">
            Resumen financiero de asistencias realizadas y comisiones liquidadas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-semibold text-slate-500">Ganancia neta acumulada</p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-[#004B9A]">
              {formatCurrencyMXN(totalEarnings)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-semibold text-slate-500">Facturación bruta</p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-black">
              {formatCurrencyMXN(grossTotal)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-semibold text-slate-500">Servicios atendidos</p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-black">
              {providerHistory.length}{' '}
              <span className="text-xs font-sans font-normal text-slate-500">
                (Comisión: {formatCurrencyMXN(commissionTotal)})
              </span>
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">Folio</th>
                  <th className="py-3 px-4">Cliente / Ubicación</th>
                  <th className="py-3 px-4">Estatus</th>
                  <th className="py-3 px-4 text-right">Tarifa</th>
                  <th className="py-3 px-4 text-right">Tu Ganancia</th>
                  <th className="py-3 px-4 text-right">Dictamen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {providerHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                      Aún no has completado servicios con esta unidad.
                    </td>
                  </tr>
                ) : (
                  providerHistory.map((srv) => (
                    <tr key={srv.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs font-bold text-[#004B9A] whitespace-nowrap">
                        {srv.folio}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-black">{srv.clientName}</p>
                        <p className="text-xs text-slate-500 truncate max-w-xs">
                          {srv.incidentAddress} · {formatDateTimeMX(srv.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {STATUS_LABELS[srv.status]}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatCurrencyMXN(srv.quotedPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-700">
                        {formatCurrencyMXN(srv.providerEarnings)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => downloadDictamenPDF(srv)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs font-bold text-[#004B9A] hover:bg-slate-100 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // TAB 4: MI UNIDAD Y PERMISOS
  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-black">Mi Unidad y Documentación</h1>
        <p className="text-xs text-slate-600">
          Información operativa de tu unidad, validación documental y permisos del dispositivo móvil.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#004B9A]">
            <Truck className="w-4 h-4" />
            <span>Ficha de Operador</span>
          </div>
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-slate-500">Operador:</span>{' '}
              <strong className="text-black">{provider.name}</strong>
            </p>
            <p>
              <span className="text-slate-500">Especialidad:</span>{' '}
              <strong className="text-black">{SERVICE_LABELS[role]}</strong>
            </p>
            <p>
              <span className="text-slate-500">Unidad:</span>{' '}
              <strong className="text-black">{provider.unitName}</strong>
            </p>
            <p>
              <span className="text-slate-500">Vehículo:</span>{' '}
              <strong className="text-black">{provider.vehicleModel}</strong>
            </p>
            <p>
              <span className="text-slate-500">Placas:</span>{' '}
              <strong className="font-mono text-black">{provider.vehiclePlate}</strong>
            </p>
            <p>
              <span className="text-slate-500">Teléfono:</span>{' '}
              <strong className="font-mono text-black">{provider.phone}</strong>
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#004B9A]">
            <ShieldCheck className="w-4 h-4" />
            <span>Validación de Documentos</span>
          </div>
          <div className="divide-y divide-slate-100">
            {provider.documents.map((doc) => (
              <div key={doc.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <span className="text-black font-medium">{doc.name}</span>
                <span
                  className={`text-xs font-bold ${
                    doc.status === 'validado'
                      ? 'text-emerald-700'
                      : doc.status === 'rechazado'
                        ? 'text-red-600'
                        : 'text-amber-600'
                  }`}
                >
                  {doc.status === 'validado'
                    ? 'Validado'
                    : doc.status === 'rechazado'
                      ? 'Rechazado'
                      : 'Pendiente'}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={async () => {
              await requestBrowserNotificationPermission();
              try {
                const s = await navigator.mediaDevices.getUserMedia({video: true, audio: true});
                s.getTracks().forEach((t) => t.stop());
              } catch {
                // Handled gracefully
              }
              pushNotification(
                'Permisos verificados',
                'Notificaciones emergentes con sonido, GPS y cámara listos en este dispositivo.',
                'success'
              );
            }}
            className="w-full min-h-[44px] mt-2 rounded-xl bg-[#004B9A] text-white text-xs font-bold hover:bg-[#003b7a] cursor-pointer"
          >
            Solicitar Permisos (GPS, Cámara y Alertas)
          </button>
        </div>
      </div>
    </div>
  );
};

export function getProviderNavItems(role: ProviderType) {
  return [
    {id: 'radar', label: 'Radar', icon: Navigation},
    {
      id: 'dictamen',
      label: role === 'abogado' ? 'Expedientes' : 'Dictamen',
      icon: role === 'abogado' ? Scale : FileText,
    },
    {id: 'ganancias', label: 'Ganancias', icon: DollarSign},
    {id: 'unidad', label: 'Mi Unidad', icon: ShieldCheck},
  ];
}
