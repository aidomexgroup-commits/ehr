// ERIKOT PROPERTIES API (Cloudflare Worker + D1).
//
// Public listing endpoints plus the unified property management, tenant,
// short-stay, billing and MarzPay payment routes in ./platform/router.
// All SQL uses bound parameters. Coordinates returned by public endpoints are
// filtered according to each listing's public-location privacy setting; hidden
// locations never expose coordinates.

import type { Env } from './types/env';
import { handlePlatformRoute } from './platform/router';

export type { Env };

const UGANDA_BOUNDS = { south: -1.6, west: 29.4, north: 4.35, east: 35.2 };
const MAX_PAGE_SIZE = 50;
const MAX_MAP_RESULTS = 100;

type Row = Record<string, unknown>;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === 'OPTIONS') return corsPreflight(request, env);

    try {
      if (path === '/api/v1/health' && method === 'GET') {
        return jsonOk({ status: 'ok', service: 'erikot-api' }, request, env);
      }

      if (path === '/api/v1/featured' && method === 'GET') {
        return await featured(env, request);
      }

      if (path === '/api/v1/published' && method === 'GET') {
        return await published(env, url, request);
      }

      if (path === '/api/v1/map/listings' && method === 'GET') {
        return await mapListings(env, url, request);
      }

      if (path === '/api/v1/categories' && method === 'GET') {
        return await categories(env, request);
      }

      if (path === '/api/v1/locations' && method === 'GET') {
        return await locations(env, request);
      }

      if (path === '/api/v1/auth/register' && method === 'POST') {
        return await registerUser(env, request);
      }

      if (path === '/api/v1/auth/verify-email' && method === 'GET') {
        return await verifyEmail(env, url);
      }

      if (path === '/api/v1/legal/acceptances' && method === 'POST') {
        return await recordAcceptance(env, request);
      }

      if (path === '/api/v1/legal/acceptances/withdraw' && method === 'POST') {
        return await withdrawAcceptance(env, request);
      }

      // Unified ERIKOT PROPERTIES platform routes (auth, properties, tenants,
      // leases, short-stay, billing, MarzPay, maintenance, admin).
      const platformResponse = await handlePlatformRoute(request, env, url);
      if (platformResponse) return platformResponse;

      const reportMatch = path.match(/^\/api\/v1\/published\/([^/]+)\/reports$/);
      if (reportMatch && method === 'POST') {
        return await reportListing(env, decodeURIComponent(reportMatch[1]), request);
      }

      const detailMatch = path.match(/^\/api\/v1\/published\/([^/]+)$/);
      if (detailMatch && method === 'GET') {
        return await listingBySlug(env, decodeURIComponent(detailMatch[1]), request);
      }

      return jsonError('NOT_FOUND', 'Route not found', 404, request, env);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected error';
      return jsonError('INTERNAL', message, 500, request, env);
    }
  },
} as ExportedHandler<Env>;

// ---------------------------------------------------------------------------
// Listings
// ---------------------------------------------------------------------------

const LISTING_COLUMNS = `
  l.id, l.title, l.description, l.rent_amount, l.currency, l.rent_period,
  l.deposit_amount, l.bedrooms, l.bathrooms, l.furnished, l.self_contained,
  l.stay_type, l.availability, l.moderation_status, l.public_reference,
  l.public_reference_text, l.created_at, l.updated_at,
  l.country, l.district, l.town_name, l.neighbourhood,
  l.latitude, l.longitude, l.location_precision, l.location_visibility,
  c.id AS category_id, c.name AS category_name, c.slug AS category_slug,
  loc.name AS location_name, loc.slug AS location_slug,
  ap.display_name AS advertiser_name, ap.public_phone AS advertiser_phone,
  ap.whatsapp_phone AS advertiser_whatsapp
`;

const LISTING_JOINS = `
  FROM listings l
  JOIN property_categories c ON c.id = l.category_id
  LEFT JOIN locations loc ON loc.id = l.location_id
  LEFT JOIN advertiser_profiles ap ON ap.user_id = l.advertiser_id
`;

