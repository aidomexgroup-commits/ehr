// Routes for active discovery, unified marketplace search, tenant/buyer demand,
// intelligent matching, verification and transaction orchestration.

import type { Env } from '../../types/env';
import type { AuthContext } from '../auth';
import { auditLog, authenticate, isStaff, notify, requireAuth } from '../auth';
import {
  bool,
  intOrNull,
  isDate,
  isEmail,
  isPhone,
  jsonError,
  jsonOk,
  nowIso,
  parsePagination,
  readJson,
  str,
} from '../http';
import { runConnector, runMatchingForAllActive, runMatchingForRequirement } from '../discovery';
import { validateSourceUrl, type ConnectorType } from '../connectors';

const CONNECTOR_TYPES: ConnectorType[] = ['xml_feed', 'rss', 'json_api', 'csv', 'excel', 'web_page', 'manual'];
const ITEM_STATUSES = ['imported', 'verification_pending', 'verified', 'available', 'reserved', 'rented', 'sold', 'stale', 'removed', 'rejected'];
const ENQUIRY_STAGES = ['new', 'contacted', 'viewing_scheduled', 'offer_submitted', 'offer_accepted', 'reserved', 'closed_won', 'closed_lost'];
const VIEWING_STATUSES = ['requested', 'confirmed', 'completed', 'cancelled', 'no_show'];
const OFFER_STATUSES = ['submitted', 'countered', 'accepted', 'rejected', 'withdrawn'];

function parseJsonArray(value: string | null | undefined): unknown[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'connector';
}

function publicProperty(row: Record<string, any>, includeSource = true) {
  const verified = ['verified', 'available'].includes(String(row.verification_status));
  return {
    inventoryType: 'discovered',
    id: row.id,
    title: row.title,
    description: row.description,
    transactionType: row.transaction_type,
    propertyType: row.property_type,
    listingCategory: row.listing_category,
    priceAmount: row.price_amount,
    pricePeriod: row.price_period,
    currency: row.currency,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    city: row.city,
    district: row.district,
    neighbourhood: row.neighbourhood,
    latitude: row.latitude,
    longitude: row.longitude,
    amenities: parseJsonArray(row.amenities_json),
    images: parseJsonArray(row.images_json),
    verified,
    verificationStatus: row.verification_status,
    source: includeSource
      ? {
          name: row.source_name ?? 'External source',
          url: row.attribution_url ?? null,
          listingUrl: row.source_url,
          licenseNote: row.license_note ?? null,
        }
      : undefined,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
  };
}

async function requireStaff(request: Request, env: Env): Promise<{ ctx: AuthContext } | { response: Response }> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth;
  if (!isStaff(auth.ctx)) {
    return { response: jsonError('FORBIDDEN', 'Administrator access is required.', 403, request, env) };
  }
  return auth;
}

// ---------------------------------------------------------------------------
// Public: unified marketplace search and discovered listing detail
// ---------------------------------------------------------------------------

export async function marketplaceSearchRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
  const transactionType = (url.searchParams.get('transactionType') ?? '').trim();
  const propertyType = (url.searchParams.get('propertyType') ?? '').trim().toLowerCase();
  const listingCategory = (url.searchParams.get('listingCategory') ?? '').trim().toLowerCase();
  const location = (url.searchParams.get('location') ?? '').trim().toLowerCase();
  const minPrice = intOrNull(url.searchParams.get('minPrice'));
  const maxPrice = intOrNull(url.searchParams.get('maxPrice'));
  const bedrooms = intOrNull(url.searchParams.get('bedrooms'));
  const verifiedOnly = bool(url.searchParams.get('verifiedOnly'));
  const source = (url.searchParams.get('source') ?? 'all').toLowerCase();
  const sort = (url.searchParams.get('sort') ?? 'newest').toLowerCase();
  const { page, pageSize } = parsePagination(url);
  const allowedTransactions = ['rent', 'sale', 'lease', 'short_stay'];
  if (transactionType && !allowedTransactions.includes(transactionType)) {
    return jsonError('INVALID_FILTER', 'Unknown transaction type.', 400, request, env);
  }

  const merged: Record<string, any>[] = [];

  if (source !== 'external') {
    const clauses: string[] = [`p.status = 'active'`];
    const params: unknown[] = [];
    if (transactionType === 'short_stay') clauses.push(`p.rental_model IN ('short_term','both')`);
    else if (transactionType === 'rent' || transactionType === 'lease') clauses.push(`p.rental_model IN ('long_term','both')`);
    else if (transactionType === 'sale') clauses.push('1 = 0');
    if (propertyType) {
      clauses.push('LOWER(p.property_type) LIKE ?');
      params.push(`%${propertyType}%`);
    }
    if (location) {
      clauses.push(`LOWER(COALESCE(p.name,'') || ' ' || COALESCE(p.district,'') || ' ' || COALESCE(p.town_name,'') || ' ' || COALESCE(p.address,'')) LIKE ?`);
      params.push(`%${location}%`);
    }
    if (q) {
      clauses.push(`LOWER(COALESCE(p.name,'') || ' ' || COALESCE(p.description,'')) LIKE ?`);
      params.push(`%${q}%`);
    }
    if (bedrooms !== null) {
      clauses.push('COALESCE(p.bedrooms, 0) >= ?');
      params.push(bedrooms);
    }
    if (minPrice !== null) {
      clauses.push(`COALESCE(CASE WHEN p.rental_model = 'short_term' THEN p.nightly_rate ELSE p.monthly_rate END, 0) >= ?`);
      params.push(minPrice);
    }
    if (maxPrice !== null) {
      clauses.push(`COALESCE(CASE WHEN p.rental_model = 'short_term' THEN p.nightly_rate ELSE p.monthly_rate END, 0) <= ?`);
      params.push(maxPrice);
    }
    const rows = await env.DB.prepare(
      `SELECT p.* FROM properties p WHERE ${clauses.join(' AND ')} ORDER BY p.created_at DESC LIMIT 300`,
    )
      .bind(...params)
      .all<Record<string, any>>();
    for (const row of rows.results ?? []) {
      const isShort = row.rental_model === 'short_term' || (row.rental_model === 'both' && transactionType === 'short_stay');
      const price = isShort ? row.nightly_rate : row.monthly_rate ?? row.nightly_rate ?? null;
      merged.push({
        inventoryType: 'erikot',
        id: row.id,
        title: row.name,
        description: row.description,
        transactionType: isShort ? 'short_stay' : 'rent',
        propertyType: row.property_type,
        listingCategory: 'residential',
        priceAmount: price,
        pricePeriod: isShort ? 'day' : 'month',
        currency: row.currency ?? 'UGX',
        bedrooms: row.bedrooms,
        bathrooms: row.bathrooms,
        city: row.town_name,
        district: row.district,
        neighbourhood: row.address,
        latitude: row.latitude,
        longitude: row.longitude,
        amenities: parseJsonArray(row.amenities_json),
        images: row.image_url ? [row.image_url] : [],
        verified: true,
        verificationStatus: 'verified',
        source: { name: 'ERIKOT PROPERTIES', url: null, listingUrl: null, licenseNote: null },
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    }
  }

  if (source !== 'erikot') {
    const clauses: string[] = [`duplicate_of IS NULL`, `verification_status IN ('imported','verification_pending','verified','available')`];
    const params: unknown[] = [];
    if (verifiedOnly) clauses.push(`verification_status IN ('verified','available')`);
    if (transactionType) {
      clauses.push('transaction_type = ?');
      params.push(transactionType);
    }
    if (propertyType) {
      clauses.push('LOWER(property_type) LIKE ?');
      params.push(`%${propertyType}%`);
    }
    if (listingCategory) {
      clauses.push('listing_category = ?');
      params.push(listingCategory);
    }
    if (location) {
      clauses.push(`LOWER(COALESCE(title,'') || ' ' || COALESCE(neighbourhood,'') || ' ' || COALESCE(city,'') || ' ' || COALESCE(district,'')) LIKE ?`);
      params.push(`%${location}%`);
    }
    if (q) {
      clauses.push(`LOWER(COALESCE(title,'') || ' ' || COALESCE(description,'')) LIKE ?`);
      params.push(`%${q}%`);
    }
    if (bedrooms !== null) {
      clauses.push('COALESCE(bedrooms, 0) >= ?');
      params.push(bedrooms);
    }
    if (minPrice !== null) {
      clauses.push('COALESCE(price_amount, 0) >= ?');
      params.push(minPrice);
    }
    if (maxPrice !== null) {
      clauses.push('COALESCE(price_amount, 0) <= ?');
      params.push(maxPrice);
    }
    const rows = await env.DB.prepare(
      `SELECT * FROM discovered_properties WHERE ${clauses.join(' AND ')} ORDER BY last_seen_at DESC LIMIT 300`,
    )
      .bind(...params)
      .all<Record<string, any>>();
    for (const row of rows.results ?? []) merged.push({ ...publicProperty(row), createdAt: row.first_seen_at, updatedAt: row.updated_at });
  }

  merged.sort((a, b) => {
    if (sort === 'price_asc') return Number(a.priceAmount ?? Infinity) - Number(b.priceAmount ?? Infinity);
    if (sort === 'price_desc') return Number(b.priceAmount ?? -Infinity) - Number(a.priceAmount ?? -Infinity);
    return String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''));
  });
  const total = merged.length;
  const offset = (page - 1) * pageSize;
  const items = merged.slice(offset, offset + pageSize);
  return jsonOk(
    {
      items,
      pagination: { page, pageSize, total, hasMore: offset + items.length < total },
      counts: {
        erikot: merged.filter((item) => item.inventoryType === 'erikot').length,
        external: merged.filter((item) => item.inventoryType === 'discovered').length,
      },
    },
    request,
    env,
  );
}

