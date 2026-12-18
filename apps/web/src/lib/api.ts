// Lightweight fetch wrapper used by the ERIKOT PROPERTIES frontend.
// In production this targets a Cloudflare Workers API at VITE_API_BASE_URL.
// While the Worker is not live, routes return curated sample data from the
// frontend sample sets (see src/features/src/landing/HomePage and src/features/src/search/SearchPage).

export type FetchResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number };

export interface Listing {
  id: string;
  slug: string;
  title: string;
  description: string;
  image: string;
  rentAmount: number;
  rentPeriod: 'night' | 'week' | 'month' | 'year';
  town: string;
  categoryId: string;
  contact?: ListingContact;
  facilities?: string[];
  rating?: number;
  createdAt: string;
  visibility?: 'public' | 'phone' | 'whatsapp';
  /** Public reference shown to users and included in contact messages. */
  reference?: string;
  depositAmount?: number;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: boolean;
  selfContained?: boolean;
  shortStay?: boolean;
  availability?: 'available' | 'occupied' | 'unavailable' | 'unknown';
  district?: string;
  neighbourhood?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationPrecision?: 'exact' | 'street' | 'neighbourhood' | 'town' | 'district';
  locationVisibility?: 'exact' | 'approximate' | 'hidden';
  gallery?: { type: 'image' | 'video'; url: string; alt: string; thumbnail?: string; label?: string }[];
}

// The bias toward affordable rentals is a first-class requirement.
export interface SearchParams {
  location?: string;
  categoryId?: string;
  minRooms?: string;
  maxRooms?: string;
  minRent?: string;
  maxRent?: string;
  sort?: 'newest' | 'price-asc' | 'price-desc' | 'name';
  page?: string;
  pageSize?: string;
}

export interface SearchResult {
  results: Listing[];
  total: number;
  page: number;
  pageSize: number;
  hasNextPage?: boolean;
}

export function listingIsPublic(listing: Listing | undefined): listing is Listing {
  return !!(listing && listing.visibility !== 'phone' && listing.visibility !== 'whatsapp');
}

export function listingCanShowPhone(listing: Listing | undefined, _currentUserId?: string): boolean {
  if (!listing) return false;
  if (listing.visibility === 'public') return true;
  if (listing.visibility === 'phone') return !!listing.contact?.showPhone;
  if (listing.visibility === 'whatsapp') return !!listing.contact?.showWhatsApp;
  return false;
}