function publicCoordinates(row: Row): { latitude: number | null; longitude: number | null } {
  const lat = typeof row.latitude === 'number' ? row.latitude : null;
  const lng = typeof row.longitude === 'number' ? row.longitude : null;
  if (lat == null || lng == null) return { latitude: null, longitude: null };

  const visibility = String(row.location_visibility ?? 'hidden');
  if (visibility === 'hidden') return { latitude: null, longitude: null };
  if (visibility === 'exact') return { latitude: lat, longitude: lng };

  // Approximate: deterministic neighbourhood-level offset so the exact address
  // cannot be recovered but the pin stays stable between requests.
  const seed = String(row.id ?? `${lat},${lng}`);
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const a = ((hash >>> 0) % 1000) / 1000;
  const b = (((hash >>> 10) >>> 0) % 1000) / 1000;
  return {
    latitude: Math.round((lat + (a - 0.5) * 0.008) * 10000) / 10000,
    longitude: Math.round((lng + (b - 0.5) * 0.008) * 10000) / 10000,
  };
}

function mapListingRow(row: Row, gallery: Row[] = [], facilities: string[] = []): Record<string, unknown> {
  const coords = publicCoordinates(row);
  return {
    id: row.id,
    slug: row.public_reference_text ?? row.public_reference ?? row.id,
    reference: row.public_reference ?? row.public_reference_text ?? row.id,
    title: row.title,
    description: row.description,
    image: gallery.length > 0 ? String(gallery[0].url ?? '') : '',
    rentAmount: row.rent_amount,
    rentPeriod: row.rent_period,
    depositAmount: row.deposit_amount,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    furnished: row.furnished === 1,
    selfContained: row.self_contained === 1,
    shortStay: row.stay_type === 'short_term' || row.stay_type === 'both',
    availability: row.availability,
    categoryId: row.category_slug ?? row.category_id,
    town: row.town_name ?? row.location_name ?? '',
    district: row.district,
    neighbourhood: row.neighbourhood,
    latitude: coords.latitude,
    longitude: coords.longitude,
    locationPrecision: row.location_precision,
    locationVisibility: row.location_visibility,
    facilities,
    gallery: gallery.map((item) => ({
      type: 'image',
      url: item.url,
      alt: item.alt_text ?? row.title,
    })),
    contact: row.advertiser_phone
      ? {
          phone: row.advertiser_phone,
          whatsapp: Boolean(row.advertiser_whatsapp),
          showPhone: true,
          showWhatsApp: Boolean(row.advertiser_whatsapp),
        }
      : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function listingBySlug(env: Env, slug: string, request: Request): Promise<Response> {
  const row = await env.DB.prepare(
    `SELECT ${LISTING_COLUMNS} ${LISTING_JOINS}
     WHERE (l.public_reference_text = ? OR l.public_reference = ? OR l.id = ?)
       AND l.moderation_status = 'approved'
     LIMIT 1`,
  )
    .bind(slug, slug, slug)
    .first<Row>();

  if (!row) return jsonError('NOT_FOUND', 'Listing not found', 404, request, env);

  const [images, facilities] = await Promise.all([
    env.DB.prepare(
      `SELECT r2_key AS url, alt_text FROM listing_images
       WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 12`,
    )
      .bind(row.id)
      .all<Row>(),
    env.DB.prepare(
      `SELECT f.name FROM facilities f
       JOIN listing_facilities lf ON lf.facility_id = f.id
       WHERE lf.listing_id = ? ORDER BY f.name`,
    )
      .bind(row.id)
      .all<Row>(),
  ]);

  return jsonOk(
    mapListingRow(
      row,
      images.results ?? [],
      (facilities.results ?? []).map((item) => String(item.name)),
    ),
    request,
    env,
  );
}

async function featured(env: Env, request: Request): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT ${LISTING_COLUMNS} ${LISTING_JOINS}
     WHERE l.moderation_status = 'approved' AND l.availability = 'available'
     ORDER BY l.approved_at DESC, l.created_at DESC
     LIMIT 8`,
  ).all<Row>();

  return jsonOk((rows.results ?? []).map((row) => mapListingRow(row)), request, env);
}

interface PublishedFilters {
  where: string[];
  binds: unknown[];
}

function buildPublishedFilters(url: URL): PublishedFilters {
  const where: string[] = ["l.moderation_status = 'approved'"];
  const binds: unknown[] = [];

  const q = url.searchParams.get('q');
  if (q) {
    where.push('(l.title LIKE ? OR l.description LIKE ?)');
    binds.push(`%${q}%`, `%${q}%`);
  }

  const town = url.searchParams.get('town');
  if (town) {
    where.push('(l.town_name = ? OR loc.slug = ?)');
    binds.push(town, town);
  }

  const district = url.searchParams.get('district');
  if (district) {
    where.push('l.district = ?');
    binds.push(district);
  }

  const categoryId = url.searchParams.get('categoryId');
  if (categoryId) {
    where.push('(c.slug = ? OR c.id = ?)');
    binds.push(categoryId, categoryId);
  }

  const minRent = Number(url.searchParams.get('minRent') ?? '');
  if (Number.isFinite(minRent) && minRent >= 0) {
    where.push('l.rent_amount >= ?');
    binds.push(Math.floor(minRent));
  }

  const maxRent = Number(url.searchParams.get('maxRent') ?? '');
  if (Number.isFinite(maxRent) && maxRent >= 0) {
    where.push('l.rent_amount <= ?');
    binds.push(Math.floor(maxRent));
  }

  const bedrooms = Number(url.searchParams.get('bedrooms') ?? '');
  if (Number.isFinite(bedrooms) && bedrooms >= 0) {
    where.push('l.bedrooms = ?');
    binds.push(Math.floor(bedrooms));
  }

  const rentPeriod = url.searchParams.get('rentPeriod');
  if (rentPeriod && ['night', 'week', 'month', 'year'].includes(rentPeriod)) {
    where.push('l.rent_period = ?');
    binds.push(rentPeriod);
  }

  if (url.searchParams.get('furnished') === 'true') where.push('l.furnished = 1');
  if (url.searchParams.get('selfContained') === 'true') where.push('l.self_contained = 1');
  if (url.searchParams.get('shortStay') === 'true') {
    where.push("l.stay_type IN ('short_term','both')");
  }

  return { where, binds };
}

function sortClause(url: URL): string {
  switch (url.searchParams.get('sort')) {
    case 'price-asc':
    case 'price_asc':
      return 'l.rent_amount ASC';
    case 'price-desc':
    case 'price_desc':
      return 'l.rent_amount DESC';
    case 'name':
      return 'l.title ASC';
    default:
      return 'l.created_at DESC';
  }
}

async function published(env: Env, url: URL, request: Request): Promise<Response> {
  const { where, binds } = buildPublishedFilters(url);

  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20),
  );
  const offset = (page - 1) * pageSize;

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS total ${LISTING_JOINS} WHERE ${where.join(' AND ')}`,
  )
    .bind(...binds)
    .first<{ total: number }>();

  const rows = await env.DB.prepare(
    `SELECT ${LISTING_COLUMNS} ${LISTING_JOINS}
     WHERE ${where.join(' AND ')}
     ORDER BY ${sortClause(url)}
     LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();

  return jsonOk(
    {
      results: (rows.results ?? []).map((row) => mapListingRow(row)),
      total: countRow?.total ?? 0,
      page,
      pageSize,
    },
    request,
    env,
  );
}

async function mapListings(env: Env, url: URL, request: Request): Promise<Response> {
  const south = Number(url.searchParams.get('south') ?? UGANDA_BOUNDS.south);
  const west = Number(url.searchParams.get('west') ?? UGANDA_BOUNDS.west);
  const north = Number(url.searchParams.get('north') ?? UGANDA_BOUNDS.north);
  const east = Number(url.searchParams.get('east') ?? UGANDA_BOUNDS.east);

  if (![south, west, north, east].every((value) => Number.isFinite(value))) {
    return jsonError('INVALID_BOUNDS', 'Map bounds must be numeric.', 400, request, env);
  }
  if (south >= north || west >= east) {
    return jsonError('INVALID_BOUNDS', 'Map bounds are inverted.', 400, request, env);
  }

  const limit = Math.min(
    MAX_MAP_RESULTS,
    Math.max(1, Number(url.searchParams.get('limit') ?? 60) || 60),
  );

  const where: string[] = [
    "l.moderation_status = 'approved'",
    'l.latitude IS NOT NULL',
    'l.longitude IS NOT NULL',
    "l.location_visibility <> 'hidden'",
    'l.latitude BETWEEN ? AND ?',
    'l.longitude BETWEEN ? AND ?',
  ];
  const binds: unknown[] = [south, north, west, east];

  const categoryId = url.searchParams.get('category');
  if (categoryId) {
    where.push('(c.slug = ? OR c.id = ?)');
    binds.push(categoryId, categoryId);
  }

  const minRent = Number(url.searchParams.get('minRent') ?? '');
  if (Number.isFinite(minRent) && minRent >= 0) {
    where.push('l.rent_amount >= ?');
    binds.push(Math.floor(minRent));
  }

  const maxRent = Number(url.searchParams.get('maxRent') ?? '');
  if (Number.isFinite(maxRent) && maxRent >= 0) {
    where.push('l.rent_amount <= ?');
    binds.push(Math.floor(maxRent));
  }

  const rows = await env.DB.prepare(
    `SELECT ${LISTING_COLUMNS} ${LISTING_JOINS}
     WHERE ${where.join(' AND ')}
     ORDER BY l.created_at DESC
     LIMIT ?`,
  )
    .bind(...binds, limit)
    .all<Row>();

  const results = (rows.results ?? []).map((row) => mapListingRow(row));

  return jsonOk(
    { results, total: results.length, page: 1, pageSize: limit, bounded: true },
    request,
    env,
  );
}

async function categories(env: Env, request: Request): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT id, name, slug FROM property_categories WHERE is_active = 1 ORDER BY sort_order ASC`,
  ).all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

async function locations(env: Env, request: Request): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT id, name, slug, location_type, parent_id FROM locations WHERE is_active = 1 ORDER BY name`,
  ).all<Row>();

  const all = rows.results ?? [];
  const towns = all
    .filter((row) => row.location_type === 'city' || row.location_type === 'town')
    .map((row) => ({ slug: row.slug, name: row.name }));
  const districts = all
    .filter((row) => row.location_type === 'district')
    .map((row) => ({ slug: row.slug, name: row.name }));

  return jsonOk({ towns, districts }, request, env);
}

// ---------------------------------------------------------------------------
// Account creation and email verification (Resend)
// ---------------------------------------------------------------------------

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s-]{9,15}$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_ITERATIONS = 100_000;
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64Url(bytes);
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PASSWORD_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2_sha256$${PASSWORD_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

interface EmailResult {
  ok: boolean;
  error?: string;
}

async function sendVerificationEmail(
  env: Env,
  to: string,
  displayName: string,
  verifyUrl: string,
): Promise<EmailResult> {
  if (!env.RESEND_API_KEY) {
    return { ok: false, error: 'RESEND_API_KEY is not configured' };
  }

  const from = env.EMAIL_FROM || 'Erikot Properties <noreply@erikot.site>';
  const safeName = escapeHtml(displayName);
  const safeUrl = escapeHtml(verifyUrl);

  const text = [
    `Hello ${displayName},`,
    '',
    'Welcome to Erikot Properties. Please verify your email address to activate your account:',
    verifyUrl,
    '',
    'This link expires in 24 hours. If you did not create this account, you can ignore this email.',
    '',
    'Erikot Properties — a product of Aidomex Group Ltd',
    'https://www.erikot.site',
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f7f9f6;color:#1a2321;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dfe6e0;border-radius:14px;padding:28px;">
      <h1 style="margin:0 0 16px;font-size:20px;color:#0b6e4f;">Welcome to Erikot Properties</h1>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hello ${safeName},</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">Please verify your email address to activate your account.</p>
      <p style="margin:0 0 24px;">
        <a href="${safeUrl}" style="display:inline-block;background:#0b6e4f;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;">Verify email address</a>
      </p>
      <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#5c6b65;">Or copy this link into your browser:<br /><a href="${safeUrl}" style="color:#095a41;word-break:break-all;">${safeUrl}</a></p>
      <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#5c6b65;">This link expires in 24 hours. If you did not create this account, you can ignore this email.</p>
      <hr style="border:0;border-top:1px solid #dfe6e0;margin:20px 0;" />
      <p style="margin:0;font-size:12px;color:#5c6b65;">Erikot Properties — a product of Aidomex Group Ltd<br /><a href="https://www.erikot.site" style="color:#095a41;">www.erikot.site</a></p>
    </div>
  </body>
</html>`;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'Verify your Erikot Properties account',
        text,
        html,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error('Resend email failed', response.status, detail.slice(0, 500));
      return { ok: false, error: `Email service responded with ${response.status}` };
    }
  } catch (error) {
    console.error('Resend request failed', error instanceof Error ? error.message : 'unknown error');
    return { ok: false, error: 'Email service request failed' };
  }

  return { ok: true };
}