export async function discoveredPropertyDetailRoute(env: Env, id: string, request: Request): Promise<Response> {
  const row = await env.DB.prepare('SELECT * FROM discovered_properties WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!row || row.verification_status === 'rejected') {
    return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  }
  const verification = await env.DB.prepare(
    `SELECT id, method, result, notes, evidence_url, created_at, verified_by FROM property_verifications WHERE discovered_property_id = ? ORDER BY created_at DESC LIMIT 10`,
  )
    .bind(id)
    .all<Record<string, any>>();
  return jsonOk(
    {
      ...publicProperty(row),
      contact: {
        name: row.contact_name,
        phone: row.contact_phone,
        email: row.contact_email,
        agency: row.agency_name,
      },
      verificationHistory: verification.results ?? [],
    },
    request,
    env,
  );
}

// ---------------------------------------------------------------------------
// Demand (search requirements)
// ---------------------------------------------------------------------------

function demandInput(body: Record<string, unknown>, partial = false) {
  const result: Record<string, any> = {};
  const errors: string[] = [];
  const tx = str(body.transactionType, 20);
  if (tx !== null || !partial) {
    const value = tx ?? 'rent';
    if (!['rent', 'sale', 'lease', 'short_stay'].includes(value)) errors.push('transactionType must be rent, sale, lease or short_stay.');
    result.transaction_type = value;
  }
  if ('title' in body || !partial) result.title = str(body.title, 150);
  if ('propertyType' in body || !partial) result.property_type = str(body.propertyType, 40);
  if ('listingCategory' in body || !partial) {
    const value = str(body.listingCategory, 20);
    if (value && !['residential', 'commercial', 'land'].includes(value)) errors.push('listingCategory must be residential, commercial or land.');
    result.listing_category = value;
  }
  if ('location' in body || !partial) result.location = str(body.location, 150);
  if ('minBudget' in body || !partial) {
    result.min_budget = body.minBudget === null || body.minBudget === undefined || body.minBudget === '' ? null : intOrNull(body.minBudget);
    if (body.minBudget !== null && body.minBudget !== undefined && body.minBudget !== '' && (result.min_budget === null || result.min_budget < 0)) errors.push('minBudget must be a non-negative number.');
  }
  if ('maxBudget' in body || !partial) {
    result.max_budget = body.maxBudget === null || body.maxBudget === undefined || body.maxBudget === '' ? null : intOrNull(body.maxBudget);
    if (body.maxBudget !== null && body.maxBudget !== undefined && body.maxBudget !== '' && (result.max_budget === null || result.max_budget <= 0)) errors.push('maxBudget must be a positive number.');
  }
  if (('min_budget' in result || 'max_budget' in result) && result.min_budget !== null && result.max_budget !== null && result.min_budget > result.max_budget) {
    errors.push('minBudget must not be greater than maxBudget.');
  }
  if ('minBedrooms' in body || !partial) {
    result.min_bedrooms = body.minBedrooms === null || body.minBedrooms === undefined || body.minBedrooms === '' ? null : intOrNull(body.minBedrooms);
    if (result.min_bedrooms !== null && result.min_bedrooms < 0) errors.push('minBedrooms must be non-negative.');
  }
  if ('maxBedrooms' in body || !partial) result.max_bedrooms = body.maxBedrooms === null || body.maxBedrooms === undefined || body.maxBedrooms === '' ? null : intOrNull(body.maxBedrooms);
  if ('minBathrooms' in body || !partial) result.min_bathrooms = body.minBathrooms === null || body.minBathrooms === undefined || body.minBathrooms === '' ? null : intOrNull(body.minBathrooms);
  if ('amenities' in body || !partial) {
    const list = Array.isArray(body.amenities)
      ? body.amenities.map((entry) => String(entry).trim().toLowerCase()).filter(Boolean)
      : typeof body.amenities === 'string'
        ? body.amenities.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean)
        : [];
    result.amenities_json = JSON.stringify([...new Set(list)].slice(0, 20));
  }
  if ('moveInDate' in body || !partial) {
    const value = str(body.moveInDate, 10);
    if (value && !isDate(value)) errors.push('moveInDate must use YYYY-MM-DD.');
    result.move_in_date = value;
  }
  if ('leaseMonths' in body || !partial) result.lease_months = intOrNull(body.leaseMonths);
  if ('shortStayGuests' in body || !partial) result.short_stay_guests = intOrNull(body.shortStayGuests);
  if ('status' in body) {
    const value = str(body.status, 20);
    if (!value || !['active', 'paused', 'fulfilled', 'expired'].includes(value)) errors.push('status must be active, paused, fulfilled or expired.');
    result.status = value;
  }
  return { result, errors };
}

export async function createDemandRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const { result, errors } = demandInput(body, false);
  if (errors.length > 0) return jsonError('VALIDATION_ERROR', errors.join(' '), 400, request, env);
  const id = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO search_requirements
       (id, user_id, title, transaction_type, property_type, listing_category, location, min_budget, max_budget, currency,
        min_bedrooms, max_bedrooms, min_bathrooms, amenities_json, move_in_date, lease_months, short_stay_guests, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'UGX', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      auth.ctx.userId,
      result.title ?? null,
      result.transaction_type,
      result.property_type ?? null,
      result.listing_category ?? null,
      result.location ?? null,
      result.min_budget ?? null,
      result.max_budget ?? null,
      result.min_bedrooms ?? null,
      result.max_bedrooms ?? null,
      result.min_bathrooms ?? null,
      result.amenities_json ?? '[]',
      result.move_in_date ?? null,
      result.lease_months ?? null,
      result.short_stay_guests ?? null,
      result.status ?? 'active',
      now,
      now,
    )
    .run();
  const requirement = await env.DB.prepare('SELECT * FROM search_requirements WHERE id = ?').bind(id).first<Record<string, any>>();
  const matching = await runMatchingForRequirement(env, requirement!);
  await auditLog(env, {
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.roles.join(','),
    action: 'demand.created',
    entityType: 'search_requirement',
    entityId: id,
    after: { transactionType: result.transaction_type, location: result.location ?? null, maxBudget: result.max_budget ?? null },
  });
  return jsonOk({ requirement, matching }, request, env, 201);
}

