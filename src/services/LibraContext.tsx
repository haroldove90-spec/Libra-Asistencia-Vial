import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AppNotification,
  AppRole,
  ClientProfile,
  DictamenData,
  EvidenceItem,
  LatLng,
  ProviderType,
  SERVICE_LABELS,
  ServiceRequest,
  ServiceStatus,
  ServiceType,
  STATUS_LABELS,
  TariffRule,
  UserRecord,
  VehicleType,
} from '../types/libra';
import {calcDistanceKm, estimateEtaMin, stepTowards} from '../utils/geo';
import {playNotificationSound, triggerSystemNotification} from '../utils/sound';
import {
  mapClientProfileFromDb,
  mapClientProfileToDb,
  mapServiceFromDb,
  mapServiceToDb,
  mapTariffFromDb,
  mapTariffToDb,
  mapUserFromDb,
  mapUserToDb,
  supabase,
  SUPABASE_TABLES,
} from './supabaseConfig';

const STORAGE_KEY = 'libra_asistencia_vial_state_v1';
const SYNC_CHANNEL = 'libra-asistencia-vial-realtime';

interface PersistedState {
  users: UserRecord[];
  tariffs: TariffRule[];
  services: ServiceRequest[];
  clientProfile: ClientProfile;
}

const INITIAL_TARIFFS: TariffRule[] = [
  {
    serviceType: 'librador',
    label: 'Librador Vial',
    baseFare: 480,
    perKmRate: 22,
    commissionPercent: 18,
    nightSurchargePercent: 15,
    vehicleMultipliers: {
      automovil: 1.0,
      suv_pickup: 1.15,
      motocicleta: 0.85,
      pesado: 1.65,
    },
  },
  {
    serviceType: 'grua',
    label: 'Grúa y Arrastre',
    baseFare: 850,
    perKmRate: 38,
    commissionPercent: 20,
    nightSurchargePercent: 20,
    vehicleMultipliers: {
      automovil: 1.0,
      suv_pickup: 1.25,
      motocicleta: 0.8,
      pesado: 2.1,
    },
  },
  {
    serviceType: 'ambulancia',
    label: 'Ambulancia',
    baseFare: 1250,
    perKmRate: 45,
    commissionPercent: 15,
    nightSurchargePercent: 15,
    vehicleMultipliers: {
      automovil: 1.0,
      suv_pickup: 1.0,
      motocicleta: 1.0,
      pesado: 1.15,
    },
  },
  {
    serviceType: 'abogado',
    label: 'Abogado Vial',
    baseFare: 950,
    perKmRate: 18,
    commissionPercent: 18,
    nightSurchargePercent: 10,
    vehicleMultipliers: {
      automovil: 1.0,
      suv_pickup: 1.05,
      motocicleta: 0.95,
      pesado: 1.35,
    },
  },
];

const INITIAL_CLIENT_PROFILE: ClientProfile = {
  id: 'usr-client-1',
  name: 'Alejandro Mendoza Ríos',
  phone: '55 4821 9034',
  email: 'alejandro.mendoza@correo.mx',
  emergencyContact: 'Laura Mendoza · 55 3910 2281',
  insuranceCompany: 'Quálitas Seguros',
  policyNumber: 'POL-884120-MX',
  vehicleBrand: 'Volkswagen',
  vehicleModel: 'Jetta Comfortline',
  vehicleYear: '2023',
  vehicleColor: 'Gris Platino',
  vehiclePlate: 'NXP-482-B',
  vehicleType: 'automovil',
};

const INITIAL_USERS: UserRecord[] = [
  {
    id: 'usr-client-1',
    name: 'Alejandro Mendoza Ríos',
    email: 'alejandro.mendoza@correo.mx',
    phone: '55 4821 9034',
    role: 'client',
    active: true,
    verified: true,
    online: true,
    vehicleModel: 'VW Jetta 2023',
    vehiclePlate: 'NXP-482-B',
    rating: 4.9,
    completedServices: 3,
    location: {lat: 19.427, lng: -99.1676},
    lastLocationUpdate: new Date().toISOString(),
    documents: [
      {id: 'd-c1', name: 'INE / Identificación oficial', status: 'validado', updatedAt: '2026-11-12'},
      {id: 'd-c2', name: 'Tarjeta de circulación', status: 'validado', updatedAt: '2026-11-12'},
    ],
    createdAt: '2026-09-10',
  },
  {
    id: 'usr-client-2',
    name: 'Sofía Hernández Castro',
    email: 'sofia.hernandez@correo.mx',
    phone: '55 7219 3310',
    role: 'client',
    active: true,
    verified: false,
    online: false,
    vehicleModel: 'Mazda CX-5 2024',
    vehiclePlate: 'PGT-912-A',
    rating: 4.8,
    completedServices: 1,
    location: {lat: 19.4194, lng: -99.1618},
    lastLocationUpdate: new Date().toISOString(),
    documents: [
      {id: 'd-c3', name: 'INE / Identificación oficial', status: 'validado', updatedAt: '2026-12-01'},
      {id: 'd-c4', name: 'Póliza de seguro vigente', status: 'pendiente', updatedAt: '2026-12-10'},
    ],
    createdAt: '2026-11-28',
  },
  {
    id: 'usr-prov-librador',
    name: 'Carlos Eduardo Salinas',
    email: 'carlos.salinas@libravial.mx',
    phone: '55 6120 4490',
    role: 'librador',
    active: true,
    verified: true,
    online: true,
    unitName: 'Unidad Librador L-04',
    vehicleModel: 'Toyota Hilux Auxilio',
    vehiclePlate: 'LBR-041-CD',
    licenseNumber: 'PER-VIAL-9921',
    rating: 4.96,
    completedServices: 142,
    location: {lat: 19.4352, lng: -99.1528},
    lastLocationUpdate: new Date().toISOString(),
    documents: [
      {id: 'd-l1', name: 'Licencia de conducir vigente', status: 'validado', updatedAt: '2026-10-02'},
      {id: 'd-l2', name: 'Acreditación de Perito / Librador', status: 'validado', updatedAt: '2026-10-02'},
      {id: 'd-l3', name: 'Seguro de responsabilidad civil', status: 'validado', updatedAt: '2026-10-02'},
    ],
    createdAt: '2026-04-14',
  },
  {
    id: 'usr-prov-grua',
    name: 'Roberto Domínguez Vargas',
    email: 'roberto.gruas@libravial.mx',
    phone: '55 8301 7742',
    role: 'grua',
    active: true,
    verified: true,
    online: true,
    unitName: 'Grúa Plataforma G-12',
    vehicleModel: 'Isuzu ELF 600 Plataforma',
    vehiclePlate: 'GRU-128-MX',
    licenseNumber: 'FED-B-77412',
    rating: 4.92,
    completedServices: 218,
    location: {lat: 19.4212, lng: -99.1745},
    lastLocationUpdate: new Date().toISOString(),
    documents: [
      {id: 'd-g1', name: 'Licencia Federal Tipo B', status: 'validado', updatedAt: '2026-08-19'},
      {id: 'd-g2', name: 'Permiso SCT de arrastre', status: 'validado', updatedAt: '2026-08-19'},
      {id: 'd-g3', name: 'Póliza de daños en traslado', status: 'validado', updatedAt: '2026-08-19'},
    ],
    createdAt: '2026-03-05',
  },
  {
    id: 'usr-prov-ambulancia',
    name: 'Dra. Mariana Vega Morales',
    email: 'mariana.vega@libravial.mx',
    phone: '55 9182 5501',
    role: 'ambulancia',
    active: true,
    verified: true,
    online: true,
    unitName: 'Ambulancia Terapia A-07',
    vehicleModel: 'Mercedes Sprinter Urgencias',
    vehiclePlate: 'AMB-074-MX',
    licenseNumber: 'COFEPRIS-44019',
    rating: 4.99,
    completedServices: 96,
    location: {lat: 19.4408, lng: -99.1792},
    lastLocationUpdate: new Date().toISOString(),
    documents: [
      {id: 'd-a1', name: 'Dictamen COFEPRIS vigente', status: 'validado', updatedAt: '2026-09-22'},
      {id: 'd-a2', name: 'Cédula TUM / Médico', status: 'validado', updatedAt: '2026-09-22'},
      {id: 'd-a3', name: 'Póliza unidad de emergencia', status: 'validado', updatedAt: '2026-09-22'},
    ],
    createdAt: '2026-05-11',
  },
  {
    id: 'usr-prov-abogado',
    name: 'Lic. Fernando Ortega Paredes',
    email: 'fernando.ortega@libravial.mx',
    phone: '55 5409 8812',
    role: 'abogado',
    active: true,
    verified: true,
    online: true,
    unitName: 'Unidad Jurídica J-02',
    vehicleModel: 'Honda Civic Jurídico',
    vehiclePlate: 'LEG-204-MX',
    licenseNumber: 'CED-PROF-8834120',
    rating: 4.95,
    completedServices: 84,
    location: {lat: 19.4158, lng: -99.1564},
    lastLocationUpdate: new Date().toISOString(),
    documents: [
      {id: 'd-j1', name: 'Cédula Profesional SEP', status: 'validado', updatedAt: '2026-07-08'},
      {id: 'd-j2', name: 'Constancia de Registro Penal Vial', status: 'validado', updatedAt: '2026-07-08'},
      {id: 'd-j3', name: 'Identificación oficial vigente', status: 'pendiente', updatedAt: '2026-12-14'},
    ],
    createdAt: '2026-06-02',
  },
];

