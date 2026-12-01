// Geographic helpers shared by the map, search and property-posting flows.

import { UGANDA_BOUNDS } from './mapConfig';

export type LocationVisibility = 'exact' | 'approximate' | 'hidden';
export type LocationPrecision = 'exact' | 'street' | 'neighbourhood' | 'town' | 'district';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface GeoFields {
  country?: string;
  district?: string;
  town?: string;
  neighbourhood?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationPrecision?: LocationPrecision;
  locationVisibility?: LocationVisibility;
}

/** Validate a latitude/longitude pair, returning null when out of range. */
export function parseCoordinates(lat: unknown, lng: unknown): Coordinates | null {
  const latitude = typeof lat === 'string' ? Number(lat) : lat;
  const longitude = typeof lng === 'string' ? Number(lng) : lng;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90) return null;
  if (longitude < -180 || longitude > 180) return null;
  return { lat: latitude, lng: longitude };
}

/** True when the point falls inside Uganda's bounding box. */
export function isInsideUganda(point: Coordinates): boolean {
  return (
    point.lat >= UGANDA_BOUNDS.south &&
    point.lat <= UGANDA_BOUNDS.north &&
    point.lng >= UGANDA_BOUNDS.west &&
    point.lng <= UGANDA_BOUNDS.east
  );
}

export function isValidUgandaPoint(lat: unknown, lng: unknown): boolean {
  const point = parseCoordinates(lat, lng);
  return point != null && isInsideUganda(point);
}

/** Small, deterministic offset so approximate pins are stable across renders. */
function deterministicOffset(seed: string): Coordinates {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const a = (hash >>> 0) % 1000 / 1000;
  const b = ((hash >>> 10) >>> 0) % 1000 / 1000;
  // Up to roughly 450 m in each direction: enough to obscure an exact address
  // while keeping the pin in the right neighbourhood.
  return { lat: (a - 0.5) * 0.008, lng: (b - 0.5) * 0.008 };
}

export interface PublicLocation {
  point: Coordinates | null;
  precision: LocationPrecision;
  isApproximate: boolean;
  label: string;
}

/**
 * Resolve the coordinates that may be shown publicly for a listing.
 *
 * - `exact`       → the stored coordinates
 * - `approximate` → a deterministic neighbourhood-level offset
 * - `hidden`      → no point; the listing stays discoverable through search
 *
 * This mirrors the server rule that public map APIs must never return
 * coordinates the advertiser did not authorise.
 */
export function publicLocationFor(listing: {
  id?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationVisibility?: LocationVisibility;
  locationPrecision?: LocationPrecision;
  town?: string;
  neighbourhood?: string;
}): PublicLocation {
  const label = [listing.neighbourhood, listing.town].filter(Boolean).join(', ') || 'Uganda';
  const visibility = listing.locationVisibility ?? 'approximate';
  const stored = parseCoordinates(listing.latitude, listing.longitude);

  if (!stored || visibility === 'hidden') {
    return {
      point: null,
      precision: listing.locationPrecision ?? 'town',
      isApproximate: true,
      label,
    };
  }

  if (visibility === 'exact') {
    return {
      point: stored,
      precision: listing.locationPrecision ?? 'exact',
      isApproximate: false,
      label,
    };
  }

  const offset = deterministicOffset(listing.id ?? `${stored.lat},${stored.lng}`);
  return {
    point: {
      lat: Math.round((stored.lat + offset.lat) * 10000) / 10000,
      lng: Math.round((stored.lng + offset.lng) * 10000) / 10000,
    },
    precision: 'neighbourhood',
    isApproximate: true,
    label,
  };
}

/** Bounding box for the visible map area, used for viewport-based queries. */
export interface BoundingBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export function boundsToBox(bounds: {
  getSouth(): number;
  getWest(): number;
  getNorth(): number;
  getEast(): number;
}): BoundingBox {
  return {
    south: clamp(bounds.getSouth(), -90, 90),
    west: clamp(bounds.getWest(), -180, 180),
    north: clamp(bounds.getNorth(), -90, 90),
    east: clamp(bounds.getEast(), -180, 180),
  };
}

export function boxToQuery(box: BoundingBox): Record<string, string> {
  return {
    south: box.south.toFixed(5),
    west: box.west.toFixed(5),
    north: box.north.toFixed(5),
    east: box.east.toFixed(5),
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatCoordinates(point: Coordinates): string {
  return `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
}