export async function listDemandRoute(env: Env, request: Request, ctx: AuthContext): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT r.*, (SELECT COUNT(*) FROM demand_matches m WHERE m.requirement_id = r.id AND m.status <> 'dismissed') AS match_count
     FROM search_requirements r WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 200`,
  )
    .bind(ctx.userId)
    .all<Record<string, any>>();
  return jsonOk(
    { requirements: (rows.results ?? []).map((row) => ({ ...row, amenities: parseJsonArray(row.amenities_json), matchCount: Number(row.match_count ?? 0) })) },
    request,
    env,
  );
}

export async function updateDemandRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const existing = await env.DB.prepare('SELECT * FROM search_requirements WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!existing) return jsonError('NOT_FOUND', 'Requirement not found.', 404, request, env);
  if (existing.user_id !== auth.ctx.userId && !isStaff(auth.ctx)) {
    return jsonError('FORBIDDEN', 'You do not have access to this requirement.', 403, request, env);
  }
  const { result, errors } = demandInput(body, true);
  if (errors.length > 0) return jsonError('VALIDATION_ERROR', errors.join(' '), 400, request, env);
  const merged = { ...existing, ...result };
  if (merged.min_budget !== null && merged.max_budget !== null && Number(merged.min_budget) > Number(merged.max_budget)) {
    return jsonError('VALIDATION_ERROR', 'minBudget must not be greater than maxBudget.', 400, request, env);
  }
  const allowed = [
    'title', 'transaction_type', 'property_type', 'listing_category', 'location', 'min_budget', 'max_budget',
    'min_bedrooms', 'max_bedrooms', 'min_bathrooms', 'amenities_json', 'move_in_date', 'lease_months',
    'short_stay_guests', 'status',
  ];
  const sets = allowed.filter((key) => key in result).map((key) => `${key} = ?`);
  sets.push('updated_at = ?');
  const values = allowed.filter((key) => key in result).map((key) => merged[key] ?? null);
  await env.DB.prepare(`UPDATE search_requirements SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...values, nowIso(), id)
    .run();
  const updated = await env.DB.prepare('SELECT * FROM search_requirements WHERE id = ?').bind(id).first<Record<string, any>>();
  const matching = updated && updated.status === 'active' ? await runMatchingForRequirement(env, updated) : null;
  await auditLog(env, {
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.roles.join(','),
    action: 'demand.updated',
    entityType: 'search_requirement',
    entityId: id,
    before: { status: existing.status, maxBudget: existing.max_budget },
    after: { status: merged.status, maxBudget: merged.max_budget },
  });
  return jsonOk({ requirement: updated, matching }, request, env);
}

export async function rematchDemandRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const existing = await env.DB.prepare('SELECT * FROM search_requirements WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!existing) return jsonError('NOT_FOUND', 'Requirement not found.', 404, request, env);
  if (existing.user_id !== auth.ctx.userId && !isStaff(auth.ctx)) {
    return jsonError('FORBIDDEN', 'You do not have access to this requirement.', 403, request, env);
  }
  if (existing.status !== 'active') {
    return jsonError('INVALID_STATE', 'Activate the requirement before running matching.', 409, request, env);
  }
  const matching = await runMatchingForRequirement(env, existing);
  return jsonOk({ matching }, request, env);
}

// ---------------------------------------------------------------------------
// Matches and saved properties
// ---------------------------------------------------------------------------

export async function listMatchesRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const includeDismissed = bool(url.searchParams.get('includeDismissed'));
  const requirementId = url.searchParams.get('requirementId');
  const clauses = ['m.user_id = ?'];
  const params: unknown[] = [ctx.userId];
  if (!includeDismissed) clauses.push(`m.status <> 'dismissed'`);
  if (requirementId) {
    clauses.push('m.requirement_id = ?');
    params.push(requirementId);
  }
  const rows = await env.DB.prepare(
    `SELECT m.id AS match_id, m.requirement_id, m.score, m.explanation_json, m.status AS match_status,
            m.notified_at, m.created_at AS matched_at, r.title AS requirement_title, r.transaction_type AS requirement_transaction_type,
            p.*
     FROM demand_matches m
     JOIN search_requirements r ON r.id = m.requirement_id
     JOIN discovered_properties p ON p.id = m.discovered_property_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY m.score DESC, m.created_at DESC LIMIT 200`,
  )
    .bind(...params)
    .all<Record<string, any>>();
  return jsonOk(
    {
      matches: (rows.results ?? []).map((row) => ({
        matchId: row.match_id,
        requirementId: row.requirement_id,
        requirementTitle: row.requirement_title,
        requirementTransactionType: row.requirement_transaction_type,
        score: row.score,
        explanation: parseJsonArray(row.explanation_json),
        matchStatus: row.match_status,
        notifiedAt: row.notified_at,
        matchedAt: row.matched_at,
        property: publicProperty(row),
      })),
    },
    request,
    env,
  );
}

export async function updateMatchRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const status = str(body.status, 20);
  if (!status || !['new', 'notified', 'viewed', 'saved', 'dismissed'].includes(status)) {
    return jsonError('VALIDATION_ERROR', 'status must be new, notified, viewed, saved or dismissed.', 400, request, env);
  }
  const match = await env.DB.prepare('SELECT * FROM demand_matches WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!match) return jsonError('NOT_FOUND', 'Match not found.', 404, request, env);
  if (match.user_id !== auth.ctx.userId) return jsonError('FORBIDDEN', 'You do not have access to this match.', 403, request, env);
  const now = nowIso();
  await env.DB.prepare('UPDATE demand_matches SET status = ?, updated_at = ? WHERE id = ?').bind(status, now, id).run();
  if (status === 'saved') {
    await env.DB.prepare('INSERT OR IGNORE INTO saved_properties (user_id, discovered_property_id, created_at) VALUES (?, ?, ?)')
      .bind(auth.ctx.userId, match.discovered_property_id, now)
      .run();
  }
  return jsonOk({ matchId: id, status }, request, env);
}

