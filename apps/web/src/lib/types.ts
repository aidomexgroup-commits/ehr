// Shared ERIKOT PROPERTIES type definitions. These mirror the API types in src/lib/api.ts
// so the frontend and the API surface stay consistent; in a later phase a
// single source of truth (likely in packages/shared) would replace these.

export interface ErikotUser {
  id: string;
  displayName: string;
  phone: string;
  email?: string;
  role?: UserRole;
  avatar?: string;
  createdAt: string;
  updatedAt: string;
}

export type UserRole = 'tenant' | 'landlord' | 'agent' | 'admin' | 'staff';

export interface Listing {
  id: string;
  slug: string;
  title: string;
  description: string;
  image: string;
  rentAmount: number;
  rentPeriod: RentPeriod;
  town: string;
  categoryId: string;
  contact?: ListingContact;
  facilities?: string[];
  rating?: number;
  ratingCount?: number;
  createdAt: string;
  updatedAt?: string;
  status?: ListingStatus;
  visibility?: ListingVisibility;
  videos?: string[];
  videoThumbnail?: string;

  // Public reference and pricing detail
  reference?: string;
  depositAmount?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  furnished?: boolean;
  selfContained?: boolean;
  shortStay?: boolean;
  availability?: 'available' | 'occupied' | 'unavailable' | 'unknown';

  // Geographic fields. Coordinates are only published when permitted by
  // locationVisibility; the API must apply the same rule server-side.
  country?: string;
  district?: string;
  neighbourhood?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationPrecision?: 'exact' | 'street' | 'neighbourhood' | 'town' | 'district';
  locationVisibility?: 'exact' | 'approximate' | 'hidden';

  gallery?: ListingGalleryItem[];
}

export interface ListingDraft {
  title: string;
  description: string;
  categoryId: string;
  town: string;
  location?: string;
  rentAmount?: string | number;
  rentPeriod: RentPeriod;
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

export interface ListingContact {
  phone?: string;
  whatsapp?: boolean;
  email?: string;
  showPhone?: boolean;
  showWhatsApp?: boolean;
  showEmail?: boolean;
}

export type RentPeriod = 'night' | 'week' | 'month' | 'year';

export type ListingStatus = 'draft' | 'pending' | 'published' | 'flagged' | 'archived';

export type ListingVisibility = 'public' | 'phone' | 'whatsapp';

export interface HousingRequest {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  town: string;
  budgetMin?: string | number;
  budgetMax?: string | number;
  rentPeriod?: RentPeriod;
  minimumBedrooms?: string | number;
  facilities?: string[];
  expectedMoveDate?: string;
  additionalRequirements?: string;
  createdAt: string;
  updatedAt?: string;
  status?: RequestStatus;
}

export interface RequestDraft {
  title: string;
  description: string;
  categoryId: string;
  town: string;
  location?: string;
  budgetMin?: string | number;
  budgetMax?: string | number;
  rentPeriod: RentPeriod;
  minimumBedrooms?: string | number;
  facilities?: string[];
  expectedMoveDate?: string;
  additionalRequirements?: string;
}

export type RequestStatus = 'draft' | 'open' | 'closed';

export interface Location {
  slug: string;
  name: string;
  type: 'town' | 'neighbourhood' | 'district';
  parent?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'you' | 'them';
  text: string;
  time: string;
  status: MessageStatus;
}

export type MessageStatus = 'sent' | 'delivered' | 'read';

export interface Conversation {
  id: string;
  listing: Listing;
  participant: { id: string; displayName: string; avatar?: string };
  lastMessage?: Message;
  unread?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SavedItem {
  id: string;
  type: 'listing' | 'request' | 'conversation';
  createdAt: string;
  data?: Listing | HousingRequest | Conversation;
}

export interface Report {
  id: string;
  reason: string;
  detail: string;
  listing: Listing;
  reporter: { id: string; displayName: string };
  createdAt: string;
  severity: ReportSeverity;
  status: ReportStatus;
}

export type ReportSeverity = 'low' | 'medium' | 'high';

export type ReportStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';

export interface SearchParams {
  q?: string;
  town?: string;
  categoryId?: string;
  bedrooms?: number | string;
  minPrice?: number | string;
  maxPrice?: number | string;
  furnished?: boolean;
  selfContained?: boolean;
  shortStay?: boolean;
  facilities?: string[];
  sort?: SearchSort;
  page?: number;
  pageSize?: number;
}

export type SearchSort = 'price_asc' | 'price_desc' | 'newest' | 'relevance' | 'rating';

export interface SearchResult {
  results: Listing[];
  total: number;
  page: number;
  pageSize: number;
  filters: SearchFilters;
  applied: SearchParams;
}

export interface SearchFilters {
  towns: string[];
  categories: Category[];
  priceRanges: PriceRangeOption[];
  bedrooms: BedroomOption[];
}

export interface PriceRangeOption {
  label: string;
  min: number | null;
  max: number | null;
}

export interface BedroomOption {
  label: string;
  value: number | null;
}

export interface ListingGalleryItem {
  type: 'image' | 'video';
  url: string;
  thumbnail?: string;
  alt: string;
  label?: string;
}

export interface ListingGallery {
  items: ListingGalleryItem[];
  primary?: string;
}
