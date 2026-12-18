// Intelligent tenant/buyer matching. Pure scoring with explicit explanations.
// Scoring is deterministic and uses only requirement and listing facts.

export interface RequirementFacts {
  transaction_type: string;
  property_type?: string | null;
  listing_category?: string | null;
  location?: string | null;
  min_budget?: number | null;
  max_budget?: number | null;
  min_bedrooms?: number | null;
  max_bedrooms?: number | null;
  min_bathrooms?: number | null;
  amenities_json?: string | null;
  status?: string;
}

export interface PropertyFacts {
  transaction_type: string;
  property_type: string;
  listing_category: string;
  price_amount: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  city: string | null;
  district: string | null;
  neighbourhood: string | null;
  title: string;
  description?: string | null;
  amenities_json?: string | null;
  verification_status: string;
  last_seen_at: string;
}

export interface MatchFactor {
  factor: string;
  detail: string;
  points: number;
  maxPoints: number;
}

export interface MatchResult {
  eligible: boolean;
  score: number;
  explanation: MatchFactor[];
  reasons: string[];
}

function parseList(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map((entry) => String(entry).toLowerCase());
  } catch {
    // Not JSON; fall through.
  }
  return value
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function normalizeType(value: string): string {
  const lower = value.toLowerCase().trim();
  if (['apartment', 'flat', 'condo', 'condominium'].includes(lower)) return 'apartment';
  if (['house', 'home', 'terrace', 'townhouse', 'bungalow', 'villa'].includes(lower)) return 'house';
  if (['shop', 'office', 'warehouse', 'commercial'].includes(lower)) return 'commercial';
  if (['land', 'plot'].includes(lower)) return 'land';
  if (['studio', 'bedsitter', 'room'].includes(lower)) return 'studio';
  return lower;
}

function formatUgx(value: number): string {
  return `UGX ${Math.round(value).toLocaleString('en-US')}`;
}