export async function savedPropertiesRoute(env: Env, id: string | null, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  if (!id && request.method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT p.* FROM saved_properties s JOIN discovered_properties p ON p.id = s.discovered_property_id
       WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 200`,
    )
      .bind(auth.ctx.userId)
      .all<Record<string, any>>();
    return jsonOk({ properties: (rows.results ?? []).map((row) => publicProperty(row)) }, request, env);
  }
  if (!id) return jsonError('NOT_FOUND', 'Route not found', 404, request, env);
  const property = await env.DB.prepare('SELECT id FROM discovered_properties WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  if (request.method === 'POST') {
    await env.DB.prepare('INSERT OR IGNORE INTO saved_properties (user_id, discovered_property_id, created_at) VALUES (?, ?, ?)')
      .bind(auth.ctx.userId, id, nowIso())
      .run();
    return jsonOk({ saved: true, discoveredPropertyId: id }, request, env);
  }
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM saved_properties WHERE user_id = ? AND discovered_property_id = ?')
      .bind(auth.ctx.userId, id)
      .run();
    return jsonOk({ saved: false, discoveredPropertyId: id }, request, env);
  }
  return jsonError('METHOD_NOT_ALLOWED', 'Method not allowed.', 405, request, env);
}

// ---------------------------------------------------------------------------
// Enquiries, viewings and offers (transaction orchestration)
// ---------------------------------------------------------------------------

async function canManageEnquiry(env: Env, ctx: AuthContext, enquiry: Record<string, any>): Promise<boolean> {
  if (isStaff(ctx)) return true;
  if (enquiry.user_id && enquiry.user_id === ctx.userId) return true;
  if (enquiry.property_id) {
    const owned = await env.DB.prepare('SELECT owner_id FROM properties WHERE id = ? LIMIT 1').bind(enquiry.property_id).first<Record<string, any>>();
    if (owned && owned.owner_id === ctx.userId) return true;
  }
  return false;
}

export async function createEnquiryRoute(env: Env, request: Request): Promise<Response> {
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const ctx = await authenticate(request, env);
  const propertyId = str(body.propertyId, 60);
  const discoveredPropertyId = str(body.discoveredPropertyId, 60);
  const requirementId = str(body.requirementId, 60);
  if (!propertyId && !discoveredPropertyId) {
    return jsonError('VALIDATION_ERROR', 'Provide propertyId or discoveredPropertyId.', 400, request, env);
  }
  const message = str(body.message, 1500);
  if (!message) return jsonError('VALIDATION_ERROR', 'Enter a message for the property owner or agent.', 400, request, env);
  const contactName = str(body.contactName, 100);
  const contactPhoneRaw = str(body.contactPhone, 20);
  const contactEmailRaw = str(body.contactEmail, 150);
  if (contactEmailRaw && !isEmail(contactEmailRaw)) return jsonError('VALIDATION_ERROR', 'Enter a valid email address.', 400, request, env);
  if (contactPhoneRaw && !isPhone(contactPhoneRaw)) return jsonError('VALIDATION_ERROR', 'Enter a valid phone number.', 400, request, env);
  if (!ctx && (!contactName || (!contactPhoneRaw && !contactEmailRaw))) {
    return jsonError('VALIDATION_ERROR', 'Sign in or provide your name and phone or email.', 400, request, env);
  }

  let managedProperty: Record<string, any> | null = null;
  let discovered: Record<string, any> | null = null;
  if (propertyId) {
    managedProperty = await env.DB.prepare('SELECT id, owner_id, status, name FROM properties WHERE id = ? LIMIT 1').bind(propertyId).first<Record<string, any>>();
    if (!managedProperty || managedProperty.status !== 'active') return jsonError('NOT_FOUND', 'Property not found or not available.', 404, request, env);
  }
  if (discoveredPropertyId) {
    discovered = await env.DB.prepare('SELECT id, verification_status, duplicate_of, title FROM discovered_properties WHERE id = ? LIMIT 1').bind(discoveredPropertyId).first<Record<string, any>>();
    if (!discovered || ['rejected', 'removed', 'sold', 'rented'].includes(String(discovered.verification_status))) {
      return jsonError('NOT_FOUND', 'Listing not found or not available.', 404, request, env);
    }
  }
  if (requirementId) {
    const req = await env.DB.prepare('SELECT id, user_id FROM search_requirements WHERE id = ? LIMIT 1').bind(requirementId).first<Record<string, any>>();
    if (!req) return jsonError('NOT_FOUND', 'Requirement not found.', 404, request, env);
    const reqStaff = ctx ? isStaff(ctx) : false;
    if (!reqStaff && (!ctx || req.user_id !== ctx.userId)) {
      return jsonError('FORBIDDEN', 'You do not have access to this requirement.', 403, request, env);
    }
  }

  const id = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO property_enquiries
       (id, user_id, property_id, discovered_property_id, requirement_id, contact_name, contact_phone, contact_email, message, stage, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
  )
    .bind(
      id,
      ctx?.userId ?? null,
      propertyId,
      discoveredPropertyId,
      requirementId,
      contactName ?? ctx?.displayName ?? null,
      contactPhoneRaw ?? ctx?.phone ?? null,
      contactEmailRaw ?? ctx?.email ?? null,
      message,
      now,
      now,
    )
    .run();

  if (managedProperty?.owner_id) {
    await notify(env, {
      userId: String(managedProperty.owner_id),
      template: 'enquiry.new',
      title: `New enquiry for ${managedProperty.name}`,
      body: `${contactName ?? ctx?.displayName ?? 'A seeker'} sent an enquiry: ${message.slice(0, 200)}`,
      data: { enquiryId: id, propertyId },
    });
  }
  await auditLog(env, {
    actorUserId: ctx?.userId ?? null,
    actorRole: ctx?.roles.join(',') ?? 'guest',
    action: 'enquiry.created',
    entityType: 'property_enquiry',
    entityId: id,
    metadata: { propertyId, discoveredPropertyId, requirementId },
  });
  const enquiry = await env.DB.prepare('SELECT * FROM property_enquiries WHERE id = ?').bind(id).first<Record<string, any>>();
  return jsonOk({ enquiry }, request, env, 201);
}

export async function listEnquiriesRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const stage = url.searchParams.get('stage');
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (stage) {
    if (!ENQUIRY_STAGES.includes(stage)) return jsonError('INVALID_FILTER', 'Unknown stage.', 400, request, env);
    clauses.push('e.stage = ?');
    params.push(stage);
  }
  if (isStaff(ctx)) {
    // Staff see all enquiries.
  } else {
    clauses.push(`(e.user_id = ? OR e.property_id IN (SELECT id FROM properties WHERE owner_id = ?))`);
    params.push(ctx.userId, ctx.userId);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT e.*, p.name AS property_name, d.title AS discovered_title
     FROM property_enquiries e
     LEFT JOIN properties p ON p.id = e.property_id
     LEFT JOIN discovered_properties d ON d.id = e.discovered_property_id
     ${where} ORDER BY e.created_at DESC LIMIT 200`,
  )
    .bind(...params)
    .all<Record<string, any>>();
  return jsonOk({ enquiries: rows.results ?? [] }, request, env);
}

export async function updateEnquiryRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const enquiry = await env.DB.prepare('SELECT * FROM property_enquiries WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!enquiry) return jsonError('NOT_FOUND', 'Enquiry not found.', 404, request, env);
  const manage = await canManageEnquiry(env, auth.ctx, enquiry);
  if (!manage) return jsonError('FORBIDDEN', 'You do not have access to this enquiry.', 403, request, env);
  const isSeekerOnly = !isStaff(auth.ctx) && !(await env.DB.prepare(
    `SELECT 1 AS ok FROM properties WHERE id = ? AND owner_id = ? LIMIT 1`,
  ).bind(enquiry.property_id ?? '', auth.ctx.userId).first());
  const updates: Record<string, any> = {};
  if (body.stage !== undefined) {
    if (isSeekerOnly) return jsonError('FORBIDDEN', 'Only the property owner or staff can change the enquiry stage.', 403, request, env);
    const stage = str(body.stage, 30);
    if (!stage || !['new', 'contacted', 'viewing_scheduled', 'offer_submitted', 'offer_accepted', 'reserved', 'closed_won', 'closed_lost'].includes(stage)) {
      return jsonError('VALIDATION_ERROR', 'Unknown enquiry stage.', 400, request, env);
    }
    updates.stage = stage;
  }
  if (body.assignedTo !== undefined) {
    if (!isStaff(auth.ctx)) return jsonError('FORBIDDEN', 'Only staff can assign enquiries.', 403, request, env);
    const assigned = body.assignedTo === null ? null : str(body.assignedTo, 60);
    if (assigned) {
      const staff = await env.DB.prepare('SELECT id FROM users WHERE id = ? LIMIT 1').bind(assigned).first<Record<string, any>>();
      if (!staff) return jsonError('VALIDATION_ERROR', 'Assigned user does not exist.', 400, request, env);
    }
    updates.assigned_to = assigned;
  }
  if (Object.keys(updates).length === 0) return jsonError('VALIDATION_ERROR', 'Provide stage or assignedTo.', 400, request, env);
  const sets = Object.keys(updates).map((key) => `${key} = ?`);
  await env.DB.prepare(`UPDATE property_enquiries SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`)
    .bind(...Object.values(updates), nowIso(), id)
    .run();
  await auditLog(env, {
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.roles.join(','),
    action: 'enquiry.updated',
    entityType: 'property_enquiry',
    entityId: id,
    before: { stage: enquiry.stage, assignedTo: enquiry.assigned_to },
    after: updates,
  });
  if (updates.stage && enquiry.user_id) {
    await notify(env, {
      userId: String(enquiry.user_id),
      template: 'enquiry.stage',
      title: 'Your enquiry was updated',
      body: `Your property enquiry is now at stage: ${String(updates.stage).replace(/_/g, ' ')}.`,
      data: { enquiryId: id, stage: updates.stage },
    });
  }
  const updated = await env.DB.prepare('SELECT * FROM property_enquiries WHERE id = ?').bind(id).first<Record<string, any>>();
  return jsonOk({ enquiry: updated }, request, env);
}