const INITIAL_SERVICES: ServiceRequest[] = [
  {
    id: 'srv-1001',
    folio: 'LBR-26041',
    serviceType: 'librador',
    status: 'finalizado',
    clientId: 'usr-client-1',
    clientName: 'Alejandro Mendoza Ríos',
    clientPhone: '55 4821 9034',
    vehicleSummary: 'Volkswagen Jetta Comfortline 2023 Gris Platino',
    vehiclePlate: 'NXP-482-B',
    vehicleType: 'automovil',
    incidentAddress: 'Av. Paseo de la Reforma 222, Juárez, Cuauhtémoc, CDMX',
    incidentDescription: 'Alcance lateral derecho en incorporación de carril central sin lesionados.',
    clientLocation: {lat: 19.4285, lng: -99.1617},
    estimatedDistanceKm: 3.4,
    estimatedEtaMin: 9,
    quotedPrice: 555,
    commissionAmount: 100,
    providerEarnings: 455,
    providerId: 'usr-prov-librador',
    providerName: 'Carlos Eduardo Salinas',
    providerPhone: '55 6120 4490',
    providerUnit: 'Unidad Librador L-04',
    providerPlate: 'LBR-041-CD',
    providerLocation: {lat: 19.4285, lng: -99.1617},
    rejectedProviderIds: [],
    evidence: [],
    dictamen: {
      folio: 'DIC-26041',
      incidentType: 'Colisión por alcance lateral',
      weatherCondition: 'Despejado',
      roadCondition: 'Pavimento seco con señalización visible',
      preliminaryResponsibility: 'Tercero involucrado por invasión de carril sin direccional',
      visibleDamages: 'Fascia delantera derecha y salpicadera con rayón profundo.',
      technicalNarrative:
        'Se inspecciona la posición final de ambos vehículos sobre Av. Paseo de la Reforma. Se valida prioridad de paso del vehículo VW Jetta NXP-482-B y se acuerda pase de reparación.',
      legalAdviceEnabled: true,
      legalNotes: 'Expediente revisado por área jurídica. Sin necesidad de traslado a Juzgado Cívico.',
      thirdPartyVehicle: 'Nissan Versa 2021 Blanco',
      thirdPartyPlate: 'MKT-319-C',
      generatedAt: new Date(Date.now() - 86400000).toISOString(),
      signedByProvider: 'Carlos Eduardo Salinas',
    },
    createdAt: new Date(Date.now() - 90000000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    completedAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'srv-1002',
    folio: 'LBR-26042',
    serviceType: 'grua',
    status: 'en_camino',
    clientId: 'usr-client-2',
    clientName: 'Sofía Hernández Castro',
    clientPhone: '55 7219 3310',
    vehicleSummary: 'Mazda CX-5 2024 Rojo',
    vehiclePlate: 'PGT-912-A',
    vehicleType: 'suv_pickup',
    incidentAddress: 'Av. Álvaro Obregón 140, Roma Norte, CDMX',
    incidentDescription: 'Falla de transmisión en cruce principal, requiere plataforma a taller autorizado.',
    clientLocation: {lat: 19.4184, lng: -99.1622},
    destinationAddress: 'Taller Mazda Polanco, Ejercito Nacional 418',
    estimatedDistanceKm: 4.8,
    estimatedEtaMin: 11,
    quotedPrice: 1291,
    commissionAmount: 258,
    providerEarnings: 1033,
    providerId: 'usr-prov-grua',
    providerName: 'Roberto Domínguez Vargas',
    providerPhone: '55 8301 7742',
    providerUnit: 'Grúa Plataforma G-12',
    providerPlate: 'GRU-128-MX',
    providerLocation: {lat: 19.4235, lng: -99.1715},
    rejectedProviderIds: [],
    evidence: [],
    createdAt: new Date(Date.now() - 900000).toISOString(),
    updatedAt: new Date(Date.now() - 120000).toISOString(),
  },
];

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed.users && parsed.tariffs && parsed.services && parsed.clientProfile) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default seed data
  }
  return {
    users: INITIAL_USERS,
    tariffs: INITIAL_TARIFFS,
    services: INITIAL_SERVICES,
    clientProfile: INITIAL_CLIENT_PROFILE,
  };
}

