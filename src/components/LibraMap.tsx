import React, {useEffect, useRef, useState} from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {LatLng, ProviderType, SERVICE_LABELS} from '../types/libra';
import {calcDistanceKm, DEFAULT_CENTER, formatCoords} from '../utils/geo';

export interface MapMarkerItem {
  id: string;
  position: LatLng;
  title: string;
  subtitle?: string;
  meta?: string;
  kind: 'client' | ProviderType;
  online?: boolean;
}

const MapCameraController: React.FC<{
  center?: LatLng;
  recenterKey?: string | number;
}> = ({center, recenterKey}) => {
  const map = useMap();
  const lastCenterRef = useRef<LatLng | null>(null);
  const lastKeyRef = useRef<string | number | undefined>(recenterKey);

  useEffect(() => {
    if (!map || !center) return;
    const keyChanged = recenterKey !== undefined && recenterKey !== lastKeyRef.current;
    const movedFar =
      !lastCenterRef.current || calcDistanceKm(lastCenterRef.current, center) >= 0.08;

    if (keyChanged || (lastCenterRef.current && movedFar)) {
      map.panTo(center);
    }
    lastCenterRef.current = center;
    lastKeyRef.current = recenterKey;
  }, [map, center?.lat, center?.lng, recenterKey]);

  return null;
};

interface RouteOverlayProps {
  origin?: LatLng;
  destination?: LatLng;
  onRouteComputed?: (info: {distanceMeters: number; durationMillis: number}) => void;
}

const ROUTE_MIN_RECOMPUTE_MS = 30000;
const ROUTE_MIN_MOVE_KM = 0.3;

