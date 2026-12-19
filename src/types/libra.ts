export type AppRole =
  | 'admin'
  | 'client'
  | 'librador'
  | 'grua'
  | 'ambulancia'
  | 'abogado';

export type ProviderType = 'librador' | 'grua' | 'ambulancia' | 'abogado';

export type ServiceType = ProviderType;

export type VehicleType = 'automovil' | 'suv_pickup' | 'motocicleta' | 'pesado';

export type ServiceStatus =
  | 'pendiente'
  | 'en_camino'
  | 'en_sitio'
  | 'en_atencion'
  | 'finalizado'
  | 'cancelado';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface UserDocument {
  id: string;
  name: string;
  status: 'validado' | 'pendiente' | 'rechazado';
  updatedAt: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'client' | ProviderType;
  active: boolean;
  verified: boolean;
  online: boolean;
  unitName?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  licenseNumber?: string;
  rating: number;
  completedServices: number;
  location: LatLng;
  lastLocationUpdate: string;
  documents: UserDocument[];
  createdAt: string;
}

export interface ClientProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  emergencyContact: string;
  insuranceCompany: string;
  policyNumber: string;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleYear: string;
  vehicleColor: string;
  vehiclePlate: string;
  vehicleType: VehicleType;
}

export interface TariffRule {
  serviceType: ServiceType;
  label: string;
  baseFare: number;
  perKmRate: number;
  commissionPercent: number;
  nightSurchargePercent: number;
  vehicleMultipliers: Record<VehicleType, number>;
}

export interface EvidenceItem {
  id: string;
  type: 'photo' | 'video' | 'audio';
  title: string;
  dataUrl: string;
  mimeType: string;
  capturedByRole: AppRole;
  capturedByName: string;
  createdAt: string;
}

export interface DictamenData {
  folio: string;
  incidentType: string;
  weatherCondition: string;
  roadCondition: string;
  preliminaryResponsibility: string;
  visibleDamages: string;
  technicalNarrative: string;
  legalAdviceEnabled: boolean;
  legalNotes: string;
  thirdPartyVehicle: string;
  thirdPartyPlate: string;
  generatedAt: string;
  signedByProvider: string;
}

export interface ServiceRequest {
  id: string;
  folio: string;
  serviceType: ServiceType;
  status: ServiceStatus;
  clientId: string;
  clientName: string;
  clientPhone: string;
  vehicleSummary: string;
  vehiclePlate: string;
  vehicleType: VehicleType;
  incidentAddress: string;
  incidentDescription: string;
  clientLocation: LatLng;
  destinationAddress?: string;
  estimatedDistanceKm: number;
  estimatedEtaMin: number;
  quotedPrice: number;
  commissionAmount: number;
  providerEarnings: number;
  providerId?: string;
  providerName?: string;
  providerPhone?: string;
  providerUnit?: string;
  providerPlate?: string;
  providerLocation?: LatLng;
  rejectedProviderIds: string[];
  evidence: EvidenceItem[];
  dictamen?: DictamenData;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'alert';
  createdAt: string;
  serviceId?: string;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrador',
  client: 'Cliente',
  librador: 'Librador',
  grua: 'Grúa',
  ambulancia: 'Ambulancia',
  abogado: 'Abogado',
};

export const SERVICE_LABELS: Record<ServiceType, string> = {
  librador: 'Librador Vial',
  grua: 'Grúa y Arrastre',
  ambulancia: 'Ambulancia',
  abogado: 'Abogado Vial',
};

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  automovil: 'Automóvil / Sedán',
  suv_pickup: 'SUV / Pickup',
  motocicleta: 'Motocicleta',
  pesado: 'Transporte Pesado',
};

export const STATUS_LABELS: Record<ServiceStatus, string> = {
  pendiente: 'Buscando unidad',
  en_camino: 'En camino',
  en_sitio: 'En el sitio',
  en_atencion: 'En atención / traslado',
  finalizado: 'Finalizado',
  cancelado: 'Cancelado',
};