export function scoreMatch(requirement: RequirementFacts, property: PropertyFacts): MatchResult {
  const factors: MatchFactor[] = [];
  const reasons: string[] = [];
  let points = 0;

  // 1. Transaction type must match.
  if (requirement.transaction_type !== property.transaction_type) {
    return {
      eligible: false,
      score: 0,
      explanation: [],
      reasons: [`Listing is for ${property.transaction_type}, requirement is for ${requirement.transaction_type}.`],
    };
  }

  // 2. Property type.
  if (requirement.property_type) {
    const wanted = normalizeType(requirement.property_type);
    const actual = normalizeType(property.property_type);
    if (wanted !== 'any' && wanted !== actual) {
      return { eligible: false, score: 0, explanation: [], reasons: [`Property type ${property.property_type} does not match ${requirement.property_type}.`] };
    }
    points += 10;
    factors.push({ factor: 'property_type', detail: `Property type matches ${requirement.property_type}.`, points: 10, maxPoints: 10 });
  }

  // 3. Listing category.
  if (requirement.listing_category && requirement.listing_category !== property.listing_category) {
    return { eligible: false, score: 0, explanation: [], reasons: [`Category ${property.listing_category} does not match ${requirement.listing_category}.`] };
  }

  // 4. Location.
  if (requirement.location) {
    const wanted = requirement.location.toLowerCase().split(/[,/]/).map((part) => part.trim()).filter(Boolean);
    const haystack = [property.neighbourhood, property.city, property.district, property.title]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const matched = wanted.length === 0 || wanted.some((token) => haystack.includes(token));
    if (!matched) {
      return { eligible: false, score: 0, explanation: [], reasons: [`Location does not match ${requirement.location}.`] };
    }
    points += 25;
    factors.push({ factor: 'location', detail: `Location matches "${requirement.location}".`, points: 25, maxPoints: 25 });
  } else {
    points += 10;
  }

  // 5. Budget.
  const price = property.price_amount;
  const min = requirement.min_budget ?? null;
  const max = requirement.max_budget ?? null;
  if ((min !== null || max !== null)) {
    if (price === null) {
      return { eligible: false, score: 0, explanation: [], reasons: ['Listing has no price.'] };
    }
    if (min !== null && price < min * 0.9) {
      return { eligible: false, score: 0, explanation: [], reasons: [`Price ${formatUgx(price)} is far below the minimum budget ${formatUgx(min)}.`] };
    }
    if (max !== null && price > max * 1.05) {
      return { eligible: false, score: 0, explanation: [], reasons: [`Price ${formatUgx(price)} is above the maximum budget ${formatUgx(max)}.`] };
    }
    if (max !== null && price > max) {
      points += 18;
      factors.push({ factor: 'budget', detail: `Price ${formatUgx(price)} is slightly above your maximum budget ${formatUgx(max)} (within 5%).`, points: 18, maxPoints: 30 });
    } else {
      points += 30;
      factors.push({
        factor: 'budget',
        detail: `Price ${formatUgx(price)} is within your budget${min !== null && max !== null ? ` ${formatUgx(min)} – ${formatUgx(max)}` : max !== null ? ` up to ${formatUgx(max)}` : ''}.`,
        points: 30,
        maxPoints: 30,
      });
    }
  }

  // 6. Bedrooms and bathrooms.
  if (requirement.min_bedrooms !== null && requirement.min_bedrooms !== undefined) {
    if (property.bedrooms === null || property.bedrooms < requirement.min_bedrooms) {
      return { eligible: false, score: 0, explanation: [], reasons: [`Listing has ${property.bedrooms ?? 0} bedrooms; you need at least ${requirement.min_bedrooms}.`] };
    }
    if (requirement.max_bedrooms !== null && requirement.max_bedrooms !== undefined && property.bedrooms > requirement.max_bedrooms + 1) {
      return { eligible: false, score: 0, explanation: [], reasons: [`Listing has more bedrooms than your preferred maximum.`] };
    }
    points += 15;
    factors.push({ factor: 'bedrooms', detail: `${property.bedrooms} bedroom(s) meet your minimum of ${requirement.min_bedrooms}.`, points: 15, maxPoints: 15 });
  } else {
    points += 5;
  }
  if (requirement.min_bathrooms !== null && requirement.min_bathrooms !== undefined) {
    if (property.bathrooms === null || property.bathrooms < requirement.min_bathrooms) {
      return { eligible: false, score: 0, explanation: [], reasons: [`Listing has ${property.bathrooms ?? 0} bathrooms; you need at least ${requirement.min_bathrooms}.`] };
    }
    points += 5;
    factors.push({ factor: 'bathrooms', detail: `${property.bathrooms} bathroom(s) meet your minimum.`, points: 5, maxPoints: 5 });
  }

  // 7. Amenities.
  const wantedAmenities = parseList(requirement.amenities_json);
  if (wantedAmenities.length > 0) {
    const actual = new Set(parseList(property.amenities_json));
    const matched = wantedAmenities.filter((amenity) => actual.has(amenity));
    const ratio = matched.length / wantedAmenities.length;
    const amenityPoints = Math.round(ratio * 10);
    points += amenityPoints;
    factors.push({
      factor: 'amenities',
      detail: matched.length > 0 ? `Matches ${matched.length} of ${wantedAmenities.length} requested amenities (${matched.join(', ')}).` : 'No requested amenities are listed.',
      points: amenityPoints,
      maxPoints: 10,
    });
  } else {
    points += 5;
  }

  // 8. Freshness.
  const ageDays = Math.max(0, (Date.now() - Date.parse(property.last_seen_at || '')) / 86_400_000);
  let freshnessPoints = 0;
  if (Number.isFinite(ageDays)) {
    if (ageDays <= 7) freshnessPoints = 10;
    else if (ageDays <= 30) freshnessPoints = 5;
  }
  points += freshnessPoints;
  factors.push({
    factor: 'freshness',
    detail: Number.isFinite(ageDays)
      ? ageDays <= 7
        ? 'Listing was checked within the last 7 days.'
        : ageDays <= 30
          ? `Listing was last checked ${Math.round(ageDays)} days ago.`
          : `Listing has not been checked for ${Math.round(ageDays)} days.`
      : 'Listing freshness is unknown.',
    points: freshnessPoints,
    maxPoints: 10,
  });

  // 9. Verification status bonus (never upgrades the label itself).
  const verified = ['verified', 'available'].includes(property.verification_status);
  if (verified) {
    points += 5;
    factors.push({ factor: 'verification', detail: 'Listing has passed Erikot verification.', points: 5, maxPoints: 5 });
  }

  const score = Math.max(0, Math.min(100, points));
  return { eligible: true, score, explanation: factors, reasons };
}

export const MATCH_NOTIFY_THRESHOLD = 60;