async function registerUser(env: Env, request: Request): Promise<Response> {
  const body = await safeJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const displayName = String(body.displayName ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const phone = String(body.phone ?? '').trim();
  const password = String(body.password ?? '');
  const accountType = String(body.accountType ?? body.account_type ?? 'owner').toLowerCase();
  if (!['owner', 'tenant', 'guest'].includes(accountType)) {
    return jsonError('INVALID_ACCOUNT_TYPE', 'Account type must be owner, tenant or guest.', 400, request, env);
  }

  if (!displayName || displayName.length > 80) {
    return jsonError('INVALID_NAME', 'Enter your name or business name (80 characters or fewer).', 400, request, env);
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return jsonError('INVALID_EMAIL', 'Enter a valid email address.', 400, request, env);
  }
  if (!PHONE_PATTERN.test(phone)) {
    return jsonError('INVALID_PHONE', 'Enter a valid phone number.', 400, request, env);
  }
  if (password.length < PASSWORD_MIN_LENGTH || password.length > 128) {
    return jsonError('INVALID_PASSWORD', 'Password must be at least 8 characters.', 400, request, env);
  }

  if (!env.RESEND_API_KEY) {
    return jsonError(
      'EMAIL_NOT_CONFIGURED',
      'Account email is not configured yet. Please try again later.',
      503,
      request,
      env,
    );
  }

  const existing = await env.DB.prepare(
    'SELECT id FROM users WHERE email = ? OR phone = ? LIMIT 1',
  )
    .bind(email, phone)
    .first<{ id: string }>();
  if (existing) {
    return jsonError('ACCOUNT_EXISTS', 'An account with this email or phone number already exists.', 409, request, env);
  }

  const userId = crypto.randomUUID();
  const tokenId = crypto.randomUUID();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS).toISOString();
  const passwordHash = await hashPassword(password);

  const roleCode = accountType === 'owner' ? 'owner' : accountType === 'tenant' ? 'tenant' : 'guest';
  const registrationStatements: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO users (id, email, phone, password_hash, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'advertiser', 'pending', ?, ?)`,
    ).bind(userId, email, phone, passwordHash, now, now),
    env.DB.prepare(
      `INSERT OR IGNORE INTO user_roles (user_id, role_id)
       SELECT ?, id FROM roles WHERE code = ?`,
    ).bind(userId, roleCode),
    env.DB.prepare(
      `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).bind(tokenId, userId, tokenHash, expiresAt, now),
    env.DB.prepare(
      `UPDATE legal_acceptances SET user_id = ?
       WHERE user_id IS NULL AND subject_ref IN (?, ?)`,
    ).bind(userId, phone, email),
  ];
  if (accountType === 'owner') {
    registrationStatements.push(
      env.DB.prepare(
        `INSERT INTO advertiser_profiles (user_id, advertiser_type, display_name, public_phone, whatsapp_phone, created_at, updated_at)
         VALUES (?, 'owner', ?, ?, ?, ?, ?)`,
      ).bind(userId, displayName, phone, phone, now, now),
      env.DB.prepare(
        `INSERT OR IGNORE INTO owners (owner_id, owner_type, phone, payout_phone, created_at, updated_at)
         VALUES (?, 'individual', ?, ?, ?, ?)`,
      ).bind(userId, phone, phone, now, now),
    );
  } else if (accountType === 'tenant') {
    const suffix = crypto.randomUUID().slice(0, 8).toUpperCase();
    registrationStatements.push(
      env.DB.prepare(
        `INSERT INTO tenants (id, user_id, tenant_number, full_name, phone, email, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'applicant', ?, ?)`,
      ).bind(crypto.randomUUID(), userId, `TEN-${suffix}`, displayName, phone, email, now, now),
    );
  } else {
    registrationStatements.push(
      env.DB.prepare(
        `INSERT INTO guests (id, user_id, full_name, email, phone, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(crypto.randomUUID(), userId, displayName, email, phone, now, now),
    );
  }
  await env.DB.batch(registrationStatements);

  const appOrigin = (env.APP_ORIGIN || 'https://www.erikot.site').replace(/\/+$/, '');
  const verifyUrl = `${appOrigin}/api/v1/auth/verify-email?token=${encodeURIComponent(token)}`;
  const emailResult = await sendVerificationEmail(env, email, displayName, verifyUrl);

  if (!emailResult.ok) {
    // Do not leave an account that cannot receive its verification email.
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
    console.error('Registration email could not be sent:', emailResult.error);
    return jsonError(
      'EMAIL_SEND_FAILED',
      'We could not send the verification email. Please try again later.',
      502,
      request,
      env,
    );
  }

  return jsonOk(
    {
      userId,
      email,
      status: 'pending',
      accountType,
      emailSent: true,
    },
    request,
    env,
    201,
  );
}

async function verifyEmail(env: Env, url: URL): Promise<Response> {
  const appOrigin = (env.APP_ORIGIN || 'https://www.erikot.site').replace(/\/+$/, '');
  const token = url.searchParams.get('token') ?? '';
  const fail = () => Response.redirect(`${appOrigin}/login?verified=0`, 302);
  if (!token || token.length > 200) return fail();

  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();
  const row = await env.DB.prepare(
    `SELECT id, user_id FROM email_verification_tokens
     WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
     LIMIT 1`,
  )
    .bind(tokenHash, now)
    .first<{ id: string; user_id: string }>();

  if (!row) return fail();

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users SET status = 'active', email_verified_at = ?, updated_at = ?
       WHERE id = ? AND status = 'pending'`,
    ).bind(now, now, row.user_id),
    env.DB.prepare(
      `UPDATE email_verification_tokens SET used_at = ? WHERE id = ?`,
    ).bind(now, row.id),
  ]);

  return Response.redirect(`${appOrigin}/login?verified=1`, 302);
}