const RouteOverlay: React.FC<RouteOverlayProps> = ({
  origin,
  destination,
  onRouteComputed,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastOriginRef = useRef<LatLng | null>(null);
  const lastDestKeyRef = useRef<string | null>(null);
  const lastFetchTimeRef = useRef<number>(0);
  const fittedDestKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);
  const onRouteComputedRef = useRef(onRouteComputed);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
  });

  const originLat = origin?.lat;
  const originLng = origin?.lng;
  const destKey = destination ? `${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}` : '';

  useEffect(() => {
    if (originLat == null || originLng == null || !destKey || !routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastOriginRef.current = null;
      lastDestKeyRef.current = null;
      fittedDestKeyRef.current = null;
      return;
    }

    const currentOrigin: LatLng = {lat: originLat, lng: originLng};
    const now = Date.now();
    const destChanged = lastDestKeyRef.current !== destKey;
    const movedEnough =
      !lastOriginRef.current ||
      calcDistanceKm(lastOriginRef.current, currentOrigin) >= ROUTE_MIN_MOVE_KM;
    const enoughTimeElapsed = now - lastFetchTimeRef.current >= ROUTE_MIN_RECOMPUTE_MS;
    const hasPolyline = polylinesRef.current.length > 0;

    // Preserve existing polyline while the live marker glides smoothly without burning Routes API quota
    if (hasPolyline && !destChanged && !(movedEnough && enoughTimeElapsed)) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    const requestKey = `${originLat.toFixed(4)},${originLng.toFixed(4)}->${destKey}`;
    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      const [dLat, dLng] = destKey.split(',').map(Number);

      activePromise = routesLib.Route.computeRoutes({
        origin: {lat: originLat, lng: originLng},
        destination: {lat: dLat, lng: dLng},
        travelMode: 'DRIVING' as google.maps.TravelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = {key: requestKey, promise: activePromise};
    }

    activePromise
      .then(({routes}) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastOriginRef.current = currentOrigin;
        lastDestKeyRef.current = destKey;
        lastFetchTimeRef.current = Date.now();

        const primary = routes?.[0];
        if (!primary) return;

        polylinesRef.current.forEach((p) => p.setMap(null));
        const lines = primary.createPolylines();
        lines.forEach((line: google.maps.Polyline) => {
          line.setOptions({
            strokeColor: '#004B9A',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          line.setMap(map);
        });
        polylinesRef.current = lines;

        if (primary.viewport && fittedDestKeyRef.current !== destKey) {
          map.fitBounds(primary.viewport, 48);
          fittedDestKeyRef.current = destKey;
        }

        if (onRouteComputedRef.current && primary.distanceMeters != null) {
          onRouteComputedRef.current({
            distanceMeters: primary.distanceMeters,
            durationMillis: primary.durationMillis ?? 0,
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchTimeRef.current = Date.now();
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [originLat, originLng, destKey, routesLib, map]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

const MARKER_STYLES: Record<
  MapMarkerItem['kind'],
  {bg: string; short: string; label: string}
> = {
  client: {bg: '#000000', short: 'CLI', label: 'Ubicación del Incidente'},
  librador: {bg: '#004B9A', short: 'LIB', label: SERVICE_LABELS.librador},
  grua: {bg: '#0088DC', short: 'GRÚ', label: SERVICE_LABELS.grua},
  ambulancia: {bg: '#DC2626', short: 'AMB', label: SERVICE_LABELS.ambulancia},
  abogado: {bg: '#1E293B', short: 'ABG', label: SERVICE_LABELS.abogado},
};

const InteractiveMarker: React.FC<{item: MapMarkerItem}> = ({item}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);
  const style = MARKER_STYLES[item.kind];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={item.position}
        title={item.title}
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex flex-col items-center -translate-y-1">
          <div
            className="flex items-center justify-center rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white shadow-md border-2 border-white whitespace-nowrap"
            style={{backgroundColor: style.bg}}
          >
            <span>{style.short}</span>
          </div>
          <div
            className="w-2.5 h-2.5 rotate-45 -mt-1.5 border-r-2 border-b-2 border-white"
            style={{backgroundColor: style.bg}}
          />
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)} maxWidth={240}>
          <div className="p-1 text-black">
            <p className="text-xs font-bold text-[#004B9A]">{style.label}</p>
            <p className="text-sm font-bold mt-0.5">{item.title}</p>
            {item.subtitle && <p className="text-xs text-slate-600 mt-0.5">{item.subtitle}</p>}
            {item.meta && <p className="text-[11px] font-mono text-slate-500 mt-1">{item.meta}</p>}
            <p className="text-[11px] font-mono text-slate-400 mt-1">
              GPS: {formatCoords(item.position)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface LibraMapProps {
  center?: LatLng;
  recenterKey?: string | number;
  zoom?: number;
  markers: MapMarkerItem[];
  routeOrigin?: LatLng;
  routeDestination?: LatLng;
  onMapClick?: (pos: LatLng) => void;
  onRouteComputed?: (info: {distanceMeters: number; durationMillis: number}) => void;
  heightClass?: string;
}

export const LibraMap: React.FC<LibraMapProps> = ({
  center = DEFAULT_CENTER,
  recenterKey,
  zoom = 13,
  markers,
  routeOrigin,
  routeDestination,
  onMapClick,
  onRouteComputed,
  heightClass = 'h-[360px] sm:h-[420px] lg:h-[480px]',
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div
        className={`w-full ${heightClass} rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center`}
      >
        <p className="text-sm font-bold text-[#004B9A]">Google Maps no configurado</p>
        <p className="mt-1 text-xs text-slate-600 max-w-sm">
          Activa la clave de Google Maps Platform en el panel de configuración para visualizar el
          mapa en tiempo real.
        </p>
      </div>
    );
  }

  return (
    <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 relative`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={center}
        defaultZoom={zoom}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{width: '100%', height: '100%'}}
        onClick={(ev) => {
          if (onMapClick && ev.detail.latLng) {
            onMapClick({
              lat: Number(ev.detail.latLng.lat.toFixed(6)),
              lng: Number(ev.detail.latLng.lng.toFixed(6)),
            });
          }
        }}
      >
        <MapCameraController center={center} recenterKey={recenterKey} />
        {markers.map((m) => (
          <InteractiveMarker key={m.id} item={m} />
        ))}
        {routeOrigin && routeDestination && (
          <RouteOverlay
            origin={routeOrigin}
            destination={routeDestination}
            onRouteComputed={onRouteComputed}
          />
        )}
      </GoogleMap>
    </div>
  );
};
