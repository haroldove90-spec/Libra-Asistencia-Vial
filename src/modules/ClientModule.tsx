import React, {useEffect, useMemo, useState} from 'react';
import {
  Ambulance,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  Crosshair,
  Download,
  History,
  MapPin,
  Navigation,
  Phone,
  Scale,
  Truck,
  User,
  UserCheck,
} from 'lucide-react';
import {
  ClientProfile,
  LatLng,
  SERVICE_LABELS,
  ServiceStatus,
  ServiceType,
  STATUS_LABELS,
  VEHICLE_LABELS,
  VehicleType,
} from '../types/libra';
import {useLibra} from '../services/LibraContext';
import {LibraMap, MapMarkerItem} from '../components/LibraMap';
import {EvidenceDictamenPanel} from '../components/EvidenceDictamenPanel';
import {formatCoords, formatCurrencyMXN, formatDateTimeMX} from '../utils/geo';
import {downloadDictamenPDF} from '../utils/pdfDictamen';

interface ClientModuleProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

const SERVICE_OPTIONS: Array<{
  type: ServiceType;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {type: 'librador', label: 'Librador', icon: UserCheck},
  {type: 'grua', label: 'Grúa', icon: Truck},
  {type: 'ambulancia', label: 'Ambulancia', icon: Ambulance},
  {type: 'abogado', label: 'Abogado', icon: Scale},
];

const STATUS_STEPS: Array<{key: ServiceStatus; label: string}> = [
  {key: 'pendiente', label: 'Buscando'},
  {key: 'en_camino', label: 'En camino'},
  {key: 'en_sitio', label: 'En sitio'},
  {key: 'en_atencion', label: 'Atención'},
  {key: 'finalizado', label: 'Finalizado'},
];