export interface QuoteBreakdown {
  baseFare: number;
  distanceKm: number;
  distanceCost: number;
  vehicleMultiplier: number;
  subtotal: number;
  isNightTariff: boolean;
  nightSurchargePercent: number;
  nightSurchargeAmount: number;
  totalPrice: number;
  commissionAmount: number;
  providerEarnings: number;
  etaMin: number;
  nearestProviderName?: string;
}

interface LibraContextValue {
  users: UserRecord[];
  tariffs: TariffRule[];
  services: ServiceRequest[];
  clientProfile: ClientProfile;
  isClientSuspended: boolean;
  notifications: AppNotification[];
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  activeViewRole: AppRole | null;
  setActiveViewRole: (role: AppRole | null) => void;
  dismissNotification: (id: string) => void;
  pushNotification: (title: string, message: string, tone?: 'info' | 'success' | 'alert', serviceId?: string) => void;

  // Quotes & Services
  calculateQuote: (
    serviceType: ServiceType,
    vehicleType: VehicleType,
    clientLocation: LatLng,
    extraTransferKm?: number
  ) => QuoteBreakdown;
  createServiceRequest: (params: {
    serviceType: ServiceType;
    vehicleType: VehicleType;
    incidentAddress: string;
    incidentDescription: string;
    destinationAddress?: string;
    clientLocation: LatLng;
    extraTransferKm?: number;
  }) => ServiceRequest | null;
  cancelService: (serviceId: string, reason?: string) => void;
  acceptService: (serviceId: string, providerId: string) => void;
  rejectService: (serviceId: string, providerId: string) => void;
  manualAssignService: (serviceId: string, providerId: string) => void;
  updateServiceStatus: (serviceId: string, status: ServiceStatus) => void;
  addEvidence: (serviceId: string, item: Omit<EvidenceItem, 'id' | 'createdAt'>) => void;
  saveDictamen: (serviceId: string, dictamen: DictamenData) => void;

  // Providers & GPS
  getProvidersForRole: (role: ProviderType) => UserRecord[];
  getProviderForRole: (role: ProviderType) => UserRecord | undefined;
  selectedProviderByRole: Partial<Record<ProviderType, string>>;
  selectProviderForRole: (role: ProviderType, providerId: string) => void;
  toggleProviderOnline: (providerId: string) => void;
  updateProviderLocation: (providerId: string, location: LatLng) => void;
  advanceProviderTowardsActiveService: (providerId: string) => void;

  // Admin Users & Tariffs
  addUser: (user: {
    name: string;
    email: string;
    phone: string;
    role: 'client' | ProviderType;
    unitName?: string;
    vehicleModel?: string;
    vehiclePlate?: string;
  }) => void;
  toggleUserActive: (userId: string) => void;
  updateDocumentStatus: (userId: string, docId: string, status: 'validado' | 'pendiente' | 'rechazado') => void;
  updateTariff: (rule: TariffRule) => void;

  // Client Profile
  updateClientProfile: (profile: ClientProfile) => void;
}

const LibraContext = createContext<LibraContextValue | null>(null);