// ---------------------------------------------------------------------------
// Legal acceptance
// ---------------------------------------------------------------------------

const CONSENT_TYPES = ['account_terms', 'privacy_acknowledgement', 'marketing', 'listing_declaration'];

async function recordAcceptance(env: Env, request: Request): Promise<Response> {
  const body = await safeJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const documentType = String(body.documentType ?? '');
  const documentVersion = String(body.documentVersion ?? '');
  const consentType = String(body.consentType ?? '');

  if (!documentType || !documentVersion) {
    return jsonError('INVALID_DOCUMENT', 'documentType and documentVersion are required.', 400, request, env);
  }
  if (!CONSENT_TYPES.includes(consentType)) {
    return jsonError('INVALID_CONSENT', 'Unknown consent type.', 400, request, env);
  }

  // Acceptances may only be recorded against a published (approved) version.
  // Draft documents still record the event so the audit trail is complete, but
  // the response makes clear it is a draft record.
  const document = await env.DB.prepare(
    `SELECT version, status, is_published FROM legal_documents WHERE id = ?`,
  )
    .bind(documentType)
    .first<{ version: string; status: string; is_published: number }>();

  if (document && document.version !== documentVersion) {
    return jsonError(
      'VERSION_MISMATCH',
      'The document version has changed. Refresh the page and accept the current version.',
      409,
      request,
      env,
    );
  }

  const id = crypto.randomUUID();
  const acceptedAt = typeof body.acceptedAt === 'string' ? body.acceptedAt : new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO legal_acceptances
       (id, subject_ref, document_type, document_version, consent_type,
        account_or_listing_ref, accepted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      optionalString(body.subjectRef, 120),
      documentType,
      documentVersion,
      consentType,
      optionalString(body.accountOrListingRef, 120),
      acceptedAt,
    )
    .run();

  return jsonOk(
    {
      id,
      documentType,
      documentVersion,
      consentType,
      acceptedAt,
      documentStatus: document?.status ?? 'unknown',
      published: document?.is_published === 1,
    },
    request,
    env,
    201,
  );
}

