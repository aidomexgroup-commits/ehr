import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import { DEFAULT_MAP_ZOOM, TILE_PROVIDER, UGANDA_BOUNDS, UGANDA_CENTER } from '@/lib/mapConfig';
import { boundsToBox, type BoundingBox } from '@/lib/geo';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import './property-map.css';

export interface MapPin {
  id: string;
  slug?: string;
  title: string;
  price?: string;
  category?: string;
  location?: string;
  image?: string;
  lat: number;
  lng: number;
  approximate?: boolean;
}

export interface PropertyMapProps {
  pins: MapPin[];
  center?: [number, number];
  zoom?: number;
  height?: number | string;
  selectedId?: string | null;
  /** Pan the map when this target changes (used by location search). */
  focus?: { lat: number; lng: number; zoom?: number } | null;
  interactive?: boolean;
  /** Called on every idle/zoomend, for viewport-based queries. */
  onBoundsChange?: (box: BoundingBox) => void;
  /** Called when a pin is clicked. */
  onPinSelect?: (pin: MapPin) => void;
  /** Called when the user clicks the map (used by the pin picker). */
  onMapClick?: (lat: number, lng: number) => void;
  /** Called once the map is ready, so callers can drive it. */
  onReady?: (map: Leaflet.Map) => void;
  className?: string;
  ariaLabel?: string;
}

/**
 * Leaflet map with marker clustering. Leaflet and the clustering plugin are
 * imported dynamically so the map library is not part of the initial bundle.
 */
export function PropertyMap({
  pins,
  center = UGANDA_CENTER,
  zoom = DEFAULT_MAP_ZOOM,
  height = 420,
  selectedId = null,
  focus = null,
  interactive = true,
  onBoundsChange,
  onPinSelect,
  onMapClick,
  onReady,
  className,
  ariaLabel = 'Map of rental properties in Uganda',
}: PropertyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const clusterRef = useRef<any>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const markersRef = useRef<Map<string, Leaflet.Marker>>(new Map());
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  // Keep callbacks in refs so changing handlers never rebuilds the map.
  const handlers = useRef({ onBoundsChange, onPinSelect, onMapClick, onReady });
  useEffect(() => {
    handlers.current = { onBoundsChange, onPinSelect, onMapClick, onReady };
  });

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;
    const markers = markersRef.current;

    async function init() {
      try {
        const L = await import('leaflet');
        await import('leaflet.markercluster');
        if (cancelled || !containerRef.current) return;

        leafletRef.current = L;
        map = L.map(containerRef.current, {
          center,
          zoom,
          minZoom: 5,
          maxZoom: TILE_PROVIDER.maxZoom,
          zoomControl: interactive,
          dragging: interactive,
          scrollWheelZoom: interactive,
          doubleClickZoom: interactive,
          boxZoom: interactive,
          keyboard: interactive,
          maxBounds: [
            [UGANDA_BOUNDS.south - 1, UGANDA_BOUNDS.west - 1],
            [UGANDA_BOUNDS.north + 1, UGANDA_BOUNDS.east + 1],
          ],
          maxBoundsViscosity: 1.0,
        });

        L.tileLayer(TILE_PROVIDER.urlTemplate, {
          attribution: TILE_PROVIDER.attribution,
          maxZoom: TILE_PROVIDER.maxZoom,
        }).addTo(map);

        const clusterGroup = (L as any).markerClusterGroup({
          showCoverageOnHover: false,
          spiderfyOnMaxZoom: true,
          maxClusterRadius: 48,
          iconCreateFunction: (cluster: any) => {
            const count = cluster.getChildCount();
            return L.divIcon({
              html: `<span class="ehr-cluster">${count}</span>`,
              className: 'ehr-cluster-wrapper',
              iconSize: L.point(38, 38),
            });
          },
        });
        clusterGroup.addTo(map);
        clusterRef.current = clusterGroup;
        mapRef.current = map;

        map.on('moveend', () => {
          if (map) handlers.current.onBoundsChange?.(boundsToBox(map.getBounds()));
        });
        map.on('click', (event: Leaflet.LeafletMouseEvent) => {
          handlers.current.onMapClick?.(event.latlng.lat, event.latlng.lng);
        });

        // Force a resize after the container has its final size.
        window.setTimeout(() => map?.invalidateSize(), 120);

        setStatus('ready');
        handlers.current.onReady?.(map);
        handlers.current.onBoundsChange?.(boundsToBox(map.getBounds()));
      } catch {
        if (!cancelled) {
          setStatus('error');
          setError('The map could not be loaded. Check your connection and try again.');
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      markers.clear();
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Render pins.
  useEffect(() => {
    const L = leafletRef.current;
    const cluster = clusterRef.current;
    if (!L || !cluster || status !== 'ready') return;

    cluster.clearLayers();
    markersRef.current.clear();

    pins.forEach((pin) => {
      const icon = L.divIcon({
        className: 'ehr-pin-wrapper',
        html: buildPinElement(pin, selectedId === pin.id),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        popupAnchor: [0, -34],
      });

      const marker = L.marker([pin.lat, pin.lng], {
        icon,
        title: pin.title,
        riseOnHover: true,
      });

      marker.bindPopup(buildPopupElement(pin, selectedId === pin.id), {
        closeButton: true,
        maxWidth: 240,
        minWidth: 200,
      });

      marker.on('click', () => handlers.current.onPinSelect?.(pin));
      marker.addTo(cluster);
      (marker as any).__ehrPin = pin;
      markersRef.current.set(pin.id, marker);
    });
  }, [pins, selectedId, status]);

  // Pan to a focus target chosen through location search.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    map.setView([focus.lat, focus.lng], focus.zoom ?? 13, { animate: true });
  }, [focus]);

  // Pan to a selected pin when selection changes from outside the map.
  useEffect(() => {
    if (!selectedId) return;
    const marker = markersRef.current.get(selectedId);
    const map = mapRef.current;
    if (marker && map) {
      map.panTo(marker.getLatLng(), { animate: true });
      marker.openPopup();
    }
  }, [selectedId]);

  return (
    <div className={`property-map ${className ?? ''}`} style={{ height }}>
      {status === 'loading' && (
        <div className="map-state" role="status">
          <span className="map-spinner" aria-hidden="true" />
          <p>Loading map…</p>
        </div>
      )}
      {status === 'error' && (
        <div className="map-state map-state-error" role="alert">
          <p>{error}</p>
        </div>
      )}
      <div
        ref={containerRef}
        className="map-canvas"
        role="application"
        aria-label={ariaLabel}
        style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}
      />
      {status === 'ready' && pins.length === 0 && (
        <p className="map-empty-note">No properties with a public location in this area yet.</p>
      )}
    </div>
  );
}