export const ClientModule: React.FC<ClientModuleProps> = ({activeTab, onSelectTab}) => {
  const {
    users,
    services,
    clientProfile,
    isClientSuspended,
    calculateQuote,
    createServiceRequest,
    cancelService,
    updateClientProfile,
    pushNotification,
  } = useLibra();

  // Request form state
  const [selectedService, setSelectedService] = useState<ServiceType>('librador');
  const [vehicleType, setVehicleType] = useState<VehicleType>(clientProfile.vehicleType);
  const [clientLocation, setClientLocation] = useState<LatLng>({lat: 19.427, lng: -99.1676});
  const [gpsRecenterCount, setGpsRecenterCount] = useState(0);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [incidentAddress, setIncidentAddress] = useState(
    'Av. Paseo de la Reforma 350, Juárez, CDMX'
  );
  const [incidentDescription, setIncidentDescription] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [extraTransferKm, setExtraTransferKm] = useState(0);
  const [locatingGps, setLocatingGps] = useState(false);

  // Selected service for evidence tab
  const [selectedEvidenceServiceId, setSelectedEvidenceServiceId] = useState<string>('');

  // Profile editing state
  const [profileForm, setProfileForm] = useState<ClientProfile>(clientProfile);
  useEffect(() => {
    setProfileForm(clientProfile);
    setVehicleType(clientProfile.vehicleType);
  }, [clientProfile]);

  const myServices = useMemo(
    () => services.filter((s) => s.clientId === clientProfile.id),
    [services, clientProfile.id]
  );

  const activeService = useMemo(
    () =>
      myServices.find(
        (s) =>
          s.status === 'pendiente' ||
          s.status === 'en_camino' ||
          s.status === 'en_sitio' ||
          s.status === 'en_atencion'
      ),
    [myServices]
  );

  const evidenceTargetService = useMemo(() => {
    if (selectedEvidenceServiceId) {
      const found = myServices.find((s) => s.id === selectedEvidenceServiceId);
      if (found) return found;
    }
    return activeService || myServices[0];
  }, [activeService, myServices, selectedEvidenceServiceId]);

  const quote = useMemo(
    () =>
      calculateQuote(
        selectedService,
        vehicleType,
        clientLocation,
        selectedService === 'grua' || selectedService === 'ambulancia' ? extraTransferKm : 0
      ),
    [calculateQuote, selectedService, vehicleType, clientLocation, extraTransferKm]
  );

  const detectCurrentGPS = () => {
    if (!navigator.geolocation) {
      pushNotification('GPS no soportado', 'Selecciona tu ubicación tocando el mapa.', 'info');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setClientLocation(coords);
        setGpsRecenterCount((c) => c + 1);
        setIncidentAddress(`Ubicación GPS actual (${formatCoords(coords)})`);
        setLocatingGps(false);
        pushNotification(
          'Ubicación GPS actualizada',
          `Coordenadas precisas detectadas: ${formatCoords(coords)}`,
          'success'
        );
      },
      () => {
        setLocatingGps(false);
        pushNotification(
          'Permiso GPS requerido',
          'Puedes activar el GPS o tocar directamente en el mapa para fijar tu punto exacto.',
          'info'
        );
      },
      {enableHighAccuracy: true, timeout: 8000}
    );
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createServiceRequest({
      serviceType: selectedService,
      vehicleType,
      incidentAddress,
      incidentDescription,
      destinationAddress:
        selectedService === 'grua' || selectedService === 'ambulancia'
          ? destinationAddress
          : undefined,
      clientLocation,
      extraTransferKm:
        selectedService === 'grua' || selectedService === 'ambulancia' ? extraTransferKm : 0,
    });
    setIncidentDescription('');
  };

  // Map markers for request/tracking view
  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    if (activeService) {
      const items: MapMarkerItem[] = [
        {
          id: 'active-client',
          position: activeService.clientLocation,
          title: 'Tu ubicación del incidente',
          subtitle: activeService.incidentAddress,
          kind: 'client',
        },
      ];
      if (activeService.providerLocation && activeService.providerName) {
        items.push({
          id: 'active-provider',
          position: activeService.providerLocation,
          title: activeService.providerName,
          subtitle: `${activeService.providerUnit} · ${activeService.providerPlate}`,
          meta: `ETA ${activeService.estimatedEtaMin} min · ${activeService.estimatedDistanceKm} km`,
          kind: activeService.serviceType,
        });
      }
      return items;
    }

    const nearbyProviders: MapMarkerItem[] = users
      .filter((u) => u.role !== 'client' && u.active && u.online)
      .map((u) => ({
        id: u.id,
        position: u.location,
        title: u.unitName || u.name,
        subtitle: `${u.name} · ${u.vehiclePlate || ''}`,
        meta: `Disponible · ★ ${u.rating.toFixed(1)}`,
        kind: u.role as ServiceType,
      }));

    return [
      {
        id: 'pickup-pin',
        position: clientLocation,
        title: 'Tu ubicación actual',
        subtitle: incidentAddress,
        kind: 'client',
      },
      ...nearbyProviders,
    ];
  }, [activeService, clientLocation, incidentAddress, users]);

  // TAB 1: SOLICITAR & RASTREO EN VIVO
  if (activeTab === 'solicitar') {
    if (activeService) {
      const currentIdx = STATUS_STEPS.findIndex((s) => s.key === activeService.status);
      return (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-mono font-semibold text-[#0088DC]">
                {activeService.folio} · {SERVICE_LABELS[activeService.serviceType]}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-black">
                {STATUS_LABELS[activeService.status]}
              </h1>
            </div>
            <div className="flex items-center gap-4 text-sm tabular-nums">
              <div className="text-right">
                <p className="text-xs text-slate-500">Llegada estimada</p>
                <p className="font-mono font-bold text-[#004B9A]">
                  {activeService.estimatedEtaMin > 0
                    ? `${activeService.estimatedEtaMin} min`
                    : 'En sitio'}
                </p>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div className="text-right">
                <p className="text-xs text-slate-500">Tarifa cotizada</p>
                <p className="font-mono font-bold text-black">
                  {formatCurrencyMXN(activeService.quotedPrice)}
                </p>
              </div>
            </div>
          </div>

          {/* Step progress bar */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="grid grid-cols-5 gap-2">
              {STATUS_STEPS.map((step, i) => {
                const reached = i <= currentIdx;
                return (
                  <div key={step.key} className="flex flex-col items-center text-center gap-1.5">
                    <div
                      className={`h-2 w-full rounded-full transition-colors ${
                        reached ? 'bg-[#004B9A]' : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`text-[11px] font-semibold leading-tight ${
                        reached ? 'text-[#004B9A]' : 'text-slate-400'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Map + Provider Card Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-stretch">
            <div className="xl:col-span-2">
              <LibraMap
                center={activeService.clientLocation}
                recenterKey={activeService.id}
                zoom={14}
                markers={mapMarkers}
                routeOrigin={activeService.providerLocation}
                routeDestination={activeService.clientLocation}
                heightClass="h-[360px] sm:h-[440px] lg:h-[500px]"
              />
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold text-slate-500">Proveedor asignado</p>
                  {activeService.providerName ? (
                    <div className="mt-2 space-y-2">
                      <h2 className="text-lg font-bold text-black">
                        {activeService.providerName}
                      </h2>
                      <p className="text-sm text-slate-700">
                        {activeService.providerUnit} · Placas{' '}
                        <span className="font-mono font-semibold text-black">
                          {activeService.providerPlate}
                        </span>
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-600 font-mono">
                        <Navigation className="w-4 h-4 text-[#0088DC]" />
                        <span>Distancia restante: {activeService.estimatedDistanceKm} km</span>
                      </div>
                      <a
                        href={`tel:${activeService.providerPhone}`}
                        className="mt-2 inline-flex items-center justify-center gap-2 w-full min-h-[44px] rounded-xl border border-[#004B9A] text-[#004B9A] text-sm font-semibold hover:bg-[#004B9A]/5 transition-colors"
                      >
                        <Phone className="w-4 h-4" />
                        <span>Llamar ({activeService.providerPhone})</span>
                      </a>
                    </div>
                  ) : (
                    <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-sm font-semibold text-[#004B9A]">
                        Alertando a unidades cercanas disponibles...
                      </p>
                      <p className="text-xs text-slate-600 mt-1">
                        Tu solicitud ya fue enviada a los proveedores de{' '}
                        {SERVICE_LABELS[activeService.serviceType]}. El primero en aceptar aparecerá
                        en el mapa en tiempo real.
                      </p>
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-4 space-y-2 text-xs text-slate-600">
                  <p>
                    <strong className="text-black">Ubicación:</strong>{' '}
                    {activeService.incidentAddress}
                  </p>
                  <p>
                    <strong className="text-black">Vehículo:</strong>{' '}
                    {activeService.vehicleSummary} ({activeService.vehiclePlate})
                  </p>
                  <p>
                    <strong className="text-black">Reporte:</strong>{' '}
                    {activeService.incidentDescription}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEvidenceServiceId(activeService.id);
                    onSelectTab('evidencias');
                  }}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#004B9A] text-white text-sm font-bold hover:bg-[#003b7a] transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Subir Fotos / Ver Dictamen PDF</span>
                </button>

                {(activeService.status === 'pendiente' || activeService.status === 'en_camino') && (
                  confirmingCancel ? (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-2">
                      <p className="text-xs font-bold text-red-800">
                        ¿Confirmas cancelar esta solicitud?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmingCancel(false)}
                          className="min-h-[38px] rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Mantener
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            cancelService(activeService.id, 'Cancelado por el cliente');
                            setConfirmingCancel(false);
                          }}
                          className="min-h-[38px] rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                        >
                          Sí, cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingCancel(true)}
                      className="w-full min-h-[42px] rounded-xl border border-red-200 text-red-700 bg-white text-xs font-bold hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      Cancelar solicitud
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // No active service: On-demand request + Live automatic quote + Interactive Google Map
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Map Column */}
        <div className="xl:col-span-7 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-black">Solicitar Auxilio Vial</h1>
              <p className="text-xs text-slate-600">
                Toca el mapa o usa tu GPS para fijar el punto exacto del incidente.
              </p>
            </div>
            <button
              type="button"
              onClick={detectCurrentGPS}
              disabled={locatingGps}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-white border border-slate-300 text-xs font-bold text-[#004B9A] hover:border-[#0088DC] transition-colors cursor-pointer"
            >
              <Crosshair className="w-4 h-4" />
              <span>{locatingGps ? 'Ubicando GPS...' : 'Usar mi GPS actual'}</span>
            </button>
          </div>

          <LibraMap
            center={clientLocation}
            recenterKey={gpsRecenterCount}
            zoom={13}
            markers={mapMarkers}
            onMapClick={(pos) => {
              setClientLocation(pos);
              setIncidentAddress(`Punto fijado en mapa (${formatCoords(pos)})`);
            }}
            heightClass="h-[340px] sm:h-[420px] lg:h-[520px]"
          />
        </div>

        {/* Request & Automatic Quote Form Column */}
        <form
          onSubmit={handleRequestSubmit}
          className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            {/* Service Type Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                1. Selecciona el servicio requerido
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {SERVICE_OPTIONS.map(({type, label, icon: Icon}) => {
                  const active = selectedService === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedService(type)}
                      className={`min-h-[54px] flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#004B9A] text-white border-[#004B9A]'
                          : 'bg-white text-black border-slate-200 hover:border-[#0088DC]'
                      }`}
                    >
                      <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-white' : 'text-[#0088DC]'}`} />
                      <span className="text-sm font-bold truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vehicle Type & Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tipo de vehículo
                </label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
                >
                  {(Object.keys(VEHICLE_LABELS) as VehicleType[]).map((vt) => (
                    <option key={vt} value={vt}>
                      {VEHICLE_LABELS[vt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Vehículo registrado
                </label>
                <div className="min-h-[44px] flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 truncate">
                  {clientProfile.vehicleBrand} {clientProfile.vehicleModel} ·{' '}
                  <span className="font-mono ml-1 text-black">{clientProfile.vehiclePlate}</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dirección o referencia exacta
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#0088DC] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={incidentAddress}
                  onChange={(e) => setIncidentAddress(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
                  placeholder="Calle, colonia o km de carretera"
                />
              </div>
            </div>

            {(selectedService === 'grua' || selectedService === 'ambulancia') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Destino del traslado (opcional)
                  </label>
                  <input
                    type="text"
                    value={destinationAddress}
                    onChange={(e) => setDestinationAddress(e.target.value)}
                    placeholder="Taller, hospital o domicilio"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Km traslado
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={250}
                    value={extraTransferKm}
                    onChange={(e) => setExtraTransferKm(Math.max(0, Number(e.target.value)))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono text-black focus:border-[#0088DC] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Descripción breve del percance
              </label>
              <textarea
                rows={2}
                value={incidentDescription}
                onChange={(e) => setIncidentDescription(e.target.value)}
                placeholder="Ej. Golpe en cruce, falla mecánica, requiero deslinde..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
          </div>

          {/* Automatic Quote Summary Box */}
          <div className="space-y-3 pt-4 border-t border-slate-200">
            {isClientSuspended && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-800">
                Tu cuenta está suspendida por Administración. No es posible enviar nuevas solicitudes hasta su reactivación.
              </div>
            )}

            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Cotización automática ({SERVICE_LABELS[selectedService]})</span>
                <span className="font-mono font-semibold text-[#004B9A]">
                  ETA {quote.etaMin} min
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-extrabold font-mono tabular-nums text-black">
                  {formatCurrencyMXN(quote.totalPrice)}
                </span>
                <span className="text-xs font-mono text-slate-500">
                  Base {formatCurrencyMXN(quote.baseFare)} + {quote.distanceKm} km
                </span>
              </div>
              {quote.isNightTariff && quote.nightSurchargeAmount > 0 && (
                <p className="text-xs font-semibold text-[#004B9A] flex items-center justify-between">
                  <span>Tarifa nocturna (22:00–06:00 · +{quote.nightSurchargePercent}%)</span>
                  <span className="font-mono">+{formatCurrencyMXN(quote.nightSurchargeAmount)}</span>
                </p>
              )}
              {quote.nearestProviderName && (
                <p className="text-xs text-slate-600">
                  Unidad más cercana disponible: <strong className="text-black">{quote.nearestProviderName}</strong>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isClientSuspended}
              className={`w-full min-h-[50px] rounded-xl text-sm sm:text-base font-bold transition-all ${
                isClientSuspended
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-[#004B9A] text-white hover:bg-[#003b7a] active:scale-[0.99] cursor-pointer'
              }`}
            >
              {isClientSuspended
                ? 'Cuenta suspendida'
                : `Confirmar y Solicitar ${SERVICE_OPTIONS.find((s) => s.type === selectedService)?.label}`}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // TAB 2: EVIDENCIAS Y DICTAMEN PDF
  if (activeTab === 'evidencias') {
    if (!evidenceTargetService) {
      return (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
          <Camera className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="mt-3 text-lg font-bold text-black">Sin servicios registrados</h2>
          <p className="mt-1 text-sm text-slate-600">
            Solicita una asistencia vial para subir fotografías, videos, audios y descargar tu
            dictamen en PDF.
          </p>
          <button
            type="button"
            onClick={() => onSelectTab('solicitar')}
            className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#004B9A] text-white text-sm font-bold cursor-pointer"
          >
            Solicitar Auxilio
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {myServices.length > 1 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-black">Evidencias y Dictamen</h1>
            <select
              value={evidenceTargetService.id}
              onChange={(e) => setSelectedEvidenceServiceId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-black"
            >
              {myServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.folio} — {SERVICE_LABELS[s.serviceType]} ({STATUS_LABELS[s.status]})
                </option>
              ))}
            </select>
          </div>
        )}
        <EvidenceDictamenPanel
          service={evidenceTargetService}
          actorRole="client"
          actorName={clientProfile.name}
          canEditDictamen={false}
        />
      </div>
    );
  }

  // TAB 3: HISTORIAL
  if (activeTab === 'historial') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-black">Historial de Asistencias</h1>
            <p className="text-xs text-slate-600">
              Consulta tus folios anteriores, costos y descarga dictámenes oficiales en PDF.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {myServices.length} registros
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {myServices.map((srv) => (
            <div
              key={srv.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono font-bold text-[#004B9A]">{srv.folio}</span>
                  <span>{formatDateTimeMX(srv.createdAt)}</span>
                </div>
                <h3 className="mt-1.5 text-base font-bold text-black">
                  {SERVICE_LABELS[srv.serviceType]} · {STATUS_LABELS[srv.status]}
                </h3>
                <p className="text-xs text-slate-600 mt-1">{srv.incidentAddress}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
                  <span className="font-bold text-black">{formatCurrencyMXN(srv.quotedPrice)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{srv.estimatedDistanceKm} km</span>
                  <span aria-hidden="true">·</span>
                  <span>{srv.evidence.length} evidencias</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => downloadDictamenPDF(srv)}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#004B9A] text-white text-xs font-bold px-3 hover:bg-[#003b7a] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Dictamen PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEvidenceServiceId(srv.id);
                    onSelectTab('evidencias');
                  }}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-black text-xs font-bold px-3 hover:bg-slate-50 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#0088DC]" />
                  <span>Ver Evidencias</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // TAB 4: PERFIL Y VEHÍCULO
  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-black">Perfil y Datos del Vehículo</h1>
        <p className="text-xs text-slate-600">
          Mantén actualizada tu información para agilizar cotizaciones, despacho y dictámenes de tránsito.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateClientProfile(profileForm);
        }}
        className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-6"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#004B9A]">
            <User className="w-4 h-4" />
            <span>Datos Personales y Póliza</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre completo
              </label>
              <input
                type="text"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm({...profileForm, name: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Teléfono</label>
              <input
                type="tel"
                required
                value={profileForm.phone}
                onChange={(e) => setProfileForm({...profileForm, phone: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={profileForm.email}
                onChange={(e) => setProfileForm({...profileForm, email: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contacto de emergencia
              </label>
              <input
                type="text"
                value={profileForm.emergencyContact}
                onChange={(e) =>
                  setProfileForm({...profileForm, emergencyContact: e.target.value})
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Aseguradora
              </label>
              <input
                type="text"
                value={profileForm.insuranceCompany}
                onChange={(e) =>
                  setProfileForm({...profileForm, insuranceCompany: e.target.value})
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Número de póliza
              </label>
              <input
                type="text"
                value={profileForm.policyNumber}
                onChange={(e) => setProfileForm({...profileForm, policyNumber: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#004B9A]">
            <Car className="w-4 h-4" />
            <span>Datos del Vehículo Principal</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Marca</label>
              <input
                type="text"
                required
                value={profileForm.vehicleBrand}
                onChange={(e) => setProfileForm({...profileForm, vehicleBrand: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Modelo</label>
              <input
                type="text"
                required
                value={profileForm.vehicleModel}
                onChange={(e) => setProfileForm({...profileForm, vehicleModel: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Año</label>
              <input
                type="text"
                value={profileForm.vehicleYear}
                onChange={(e) => setProfileForm({...profileForm, vehicleYear: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Color</label>
              <input
                type="text"
                value={profileForm.vehicleColor}
                onChange={(e) => setProfileForm({...profileForm, vehicleColor: e.target.value})}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Placas</label>
              <input
                type="text"
                required
                value={profileForm.vehiclePlate}
                onChange={(e) =>
                  setProfileForm({...profileForm, vehiclePlate: e.target.value.toUpperCase()})
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de vehículo
              </label>
              <select
                value={profileForm.vehicleType}
                onChange={(e) =>
                  setProfileForm({...profileForm, vehicleType: e.target.value as VehicleType})
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              >
                {(Object.keys(VEHICLE_LABELS) as VehicleType[]).map((vt) => (
                  <option key={vt} value={vt}>
                    {VEHICLE_LABELS[vt]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 min-h-[46px] px-6 rounded-xl bg-[#004B9A] text-white text-sm font-bold hover:bg-[#003b7a] transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Guardar Perfil</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const CLIENT_NAV_ITEMS = [
  {id: 'solicitar', label: 'Solicitar', icon: Navigation},
  {id: 'evidencias', label: 'Evidencias', icon: Camera},
  {id: 'historial', label: 'Historial', icon: History},
  {id: 'perfil', label: 'Perfil', icon: User},
];
