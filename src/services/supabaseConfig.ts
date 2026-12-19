import {createClient, SupabaseClient} from '@supabase/supabase-js';
import {
  ClientProfile,
  DictamenData,
  EvidenceItem,
  ProviderType,
  ServiceRequest,
  ServiceStatus,
  ServiceType,
  TariffRule,
  UserDocument,
  UserRecord,
  VehicleType,
} from '../types/libra';

function normalizeSupabaseUrl(raw: string): string {
  return raw.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

const DEFAULT_PROJECT_URL = 'https://leveflwjrzglbxvvctks.supabase.co';
const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_pYL0l406UcJL93cNfnANKA_0Mb71MqW';

const resolvedUrl = normalizeSupabaseUrl(
  import.meta.env.VITE_SUPABASE_URL || DEFAULT_PROJECT_URL
);
const resolvedAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_PUBLISHABLE_KEY
).trim();

export const supabaseConfig = {
  url: resolvedUrl,
  anonKey: resolvedAnonKey,
  isConfigured: Boolean(resolvedUrl && resolvedAnonKey),
};

export const SUPABASE_TABLES = {
  users: 'libra_users',
  clientProfiles: 'libra_client_profiles',
  tariffs: 'libra_tariffs',
  services: 'libra_services',
} as const;

export const SUPABASE_STORAGE_BUCKET = 'libra-evidences';

function initSupabaseClient(): SupabaseClient | null {
  if (!supabaseConfig.isConfigured) return null;
  try {
    return createClient(resolvedUrl, resolvedAnonKey, {
      auth: {persistSession: false},
      realtime: {params: {eventsPerSecond: 5}},
    });
  } catch (err) {
    console.warn('Supabase client init fallback:', err);
    return null;
  }
}

export const supabase: SupabaseClient | null = initSupabaseClient();

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('No se pudo leer el archivo local.'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadEvidenceToStorage(
  serviceId: string,
  blob: Blob,
  kind: 'photo' | 'video' | 'audio',
  extension: string
): Promise<{url: string; storedInCloud: boolean; fallbackReason?: string}> {
  const safeExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const filePath = `${serviceId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${safeExt}`;

  if (supabase) {
    try {
      const {error: uploadError} = await supabase.storage
        .from(SUPABASE_STORAGE_BUCKET)
        .upload(filePath, blob, {
          contentType: blob.type || undefined,
          upsert: false,
        });

      if (!uploadError) {
        const {data} = supabase.storage.from(SUPABASE_STORAGE_BUCKET).getPublicUrl(filePath);
        if (data?.publicUrl) {
          return {url: data.publicUrl, storedInCloud: true};
        }
      } else {
        console.warn('Supabase Storage upload fallback:', uploadError.message);
        const dataUrl = await blobToDataUrl(blob);
        return {url: dataUrl, storedInCloud: false, fallbackReason: uploadError.message};
      }
    } catch (err) {
      console.warn('Supabase Storage unexpected error:', err);
    }
  }

  const dataUrl = await blobToDataUrl(blob);
  return {url: dataUrl, storedInCloud: false};
}

// --- Row Mappers (snake_case DB <-> camelCase App) ---

export function mapUserFromDb(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    role: row.role as 'client' | ProviderType,
    active: Boolean(row.active),
    verified: Boolean(row.verified),
    online: Boolean(row.online),
    unitName: row.unit_name ? String(row.unit_name) : undefined,
    vehiclePlate: row.vehicle_plate ? String(row.vehicle_plate) : undefined,
    vehicleModel: row.vehicle_model ? String(row.vehicle_model) : undefined,
    licenseNumber: row.license_number ? String(row.license_number) : undefined,
    rating: Number(row.rating ?? 5),
    completedServices: Number(row.completed_services ?? 0),
    location: {
      lat: Number(row.location_lat ?? 19.432608),
      lng: Number(row.location_lng ?? -99.133209),
    },
    lastLocationUpdate: String(row.last_location_update ?? new Date().toISOString()),
    documents: Array.isArray(row.documents) ? (row.documents as UserDocument[]) : [],
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapUserToDb(u: UserRecord) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    active: u.active,
    verified: u.verified,
    online: u.online,
    unit_name: u.unitName ?? null,
    vehicle_plate: u.vehiclePlate ?? null,
    vehicle_model: u.vehicleModel ?? null,
    license_number: u.licenseNumber ?? null,
    rating: u.rating,
    completed_services: u.completedServices,
    location_lat: u.location.lat,
    location_lng: u.location.lng,
    last_location_update: u.lastLocationUpdate,
    documents: u.documents,
  };
}

export function mapTariffFromDb(row: Record<string, unknown>): TariffRule {
  return {
    serviceType: row.service_type as ServiceType,
    label: String(row.label ?? ''),
    baseFare: Number(row.base_fare ?? 0),
    perKmRate: Number(row.per_km_rate ?? 0),
    commissionPercent: Number(row.commission_percent ?? 18),
    nightSurchargePercent: Number(row.night_surcharge_percent ?? 15),
    vehicleMultipliers: (row.vehicle_multipliers as Record<VehicleType, number>) || {
      automovil: 1,
      suv_pickup: 1.15,
      motocicleta: 0.85,
      pesado: 1.65,
    },
  };
}