export async function createViewingRoute(env: Env, enquiryId: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const enquiry = await env.DB.prepare('SELECT * FROM property_enquiries WHERE id = ? LIMIT 1').bind(enquiryId).first<Record<string, any>>();
  if (!enquiry) return jsonError('NOT_FOUND', 'Enquiry not found.', 404, request, env);
  if (!(await canManageEnquiry(env, auth.ctx, enquiry))) return jsonError('FORBIDDEN', 'You do not have access to this enquiry.', 403, request, env);
  const scheduledAt = str(body.scheduledAt, 40);
  if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) {
    return jsonError('VALIDATION_ERROR', 'scheduledAt must be an ISO date and time.', 400, request, env);
  }
  const staff = isStaff(auth.ctx);
  const id = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO property_viewings
       (id, enquiry_id, user_id, property_id, discovered_property_id, scheduled_at, status, notes, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      enquiryId,
      enquiry.user_id ?? auth.ctx.userId,
      enquiry.property_id ?? null,
      enquiry.discovered_property_id ?? null,
      new Date(scheduledAt).toISOString(),
      staff ? 'confirmed' : 'requested',
      str(body.notes, 500),
      auth.ctx.userId,
      now,
      now,
    )
    .run();
  await env.DB.prepare(`UPDATE property_enquiries SET stage = 'viewing_scheduled', updated_at = ? WHERE id = ?`).bind(now, enquiryId).run();
  await auditLog(env, {
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.roles.join(','),
    action: 'viewing.created',
    entityType: 'property_viewing',
    entityId: id,
    metadata: { enquiryId, scheduledAt },
  });
  const viewing = await env.DB.prepare('SELECT * FROM property_viewings WHERE id = ?').bind(id).first<Record<string, any>>();
  return jsonOk({ viewing }, request, env, 201);
}

export async function listViewingsRoute(env: Env, request: Request, ctx: AuthContext): Promise<Response> {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (!isStaff(ctx)) {
    clauses.push(`(v.user_id = ? OR v.property_id IN (SELECT id FROM properties WHERE owner_id = ?))`);
    params.push(ctx.userId, ctx.userId);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT v.*, p.name AS property_name, d.title AS discovered_title, e.stage AS enquiry_stage
     FROM property_viewings v
     LEFT JOIN properties p ON p.id = v.property_id
     LEFT JOIN discovered_properties d ON d.id = v.discovered_property_id
     LEFT JOIN property_enquiries e ON e.id = v.enquiry_id
     ${where} ORDER BY v.scheduled_at ASC LIMIT 200`,
  )
    .bind(...params)
    .all<Record<string, any>>();
  return jsonOk({ viewings: rows.results ?? [] }, request, env);
}

export async function updateViewingRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const viewing = await env.DB.prepare('SELECT * FROM property_viewings WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!viewing) return jsonError('NOT_FOUND', 'Viewing not found.', 404, request, env);
  let canManage = isStaff(auth.ctx);
  if (!canManage && viewing.property_id) {
    const owned = await env.DB.prepare('SELECT 1 AS ok FROM properties WHERE id = ? AND owner_id = ? LIMIT 1').bind(viewing.property_id, auth.ctx.userId).first();
    canManage = !!owned;
  }
  const isOwnerOfViewing = viewing.user_id === auth.ctx.userId || viewing.created_by === auth.ctx.userId;
  if (!canManage && !isOwnerOfViewing) return jsonError('FORBIDDEN', 'You do not have access to this viewing.', 403, request, env);
  const status = str(body.status, 20);
  if (!status || !['requested', 'confirmed', 'completed', 'cancelled', 'no_show'].includes(status)) {
    return jsonError('VALIDATION_ERROR', 'Unknown viewing status.', 400, request, env);
  }
  if (!canManage && status !== 'cancelled') {
    return jsonError('FORBIDDEN', 'Only the owner or staff can confirm or complete viewings.', 403, request, env);
  }
  const updates: string[] = ['status = ?', 'updated_at = ?'];
  const values: unknown[] = [status, nowIso()];
  if (body.scheduledAt !== undefined && canManage) {
    const scheduledAt = str(body.scheduledAt, 40);
    if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) {
      return jsonError('VALIDATION_ERROR', 'scheduledAt must be an ISO date and time.', 400, request, env);
    }
    updates.push('scheduled_at = ?');
    values.push(new Date(scheduledAt).toISOString());
  }
  if (body.notes !== undefined) {
    updates.push('notes = ?');
    values.push(str(body.notes, 500));
  }
  await env.DB.prepare(`UPDATE property_viewings SET ${updates.join(', ')} WHERE id = ?`)
    .bind(...values, id)
    .run();
  await auditLog(env, {
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.roles.join(','),
    action: 'viewing.updated',
    entityType: 'property_viewing',
    entityId: id,
    before: { status: viewing.status },
    after: { status },
  });
  if (viewing.user_id && viewing.user_id !== auth.ctx.userId) {
    await notify(env, {
      userId: String(viewing.user_id),
      template: 'viewing.status',
      title: 'Viewing status updated',
      body: `Your property viewing is now: ${status.replace(/_/g, ' ')}.`,
      data: { viewingId: id, status },
    });
  }
  return jsonOk({ viewing: await env.DB.prepare('SELECT * FROM property_viewings WHERE id = ?').bind(id).first<Record<string, any>>() }, request, env);
}

export async function createOfferRoute(env: Env, enquiryId: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const enquiry = await env.DB.prepare('SELECT * FROM property_enquiries WHERE id = ? LIMIT 1').bind(enquiryId).first<Record<string, any>>();
  if (!enquiry) return jsonError('NOT_FOUND', 'Enquiry not found.', 404, request, env);
  const staff = isStaff(auth.ctx);
  const isEnquiryUser = enquiry.user_id === auth.ctx.userId;
  if (!staff && !isEnquiryUser) return jsonError('FORBIDDEN', 'You do not have access to this enquiry.', 403, request, env);
  const amount = intOrNull(body.amount);
  if (amount === null || amount <= 0) return jsonError('VALIDATION_ERROR', 'Offer amount must be a positive number in UGX.', 400, request, env);
  const id = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO property_offers (id, enquiry_id, property_id, discovered_property_id, user_id, amount, currency, terms, status, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'UGX', ?, 'submitted', ?, ?, ?)`,
  )
    .bind(id, enquiryId, enquiry.property_id ?? null, enquiry.discovered_property_id ?? null, enquiry.user_id ?? auth.ctx.userId, amount, str(body.terms, 1000), auth.ctx.userId, now, now)
    .run();
  await env.DB.prepare(`UPDATE property_enquiries SET stage = 'offer_submitted', updated_at = ? WHERE id = ?`).bind(now, enquiryId).run();
  await auditLog(env, {
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.roles.join(','),
    action: 'offer.created',
    entityType: 'property_offer',
    entityId: id,
    metadata: { enquiryId, amount },
  });
  if (enquiry.property_id && !staff) {
    const prop = await env.DB.prepare('SELECT owner_id, name FROM properties WHERE id = ? LIMIT 1').bind(enquiry.property_id).first<Record<string, any>>();
    if (prop?.owner_id) {
      await notify(env, {
        userId: String(prop.owner_id),
        template: 'offer.new',
        title: `New offer for ${prop.name}`,
        body: `An offer of UGX ${amount.toLocaleString('en-US')} was submitted. Review it in your portal.`,
        data: { enquiryId, offerId: id, amount },
      });
    }
  }
  const offer = await env.DB.prepare('SELECT * FROM property_offers WHERE id = ?').bind(id).first<Record<string, any>>();
  return jsonOk({ offer }, request, env, 201);
}