export function listingCanShowWhatsApp(listing: Listing | undefined, _currentUserId?: string): boolean {
  if (!listing) return false;
  if (listing.visibility === 'public') return true;
  if (listing.visibility === 'phone') return !!listing.contact?.showPhone;
  if (listing.visibility === 'whatsapp') return !!listing.contact?.showWhatsApp;
  return false;
}
export async function fetchApi<T>(
  path: string,
  init?: RequestInit,
): Promise<FetchResult<T>> {
  const base = (import.meta.env as any).VITE_API_BASE_URL ?? '';
  const url = base ? `${base.replace(/\/+$/, '')}${path.startsWith('/') ? path : '/' + path}` : path;

  try {
    const res = await fetch(url, {
      ...init,
      headers: { 'Accept': 'application/json', ...(init?.headers ?? {}) },
    });

    if (!res.ok) {
      let message = res.statusText;
      try {
        const body = (await res.json().catch(() => null)) as {
          message?: string;
          detail?: string;
          error?: string | { code?: string; message?: string };
        } | null;
        let nestedError: string | undefined;
        if (body?.error && typeof body.error === 'object') nestedError = body.error.message;
        else if (typeof body?.error === 'string') nestedError = body.error;
        message = body?.message ?? nestedError ?? body?.detail ?? message;
      } catch {
        // ignore
      }
      return { ok: false, error: message, status: res.status };
    }

    // Some endpoints may respond with 204 or empty body.
    if (res.status === 204) {
      return { ok: true, data: undefined as unknown as T };
    }

    const text = await res.text();
    if (text.trim().length === 0) {
      return { ok: true, data: undefined as unknown as T };
    }
    try {
      const data = JSON.parse(text) as T;
      return { ok: true, data };
    } catch {
      return { ok: false, error: 'Unexpected response format', status: res.status };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network request failed';
    return { ok: false, error: message, status: 0 };
  }
}

// Optional feature flag for dev so developers can disable API calls and
// force the fallback sample data paths.
export const API_ENABLED: boolean =
  (import.meta.env as any).VITE_API_ENABLED === undefined
    ? true
    : !!(import.meta.env as any).VITE_API_ENABLED;

// Convenience helpers bound to known API shapes. Each returns a FetchResult
// so callers can decide how to display errors or fall back to sample data.

export const api = {
  /** Published listings with pagination, filters and sorting */
  list: (params?: Record<string, string | number | boolean | undefined>) => {
    const qs = params ? new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => [k, String(v)]),
    ).toString() : '';
    return fetchApi<ListResponse>(`/api/v1/published${qs ? `?${qs}` : ''}`);
  },

  /** Single published listing by slug */
  get: (slug: string) => fetchApi<Listing>(`/api/v1/published/${slug}`),

  /** Featured listings (curated homepage set) */
  featured: () => fetchApi<Listing[]>('/api/v1/featured'),

  /** Map discovery: bounded viewport query, never the whole table. */
  mapListings: (params?: Record<string, string | number | undefined>) => {
    const qs = params
      ? new URLSearchParams(
          Object.entries(params)
            .filter(([, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => [k, String(v)]),
        ).toString()
      : '';
    return fetchApi<ListResponse>(`/api/v1/map/listings${qs ? `?${qs}` : ''}`);
  },

  /** Legal acceptance record (auditable consent trail). */
  recordLegalAcceptance: (body: {
    documentType: string;
    documentVersion: string;
    consentType: string;
    subjectRef?: string;
    accountOrListingRef?: string | null;
    acceptedAt?: string;
  }) =>
    fetchApi<{ id: string }>('/api/v1/legal/acceptances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  /** Withdraw a consent (for example, marketing). */
  withdrawLegalAcceptance: (body: { documentType: string; consentType: string; withdrawnAt?: string }) =>
    fetchApi<unknown>('/api/v1/legal/acceptances/withdraw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  /** Public: report a listing. */
  reportListing: (listingId: string, body: { reason: string; details?: string; reporterContact?: string }) =>
    fetchApi<{ id: string }>(`/api/v1/published/${encodeURIComponent(listingId)}/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  /** Search autocomplete for towns, districts and neighborhoods */
  locations: () => fetchApi<LocationAutocomplete>('/api/v1/locations'),

  /** Categories used for listing creation */
  categories: () => fetchApi<Category[]>('/api/v1/categories'),

  /** Authenticated: list the advertiser’s own listings */
  myListings: (token?: string) =>
    fetchApi<ListResponse>('/api/v1/advertiser/listings', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  /** Authenticated: create a listing draft */
  createListing: (body: ListingDraft, token?: string) =>
    fetchApi<Listing>('/api/v1/advertiser/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),

  /** Authenticated: update a listing draft by id */
  updateListing: (id: string, body: Partial<ListingDraft>, token?: string) =>
    fetchApi<Listing>(`/api/v1/advertiser/listings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),

  /** Authenticated: publish a listing for review */
  submitListing: (id: string, token?: string) =>
    fetchApi<Listing>(`/api/v1/advertiser/listings/${id}/submit`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  /** Authenticated: delete or archive a listing */
  archiveListing: (id: string, token?: string) =>
    fetchApi<unknown>(`/api/v1/advertiser/listings/${id}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  /** Authenticated: create a housing request */
  createRequest: (body: RequestDraft, token?: string) =>
    fetchApi<HousingRequest>('/api/v1/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),

  /** Authenticated: list the user’s housing requests */
  myRequests: (token?: string) =>
    fetchApi<HousingRequest[]>('/api/v1/requests', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  /** Auth: sign in */
  login: (body: { phone: string; password: string }) =>
    fetchApi<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  /** Auth: register */
  register: (body: { displayName: string; phone: string; email: string; password: string; marketingOptIn?: boolean; accountType?: 'owner' | 'tenant' | 'guest' }) =>
    fetchApi<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  /** Auth: request a password reset */
  forgotPassword: (contact: string) =>
    fetchApi<unknown>('/api/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact }),
    }),

  /** Messages: list conversations (authenticated) */
  conversations: (token?: string) =>
    fetchApi<Conversation[]>('/api/v1/messages/conversations', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  /** Messages: messages in a conversation */
  messages: (conversationId: string, token?: string) =>
    fetchApi<MessagePage>(`/api/v1/messages/conversations/${conversationId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  /** Messages: send a message */
  sendMessage: (conversationId: string, text: string, token?: string) =>
    fetchApi<Message>(`/api/v1/messages/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ text }),
    }),

  /** Saved listings (authenticated) */
  savedListings: (token?: string) =>
    fetchApi<Listing[]>('/api/v1/saved/listings', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  /** Save or unsave a listing */
  saveListing: (listingId: string, saved: boolean, token?: string) =>
    fetchApi<unknown>(`/api/v1/saved/listings/${listingId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ saved }),
    }),

  /** Reports: list reports (staff) */
  reports: (status?: string) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return fetchApi<Report[]>(`/api/v1/reports${qs}`);
  },

  /** Reports: update a report status (staff) */
  updateReport: (id: string, status: 'open' | 'in_review' | 'resolved' | 'dismissed') =>
    fetchApi<Report>(`/api/v1/reports/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),
};

// ---------------------------------------------------------------------------
// Type shapes used by the API helpers above. These intentionally mirror the
// frontend’s shared types so the two sides stay consistent; in a later phase
// we would keep a single source of truth, likely in packages/shared.
// ---------------------------------------------------------------------------

export interface Listing {
  id: string;
  slug: string;
  title: string;
  description: string;
  image: string;
  rentAmount: number;
  rentPeriod: 'night' | 'week' | 'month' | 'year';
  town: string;
  categoryId: string;
  contact?: ListingContact;
  facilities?: string[];
  rating?: number;
  createdAt: string;
  visibility?: 'public' | 'phone' | 'whatsapp';
  /** Public reference shown to users and included in contact messages. */
  reference?: string;
  depositAmount?: number;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: boolean;
  selfContained?: boolean;
  shortStay?: boolean;
  availability?: 'available' | 'occupied' | 'unavailable' | 'unknown';
  district?: string;
  neighbourhood?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationPrecision?: 'exact' | 'street' | 'neighbourhood' | 'town' | 'district';
  locationVisibility?: 'exact' | 'approximate' | 'hidden';
  gallery?: { type: 'image' | 'video'; url: string; alt: string; thumbnail?: string; label?: string }[];
}

export interface ListingContact {
  phone?: string;
  whatsapp?: boolean;
  email?: string;
  showPhone?: boolean;
  showWhatsApp?: boolean;
  showEmail?: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'you' | 'them';
  text: string;
  time: string;
  status: 'sent' | 'delivered' | 'read';
}

export interface MessagePage {
  messages: Message[];
  nextCursor?: string;
}

export interface Conversation {
  id: string;
  listing: Listing;
  participant: { id: string; displayName: string; avatar?: string };
  lastMessage?: Message;
  unread?: number;
  createdAt: string;
}

export interface Report {
  id: string;
  reason: string;
  detail: string;
  listing: Listing;
  reporter: { id: string; displayName: string };
  createdAt: string;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'in_review' | 'resolved' | 'dismissed';
}

export interface SavedItem {
  id: string;
  savedAt: string;
}

export interface Listing {
  id: string;
  slug: string;
  title: string;
  description: string;
  image: string;
  rentAmount: number;
  rentPeriod: 'night' | 'week' | 'month' | 'year';
  town: string;
  categoryId: string;
  contact?: ListingContact;
  facilities?: string[];
  rating?: number;
  createdAt: string;
  visibility?: 'public' | 'phone' | 'whatsapp';
  /** Public reference shown to users and included in contact messages. */
  reference?: string;
  depositAmount?: number;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: boolean;
  selfContained?: boolean;
  shortStay?: boolean;
  availability?: 'available' | 'occupied' | 'unavailable' | 'unknown';
  district?: string;
  neighbourhood?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationPrecision?: 'exact' | 'street' | 'neighbourhood' | 'town' | 'district';
  locationVisibility?: 'exact' | 'approximate' | 'hidden';
  gallery?: { type: 'image' | 'video'; url: string; alt: string; thumbnail?: string; label?: string }[];
}

export interface ListingDraft {
  title: string;
  description: string;
  categoryId: string;
  town: string;
  location?: string;
  rentAmount?: string | number;
  rentPeriod: 'night' | 'week' | 'month' | 'year';
  depositAmount?: string | number;
  bedrooms?: string | number;
  bathrooms?: string | number;
  furnished?: boolean;
  selfContained?: boolean;
  shortStay?: boolean;
  facilities?: string[];
  notes?: string;
  contactPhone?: string;
  contactWhatsapp?: boolean;
  contactEmail?: string;
}

export interface HousingRequest {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  town: string;
  budgetMin?: string | number;
  budgetMax?: string | number;
  rentPeriod?: 'night' | 'week' | 'month' | 'year';
  minimumBedrooms?: string | number;
  facilities?: string[];
  expectedMoveDate?: string;
  additionalRequirements?: string;
  createdAt: string;
}

export interface RequestDraft {
  title: string;
  description: string;
  categoryId: string;
  town: string;
  location?: string;
  budgetMin?: string | number;
  budgetMax?: string | number;
  rentPeriod: 'night' | 'week' | 'month' | 'year';
  minimumBedrooms?: string | number;
  facilities?: string[];
  expectedMoveDate?: string;
  additionalRequirements?: string;
}

export interface LocationAutocomplete {
  towns: { slug: string; name: string }[];
  districts: { slug: string; name: string; towns?: { slug: string; name: string }[] }[];
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface ListResponse {
  results: Listing[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuthResponse {
  token?: string;
  userId?: string;
  email?: string;
  status?: string;
  emailSent?: boolean;
  user?: {
    id: string;
    displayName: string;
    phone: string;
    email?: string;
    role?: string;
  };
}
export interface ListingContact {
  phone?: string;
  whatsapp?: boolean;
  email?: string;
  showPhone?: boolean;
  showWhatsApp?: boolean;
  showEmail?: boolean;
}

export interface ListingDraft {
  title: string;
  description: string;
  categoryId: string;
  town: string;
  location?: string;
  rentAmount?: string | number;
  rentPeriod: 'night' | 'week' | 'month' | 'year';
  depositAmount?: string | number;
  bedrooms?: string | number;
  bathrooms?: string | number;
  furnished?: boolean;
  selfContained?: boolean;
  shortStay?: boolean;
  facilities?: string[];
  notes?: string;
  contactPhone?: string;
  contactWhatsapp?: boolean;
  contactEmail?: string;
}

export interface HousingRequest {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  town: string;
  budgetMin?: string | number;
  budgetMax?: string | number;
  rentPeriod?: 'night' | 'week' | 'month' | 'year';
  minimumBedrooms?: string | number;
  facilities?: string[];
  expectedMoveDate?: string;
  additionalRequirements?: string;
  createdAt: string;
}

export interface RequestDraft {
  title: string;
  description: string;
  categoryId: string;
  town: string;
  location?: string;
  budgetMin?: string | number;
  budgetMax?: string | number;
  rentPeriod: 'night' | 'week' | 'month' | 'year';
  minimumBedrooms?: string | number;
  facilities?: string[];
  expectedMoveDate?: string;
  additionalRequirements?: string;
}

export interface LocationAutocomplete {
  towns: { slug: string; name: string }[];
  districts: { slug: string; name: string; towns?: { slug: string; name: string }[] }[];
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface ListResponse {
  results: Listing[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuthResponse {
  token?: string;
  userId?: string;
  email?: string;
  status?: string;
  emailSent?: boolean;
  user?: {
    id: string;
    displayName: string;
    phone: string;
    email?: string;
    role?: string;
  };
}

export interface Conversation {
  id: string;
  listing: Listing;
  participant: { id: string; displayName: string; avatar?: string };
  lastMessage?: Message;
  unread?: number;
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'you' | 'them';
  text: string;
  time: string;
  status: 'sent' | 'delivered' | 'read';
}

export interface MessagePage {
  messages: Message[];
  nextCursor?: string;
}

export interface Report {
  id: string;
  reason: string;
  detail: string;
  listing: Listing;
  reporter: { id: string; displayName: string };
  createdAt: string;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'in_review' | 'resolved' | 'dismissed';
}

// ---------------------------------------------------------------------------
// Fallback helpers: when the API is unavailable or disabled, return curated
// sample data from the frontend sample sets so the search and listing UX
// remains real during development.
// ---------------------------------------------------------------------------

export function getFeaturedListings(): Promise<Listing[]> {
  if (!API_ENABLED) return Promise.resolve(FALLBACK_FEATURED);
  return api.featured().then((r) => (r.ok ? r.data : FALLBACK_FEATURED));
}

export function getPublishedListings(params?: Record<string, string | number | boolean | undefined>): Promise<FetchResult<ListResponse>> {
  if (!API_ENABLED) return Promise.resolve({ ok: true, data: { results: FALLBACK_PUBLISHED, total: FALLBACK_PUBLISHED.length, page: 1, pageSize: 20 } });
  return api.list(params);
}

export function getMapListings(params: Record<string, string | number | undefined>): Promise<FetchResult<ListResponse>> {
  if (!API_ENABLED) {
    const south = params.south != null ? Number(params.south) : null;
    const west = params.west != null ? Number(params.west) : null;
    const north = params.north != null ? Number(params.north) : null;
    const east = params.east != null ? Number(params.east) : null;
    const category = params.category as string | undefined;
    const minRent = params.minRent != null && params.minRent !== '' ? Number(params.minRent) : null;
    const maxRent = params.maxRent != null && params.maxRent !== '' ? Number(params.maxRent) : null;
    const limit = params.limit != null ? Number(params.limit) : 60;

    const filtered = FALLBACK_PUBLISHED.filter((listing) => {
      if (category && listing.categoryId !== category) return false;
      if (minRent != null && listing.rentAmount < minRent) return false;
      if (maxRent != null && listing.rentAmount > maxRent) return false;
      if (
        listing.latitude != null &&
        listing.longitude != null &&
        south != null && west != null && north != null && east != null
      ) {
        if (listing.latitude < south || listing.latitude > north) return false;
        if (listing.longitude < west || listing.longitude > east) return false;
      }
      return true;
    });

    return Promise.resolve({
      ok: true,
      data: { results: filtered.slice(0, limit), total: filtered.length, page: 1, pageSize: limit },
    });
  }
  return api.mapListings(params);
}

/** Look up a curated sample listing by slug when the API is unavailable. */
export function fallbackListingBySlug(slug: string): Listing | null {
  return FALLBACK_PUBLISHED.find((item) => item.slug === slug) ??
    FALLBACK_FEATURED.find((item) => item.slug === slug) ??
    null;
}

export function getListing(slug: string): Promise<FetchResult<Listing>> {
  if (!API_ENABLED) {
    const match = FALLBACK_PUBLISHED.find((l) => l.slug === slug);
    return Promise.resolve(match ? { ok: true, data: match } : { ok: false, error: 'Listing not found', status: 404 });
  }
  return api.get(slug);
}

export function getLocations(): Promise<FetchResult<LocationAutocomplete>> {
  if (!API_ENABLED) return Promise.resolve({ ok: true, data: FALLBACK_LOCATIONS });
  return api.locations();
}

export function getCategories(): Promise<FetchResult<Category[]>> {
  if (!API_ENABLED) return Promise.resolve({ ok: true, data: FALLBACK_CATEGORIES });
  return api.categories();
}

// Simple fallback lists so the homepage and search pages still render
// meaningful listings when the Worker is not live.

const FALLBACK_FEATURED: Listing[] = [
  {
    id: 'feat-1',
    slug: 'self-contained-room-near-town',
    title: 'Self-contained room near town',
    description: 'A well-located self-contained room with running water and electricity. Close to town centre and public transport. Clean compound with security.',
    image: 'houses/featured-1.jpg',
    rentAmount: 450000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'self-contained',
    rating: 4.5,
    createdAt: '2024-08-12',
    reference: 'EP-SAMPLE-001',
    depositAmount: 180000,
    bedrooms: 1,
    bathrooms: 1,
    selfContained: true,
    availability: 'unknown',
    district: 'Kampala',
    neighbourhood: 'Central Kampala',
    latitude: 0.3476,
    longitude: 32.5825,
    locationPrecision: 'town',
    locationVisibility: 'approximate',
  },
  {
    id: 'feat-2',
    slug: 'single-room-kireka',
    title: 'Single room in Kireka',
    description: 'A single room in a quiet area near schools and a market. Good for a student or first jobholder.',
    image: 'houses/featured-2.jpg',
    rentAmount: 350000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'single-room',
    rating: 4.2,
    createdAt: '2024-08-10',
    reference: 'EP-SAMPLE-002',
    bedrooms: 1,
    availability: 'unknown',
    district: 'Wakiso',
    neighbourhood: 'Kireka',
    latitude: 0.3514,
    longitude: 32.6647,
    locationPrecision: 'town',
    locationVisibility: 'approximate',
  },
  {
    id: 'feat-3',
    slug: 'two-bedroom-bwaise',
    title: 'Two-bedroom house near Bwaise',
    description: 'A two-bedroom house with a sitting room, store and compound. Close to a road with easy access.',
    image: 'houses/featured-3.jpg',
    rentAmount: 1200000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'two-bedroom',
    rating: 4.7,
    createdAt: '2024-08-05',
    reference: 'EP-SAMPLE-003',
    bedrooms: 2,
    bathrooms: 1,
    availability: 'unknown',
    district: 'Kampala',
    neighbourhood: 'Bwaise',
    latitude: 0.3536,
    longitude: 32.5536,
    locationPrecision: 'neighbourhood',
    locationVisibility: 'approximate',
  },
  {
    id: 'feat-4',
    slug: 'studio-mpererwe',
    title: 'Studio in Mpererwe',
    description: 'A modern studio with kitchenette and sitting area. Short walk to the main road.',
    image: 'houses/featured-4.jpg',
    rentAmount: 700000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'studio',
    rating: 4.3,
    createdAt: '2024-08-01',
    reference: 'EP-SAMPLE-004',
    bedrooms: 0,
    bathrooms: 1,
    availability: 'unknown',
    district: 'Kampala',
    neighbourhood: 'Mpererwe',
    latitude: 0.3912,
    longitude: 32.5911,
    locationPrecision: 'neighbourhood',
    locationVisibility: 'approximate',
  },
];

const FALLBACK_PUBLISHED: Listing[] = [
  {
    id: 'pub-1',
    slug: 'self-contained-room-near-town',
    title: 'Self-contained room near town',
    description: 'A well-located self-contained room with running water and electricity. Close to town centre and public transport. Clean compound with security.',
    image: 'houses/featured-1.jpg',
    rentAmount: 450000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'self-contained',
    rating: 4.5,
    createdAt: '2024-08-12',
    reference: 'EP-SAMPLE-001',
    depositAmount: 180000,
    bedrooms: 1,
    bathrooms: 1,
    selfContained: true,
    availability: 'unknown',
    district: 'Kampala',
    neighbourhood: 'Central Kampala',
    latitude: 0.3476,
    longitude: 32.5825,
    locationPrecision: 'town',
    locationVisibility: 'approximate',
  },
  {
    id: 'pub-2',
    slug: 'single-room-kireka',
    title: 'Single room in Kireka',
    description: 'A single room in a quiet area near schools and a market. Good for a student or first jobholder.',
    image: 'houses/featured-2.jpg',
    rentAmount: 350000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'single-room',
    rating: 4.2,
    createdAt: '2024-08-10',
    reference: 'EP-SAMPLE-002',
    bedrooms: 1,
    availability: 'unknown',
    district: 'Wakiso',
    neighbourhood: 'Kireka',
    latitude: 0.3514,
    longitude: 32.6647,
    locationPrecision: 'town',
    locationVisibility: 'approximate',
  },
  {
    id: 'pub-3',
    slug: 'two-bedroom-bwaise',
    title: 'Two-bedroom house near Bwaise',
    description: 'A two-bedroom house with a sitting room, store and compound. Close to a road with easy access.',
    image: 'houses/featured-3.jpg',
    rentAmount: 1200000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'two-bedroom',
    rating: 4.7,
    createdAt: '2024-08-05',
    reference: 'EP-SAMPLE-003',
    bedrooms: 2,
    bathrooms: 1,
    availability: 'unknown',
    district: 'Kampala',
    neighbourhood: 'Bwaise',
    latitude: 0.3536,
    longitude: 32.5536,
    locationPrecision: 'neighbourhood',
    locationVisibility: 'approximate',
  },
  {
    id: 'pub-4',
    slug: 'studio-mpererwe',
    title: 'Studio in Mpererwe',
    description: 'A modern studio with kitchenette and sitting area. Short walk to the main road.',
    image: 'houses/featured-4.jpg',
    rentAmount: 700000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'studio',
    rating: 4.3,
    createdAt: '2024-08-01',
    reference: 'EP-SAMPLE-004',
    bedrooms: 0,
    bathrooms: 1,
    availability: 'unknown',
    district: 'Kampala',
    neighbourhood: 'Mpererwe',
    latitude: 0.3912,
    longitude: 32.5911,
    locationPrecision: 'neighbourhood',
    locationVisibility: 'approximate',
  },
];

const FALLBACK_LOCATIONS: LocationAutocomplete = {
  towns: [
    { slug: 'kampala', name: 'Kampala' },
    { slug: 'wakiso', name: 'Wakiso' },
    { slug: 'mukono', name: 'Mukono' },
    { slug: 'entebbe', name: 'Entebbe' },
    { slug: 'jinja', name: 'Jinja' },
  ],
  districts: [
    { slug: 'kampala-district', name: 'Kampala District', towns: [{ slug: 'kampala', name: 'Kampala' }] },
    { slug: 'wakiso-district', name: 'Wakiso District' },
    { slug: 'mukono-district', name: 'Mukono District' },
  ],
};

const FALLBACK_CATEGORIES: Category[] = [
  { id: 'single-room', name: 'Single room', slug: 'single-room' },
  { id: 'double-room', name: 'Double room', slug: 'double-room' },
  { id: 'shared-accommodation', name: 'Shared accommodation', slug: 'shared-accommodation' },
  { id: 'self-contained', name: 'Self-contained room', slug: 'self-contained' },
  { id: 'bedsitter', name: 'Bedsitter', slug: 'bedsitter' },
  { id: 'studio', name: 'Studio apartment', slug: 'studio' },
  { id: 'one-bedroom', name: 'One-bedroom house', slug: 'one-bedroom' },
  { id: 'two-bedroom', name: 'Two-bedroom house', slug: 'two-bedroom' },
];