async function withdrawAcceptance(env: Env, request: Request): Promise<Response> {
  const body = await safeJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const documentType = String(body.documentType ?? '');
  const consentType = String(body.consentType ?? '');
  if (!documentType || !CONSENT_TYPES.includes(consentType)) {
    return jsonError('INVALID_CONSENT', 'A valid documentType and consentType are required.', 400, request, env);
  }

  const withdrawnAt = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE legal_acceptances SET withdrawn_at = ?
     WHERE document_type = ? AND consent_type = ? AND withdrawn_at IS NULL`,
  )
    .bind(withdrawnAt, documentType, consentType)
    .run();

  return jsonOk({ withdrawnAt }, request, env);
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

const REPORT_REASONS = ['scam', 'duplicate', 'inaccurate', 'unavailable', 'inappropriate', 'other'];

async function reportListing(env: Env, slugOrId: string, request: Request): Promise<Response> {
  const body = await safeJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const reason = String(body.reason ?? '');
  if (!REPORT_REASONS.includes(reason)) {
    return jsonError('INVALID_REASON', 'Choose a valid report reason.', 400, request, env);
  }

  const listing = await env.DB.prepare(
    `SELECT id FROM listings
     WHERE (public_reference_text = ? OR public_reference = ? OR id = ?) LIMIT 1`,
  )
    .bind(slugOrId, slugOrId, slugOrId)
    .first<{ id: string }>();

  if (!listing) return jsonError('NOT_FOUND', 'Listing not found', 404, request, env);

  const details = optionalString(body.details, 2000);
  if (!details) {
    return jsonError('INVALID_DETAIL', 'Please describe the problem.', 400, request, env);
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO listing_reports (id, listing_id, reporter_contact, reason, details, status)
     VALUES (?, ?, ?, ?, ?, 'open')`,
  )
    .bind(id, listing.id, optionalString(body.reporterContact, 160), reason, details)
    .run();

  return jsonOk({ id }, request, env, 201);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function safeJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

function optionalString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function corsHeaders(request: Request, env: Env): Headers {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = env.APP_ORIGIN && origin === env.APP_ORIGIN ? origin : env.APP_ORIGIN ?? '*';
  const headers = new Headers();
  headers.set('Access-Control-Allow-Origin', allowed);
  headers.set('Vary', 'Origin');
  headers.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
  headers.set('X-Content-Type-Options', 'nosniff');
  return headers;
}

function jsonOk(data: unknown, request: Request, env: Env, status = 200): Response {
  const headers = corsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(
    JSON.stringify({ data, meta: { requestId: crypto.randomUUID() } }),
    { status, headers },
  );
}

function jsonError(
  code: string,
  message: string,
  status: number,
  request: Request,
  env: Env,
): Response {
  const headers = corsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(
    JSON.stringify({ error: { code, message, requestId: crypto.randomUUID() } }),
    { status, headers },
  );
}

function corsPreflight(request: Request, env: Env): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request, env) });
}