function buildPinElement(pin: MapPin, selected: boolean): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = `ehr-pin ${selected ? 'ehr-pin-selected' : ''} ${pin.approximate ? 'ehr-pin-approx' : ''}`;
  wrapper.setAttribute('aria-hidden', 'true');

  const dot = document.createElement('span');
  dot.className = 'ehr-pin-dot';

  const label = document.createElement('span');
  label.className = 'ehr-pin-label';
  label.textContent = pin.price && pin.price.length > 0 ? pin.price : pin.title.slice(0, 18);

  wrapper.appendChild(dot);
  wrapper.appendChild(label);
  return wrapper;
}

function buildPopupElement(pin: MapPin, selected: boolean): HTMLElement {
  const card = document.createElement('div');
  card.className = `ehr-popup ${selected ? 'ehr-popup-selected' : ''}`;

  if (pin.image) {
    const img = document.createElement('img');
    img.src = pin.image;
    img.alt = pin.title;
    img.loading = 'lazy';
    img.className = 'ehr-popup-img';
    card.appendChild(img);
  }

  const body = document.createElement('div');
  body.className = 'ehr-popup-body';

  if (pin.category) {
    const category = document.createElement('span');
    category.className = 'ehr-popup-category';
    category.textContent = pin.category;
    body.appendChild(category);
  }

  const title = document.createElement('strong');
  title.className = 'ehr-popup-title';
  title.textContent = pin.title;
  body.appendChild(title);

  if (pin.location) {
    const location = document.createElement('span');
    location.className = 'ehr-popup-location';
    location.textContent = pin.location;
    body.appendChild(location);
  }

  if (pin.price) {
    const price = document.createElement('span');
    price.className = 'ehr-popup-price';
    price.textContent = pin.price;
    body.appendChild(price);
  }

  if (pin.approximate) {
    const note = document.createElement('span');
    note.className = 'ehr-popup-note';
    note.textContent = 'Approximate location';
    body.appendChild(note);
  }

  if (pin.slug) {
    const link = document.createElement('a');
    link.href = `/listing/${encodeURIComponent(pin.slug)}`;
    link.className = 'ehr-popup-link';
    link.textContent = 'View property';
    body.appendChild(link);
  }

  card.appendChild(body);
  return card;
}