export function mapTariffToDb(t: TariffRule) {
  return {
    service_type: t.serviceType,
    label: t.label,
    base_fare: t.baseFare,
    per_km_rate: t.perKmRate,
    commission_percent: t.commissionPercent,
    night_surcharge_percent: t.nightSurchargePercent,
    vehicle_multipliers: t.vehicleMultipliers,
    updated_at: new Date().toISOString(),
  };
}

export function mapClientProfileFromDb(row: Record<string, unknown>): ClientProfile {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    emergencyContact: String(row.emergency_contact ?? ''),
    insuranceCompany: String(row.insurance_company ?? ''),
    policyNumber: String(row.policy_number ?? ''),
    vehicleBrand: String(row.vehicle_brand ?? ''),
    vehicleModel: String(row.vehicle_model ?? ''),
    vehicleYear: String(row.vehicle_year ?? ''),
    vehicleColor: String(row.vehicle_color ?? ''),
    vehiclePlate: String(row.vehicle_plate ?? ''),
    vehicleType: (row.vehicle_type as VehicleType) || 'automovil',
  };
}

export function mapClientProfileToDb(p: ClientProfile) {
  return {
    id: p.id,
    name: p.name,
    phone: p.phone,
    email: p.email,
    emergency_contact: p.emergencyContact,
    insurance_company: p.insuranceCompany,
    policy_number: p.policyNumber,
    vehicle_brand: p.vehicleBrand,
    vehicle_model: p.vehicleModel,
    vehicle_year: p.vehicleYear,
    vehicle_color: p.vehicleColor,
    vehicle_plate: p.vehiclePlate,
    vehicle_type: p.vehicleType,
    updated_at: new Date().toISOString(),
  };
}

export function mapServiceFromDb(row: Record<string, unknown>): ServiceRequest {
  return {
    id: String(row.id),
    folio: String(row.folio),
    serviceType: row.service_type as ServiceType,
    status: row.status as ServiceStatus,
    clientId: String(row.client_id),
    clientName: String(row.client_name),
    clientPhone: String(row.client_phone),
    vehicleSummary: String(row.vehicle_summary),
    vehiclePlate: String(row.vehicle_plate),
    vehicleType: (row.vehicle_type as VehicleType) || 'automovil',
    incidentAddress: String(row.incident_address),
    incidentDescription: String(row.incident_description ?? ''),
    clientLocation: {
      lat: Number(row.client_lat),
      lng: Number(row.client_lng),
    },
    destinationAddress: row.destination_address ? String(row.destination_address) : undefined,
    estimatedDistanceKm: Number(row.estimated_distance_km ?? 0),
    estimatedEtaMin: Number(row.estimated_eta_min ?? 0),
    quotedPrice: Number(row.quoted_price ?? 0),
    commissionAmount: Number(row.commission_amount ?? 0),
    providerEarnings: Number(row.provider_earnings ?? 0),
    providerId: row.provider_id ? String(row.provider_id) : undefined,
    providerName: row.provider_name ? String(row.provider_name) : undefined,
    providerPhone: row.provider_phone ? String(row.provider_phone) : undefined,
    providerUnit: row.provider_unit ? String(row.provider_unit) : undefined,
    providerPlate: row.provider_plate ? String(row.provider_plate) : undefined,
    providerLocation:
      row.provider_lat != null && row.provider_lng != null
        ? {lat: Number(row.provider_lat), lng: Number(row.provider_lng)}
        : undefined,
    rejectedProviderIds: Array.isArray(row.rejected_provider_ids)
      ? (row.rejected_provider_ids as string[])
      : [],
    evidence: Array.isArray(row.evidence) ? (row.evidence as EvidenceItem[]) : [],
    dictamen: row.dictamen ? (row.dictamen as DictamenData) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    completedAt: row.completed_at ? String(row.completed_at) : undefined,
  };
}

export function mapServiceToDb(s: ServiceRequest) {
  return {
    id: s.id,
    folio: s.folio,
    service_type: s.serviceType,
    status: s.status,
    client_id: s.clientId,
    client_name: s.clientName,
    client_phone: s.clientPhone,
    vehicle_summary: s.vehicleSummary,
    vehicle_plate: s.vehiclePlate,
    vehicle_type: s.vehicleType,
    incident_address: s.incidentAddress,
    incident_description: s.incidentDescription,
    client_lat: s.clientLocation.lat,
    client_lng: s.clientLocation.lng,
    destination_address: s.destinationAddress ?? null,
    estimated_distance_km: s.estimatedDistanceKm,
    estimated_eta_min: s.estimatedEtaMin,
    quoted_price: s.quotedPrice,
    commission_amount: s.commissionAmount,
    provider_earnings: s.providerEarnings,
    provider_id: s.providerId ?? null,
    provider_name: s.providerName ?? null,
    provider_phone: s.providerPhone ?? null,
    provider_unit: s.providerUnit ?? null,
    provider_plate: s.providerPlate ?? null,
    provider_lat: s.providerLocation?.lat ?? null,
    provider_lng: s.providerLocation?.lng ?? null,
    rejected_provider_ids: s.rejectedProviderIds,
    evidence: s.evidence,
    dictamen: s.dictamen ?? null,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    completed_at: s.completedAt ?? null,
  };
}