export async function updateOfferRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const offer = await env.DB.prepare('SELECT * FROM property_offers WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!offer) return jsonError('NOT_FOUND', 'Offer not found.', 404, request, env);
  const status = str(body.status, 20);
  if (!status || !['submitted', 'countered', 'accepted', 'rejected', 'withdrawn'].includes(status)) {
    return jsonError('VALIDATION_ERROR', 'Unknown offer status.', 400, request, env);
  }
  const staff = isStaff(auth.ctx);
  let isPropertyOwner = false;
  if (offer.property_id) {
    const owned = await env.DB.prepare('SELECT 1 AS ok FROM properties WHERE id = ? AND owner_id = ? LIMIT 1').bind(offer.property_id, auth.ctx.userId).first();
    isPropertyOwner = !!owned;
  }
  const isOfferUser = offer.user_id === auth.ctx.userId || offer.created_by === auth.ctx.userId;
  if (status === 'withdrawn') {
    if (!staff && !isOfferUser) return jsonError('FORBIDDEN', 'Only the seeker or staff can withdraw an offer.', 403, request, env);
  } else if (!staff && !isPropertyOwner) {
    return jsonError('FORBIDDEN', 'Only the property owner or staff can respond to an offer.', 403, request, env);
  }
  const updates: string[] = ['status = ?', 'updated_at = ?'];
  const values: unknown[] = [status, nowIso()];
  if (body.amount !== undefined && status === 'countered') {
    const amount = intOrNull(body.amount);
    if (amount === null || amount <= 0) return jsonError('VALIDATION_ERROR', 'Counter amount must be positive.', 400, request, env);
    updates.push('amount = ?');
    values.push(amount);
  }
  if (body.terms !== undefined) {
    updates.push('terms = ?');
    values.push(str(body.terms, 1000));
  }
  await env.DB.prepare(`UPDATE property_offers SET ${updates.join(', ')} WHERE id = ?`)
    .bind(...values, id)
    .run();
  if (offer.enquiry_id) {
    if (status === 'accepted') {
      await env.DB.prepare(`UPDATE property_enquiries SET stage = 'offer_accepted', updated_at = ? WHERE id = ?`).bind(nowIso(), offer.enquiry_id).run();
    } else if (status === 'rejected') {
      await env.DB.prepare(`UPDATE property_enquiries SET stage = 'contacted', updated_at = ? WHERE id = ?`).bind(nowIso(), offer.enquiry_id).run();
    }
  }
  await auditLog(env, {
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.roles.join(','),
    action: 'offer.updated',
    entityType: 'property_offer',
    entityId: id,
    before: { status: offer.status, amount: offer.amount },
    after: { status, amount: values[2] ?? offer.amount },
  });
  const notifyUserId = isOfferUser ? undefined : offer.user_id;
  if (notifyUserId) {
    await notify(env, {
      userId: String(notifyUserId),
      template: 'offer.status',
      title: 'Offer status updated',
      body: `Your offer is now: ${status}.`,
      data: { offerId: id, status },
    });
  }
  return jsonOk({ offer: await env.DB.prepare('SELECT * FROM property_offers WHERE id = ?').bind(id).first<Record<string, any>>() }, request, env);
}

// ---------------------------------------------------------------------------
// Admin: source registry, runs, verification and discovery dashboard
// ---------------------------------------------------------------------------

