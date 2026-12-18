// Map provider abstraction.
//
// The map is a core ERIKOT PROPERTIES feature, so the tile source, attribution and geocoding
// provider are configuration rather than hard-coded. The development defaults
// use OpenStreetMap's public tile server and Nominatim, which are fine for
// development and low-volume testing but MUST NOT be treated as unlimited
// production services. Configure a commercial or self-hosted provider through
// the VITE_MAP_* variables before going live.

export interface TileProvider {
  id: string;
  name: string;
  urlTemplate: string;
  attribution: string;
  maxZoom: number;
  requiresKey: boolean;
  productionReady: boolean;
  note: string;
}

const env = (import.meta as any).env ?? {};

const DEFAULT_OSM: TileProvider = {
  id: 'osm-dev',
  name: 'OpenStreetMap (development default)',
  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
  maxZoom: 19,
  requiresKey: false,
  productionReady: false,
  note:
    'Public OpenStreetMap tiles are intended for development and light use only. They are subject to the OpenStreetMap tile usage policy and must not be used for production traffic. Configure VITE_MAP_TILE_URL and VITE_MAP_ATTRIBUTION with a licensed provider (for example a commercial OSM-compatible tile service or your own tile server).',
};

function buildProvider(): TileProvider {
  const url = env.VITE_MAP_TILE_URL as string | undefined;
  const attribution = env.VITE_MAP_ATTRIBUTION as string | undefined;
  const name = env.VITE_MAP_PROVIDER_NAME as string | undefined;
  const maxZoom = Number(env.VITE_MAP_MAX_ZOOM ?? '');

  if (!url) return DEFAULT_OSM;

  return {
    id: 'configured',
    name: name || 'Configured tile provider',
    urlTemplate: url,
    attribution: attribution || DEFAULT_OSM.attribution,
    maxZoom: Number.isFinite(maxZoom) && maxZoom > 0 ? maxZoom : 19,
    requiresKey: /\{key\}|access_token|apikey/i.test(url),
    productionReady: true,
    note: 'Tiles are supplied by the provider configured for this deployment. Usage limits and attribution requirements are defined by that provider.',
  };
}

export const TILE_PROVIDER: TileProvider = buildProvider();

export interface GeocodeProvider {
  id: string;
  name: string;
  endpoint: string;
  productionReady: boolean;
  note: string;
}

const DEFAULT_GEOCODER: GeocodeProvider = {
  id: 'nominatim-dev',
  name: 'Nominatim (development default)',
  endpoint: 'https://nominatim.openstreetmap.org/search',
  productionReady: false,
  note:
    'Public Nominatim has a strict usage policy and is not suitable for unrestricted commercial production use. Configure VITE_GEOCODE_URL with a licensed geocoding provider, a self-hosted Nominatim instance or another service that permits your volume.',
};

function buildGeocoder(): GeocodeProvider {
  const endpoint = env.VITE_GEOCODE_URL as string | undefined;
  if (!endpoint) return DEFAULT_GEOCODER;
  return {
    id: 'configured',
    name: (env.VITE_GEOCODE_PROVIDER_NAME as string | undefined) || 'Configured geocoding provider',
    endpoint,
    productionReady: true,
    note: 'Geocoding is supplied by the provider configured for this deployment.',
  };
}

export const GEOCODE_PROVIDER: GeocodeProvider = buildGeocoder();

/** Approximate centre of Uganda, used as the initial map view. */
export const UGANDA_CENTER: [number, number] = [1.3733, 32.2903];

/** Bounding box that keeps the map focused on Uganda. */
export const UGANDA_BOUNDS = {
  south: -1.6,
  west: 29.4,
  north: 4.35,
  east: 35.2,
} as const;

export const DEFAULT_MAP_ZOOM = 7;

/** Configuration warnings surfaced in the UI and the delivery documentation. */
export const MAP_CONFIGURATION_WARNINGS: string[] = [
  ...(TILE_PROVIDER.productionReady ? [] : [TILE_PROVIDER.note]),
  ...(GEOCODE_PROVIDER.productionReady ? [] : [GEOCODE_PROVIDER.note]),
];