export const LibraProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeViewRole, setActiveViewRole] = useState<AppRole | null>(null);
  const [selectedProviderByRole, setSelectedProviderByRole] = useState<
    Partial<Record<ProviderType, string>>
  >({});

  const stateRef = useRef(state);
  const soundEnabledRef = useRef(soundEnabled);
  const activeViewRoleRef = useRef<AppRole | null>(activeViewRole);
  const selectedProviderByRoleRef = useRef(selectedProviderByRole);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const localServiceWriteTsRef = useRef<Map<string, number>>(new Map());
  const lastSyncErrorAtRef = useRef<number>(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    activeViewRoleRef.current = activeViewRole;
  }, [activeViewRole]);

  useEffect(() => {
    selectedProviderByRoleRef.current = selectedProviderByRole;
  }, [selectedProviderByRole]);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const pushLocalOnlyNotification = useCallback(
    (
      title: string,
      message: string,
      tone: 'info' | 'success' | 'alert' = 'info',
      serviceId?: string
    ) => {
      const item: AppNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        tone,
        createdAt: new Date().toISOString(),
        serviceId,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 5));
      if (soundEnabledRef.current) {
        playNotificationSound(tone);
      }
      triggerSystemNotification(title, message);
      window.setTimeout(() => {
        setNotifications((prev) => prev.filter((n) => n.id !== item.id));
      }, 6500);
      return item;
    },
    []
  );

  const pushNotification = useCallback(
    (
      title: string,
      message: string,
      tone: 'info' | 'success' | 'alert' = 'info',
      serviceId?: string
    ) => {
      const item = pushLocalOnlyNotification(title, message, tone, serviceId);
      try {
        channelRef.current?.postMessage({type: 'NOTIFY', payload: item});
      } catch {
        // Ignore cross-tab broadcast errors
      }
    },
    [pushLocalOnlyNotification]
  );

  const reportSupabaseWriteError = useCallback(
    (tableLabel: string, errorMessage: string) => {
      console.error(`Supabase sync error (${tableLabel}):`, errorMessage);
      const now = Date.now();
      if (now - lastSyncErrorAtRef.current > 8000) {
        lastSyncErrorAtRef.current = now;
        pushLocalOnlyNotification(
          'Aviso de sincronización',
          `No se pudo guardar en ${tableLabel}. Verifica tu conexión o el esquema SQL (${errorMessage}).`,
          'alert'
        );
      }
    },
    [pushLocalOnlyNotification]
  );

  const persistAndBroadcast = useCallback((next: PersistedState) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full fallback (e.g., offline large media)
    }
    try {
      channelRef.current?.postMessage({type: 'STATE_SYNC', payload: next});
    } catch {
      // Ignore broadcast errors
    }
  }, []);

  const syncDiffToSupabase = useCallback(
    (prev: PersistedState, next: PersistedState) => {
      const client = supabase;
      if (!client) return;

      const changedUsers = next.users.filter((u) => {
        const old = prev.users.find((p) => p.id === u.id);
        return !old || JSON.stringify(old) !== JSON.stringify(u);
      });
      if (changedUsers.length > 0) {
        client
          .from(SUPABASE_TABLES.users)
          .upsert(changedUsers.map(mapUserToDb), {onConflict: 'id'})
          .then(({error}) => {
            if (error) reportSupabaseWriteError('usuarios', error.message);
          });
      }

      const changedTariffs = next.tariffs.filter((t) => {
        const old = prev.tariffs.find((p) => p.serviceType === t.serviceType);
        return !old || JSON.stringify(old) !== JSON.stringify(t);
      });
      if (changedTariffs.length > 0) {
        client
          .from(SUPABASE_TABLES.tariffs)
          .upsert(changedTariffs.map(mapTariffToDb), {onConflict: 'service_type'})
          .then(({error}) => {
            if (error) reportSupabaseWriteError('tarifas', error.message);
          });
      }

      const changedServices = next.services.filter((s) => {
        const old = prev.services.find((p) => p.id === s.id);
        return !old || JSON.stringify(old) !== JSON.stringify(s);
      });
      if (changedServices.length > 0) {
        const now = Date.now();
        changedServices.forEach((s) => localServiceWriteTsRef.current.set(s.id, now));
        client
          .from(SUPABASE_TABLES.services)
          .upsert(changedServices.map(mapServiceToDb), {onConflict: 'id'})
          .then(({error}) => {
            if (error) reportSupabaseWriteError('servicios', error.message);
          });
      }

      if (JSON.stringify(prev.clientProfile) !== JSON.stringify(next.clientProfile)) {
        client
          .from(SUPABASE_TABLES.clientProfiles)
          .upsert(mapClientProfileToDb(next.clientProfile), {onConflict: 'id'})
          .then(({error}) => {
            if (error) reportSupabaseWriteError('perfil de cliente', error.message);
          });
      }
    },
    [reportSupabaseWriteError]
  );

  const updateState = useCallback(
    (updater: (prev: PersistedState) => PersistedState) => {
      setState((prev) => {
        const next = updater(prev);
        stateRef.current = next;
        persistAndBroadcast(next);
        syncDiffToSupabase(prev, next);
        return next;
      });
    },
    [persistAndBroadcast, syncDiffToSupabase]
  );

  // Supabase initial hydration & Realtime sync across devices with sound alerts
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;

    const hydrateFromSupabase = async () => {
      try {
        const [usersRes, tariffsRes, servicesRes, profileRes] = await Promise.all([
          client.from(SUPABASE_TABLES.users).select('*').order('created_at', {ascending: false}),
          client.from(SUPABASE_TABLES.tariffs).select('*'),
          client.from(SUPABASE_TABLES.services).select('*').order('created_at', {ascending: false}),
          client.from(SUPABASE_TABLES.clientProfiles).select('*').limit(1),
        ]);

        if (!active) return;

        const schemaInitialized =
          !usersRes.error &&
          !servicesRes.error &&
          Array.isArray(usersRes.data) &&
          usersRes.data.length > 0;

        setState((prev) => {
          const next: PersistedState = {
            users:
              !usersRes.error && usersRes.data && usersRes.data.length > 0
                ? usersRes.data.map((r) => mapUserFromDb(r as Record<string, unknown>))
                : prev.users,
            tariffs:
              !tariffsRes.error && tariffsRes.data && tariffsRes.data.length > 0
                ? tariffsRes.data.map((r) => mapTariffFromDb(r as Record<string, unknown>))
                : prev.tariffs,
            // When Supabase schema is live, trust Supabase services list directly (even if empty)
            // so all devices stay 100% consistent without ghost local demo records disappearing later
            services:
              !servicesRes.error && Array.isArray(servicesRes.data)
                ? servicesRes.data.length > 0 || schemaInitialized
                  ? servicesRes.data.map((r) => mapServiceFromDb(r as Record<string, unknown>))
                  : prev.services
                : prev.services,
            clientProfile:
              !profileRes.error && profileRes.data && profileRes.data.length > 0
                ? mapClientProfileFromDb(profileRes.data[0] as Record<string, unknown>)
                : prev.clientProfile,
          };
          stateRef.current = next;
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore
          }
          return next;
        });
      } catch {
        // Keep local fallback smoothly until SQL schema is executed in Supabase
      }
    };

    hydrateFromSupabase();

    const realtimeChannel = client
      .channel('libra-realtime-sync')
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: SUPABASE_TABLES.services},
        (payload) => {
          if (!active || !payload.new || Object.keys(payload.new).length === 0) return;
          const incoming = mapServiceFromDb(payload.new as Record<string, unknown>);
          const prevService = stateRef.current.services.find((s) => s.id === incoming.id);
          const lastLocalWrite = localServiceWriteTsRef.current.get(incoming.id) ?? 0;
          const isRemoteEvent = Date.now() - lastLocalWrite > 2500;

          setState((prev) => {
            const exists = prev.services.some((s) => s.id === incoming.id);
            const nextServices = exists
              ? prev.services.map((s) => (s.id === incoming.id ? incoming : s))
              : [incoming, ...prev.services];
            const nextState = {...prev, services: nextServices};
            stateRef.current = nextState;
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
            } catch {
              // Ignore
            }
            return nextState;
          });

          if (!isRemoteEvent) return;

          const currentRole = activeViewRoleRef.current;
          const currentClientId = stateRef.current.clientProfile.id;

          // 1. New pending request created on another device
          if (!prevService && incoming.status === 'pendiente') {
            if (currentRole === 'admin' || currentRole === incoming.serviceType) {
              pushLocalOnlyNotification(
                `Nueva solicitud · ${SERVICE_LABELS[incoming.serviceType]}`,
                `${incoming.folio} en ${incoming.incidentAddress} · ${incoming.clientName} ($${incoming.quotedPrice} MXN)`,
                'alert',
                incoming.id
              );
            }
            return;
          }

          if (!prevService) return;

          // 2. Legal dossier enabled remotely -> Alert Abogado & Admin
          if (!prevService.dictamen?.legalAdviceEnabled && incoming.dictamen?.legalAdviceEnabled) {
            if (currentRole === 'abogado' || currentRole === 'admin') {
              pushLocalOnlyNotification(
                `Expediente jurídico habilitado · ${incoming.folio}`,
                `Disponible para asesoría legal en el módulo de Abogado Vial.`,
                'alert',
                incoming.id
              );
            }
          }

          // 3. Status or assignment changed remotely
          const statusChanged = prevService.status !== incoming.status;
          const providerChanged = prevService.providerId !== incoming.providerId;

          if (statusChanged || providerChanged) {
            if (currentRole === 'client' && incoming.clientId === currentClientId) {
              if (incoming.status === 'cancelado') {
                pushLocalOnlyNotification(
                  `Servicio cancelado · ${incoming.folio}`,
                  'Tu solicitud ha sido marcada como cancelada.',
                  'alert',
                  incoming.id
                );
              } else if (providerChanged && incoming.providerName) {
                pushLocalOnlyNotification(
                  'Unidad asignada en camino',
                  `${incoming.providerName} (${incoming.providerUnit || 'Unidad Libra'}) atiende ${incoming.folio}. ETA: ${incoming.estimatedEtaMin} min.`,
                  'success',
                  incoming.id
                );
              } else if (statusChanged) {
                pushLocalOnlyNotification(
                  `Actualización · ${incoming.folio}`,
                  `Tu asistencia cambió a: ${STATUS_LABELS[incoming.status]}.`,
                  incoming.status === 'finalizado' ? 'success' : 'info',
                  incoming.id
                );
              }
            } else if (
              currentRole &&
              currentRole !== 'admin' &&
              currentRole !== 'client'
            ) {
              const selectedId = selectedProviderByRoleRef.current[currentRole];
              const myProvider =
                (selectedId && stateRef.current.users.find((u) => u.id === selectedId)) ||
                stateRef.current.users.find((u) => u.role === currentRole);

              if (myProvider && incoming.providerId === myProvider.id && providerChanged) {
                pushLocalOnlyNotification(
                  `Servicio asignado · ${incoming.folio}`,
                  `Administración te asignó la asistencia en ${incoming.incidentAddress}.`,
                  'alert',
                  incoming.id
                );
              } else if (
                myProvider &&
                prevService.providerId === myProvider.id &&
                incoming.status === 'cancelado'
              ) {
                pushLocalOnlyNotification(
                  `Servicio cancelado · ${incoming.folio}`,
                  'El cliente o administración canceló esta solicitud.',
                  'alert',
                  incoming.id
                );
              }
            } else if (currentRole === 'admin' && statusChanged) {
              pushLocalOnlyNotification(
                `${incoming.folio} · ${STATUS_LABELS[incoming.status]}`,
                `${SERVICE_LABELS[incoming.serviceType]} — ${incoming.clientName}`,
                incoming.status === 'cancelado' ? 'alert' : 'info',
                incoming.id
              );
            }
          }

          // 4. All online providers rejected -> alert Admin
          if (
            currentRole === 'admin' &&
            incoming.status === 'pendiente' &&
            incoming.rejectedProviderIds.length > prevService.rejectedProviderIds.length
          ) {
            const onlineCompatible = stateRef.current.users.filter(
              (u) => u.role === incoming.serviceType && u.active && u.online
            );
            const allRejected =
              onlineCompatible.length > 0 &&
              onlineCompatible.every((u) => incoming.rejectedProviderIds.includes(u.id));
            if (allRejected) {
              pushLocalOnlyNotification(
                `Requiere asignación manual · ${incoming.folio}`,
                `Todas las unidades en línea rechazaron esta solicitud de ${SERVICE_LABELS[incoming.serviceType]}.`,
                'alert',
                incoming.id
              );
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: SUPABASE_TABLES.users},
        (payload) => {
          if (!active || !payload.new || Object.keys(payload.new).length === 0) return;
          const incoming = mapUserFromDb(payload.new as Record<string, unknown>);
          setState((prev) => {
            const exists = prev.users.some((u) => u.id === incoming.id);
            const nextUsers = exists
              ? prev.users.map((u) => (u.id === incoming.id ? incoming : u))
              : [incoming, ...prev.users];
            const nextState = {...prev, users: nextUsers};
            stateRef.current = nextState;
            return nextState;
          });
        }
      )
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: SUPABASE_TABLES.tariffs},
        (payload) => {
          if (!active || !payload.new || Object.keys(payload.new).length === 0) return;
          const incoming = mapTariffFromDb(payload.new as Record<string, unknown>);
          setState((prev) => {
            const nextState = {
              ...prev,
              tariffs: prev.tariffs.map((t) =>
                t.serviceType === incoming.serviceType ? incoming : t
              ),
            };
            stateRef.current = nextState;
            return nextState;
          });
        }
      )
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: SUPABASE_TABLES.clientProfiles},
        (payload) => {
          if (!active || !payload.new || Object.keys(payload.new).length === 0) return;
          const incoming = mapClientProfileFromDb(payload.new as Record<string, unknown>);
          setState((prev) => {
            const nextState = {...prev, clientProfile: incoming};
            stateRef.current = nextState;
            return nextState;
          });
        }
      )
      .subscribe();

    return () => {
      active = false;
      client.removeChannel(realtimeChannel);
    };
  }, [pushLocalOnlyNotification]);

  // Real-time cross-tab synchronization via BroadcastChannel
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel(SYNC_CHANNEL);
    channelRef.current = channel;
    channel.onmessage = (event) => {
      if (event.data?.type === 'STATE_SYNC' && event.data.payload) {
        const synced = event.data.payload as PersistedState;
        stateRef.current = synced;
        setState(synced);
      }
      if (event.data?.type === 'NOTIFY' && event.data.payload) {
        const n = event.data.payload as AppNotification;
        setNotifications((prev) => [n, ...prev].slice(0, 5));
        if (soundEnabledRef.current) {
          playNotificationSound(n.tone);
        }
      }
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  const isClientSuspended = useMemo(() => {
    const clientUser = state.users.find((u) => u.id === state.clientProfile.id);
    return clientUser ? !clientUser.active : false;
  }, [state.clientProfile.id, state.users]);

  const calculateQuote = useCallback(
    (
      serviceType: ServiceType,
      vehicleType: VehicleType,
      clientLocation: LatLng,
      extraTransferKm = 0
    ): QuoteBreakdown => {
      const rule =
        state.tariffs.find((t) => t.serviceType === serviceType) || INITIAL_TARIFFS[0];

      const availableProviders = state.users.filter(
        (u) => u.role === serviceType && u.active && u.online
      );

      let nearestDist = 3.5;
      let nearestProviderName: string | undefined;

      if (availableProviders.length > 0) {
        const sorted = [...availableProviders]
          .map((p) => ({
            provider: p,
            dist: calcDistanceKm(p.location, clientLocation),
          }))
          .sort((a, b) => a.dist - b.dist);
        nearestDist = sorted[0].dist;
        nearestProviderName = sorted[0].provider.unitName || sorted[0].provider.name;
      }

      const totalDistanceKm = Number((nearestDist + Math.max(0, extraTransferKm)).toFixed(1));
      const multiplier = rule.vehicleMultipliers[vehicleType] ?? 1;
      const distanceCost = Math.round(totalDistanceKm * rule.perKmRate);
      const subtotal = Math.round((rule.baseFare + distanceCost) * multiplier);

      // Night tariff applies automatically between 22:00 and 06:00 local time
      const currentHour = new Date().getHours();
      const isNightTariff = currentHour >= 22 || currentHour < 6;
      const nightSurchargePercent = Math.max(0, rule.nightSurchargePercent || 0);
      const nightSurchargeAmount = isNightTariff
        ? Math.round((subtotal * nightSurchargePercent) / 100)
        : 0;

      const totalPrice = subtotal + nightSurchargeAmount;
      const commissionAmount = Math.round((totalPrice * rule.commissionPercent) / 100);
      const providerEarnings = totalPrice - commissionAmount;

      return {
        baseFare: rule.baseFare,
        distanceKm: totalDistanceKm,
        distanceCost,
        vehicleMultiplier: multiplier,
        subtotal,
        isNightTariff,
        nightSurchargePercent,
        nightSurchargeAmount,
        totalPrice,
        commissionAmount,
        providerEarnings,
        etaMin: estimateEtaMin(nearestDist),
        nearestProviderName,
      };
    },
    [state.tariffs, state.users]
  );

  const createServiceRequest: LibraContextValue['createServiceRequest'] = useCallback(
    ({
      serviceType,
      vehicleType,
      incidentAddress,
      incidentDescription,
      destinationAddress,
      clientLocation,
      extraTransferKm = 0,
    }) => {
      if (isClientSuspended) {
        pushNotification(
          'Cuenta suspendida',
          'Tu cuenta fue suspendida por Administración. Comunícate con soporte para reactivar solicitudes.',
          'alert'
        );
        return null;
      }

      const quote = calculateQuote(serviceType, vehicleType, clientLocation, extraTransferKm);
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const ym = `${String(nowDate.getFullYear()).slice(-2)}${String(
        nowDate.getMonth() + 1
      ).padStart(2, '0')}`;
      const uniqueCode = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
      const cp = state.clientProfile;

      const newReq: ServiceRequest = {
        id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        folio: `LBR-${ym}-${uniqueCode}`,
        serviceType,
        status: 'pendiente',
        clientId: cp.id,
        clientName: cp.name,
        clientPhone: cp.phone,
        vehicleSummary: `${cp.vehicleBrand} ${cp.vehicleModel} ${cp.vehicleYear} ${cp.vehicleColor}`.trim(),
        vehiclePlate: cp.vehiclePlate,
        vehicleType,
        incidentAddress: incidentAddress.trim() || 'Ubicación GPS actual',
        incidentDescription:
          incidentDescription.trim() || `Solicitud de ${SERVICE_LABELS[serviceType]} bajo demanda.`,
        clientLocation,
        destinationAddress: destinationAddress?.trim() || undefined,
        estimatedDistanceKm: quote.distanceKm,
        estimatedEtaMin: quote.etaMin,
        quotedPrice: quote.totalPrice,
        commissionAmount: quote.commissionAmount,
        providerEarnings: quote.providerEarnings,
        rejectedProviderIds: [],
        evidence: [],
        createdAt: now,
        updatedAt: now,
      };

      updateState((prev) => ({
        ...prev,
        services: [newReq, ...prev.services],
      }));

      pushNotification(
        `Nueva solicitud · ${SERVICE_LABELS[serviceType]}`,
        `${newReq.folio} en ${newReq.incidentAddress} · Tarifa estimada $${newReq.quotedPrice} MXN`,
        'alert',
        newReq.id
      );

      return newReq;
    },
    [calculateQuote, isClientSuspended, pushNotification, state.clientProfile, updateState]
  );

  const cancelService = useCallback(
    (serviceId: string, reason?: string) => {
      const target = state.services.find((s) => s.id === serviceId);
      if (!target || target.status === 'finalizado' || target.status === 'cancelado') return;

      updateState((prev) => ({
        ...prev,
        services: prev.services.map((s) =>
          s.id === serviceId
            ? {
                ...s,
                status: 'cancelado',
                estimatedEtaMin: 0,
                incidentDescription: reason
                  ? `${s.incidentDescription} [Cancelado: ${reason}]`
                  : s.incidentDescription,
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));

      pushNotification(
        `Solicitud cancelada · ${target.folio}`,
        reason || 'La solicitud de asistencia vial ha sido cancelada.',
        'alert',
        serviceId
      );
    },
    [pushNotification, state.services, updateState]
  );

  const acceptService = useCallback(
    (serviceId: string, providerId: string) => {
      const provider = state.users.find((u) => u.id === providerId);
      const service = state.services.find((s) => s.id === serviceId);
      if (!provider || !service || !provider.active) return;

      const dist = calcDistanceKm(provider.location, service.clientLocation);
      const eta = estimateEtaMin(dist);

      updateState((prev) => ({
        ...prev,
        services: prev.services.map((s) =>
          s.id === serviceId
            ? {
                ...s,
                status: 'en_camino',
                providerId: provider.id,
                providerName: provider.name,
                providerPhone: provider.phone,
                providerUnit: provider.unitName || provider.vehicleModel || 'Unidad Libra',
                providerPlate: provider.vehiclePlate || 'LBR-000',
                providerLocation: {...provider.location},
                estimatedDistanceKm: dist,
                estimatedEtaMin: eta,
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));

      pushNotification(
        'Unidad asignada en camino',
        `${provider.name} (${provider.unitName || 'Unidad Libra'}) aceptó ${service.folio}. Llegada estimada: ${eta} min.`,
        'success',
        serviceId
      );
    },
    [pushNotification, state.services, state.users, updateState]
  );

  const rejectService = useCallback(
    (serviceId: string, providerId: string) => {
      const target = state.services.find((s) => s.id === serviceId);
      if (!target) return;

      const nextRejected = Array.from(new Set([...target.rejectedProviderIds, providerId]));
      const onlineCompatible = state.users.filter(
        (u) => u.role === target.serviceType && u.active && u.online
      );
      const allRejected =
        onlineCompatible.length === 0 ||
        onlineCompatible.every((u) => nextRejected.includes(u.id));

      updateState((prev) => ({
        ...prev,
        services: prev.services.map((s) =>
          s.id === serviceId
            ? {
                ...s,
                rejectedProviderIds: Array.from(new Set([...s.rejectedProviderIds, providerId])),
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));

      if (allRejected) {
        pushNotification(
          `Sin unidades disponibles · ${target.folio}`,
          'Todas las unidades en línea rechazaron esta solicitud. Requiere asignación manual en Administración.',
          'alert',
          serviceId
        );
      } else {
        pushNotification(
          'Solicitud rechazada',
          'La alerta se redirigirá automáticamente a la siguiente unidad disponible.',
          'info',
          serviceId
        );
      }
    },
    [pushNotification, state.services, state.users, updateState]
  );

  const manualAssignService = useCallback(
    (serviceId: string, providerId: string) => {
      const service = state.services.find((s) => s.id === serviceId);
      if (!service) return;

      // Support unassigning provider back to pendiente when empty string is selected
      if (!providerId) {
        updateState((prev) => ({
          ...prev,
          services: prev.services.map((s) =>
            s.id === serviceId
              ? {
                  ...s,
                  status: s.status === 'finalizado' || s.status === 'cancelado' ? s.status : 'pendiente',
                  providerId: undefined,
                  providerName: undefined,
                  providerPhone: undefined,
                  providerUnit: undefined,
                  providerPlate: undefined,
                  providerLocation: undefined,
                  rejectedProviderIds: [],
                  updatedAt: new Date().toISOString(),
                }
              : s
          ),
        }));
        pushNotification(
          `Unidad liberada · ${service.folio}`,
          'El servicio volvió a estado pendiente y puede ser aceptado o reasignado.',
          'info',
          serviceId
        );
        return;
      }

      const provider = state.users.find((u) => u.id === providerId);
      if (!provider) return;

      const dist = calcDistanceKm(provider.location, service.clientLocation);
      const eta = estimateEtaMin(dist);

      updateState((prev) => ({
        ...prev,
        // Ensure manually assigned active provider is set online for GPS tracking
        users: prev.users.map((u) =>
          u.id === provider.id && u.active && !u.online
            ? {...u, online: true, lastLocationUpdate: new Date().toISOString()}
            : u
        ),
        services: prev.services.map((s) =>
          s.id === serviceId
            ? {
                ...s,
                status: s.status === 'pendiente' ? 'en_camino' : s.status,
                providerId: provider.id,
                providerName: provider.name,
                providerPhone: provider.phone,
                providerUnit: provider.unitName || provider.vehicleModel || 'Unidad Libra',
                providerPlate: provider.vehiclePlate || 'LBR-000',
                providerLocation: {...provider.location},
                rejectedProviderIds: [],
                estimatedDistanceKm: dist,
                estimatedEtaMin: eta,
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));

      pushNotification(
        'Asignación manual confirmada',
        `Administración asignó a ${provider.name} al servicio ${service.folio}.`,
        'success',
        serviceId
      );
    },
    [pushNotification, state.services, state.users, updateState]
  );

  const updateServiceStatus = useCallback(
    (serviceId: string, status: ServiceStatus) => {
      const target = state.services.find((s) => s.id === serviceId);
      if (!target || target.status === status) return;

      updateState((prev) => {
        const prevTarget = prev.services.find((s) => s.id === serviceId);
        const shouldIncrementCompleted =
          status === 'finalizado' &&
          prevTarget != null &&
          prevTarget.status !== 'finalizado' &&
          Boolean(prevTarget.providerId);

        return {
          ...prev,
          services: prev.services.map((s) =>
            s.id === serviceId
              ? {
                  ...s,
                  status,
                  providerLocation:
                    status === 'en_sitio' || status === 'finalizado'
                      ? {...s.clientLocation}
                      : s.providerLocation,
                  estimatedEtaMin:
                    status === 'en_sitio' || status === 'finalizado' || status === 'cancelado'
                      ? 0
                      : s.estimatedEtaMin,
                  updatedAt: new Date().toISOString(),
                  completedAt:
                    status === 'finalizado'
                      ? s.completedAt || new Date().toISOString()
                      : s.completedAt,
                }
              : s
          ),
          users: shouldIncrementCompleted
            ? prev.users.map((u) =>
                u.id === prevTarget.providerId
                  ? {...u, completedServices: u.completedServices + 1}
                  : u
              )
            : prev.users,
        };
      });

      pushNotification(
        `Estatus actualizado · ${target.folio}`,
        `El servicio ahora se encuentra: ${STATUS_LABELS[status]}.`,
        status === 'finalizado' ? 'success' : status === 'cancelado' ? 'alert' : 'info',
        serviceId
      );
    },
    [pushNotification, state.services, updateState]
  );

  const addEvidence = useCallback(
    (serviceId: string, item: Omit<EvidenceItem, 'id' | 'createdAt'>) => {
      const evidence: EvidenceItem = {
        ...item,
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAt: new Date().toISOString(),
      };

      updateState((prev) => ({
        ...prev,
        services: prev.services.map((s) =>
          s.id === serviceId
            ? {
                ...s,
                evidence: [evidence, ...s.evidence],
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));

      pushNotification(
        'Evidencia registrada',
        `${item.title} agregada al expediente del incidente.`,
        'success',
        serviceId
      );
    },
    [pushNotification, updateState]
  );

  const saveDictamen = useCallback(
    (serviceId: string, dictamen: DictamenData) => {
      updateState((prev) => ({
        ...prev,
        services: prev.services.map((s) =>
          s.id === serviceId
            ? {
                ...s,
                dictamen,
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));

      pushNotification(
        `Dictamen generado · ${dictamen.folio}`,
        dictamen.legalAdviceEnabled
          ? 'Dictamen guardado en PDF y expediente habilitado para Abogado Vial.'
          : 'Dictamen técnico de tránsito guardado y listo para descarga en PDF.',
        'success',
        serviceId
      );
    },
    [pushNotification, updateState]
  );

  const getProvidersForRole = useCallback(
    (role: ProviderType) => state.users.filter((u) => u.role === role),
    [state.users]
  );

  const selectProviderForRole = useCallback((role: ProviderType, providerId: string) => {
    setSelectedProviderByRole((prev) => ({...prev, [role]: providerId}));
  }, []);

  const getProviderForRole = useCallback(
    (role: ProviderType) => {
      const matching = state.users.filter((u) => u.role === role);
      const selectedId = selectedProviderByRole[role];
      if (selectedId) {
        const found = matching.find((u) => u.id === selectedId);
        if (found) return found;
      }
      return matching[0];
    },
    [selectedProviderByRole, state.users]
  );

  const toggleProviderOnline = useCallback(
    (providerId: string) => {
      const target = state.users.find((u) => u.id === providerId);
      if (!target || !target.active) return;
      const nextOnline = !target.online;

      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === providerId
            ? {...u, online: nextOnline, lastLocationUpdate: new Date().toISOString()}
            : u
        ),
      }));

      pushNotification(
        nextOnline ? 'Modo Disponible Activado' : 'Unidad Desconectada',
        nextOnline
          ? 'Rastreo GPS en segundo plano activo. Listo para recibir alertas cercanas.'
          : 'Has dejado de recibir nuevas alertas de servicio.',
        nextOnline ? 'success' : 'info'
      );
    },
    [pushNotification, state.users, updateState]
  );

  const updateProviderLocation = useCallback(
    (providerId: string, location: LatLng) => {
      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === providerId ? {...u, location, lastLocationUpdate: now} : u
        ),
        services: prev.services.map((s) => {
          if (
            s.providerId === providerId &&
            (s.status === 'en_camino' || s.status === 'en_sitio' || s.status === 'en_atencion')
          ) {
            const dist = calcDistanceKm(location, s.clientLocation);
            return {
              ...s,
              providerLocation: location,
              estimatedDistanceKm: dist,
              estimatedEtaMin: s.status === 'en_camino' ? estimateEtaMin(dist) : 0,
              updatedAt: now,
            };
          }
          return s;
        }),
      }));
    },
    [updateState]
  );

  const advanceProviderTowardsActiveService = useCallback(
    (providerId: string) => {
      const active = state.services.find(
        (s) => s.providerId === providerId && s.status === 'en_camino'
      );
      const prov = state.users.find((u) => u.id === providerId);
      if (!active || !prov || !prov.active) return;

      const nextLoc = stepTowards(prov.location, active.clientLocation, 0.22);
      updateProviderLocation(providerId, nextLoc);
    },
    [state.services, state.users, updateProviderLocation]
  );

  const addUser: LibraContextValue['addUser'] = useCallback(
    (input) => {
      const newUser: UserRecord = {
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: input.name.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        role: input.role,
        active: true,
        verified: false,
        online: input.role !== 'client',
        unitName: input.unitName?.trim() || undefined,
        vehicleModel: input.vehicleModel?.trim() || undefined,
        vehiclePlate: input.vehiclePlate?.trim() || undefined,
        rating: 5.0,
        completedServices: 0,
        location: {
          lat: 19.425 + (Math.random() - 0.5) * 0.03,
          lng: -99.165 + (Math.random() - 0.5) * 0.03,
        },
        lastLocationUpdate: new Date().toISOString(),
        documents:
          input.role === 'client'
            ? [
                {
                  id: `doc-${Date.now()}-1`,
                  name: 'Identificación oficial vigente',
                  status: 'pendiente',
                  updatedAt: new Date().toISOString().slice(0, 10),
                },
                {
                  id: `doc-${Date.now()}-2`,
                  name: 'Tarjeta de circulación',
                  status: 'pendiente',
                  updatedAt: new Date().toISOString().slice(0, 10),
                },
              ]
            : [
                {
                  id: `doc-${Date.now()}-1`,
                  name: 'Licencia de conducir vigente',
                  status: 'pendiente',
                  updatedAt: new Date().toISOString().slice(0, 10),
                },
                {
                  id: `doc-${Date.now()}-2`,
                  name: 'Póliza de seguro / responsabilidad',
                  status: 'pendiente',
                  updatedAt: new Date().toISOString().slice(0, 10),
                },
                {
                  id: `doc-${Date.now()}-3`,
                  name: 'Acreditación de especialidad',
                  status: 'pendiente',
                  updatedAt: new Date().toISOString().slice(0, 10),
                },
              ],
        createdAt: new Date().toISOString().slice(0, 10),
      };

      updateState((prev) => ({
        ...prev,
        users: [newUser, ...prev.users],
      }));

      pushNotification(
        'Usuario registrado',
        `${newUser.name} fue dado de alta correctamente en el sistema.`,
        'success'
      );
    },
    [pushNotification, updateState]
  );

  const toggleUserActive = useCallback(
    (userId: string) => {
      const target = state.users.find((u) => u.id === userId);
      if (!target) return;
      const nextActive = !target.active;

      const activeAssignedService = !nextActive
        ? state.services.find(
            (s) =>
              s.providerId === userId &&
              (s.status === 'en_camino' || s.status === 'en_sitio' || s.status === 'en_atencion')
          )
        : undefined;

      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId ? {...u, active: nextActive, online: nextActive ? u.online : false} : u
        ),
      }));

      if (activeAssignedService) {
        pushNotification(
          'Proveedor suspendido con servicio activo',
          `${target.name} tiene asignado ${activeAssignedService.folio}. Reasigna otra unidad desde Control de Servicios.`,
          'alert',
          activeAssignedService.id
        );
      } else {
        pushNotification(
          nextActive ? 'Cuenta activada' : 'Cuenta suspendida',
          `${target.name} ha sido ${nextActive ? 'activado' : 'suspendido'}.`,
          nextActive ? 'success' : 'info'
        );
      }
    },
    [pushNotification, state.services, state.users, updateState]
  );

  const updateDocumentStatus = useCallback(
    (userId: string, docId: string, status: 'validado' | 'pendiente' | 'rechazado') => {
      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== userId) return u;
          const docs = u.documents.map((d) =>
            d.id === docId
              ? {...d, status, updatedAt: new Date().toISOString().slice(0, 10)}
              : d
          );
          const allValidated = docs.length > 0 && docs.every((d) => d.status === 'validado');
          return {...u, documents: docs, verified: allValidated};
        }),
      }));

      pushNotification(
        'Documento actualizado',
        `El documento cambió a estado: ${status}.`,
        status === 'validado' ? 'success' : 'info'
      );
    },
    [pushNotification, updateState]
  );

  const updateTariff = useCallback(
    (rule: TariffRule) => {
      updateState((prev) => ({
        ...prev,
        tariffs: prev.tariffs.map((t) => (t.serviceType === rule.serviceType ? rule : t)),
      }));
      pushNotification(
        'Tarifa actualizada',
        `Se guardaron las reglas de cobro para ${rule.label}.`,
        'success'
      );
    },
    [pushNotification, updateState]
  );

  const updateClientProfile = useCallback(
    (profile: ClientProfile) => {
      updateState((prev) => ({
        ...prev,
        clientProfile: profile,
        users: prev.users.map((u) =>
          u.id === profile.id
            ? {
                ...u,
                name: profile.name,
                phone: profile.phone,
                email: profile.email,
                vehicleModel: `${profile.vehicleBrand} ${profile.vehicleModel} ${profile.vehicleYear}`,
                vehiclePlate: profile.vehiclePlate,
              }
            : u
        ),
      }));
      pushNotification('Perfil actualizado', 'Tus datos personales y del vehículo se guardaron.', 'success');
    },
    [pushNotification, updateState]
  );

  const value = useMemo<LibraContextValue>(
    () => ({
      users: state.users,
      tariffs: state.tariffs,
      services: state.services,
      clientProfile: state.clientProfile,
      isClientSuspended,
      notifications,
      soundEnabled,
      setSoundEnabled,
      activeViewRole,
      setActiveViewRole,
      dismissNotification,
      pushNotification,
      calculateQuote,
      createServiceRequest,
      cancelService,
      acceptService,
      rejectService,
      manualAssignService,
      updateServiceStatus,
      addEvidence,
      saveDictamen,
      getProvidersForRole,
      getProviderForRole,
      selectedProviderByRole,
      selectProviderForRole,
      toggleProviderOnline,
      updateProviderLocation,
      advanceProviderTowardsActiveService,
      addUser,
      toggleUserActive,
      updateDocumentStatus,
      updateTariff,
      updateClientProfile,
    }),
    [
      state,
      isClientSuspended,
      notifications,
      soundEnabled,
      activeViewRole,
      dismissNotification,
      pushNotification,
      calculateQuote,
      createServiceRequest,
      cancelService,
      acceptService,
      rejectService,
      manualAssignService,
      updateServiceStatus,
      addEvidence,
      saveDictamen,
      getProvidersForRole,
      getProviderForRole,
      selectedProviderByRole,
      selectProviderForRole,
      toggleProviderOnline,
      updateProviderLocation,
      advanceProviderTowardsActiveService,
      addUser,
      toggleUserActive,
      updateDocumentStatus,
      updateTariff,
      updateClientProfile,
    ]
  );

  return <LibraContext.Provider value={value}>{children}</LibraContext.Provider>;
};

export function useLibra(): LibraContextValue {
  const ctx = useContext(LibraContext);
  if (!ctx) throw new Error('useLibra must be used within LibraProvider');
  return ctx;
}
