import {LatLng} from '../types/libra';

export const DEFAULT_CENTER: LatLng = {
  lat: 19.432608,
  lng: -99.133209,
};

export function calcDistanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  // Multiply by ~1.28 road-winding factor for urban driving accuracy
  return Math.max(0.6, Number((R * c * 1.28).toFixed(1)));
}

export function estimateEtaMin(distanceKm: number): number {
  // Average urban emergency/assistance speed ~26 km/h + 2 min dispatch buffer
  return Math.max(3, Math.round((distanceKm / 26) * 60 + 2));
}

export function stepTowards(current: LatLng, target: LatLng, fraction = 0.16): LatLng {
  const dLat = target.lat - current.lat;
  const dLng = target.lng - current.lng;
  if (Math.hypot(dLat, dLng) < 0.00035) {
    return {...target};
  }
  return {
    lat: Number((current.lat + dLat * fraction).toFixed(6)),
    lng: Number((current.lng + dLng * fraction).toFixed(6)),
  };
}

export function formatCoords(loc: LatLng): string {
  return `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
}

export function formatCurrencyMXN(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTimeMX(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