function connectorPublic(row: Record<string, any>) {
  let config: Record<string, unknown> = {};
  try {
    config = row.config_json ? JSON.parse(String(row.config_json)) : {};
  } catch {
    config = {};
  }
  // Never expose secrets accidentally stored in a free-form config; only safe fields.
  const safeConfig: Record<string, unknown> = {};
  for (const key of ['url', 'fieldMap', 'headers']) if (key in config) safeConfig[key] = config[key];
  if ('items' in config) safeConfig.itemCount = Array.isArray(config.items) ? config.items.length : 0;
  if ('text' in config) safeConfig.hasInlineText = typeof config.text === 'string' && config.text.length > 0;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    connectorType: row.connector_type,
    config: safeConfig,
    attributionName: row.attribution_name,
    attributionUrl: row.attribution_url,
    termsUrl: row.terms_url,
    licenseNote: row.license_note,
    permissionStatus: row.permission_status,
    permissionConfirmed: !!row.permission_confirmed,
    robotsChecked: !!row.robots_checked,
    enabled: !!row.enabled,
    syncIntervalMinutes: row.sync_interval_minutes,
    lastRunAt: row.last_run_at,
    lastStatus: row.last_status,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function connectorConfigInput(body: Record<string, unknown>): { result: Record<string, any>; errors: string[] } {
  const result: Record<string, any> = {};
  const errors: string[] = [];
  const name = str(body.name, 120);
  if (body.name !== undefined || body.connectorType !== undefined) {
    if (!name) errors.push('name is required.');
    result.name = name;
  }
  const type = str(body.connectorType, 30) as ConnectorType | null;
  if (type !== null || body.connectorType !== undefined) {
    if (!type || !CONNECTOR_TYPES.includes(type)) errors.push(`connectorType must be one of: ${CONNECTOR_TYPES.join(', ')}.`);
    result.connector_type = type;
  }
  if (body.config !== undefined) {
    if (!body.config || typeof body.config !== 'object' || Array.isArray(body.config)) {
      errors.push('config must be an object.');
    } else {
      result.config = body.config;
    }
  } else if (body.connectorType !== undefined && body.connectorType !== 'manual') {
    result.config = {};
  }
  for (const [bodyKey, column] of [
    ['attributionName', 'attribution_name'],
    ['attributionUrl', 'attribution_url'],
    ['termsUrl', 'terms_url'],
    ['licenseNote', 'license_note'],
  ] as const) {
    if (bodyKey in body) result[column] = str(body[bodyKey], 500);
  }
  if ('permissionStatus' in body) {
    const value = str(body.permissionStatus, 20);
    if (!value || !['pending', 'authorized', 'rejected', 'expired'].includes(value)) errors.push('permissionStatus is invalid.');
    result.permission_status = value;
  }
  if ('permissionConfirmed' in body) result.permission_confirmed = bool(body.permissionConfirmed) ? 1 : 0;
  if ('robotsChecked' in body) result.robots_checked = bool(body.robotsChecked) ? 1 : 0;
  if ('enabled' in body) result.enabled = bool(body.enabled) ? 1 : 0;
  if ('syncIntervalMinutes' in body) {
    const minutes = intOrNull(body.syncIntervalMinutes);
    if (minutes === null || minutes < 15 || minutes > 43_200) errors.push('syncIntervalMinutes must be between 15 and 43200.');
    else result.sync_interval_minutes = minutes;
  }
  return { result, errors };
}

function connectorFingerprint(row: Record<string, any>): string {
  let config: Record<string, unknown> = {};
  try {
    config = row.config_json ? JSON.parse(String(row.config_json)) : {};
  } catch {
    config = {};
  }
  return JSON.stringify([row.connector_type, config.url ?? null, row.attribution_url ?? null]);
}

function validateConnectorPolicy(row: Record<string, any>): string | null {
  if (!row.enabled) return null;
  const type = String(row.connector_type);
  if (!row.permission_confirmed) return 'Confirm that written permission or a licensed feed authorizes this source before enabling it.';
  if (!row.attribution_name || !row.attribution_url) return 'Add source attribution name and URL before enabling a connector.';
  if (row.permission_status !== 'authorized') return 'Set permissionStatus to authorized before enabling a connector.';
  if (type === 'web_page' && !row.robots_checked) return 'Confirm robots.txt and terms were checked before enabling a web page connector.';
  let config: Record<string, unknown> = {};
  try {
    config = row.config_json ? JSON.parse(String(row.config_json)) : {};
  } catch {
    return 'Connector config is not valid JSON.';
  }
  if (type !== 'manual' && !config.text && !(Array.isArray(config.items) && config.items.length > 0) && !config.url) {
    return 'Provide config.url, config.text or config.items.';
  }
  if (type !== 'manual' && config.url) {
    const urlError = validateSourceUrl(String(config.url));
    if (urlError) return urlError;
  }
  if (type === 'manual' && !Array.isArray(config.items)) return 'Manual connectors need config.items as an array.';
  return null;
}

export async function adminConnectorsRoute(env: Env, id: string | null, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  if (!id) {
    if (request.method === 'GET') {
      const rows = await env.DB.prepare('SELECT * FROM discovery_connectors ORDER BY created_at ASC').all<Record<string, any>>();
      return jsonOk({ connectors: (rows.results ?? []).map(connectorPublic) }, request, env);
    }
    if (request.method === 'POST') {
      const body = await readJson(request);
      if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
      const { result, errors } = connectorConfigInput(body);
      if (!result.name) errors.push('name is required.');
      if (!result.connector_type) errors.push('connectorType is required.');
      if (errors.length > 0) return jsonError('VALIDATION_ERROR', [...new Set(errors)].join(' '), 400, request, env);
      const now = nowIso();
      const insert = {
        id: crypto.randomUUID(),
        name: result.name,
        slug: `${slugify(String(body.slug ?? result.name))}-${Math.random().toString(36).slice(2, 6)}`,
        connector_type: result.connector_type,
        config_json: JSON.stringify(result.config ?? {}),
        attribution_name: result.attribution_name ?? null,
        attribution_url: result.attribution_url ?? null,
        terms_url: result.terms_url ?? null,
        license_note: result.license_note ?? null,
        permission_status: result.permission_status ?? 'pending',
        permission_confirmed: result.permission_confirmed ?? 0,
        robots_checked: result.robots_checked ?? 0,
        enabled: result.enabled ?? 0,
        sync_interval_minutes: result.sync_interval_minutes ?? 360,
        created_by: staff.ctx.userId,
        created_at: now,
        updated_at: now,
      };
      const policyError = validateConnectorPolicy(insert);
      if (policyError) return jsonError('SOURCE_PERMISSION_REQUIRED', policyError, 400, request, env);
      await env.DB.prepare(
        `INSERT INTO discovery_connectors
           (id, name, slug, connector_type, config_json, attribution_name, attribution_url, terms_url, license_note,
            permission_status, permission_confirmed, robots_checked, enabled, sync_interval_minutes, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          insert.id, insert.name, insert.slug, insert.connector_type, insert.config_json, insert.attribution_name,
          insert.attribution_url, insert.terms_url, insert.license_note, insert.permission_status,
          insert.permission_confirmed, insert.robots_checked, insert.enabled, insert.sync_interval_minutes,
          insert.created_by, insert.created_at, insert.updated_at,
        )
        .run();
      await auditLog(env, {
        actorUserId: staff.ctx.userId,
        actorRole: staff.ctx.roles.join(','),
        action: 'discovery.connector_created',
        entityType: 'discovery_connector',
        entityId: insert.id,
        after: { name: insert.name, connectorType: insert.connector_type, enabled: !!insert.enabled },
      });
      const created = await env.DB.prepare('SELECT * FROM discovery_connectors WHERE id = ?').bind(insert.id).first<Record<string, any>>();
      return jsonOk({ connector: connectorPublic(created!) }, request, env, 201);
    }
    return jsonError('METHOD_NOT_ALLOWED', 'Method not allowed.', 405, request, env);
  }

  const existing = await env.DB.prepare('SELECT * FROM discovery_connectors WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!existing) return jsonError('NOT_FOUND', 'Connector not found.', 404, request, env);
  if (request.method === 'GET') return jsonOk({ connector: connectorPublic(existing) }, request, env);
  if (request.method === 'PATCH') {
    const body = await readJson(request);
    if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
    const { result, errors } = connectorConfigInput(body);
    if (errors.length > 0) return jsonError('VALIDATION_ERROR', errors.join(' '), 400, request, env);
    let config = {};
    try {
      config = existing.config_json ? JSON.parse(String(existing.config_json)) : {};
    } catch {
      config = {};
    }
    if (result.config !== undefined) {
      const incoming = result.config as Record<string, unknown>;
      config = { ...(config as Record<string, unknown>) };
      for (const key of Object.keys(incoming)) (config as Record<string, unknown>)[key] = incoming[key];
      // Remove keys explicitly set to null.
      for (const key of Object.keys(config as Record<string, unknown>)) {
        if ((config as Record<string, unknown>)[key] === null) delete (config as Record<string, unknown>)[key];
      }
    }
    const next: Record<string, any> = {
      ...existing,
      ...result,
      config_json: JSON.stringify(config),
    };
    const policyError = validateConnectorPolicy(next);
    if (policyError) return jsonError('SOURCE_PERMISSION_REQUIRED', policyError, 400, request, env);
    const allowedColumns = [
      'name', 'connector_type', 'config_json', 'attribution_name', 'attribution_url', 'terms_url', 'license_note',
      'permission_status', 'permission_confirmed', 'robots_checked', 'enabled', 'sync_interval_minutes',
    ];
    await env.DB.prepare(`UPDATE discovery_connectors SET ${allowedColumns.map((col) => `${col} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
      .bind(...allowedColumns.map((col) => next[col] ?? null), nowIso(), id)
      .run();
    await auditLog(env, {
      actorUserId: staff.ctx.userId,
      actorRole: staff.ctx.roles.join(','),
      action: 'discovery.connector_updated',
      entityType: 'discovery_connector',
      entityId: id,
      before: { enabled: !!existing.enabled, permissionConfirmed: !!existing.permission_confirmed, configFingerprint: connectorFingerprint(existing) },
      after: { enabled: !!next.enabled, permissionConfirmed: !!next.permission_confirmed, configFingerprint: connectorFingerprint(next) },
    });
    const updated = await env.DB.prepare('SELECT * FROM discovery_connectors WHERE id = ?').bind(id).first<Record<string, any>>();
    return jsonOk({ connector: connectorPublic(updated!) }, request, env);
  }
  return jsonError('METHOD_NOT_ALLOWED', 'Method not allowed.', 405, request, env);
}

export async function adminConnectorRunRoute(env: Env, id: string, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const connector = await env.DB.prepare('SELECT * FROM discovery_connectors WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!connector) return jsonError('NOT_FOUND', 'Connector not found.', 404, request, env);
  if (!connector.permission_confirmed || connector.permission_status !== 'authorized') {
    return jsonError('SOURCE_PERMISSION_REQUIRED', 'Confirm permission for this source before running it.', 409, request, env);
  }
  if (connector.connector_type !== 'manual' && !connector.enabled) {
    return jsonError('SOURCE_DISABLED', 'Enable the connector before running it.', 409, request, env);
  }
  const summary = await runConnector(env, connector, `user:${staff.ctx.userId}`);
  await auditLog(env, {
    actorUserId: staff.ctx.userId,
    actorRole: staff.ctx.roles.join(','),
    action: 'discovery.connector_run',
    entityType: 'discovery_connector',
    entityId: id,
    metadata: summary,
  });
  return jsonOk({ summary, connector: await env.DB.prepare('SELECT * FROM discovery_connectors WHERE id = ?').bind(id).first<Record<string, any>>() }, request, env);
}

export async function adminConnectorRunsRoute(env: Env, id: string, url: URL, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const connector = await env.DB.prepare('SELECT id FROM discovery_connectors WHERE id = ? LIMIT 1').bind(id).first();
  if (!connector) return jsonError('NOT_FOUND', 'Connector not found.', 404, request, env);
  const { pageSize } = parsePagination(url);
  const rows = await env.DB.prepare('SELECT * FROM discovery_runs WHERE connector_id = ? ORDER BY started_at DESC LIMIT ?')
    .bind(id, pageSize)
    .all<Record<string, any>>();
  return jsonOk({ runs: rows.results ?? [] }, request, env);
}

export async function adminRunDueRoute(env: Env, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const connectors = await env.DB.prepare('SELECT * FROM discovery_connectors WHERE enabled = 1 AND permission_confirmed = 1 ORDER BY last_run_at ASC LIMIT 20').all<Record<string, any>>();
  const now = Date.now();
  const summaries: unknown[] = [];
  for (const connector of connectors.results ?? []) {
    const last = connector.last_run_at ? Date.parse(String(connector.last_run_at)) : 0;
    const interval = Number(connector.sync_interval_minutes ?? 360) * 60_000;
    if (!last || now - last >= interval) {
      summaries.push(await runConnector(env, connector, `user:${staff.ctx.userId}`));
    }
  }
  return jsonOk({ ran: summaries.length, summaries }, request, env);
}

export async function adminDiscoveryItemsRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const status = url.searchParams.get('status');
  const connectorId = url.searchParams.get('connectorId');
  const q = (url.searchParams.get('q') ?? '').trim();
  const includeDuplicates = bool(url.searchParams.get('includeDuplicates'));
  const { page, pageSize, offset } = parsePagination(url);
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (status) {
    if (!ITEM_STATUSES.includes(status)) return jsonError('INVALID_FILTER', 'Unknown verification status.', 400, request, env);
    clauses.push('verification_status = ?');
    params.push(status);
  }
  if (connectorId) {
    clauses.push('connector_id = ?');
    params.push(connectorId);
  }
  if (q) {
    clauses.push(`LOWER(COALESCE(title,'') || ' ' || COALESCE(city,'') || ' ' || COALESCE(district,'') || ' ' || COALESCE(source_name,'')) LIKE ?`);
    params.push(`%${q.toLowerCase()}%`);
  }
  if (!includeDuplicates) clauses.push('duplicate_of IS NULL');
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const items = await env.DB.prepare(`SELECT * FROM discovered_properties ${where} ORDER BY last_seen_at DESC LIMIT ? OFFSET ?`)
    .bind(...params, pageSize, offset)
    .all<Record<string, any>>();
  const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM discovered_properties ${where}`).bind(...params).first<Record<string, any>>();
  return jsonOk(
    {
      items: (items.results ?? []).map((row) => ({
        ...publicProperty(row),
        duplicateOf: row.duplicate_of,
        dedupeClusterId: row.dedupe_cluster_id,
        connectorId: row.connector_id,
        contactName: row.contact_name,
        contactPhone: row.contact_phone,
        contactEmail: row.contact_email,
        agencyName: row.agency_name,
        raw: row.raw_json ? true : false,
      })),
      pagination: { page, pageSize, total: Number(totalRow?.total ?? 0) },
    },
    request,
    env,
  );
}

export async function adminVerifyItemRoute(env: Env, id: string, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const item = await env.DB.prepare('SELECT * FROM discovered_properties WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!item) return jsonError('NOT_FOUND', 'Discovered listing not found.', 404, request, env);
  const method = str(body.method, 30) ?? 'source_check';
  if (!['source_check', 'agent_confirmation', 'document', 'site_visit'].includes(method)) {
    return jsonError('VALIDATION_ERROR', 'method must be source_check, agent_confirmation, document or site_visit.', 400, request, env);
  }
  const result = str(body.result, 20);
  if (!result || !['verified', 'failed', 'stale', 'rejected'].includes(result)) {
    return jsonError('VALIDATION_ERROR', 'result must be verified, failed, stale or rejected.', 400, request, env);
  }
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO property_verifications (id, discovered_property_id, method, result, verified_by, notes, evidence_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(crypto.randomUUID(), id, method, result, staff.ctx.userId, str(body.notes, 1000), str(body.evidenceUrl, 1000), now)
    .run();
  const nextStatus = result === 'verified' ? 'verified' : result === 'stale' ? 'stale' : 'rejected';
  await env.DB.prepare('UPDATE discovered_properties SET verification_status = ?, updated_at = ? WHERE id = ?').bind(nextStatus, now, id).run();
  await auditLog(env, {
    actorUserId: staff.ctx.userId,
    actorRole: staff.ctx.roles.join(','),
    action: 'discovery.item_verified',
    entityType: 'discovered_property',
    entityId: id,
    before: { verificationStatus: item.verification_status },
    after: { verificationStatus: nextStatus, result, method },
  });
  return jsonOk(
    { item: publicProperty({ ...item, verification_status: nextStatus }), verificationResult: result, nextStatus },
    request,
    env,
  );
}

export async function adminUpdateItemStatusRoute(env: Env, id: string, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const item = await env.DB.prepare('SELECT * FROM discovered_properties WHERE id = ? LIMIT 1').bind(id).first<Record<string, any>>();
  if (!item) return jsonError('NOT_FOUND', 'Discovered listing not found.', 404, request, env);
  const nextStatus = str(body.verificationStatus, 30);
  if (!nextStatus || !ITEM_STATUSES.includes(nextStatus)) {
    return jsonError('VALIDATION_ERROR', `verificationStatus must be one of: ${ITEM_STATUSES.join(', ')}.`, 400, request, env);
  }
  const current = String(item.verification_status);
  if (['available', 'reserved', 'rented', 'sold'].includes(nextStatus) && !['verified', 'available', 'reserved'].includes(current)) {
    return jsonError('VERIFICATION_REQUIRED', 'Verify the listing before marking it available, reserved, rented or sold.', 409, request, env);
  }
  if (nextStatus === 'verified' && !['verification_pending', 'imported', 'stale', 'verified'].includes(current)) {
    return jsonError('INVALID_TRANSITION', 'This listing cannot move to verified from its current status.', 409, request, env);
  }
  await env.DB.prepare('UPDATE discovered_properties SET verification_status = ?, updated_at = ? WHERE id = ?').bind(nextStatus, nowIso(), id).run();
  await auditLog(env, {
    actorUserId: staff.ctx.userId,
    actorRole: staff.ctx.roles.join(','),
    action: 'discovery.item_status_changed',
    entityType: 'discovered_property',
    entityId: id,
    before: { verificationStatus: current },
    after: { verificationStatus: nextStatus },
  });
  return jsonOk({ item: publicProperty({ ...item, verification_status: nextStatus }) }, request, env);
}

export async function adminDiscoveryDashboardRoute(env: Env, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const [connectorCounts, itemCounts, demandCounts, matchCounts, enquiryCounts, recentRuns, revenueCounts] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabled,
              SUM(CASE WHEN permission_confirmed = 1 THEN 1 ELSE 0 END) AS confirmed
       FROM discovery_connectors`,
    ).first<Record<string, any>>(),
    env.DB.prepare(
      `SELECT verification_status, COUNT(*) AS count, SUM(CASE WHEN duplicate_of IS NOT NULL THEN 1 ELSE 0 END) AS duplicates
       FROM discovered_properties GROUP BY verification_status`,
    ).all<Record<string, any>>(),
    env.DB.prepare(
      `SELECT status, COUNT(*) AS count FROM search_requirements GROUP BY status`,
    ).all<Record<string, any>>(),
    env.DB.prepare(
      `SELECT status, COUNT(*) AS count FROM demand_matches GROUP BY status`,
    ).all<Record<string, any>>(),
    env.DB.prepare(`SELECT stage, COUNT(*) AS count FROM property_enquiries GROUP BY stage`).all<Record<string, any>>(),
    env.DB.prepare(`SELECT r.*, c.name AS connector_name FROM discovery_runs r LEFT JOIN discovery_connectors c ON c.id = r.connector_id ORDER BY r.started_at DESC LIMIT 15`).all<Record<string, any>>(),
    env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) AS completed_volume,
              COUNT(CASE WHEN status = 'completed' THEN 1 END) AS completed_payments
       FROM payments`,
    ).first<Record<string, any>>(),
  ]);
  return jsonOk(
    {
      connectors: connectorCounts ?? {},
      itemsByStatus: itemCounts.results ?? [],
      demandByStatus: demandCounts.results ?? [],
      matchesByStatus: matchCounts.results ?? [],
      enquiriesByStage: enquiryCounts.results ?? [],
      recentRuns: recentRuns.results ?? [],
      payments: revenueCounts ?? {},
    },
    request,
    env,
  );
}

export async function adminDemandListRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const status = url.searchParams.get('status');
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (status) {
    if (!['active', 'paused', 'fulfilled', 'expired'].includes(status)) return jsonError('INVALID_FILTER', 'Unknown requirement status.', 400, request, env);
    clauses.push('r.status = ?');
    params.push(status);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT r.*, u.email AS user_email, u.phone AS user_phone,
            (SELECT COUNT(*) FROM demand_matches m WHERE m.requirement_id = r.id) AS match_count
     FROM search_requirements r JOIN users u ON u.id = r.user_id
     ${where} ORDER BY r.created_at DESC LIMIT 200`,
  )
    .bind(...params)
    .all<Record<string, any>>();
  return jsonOk(
    { requirements: (rows.results ?? []).map((row) => ({ ...row, amenities: parseJsonArray(row.amenities_json), matchCount: Number(row.match_count ?? 0) })) },
    request,
    env,
  );
}

export async function adminRunMatchingRoute(env: Env, request: Request): Promise<Response> {
  const staff = await requireStaff(request, env);
  if ('response' in staff) return staff.response;
  const summary = await runMatchingForAllActive(env);
  await auditLog(env, {
    actorUserId: staff.ctx.userId,
    actorRole: staff.ctx.roles.join(','),
    action: 'discovery.matching_run',
    entityType: 'matching',
    metadata: summary,
  });
  return jsonOk({ summary }, request, env);
}

