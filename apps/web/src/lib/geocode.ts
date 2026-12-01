// Reusable geocoding service.
//
// Features: configurable provider, in-memory + session caching, a simple
// rate limit, input validation, ambiguity handling and explicit error states.
// The default public endpoint is for development only; see mapConfig.ts.

import { GEOCODE_PROVIDER } from './mapConfig';

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
  type?: string;
}

export interface GeocodeResponse {
  results: GeocodeResult[];
  error: string | null;
}

const MEMORY_CACHE = new Map<string, GeocodeResult[]>();
const SESSION_PREFIX = 'ehr.geocode.';
const MIN_INTERVAL_MS = 1100; // Nominatim's usage policy: at most 1 request/second.
const MAX_QUERY_LENGTH = 120;

let lastRequestAt = 0;
let requestChain: Promise<unknown> = Promise.resolve();

function normalise(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

function readSession(key: string): GeocodeResult[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_PREFIX + key);
    return raw ? (JSON.parse(raw) as GeocodeResult[]) : null;
  } catch {
    return null;
  }
}

function writeSession(key: string, results: GeocodeResult[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_PREFIX + key, JSON.stringify(results));
  } catch {
    // ignore quota / privacy-mode failures
  }
}

function waitForSlot(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, MIN_INTERVAL_MS - (now - lastRequestAt));
  return new Promise((resolve) => {
    window.setTimeout(resolve, wait);
  });
}

export function validateLocationQuery(query: string): string | null {
  const trimmed = query.trim();
  if (trimmed.length < 2) return 'Enter at least two characters.';
  if (trimmed.length > MAX_QUERY_LENGTH) return 'Search text is too long.';
  if (!/[a-zA-Z\u00C0-\u024F]/.test(trimmed)) return 'Enter a place name, not only numbers.';
  return null;
}

/**
 * Search for a Ugandan place. Results are cached and requests are serialised so
 * the configured provider is not overloaded.
 */
export async function searchLocations(query: string): Promise<GeocodeResponse> {
  const validationError = validateLocationQuery(query);
  if (validationError) return { results: [], error: validationError };

  const key = normalise(query);
  const cached = MEMORY_CACHE.get(key) ?? readSession(key);
  if (cached) {
    MEMORY_CACHE.set(key, cached);
    return { results: cached, error: null };
  }

  const request = requestChain.then(async () => {
    await waitForSlot();
    lastRequestAt = Date.now();

    const url = new URL(GEOCODE_PROVIDER.endpoint);
    url.searchParams.set('q', query.trim());
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '5');
    url.searchParams.set('countrycodes', 'ug');
    url.searchParams.set('addressdetails', '0');

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) {
        return { results: [], error: `Location search is unavailable (${response.status}).` };
      }
      const body = (await response.json()) as Array<{
        display_name?: string;
        lat?: string;
        lon?: string;
        type?: string;
      }>;
      if (!Array.isArray(body)) {
        return { results: [], error: 'Location search returned an unexpected response.' };
      }
      const results: GeocodeResult[] = body
        .map((item) => ({
          label: item.display_name ?? '',
          lat: Number(item.lat),
          lng: Number(item.lon),
          type: item.type,
        }))
        .filter(
          (item) =>
            item.label.length > 0 &&
            Number.isFinite(item.lat) &&
            Number.isFinite(item.lng),
        );

      MEMORY_CACHE.set(key, results);
      writeSession(key, results);
      return { results, error: null };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { results: [], error: 'Location search timed out. Please try again.' };
      }
      return { results: [], error: 'Location search is unavailable right now.' };
    } finally {
      window.clearTimeout(timeout);
    }
  });

  requestChain = request.catch(() => undefined);
  return request;
}

/** Clear cached results, for example after a provider change. */
export function clearGeocodeCache(): void {
  MEMORY_CACHE.clear();
}
