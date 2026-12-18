import type { Env } from '../../types/env';
import type { AuthContext } from '../auth';
import { auditLog, can, encryptSensitive, isStaff, notify, requireAuth, requireRoles } from '../auth';
import {
  addDays,
  bool,
  intOrNull,
  isDate,
  jsonError,
  jsonOk,
  nowIso,
  num,
  parsePagination,
  readJson,
  str,
  todayDate,
} from '../http';
import type { Row } from '../http';
import { createInvoice, referenceNumber } from '../ledger';
import { loadRules, fixedRule, ruleAmount, snapshotRules } from '../pricing';

const PROPERTY_FIELDS = [
  'name',
  'property_type',
  'description',
  'district',
  'town_name',
  'address',
  'image_url',
  'house_rules',
  'checkin_instructions',
  'checkout_instructions',
  'rental_model',
  'status',
  'bedrooms',
  'bathrooms',
] as const;

const PROPERTY_INT_FIELDS = [
  'max_guests',
  'nightly_rate',
  'weekly_rate',
  'monthly_rate',
  'cleaning_fee',
  'security_deposit',
  'extra_guest_fee',
  'extra_guest_threshold',
  'late_checkout_fee',
] as const;

export function mapProperty(row: Row): Row {
  return {
    ...row,
    amenities: safeJsonArray(row.amenities_json),
    instant_booking: row.instant_booking === 1,
  };
}

function safeJsonArray(value: unknown): unknown[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseJsonValue(value: unknown): unknown {
  if (!value) return null;
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

async function getProperty(env: Env, id: string): Promise<Row | null> {
  return env.DB.prepare('SELECT * FROM properties WHERE id = ?').bind(id).first<Row>();
}

function canManageProperty(ctx: AuthContext, property: Row): boolean {
  return isStaff(ctx) || property.owner_id === ctx.userId;
}

// ---------------------------------------------------------------------------
// Public property discovery
// ---------------------------------------------------------------------------

export async function listPropertiesRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = ["p.status = 'active'"];
  const binds: unknown[] = [];

  const q = str(url.searchParams.get('q'), 100);
  if (q) {
    where.push('(p.name LIKE ? OR p.description LIKE ? OR p.town_name LIKE ? OR p.district LIKE ?)');
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const propertyType = str(url.searchParams.get('propertyType'), 60);
  if (propertyType) {
    where.push('p.property_type = ?');
    binds.push(propertyType);
  }
  const rentalModel = str(url.searchParams.get('rentalModel'), 20);
  if (rentalModel && ['long_term', 'short_term', 'both'].includes(rentalModel)) {
    if (rentalModel === 'long_term') where.push("p.rental_model IN ('long_term','both')");
    else if (rentalModel === 'short_term') where.push("p.rental_model IN ('short_term','both')");
    else where.push("p.rental_model = 'both'");
  }
  const town = str(url.searchParams.get('town'), 80);
  if (town) {
    where.push('(p.town_name LIKE ? OR p.district LIKE ?)');
    binds.push(`%${town}%`, `%${town}%`);
  }
  const district = str(url.searchParams.get('district'), 80);
  if (district) {
    where.push('p.district = ?');
    binds.push(district);
  }
  const minPrice = intOrNull(url.searchParams.get('minPrice'));
  if (minPrice !== null) {
    where.push("COALESCE(CASE WHEN p.rental_model IN ('short_term','both') THEN p.nightly_rate ELSE p.monthly_rate END, p.monthly_rate, p.nightly_rate, 0) >= ?");
    binds.push(minPrice);
  }
  const maxPrice = intOrNull(url.searchParams.get('maxPrice'));
  if (maxPrice !== null) {
    where.push("COALESCE(CASE WHEN p.rental_model IN ('short_term','both') THEN p.nightly_rate ELSE p.monthly_rate END, p.monthly_rate, p.nightly_rate, 0) <= ?");
    binds.push(maxPrice);
  }
  const guests = intOrNull(url.searchParams.get('guests'));
  if (guests !== null && guests > 0) {
    where.push('COALESCE(p.max_guests, 0) >= ?');
    binds.push(guests);
  }
  const checkIn = url.searchParams.get('checkIn');
  const checkOut = url.searchParams.get('checkOut');
  if (isDate(checkIn) && isDate(checkOut) && checkOut > checkIn) {
    where.push(`NOT EXISTS (
      SELECT 1 FROM bookings b WHERE b.property_id = p.id AND b.status IN ('confirmed','checked_in')
        AND b.check_in < ? AND b.check_out > ?
    ) AND NOT EXISTS (
      SELECT 1 FROM room_blocks rb WHERE rb.property_id = p.id AND rb.start_date < ? AND rb.end_date > ?
    )`);
    binds.push(checkOut, checkIn, checkOut, checkIn);
  }
  const amenities = (url.searchParams.get('amenities') ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
  for (const amenity of amenities) {
    where.push("LOWER(p.amenities_json) LIKE ?");
    binds.push(`%${amenity}%`);
  }

  const sortKey = url.searchParams.get('sort');
  let order = 'p.created_at DESC';
  if (sortKey === 'price-asc') {
    order = "COALESCE(CASE WHEN p.rental_model IN ('short_term','both') THEN p.nightly_rate ELSE p.monthly_rate END, p.monthly_rate, p.nightly_rate, 0) ASC";
  } else if (sortKey === 'price-desc') {
    order = "COALESCE(CASE WHEN p.rental_model IN ('short_term','both') THEN p.nightly_rate ELSE p.monthly_rate END, p.monthly_rate, p.nightly_rate, 0) DESC";
  } else if (sortKey === 'rating') {
    order = 'rating_avg DESC, rating_count DESC';
  }

  const sqlWhere = where.join(' AND ');
  const count = await env.DB.prepare(
    `SELECT COUNT(*) AS total FROM properties p WHERE ${sqlWhere}`,
  )
    .bind(...binds)
    .first<{ total: number }>();
  const rows = await env.DB.prepare(
    `SELECT p.*,
            COALESCE((SELECT AVG(r.rating) FROM property_reviews r WHERE r.property_id = p.id AND r.status = 'published'), 0) AS rating_avg,
            (SELECT COUNT(*) FROM property_reviews r WHERE r.property_id = p.id AND r.status = 'published') AS rating_count,
            COALESCE((SELECT display_name FROM advertiser_profiles ap WHERE ap.user_id = p.owner_id), 'Erikot Properties') AS host_name
     FROM properties p
     WHERE ${sqlWhere}
     ORDER BY ${order}
     LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();

  return jsonOk(
    {
      results: (rows.results ?? []).map((row) => ({
        ...mapProperty(row),
        rating: Number(Number(row.rating_avg ?? 0).toFixed(1)),
        ratingCount: Number(row.rating_count ?? 0),
        hostName: row.host_name,
      })),
      total: count?.total ?? 0,
      page,
      pageSize,
    },
    request,
    env,
  );
}

export async function propertyDetailRoute(env: Env, id: string, request: Request): Promise<Response> {
  const property = await getProperty(env, id);
  if (!property || property.status !== 'active') {
    return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  }
  const units = await env.DB.prepare(
    `SELECT * FROM property_units WHERE property_id = ? ORDER BY unit_number`,
  )
    .bind(id)
    .all<Row>();
  const reviews = await env.DB.prepare(
    `SELECT r.id, r.rating, r.title, r.body, r.created_at, COALESCE(g.full_name, 'Guest') AS guest_name
     FROM property_reviews r LEFT JOIN guests g ON g.id = r.guest_id
     WHERE r.property_id = ? AND r.status = 'published'
     ORDER BY r.created_at DESC LIMIT 50`,
  )
    .bind(id)
    .all<Row>();
  const host = await env.DB.prepare(
    `SELECT COALESCE(ap.display_name, 'Erikot Properties') AS display_name
     FROM users u LEFT JOIN advertiser_profiles ap ON ap.user_id = u.id WHERE u.id = ?`,
  )
    .bind(property.owner_id)
    .first<Row>();
  const agg = await env.DB.prepare(
    `SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS total FROM property_reviews WHERE property_id = ? AND status = 'published'`,
  )
    .bind(id)
    .first<Row>();

  return jsonOk(
    {
      ...mapProperty(property),
      units: units.results ?? [],
      reviews: reviews.results ?? [],
      rating: Number(Number(agg?.avg_rating ?? 0).toFixed(1)),
      ratingCount: Number(agg?.total ?? 0),
      hostName: host?.display_name ?? 'Erikot Properties',
      // Public pages never expose private payout or owner-only data.
      ical_export_token: undefined,
    },
    request,
    env,
  );
}

// ---------------------------------------------------------------------------
// Owner property management
// ---------------------------------------------------------------------------

export async function createPropertyRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const name = str(body.name, 160);
  const propertyType = str(body.propertyType ?? body.property_type, 60);
  const rentalModel = str(body.rentalModel ?? body.rental_model, 20) ?? 'long_term';
  if (!name) return jsonError('INVALID_NAME', 'Property name is required.', 400, request, env);
  if (!propertyType) return jsonError('INVALID_TYPE', 'Property type is required.', 400, request, env);
  if (!['long_term', 'short_term', 'both'].includes(rentalModel)) {
    return jsonError('INVALID_RENTAL_MODEL', 'Rental model must be long_term, short_term or both.', 400, request, env);
  }

  const nightlyRate = intOrNull(body.nightlyRate ?? body.nightly_rate);
  const monthlyRate = intOrNull(body.monthlyRate ?? body.monthly_rate);
  if ((rentalModel === 'short_term' || rentalModel === 'both') && (!nightlyRate || nightlyRate <= 0)) {
    return jsonError('NIGHTLY_RATE_REQUIRED', 'Short-stay properties need a nightly rate.', 400, request, env);
  }
  if (rentalModel === 'short_term' && monthlyRate === null && nightlyRate) {
    // monthly rate is optional for short stay
  }

  // Owners created through the legacy advertiser flow still need an owners row.
  if (!isStaff(ctx) || ctx.roles.includes('owner')) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO owners (owner_id, owner_type, phone, payout_phone, created_at, updated_at)
       VALUES (?, 'individual', ?, ?, ?, ?)`,
    )
      .bind(ctx.userId, ctx.phone, ctx.phone, nowIso(), nowIso())
      .run();
  }

  const id = crypto.randomUUID();
  const reference = referenceNumber('PROP');
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO properties
       (id, owner_id, reference, name, property_type, description, district, town_name, address,
        image_url, amenities_json, house_rules, checkin_instructions, checkout_instructions,
        rental_model, status, max_guests, bedrooms, bathrooms, nightly_rate, weekly_rate, monthly_rate,
        cleaning_fee, security_deposit, extra_guest_fee, extra_guest_threshold, late_checkout_fee,
        instant_booking, ical_export_token, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      ctx.userId,
      reference,
      name,
      propertyType,
      str(body.description, 4000),
      str(body.district, 80),
      str(body.town ?? body.town_name, 80),
      str(body.address, 200),
      str(body.imageUrl ?? body.image_url, 500),
      JSON.stringify(Array.isArray(body.amenities) ? body.amenities.slice(0, 50) : []),
      str(body.houseRules ?? body.house_rules, 4000),
      str(body.checkinInstructions ?? body.checkin_instructions, 2000),
      str(body.checkoutInstructions ?? body.checkout_instructions, 2000),
      rentalModel,
      intOrNull(body.maxGuests ?? body.max_guests),
      intOrNull(body.bedrooms),
      intOrNull(body.bathrooms),
      nightlyRate,
      intOrNull(body.weeklyRate ?? body.weekly_rate),
      monthlyRate,
      Math.max(0, intOrNull(body.cleaningFee ?? body.cleaning_fee) ?? 0),
      Math.max(0, intOrNull(body.securityDeposit ?? body.security_deposit) ?? 0),
      Math.max(0, intOrNull(body.extraGuestFee ?? body.extra_guest_fee) ?? 0),
      Math.max(0, intOrNull(body.extraGuestThreshold ?? body.extra_guest_threshold) ?? 0),
      Math.max(0, intOrNull(body.lateCheckoutFee ?? body.late_checkout_fee) ?? 0),
      bool(body.instantBooking ?? body.instant_booking) ? 1 : 0,
      crypto.randomUUID(),
      now,
      now,
    )
    .run();

  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'property.created',
    entityType: 'property',
    entityId: id,
    after: { name, propertyType, rentalModel },
  });
  const created = await getProperty(env, id);
  return jsonOk(mapProperty(created ?? { id }), request, env, 201);
}

export async function updatePropertyRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const property = await getProperty(env, id);
  if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  if (!canManageProperty(ctx, property)) {
    return jsonError('FORBIDDEN', 'You do not have access to this property.', 403, request, env);
  }
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const updates: string[] = [];
  const binds: unknown[] = [];
  for (const field of PROPERTY_FIELDS) {
    const camel = field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
    if (body[field] !== undefined || body[camel] !== undefined) {
      const value = body[field] !== undefined ? body[field] : body[camel];
      updates.push(`${field} = ?`);
      binds.push(typeof value === 'string' ? value.trim().slice(0, 4000) : value);
    }
  }
  for (const field of PROPERTY_INT_FIELDS) {
    const camel = field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
    if (body[field] !== undefined || body[camel] !== undefined) {
      const value = body[field] !== undefined ? body[field] : body[camel];
      updates.push(`${field} = ?`);
      binds.push(Math.max(0, intOrNull(value) ?? 0));
    }
  }
  if (body.amenities !== undefined) {
    updates.push('amenities_json = ?');
    binds.push(JSON.stringify(Array.isArray(body.amenities) ? body.amenities.slice(0, 50) : []));
  }
  if (body.instantBooking !== undefined || body.instant_booking !== undefined) {
    updates.push('instant_booking = ?');
    binds.push(bool(body.instantBooking ?? body.instant_booking) ? 1 : 0);
  }
  if (body.status !== undefined) {
    const status = String(body.status);
    if (!['draft', 'active', 'inactive', 'archived'].includes(status)) {
      return jsonError('INVALID_STATUS', 'Invalid property status.', 400, request, env);
    }
    updates.push('status = ?');
    binds.push(status);
  }
  if (body.rentalModel !== undefined || body.rental_model !== undefined) {
    const model = String(body.rentalModel ?? body.rental_model);
    if (!['long_term', 'short_term', 'both'].includes(model)) {
      return jsonError('INVALID_RENTAL_MODEL', 'Invalid rental model.', 400, request, env);
    }
  }
  if (updates.length === 0) return jsonOk(mapProperty(property), request, env);
  updates.push('updated_at = ?');
  binds.push(nowIso());
  await env.DB.prepare(`UPDATE properties SET ${updates.join(', ')} WHERE id = ?`)
    .bind(...binds, id)
    .run();

  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'property.updated',
    entityType: 'property',
    entityId: id,
    before: { status: property.status, nightly_rate: property.nightly_rate, monthly_rate: property.monthly_rate },
    metadata: { changedFields: updates.map((u) => u.split(' ')[0]) },
  });
  const updated = await getProperty(env, id);
  return jsonOk(mapProperty(updated ?? property), request, env);
}

export async function ownerPropertiesRoute(env: Env, request: Request, ctx: AuthContext): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT p.*,
            (SELECT COUNT(*) FROM property_units u WHERE u.property_id = p.id) AS unit_count,
            (SELECT COUNT(*) FROM property_units u WHERE u.property_id = p.id AND u.status = 'occupied') AS occupied_units,
            (SELECT COUNT(*) FROM bookings b WHERE b.property_id = p.id AND b.status IN ('confirmed','checked_in')) AS active_bookings,
            (SELECT COUNT(*) FROM tenant_applications a WHERE a.property_id = p.id AND a.status IN ('submitted','under_review')) AS pending_applications
     FROM properties p WHERE p.owner_id = ? ORDER BY p.created_at DESC`,
  )
    .bind(ctx.userId)
    .all<Row>();
  return jsonOk((rows.results ?? []).map(mapProperty), request, env);
}

export async function addUnitRoute(env: Env, propertyId: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const property = await getProperty(env, propertyId);
  if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  if (!canManageProperty(ctx, property)) return jsonError('FORBIDDEN', 'You do not have access to this property.', 403, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const unitNumber = str(body.unitNumber ?? body.unit_number, 40);
  if (!unitNumber) return jsonError('INVALID_UNIT', 'Unit number is required.', 400, request, env);

  const id = crypto.randomUUID();
  const now = nowIso();
  try {
    await env.DB.prepare(
      `INSERT INTO property_units
         (id, property_id, unit_number, unit_type, floor, bedrooms, bathrooms, rent_amount, nightly_rate, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)`,
    )
      .bind(
        id,
        propertyId,
        unitNumber,
        str(body.unitType ?? body.unit_type, 60),
        str(body.floor, 20),
        intOrNull(body.bedrooms),
        intOrNull(body.bathrooms),
        intOrNull(body.rentAmount ?? body.rent_amount),
        intOrNull(body.nightlyRate ?? body.nightly_rate),
        now,
        now,
      )
      .run();
  } catch {
    return jsonError('UNIT_EXISTS', 'A unit with that number already exists for this property.', 409, request, env);
  }
  const unit = await env.DB.prepare('SELECT * FROM property_units WHERE id = ?').bind(id).first<Row>();
  return jsonOk(unit, request, env, 201);
}

export async function updateUnitRoute(env: Env, unitId: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const unit = await env.DB.prepare('SELECT * FROM property_units WHERE id = ?').bind(unitId).first<Row>();
  if (!unit) return jsonError('NOT_FOUND', 'Unit not found.', 404, request, env);
  const property = await getProperty(env, String(unit.property_id));
  if (!property || !canManageProperty(ctx, property)) {
    return jsonError('FORBIDDEN', 'You do not have access to this unit.', 403, request, env);
  }
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const updates: string[] = [];
  const binds: unknown[] = [];
  const stringFields = ['unit_number', 'unit_type', 'floor'];
  for (const field of stringFields) {
    const camel = field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
    if (body[field] !== undefined || body[camel] !== undefined) {
      updates.push(`${field} = ?`);
      binds.push(str(body[field] ?? body[camel], 80));
    }
  }
  for (const field of ['bedrooms', 'bathrooms', 'rent_amount', 'nightly_rate']) {
    const camel = field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
    if (body[field] !== undefined || body[camel] !== undefined) {
      updates.push(`${field} = ?`);
      binds.push(intOrNull(body[field] ?? body[camel]));
    }
  }
  if (body.status !== undefined) {
    const status = String(body.status);
    if (!['available', 'occupied', 'reserved', 'maintenance', 'inactive'].includes(status)) {
      return jsonError('INVALID_STATUS', 'Invalid unit status.', 400, request, env);
    }
    updates.push('status = ?');
    binds.push(status);
  }
  if (updates.length === 0) return jsonOk(unit, request, env);
  updates.push('updated_at = ?');
  binds.push(nowIso());
  await env.DB.prepare(`UPDATE property_units SET ${updates.join(', ')} WHERE id = ?`).bind(...binds, unitId).run();
  const updated = await env.DB.prepare('SELECT * FROM property_units WHERE id = ?').bind(unitId).first<Row>();
  return jsonOk(updated, request, env);
}

// ---------------------------------------------------------------------------
// Tenants
// ---------------------------------------------------------------------------

export async function ensureTenantProfile(env: Env, ctx: AuthContext): Promise<Row> {
  const existing = await env.DB.prepare('SELECT * FROM tenants WHERE user_id = ? LIMIT 1').bind(ctx.userId).first<Row>();
  if (existing) return existing;
  const id = crypto.randomUUID();
  const now = nowIso();
  const number = referenceNumber('TEN');
  await env.DB.prepare(
    `INSERT INTO tenants (id, user_id, tenant_number, full_name, phone, email, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'applicant', ?, ?)`,
  )
    .bind(id, ctx.userId, number, ctx.displayName ?? 'Tenant', ctx.phone, ctx.email, now, now)
    .run();
  const created = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(id).first<Row>();
  return created ?? { id, user_id: ctx.userId, tenant_number: number };
}

export async function tenantProfileRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const tenant = await ensureTenantProfile(env, ctx);
  const fullName = str(body.fullName ?? body.full_name, 160);
  if (fullName === null && tenant.status === 'applicant' && !tenant.full_name) {
    return jsonError('INVALID_NAME', 'Full legal name is required.', 400, request, env);
  }
  const nationalId = str(body.nationalId ?? body.national_id, 60);
  let enc = tenant.national_id_enc ?? null;
  let last4 = tenant.national_id_last4 ?? null;
  if (nationalId) {
    enc = await encryptSensitive(env, nationalId);
    last4 = nationalId.replace(/\s+/g, '').slice(-4);
  }
  await env.DB.prepare(
    `UPDATE tenants SET
       full_name = COALESCE(?, full_name), photo_url = COALESCE(?, photo_url),
       date_of_birth = COALESCE(?, date_of_birth), nationality = COALESCE(?, nationality),
       national_id_enc = COALESCE(?, national_id_enc), national_id_last4 = COALESCE(?, national_id_last4),
       phone = COALESCE(?, phone), email = COALESCE(?, email),
       residential_address = COALESCE(?, residential_address),
       emergency_contact_json = COALESCE(?, emergency_contact_json),
       next_of_kin_json = COALESCE(?, next_of_kin_json),
       occupation = COALESCE(?, occupation), employer = COALESCE(?, employer),
       monthly_income = COALESCE(?, monthly_income), updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      fullName,
      str(body.photoUrl ?? body.photo_url, 500),
      str(body.dateOfBirth ?? body.date_of_birth, 20),
      str(body.nationality, 80),
      enc,
      last4,
      str(body.phone, 30),
      str(body.email, 254),
      str(body.residentialAddress ?? body.residential_address, 300),
      body.emergencyContact !== undefined ? JSON.stringify(body.emergencyContact) : null,
      body.nextOfKin !== undefined ? JSON.stringify(body.nextOfKin) : null,
      str(body.occupation, 120),
      str(body.employer, 160),
      intOrNull(body.monthlyIncome ?? body.monthly_income),
      nowIso(),
      tenant.id,
    )
    .run();
  const updated = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenant.id).first<Row>();
  if (updated) {
    delete updated.national_id_enc;
  }
  return jsonOk(updated, request, env);
}

export async function tenantMeRoute(env: Env, request: Request, ctx: AuthContext): Promise<Response> {
  const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE user_id = ? LIMIT 1').bind(ctx.userId).first<Row>();
  if (!tenant) return jsonOk({ tenant: null, leases: [], invoices: [], deposits: [] }, request, env);
  if (tenant) delete tenant.national_id_enc;
  const [leases, invoices, deposits, applications] = await Promise.all([
    env.DB.prepare(
      `SELECT l.*, p.name AS property_name, p.town_name, p.district, u.unit_number
       FROM leases l JOIN properties p ON p.id = l.property_id
       LEFT JOIN property_units u ON u.id = l.unit_id
       WHERE l.tenant_id = ? ORDER BY l.created_at DESC`,
    )
      .bind(tenant.id)
      .all<Row>(),
    env.DB.prepare(
      `SELECT * FROM invoices WHERE tenant_id = ? ORDER BY issued_at DESC LIMIT 100`,
    )
      .bind(tenant.id)
      .all<Row>(),
    env.DB.prepare(`SELECT * FROM deposits WHERE tenant_id = ? ORDER BY created_at DESC`).bind(tenant.id).all<Row>(),
    env.DB.prepare(
      `SELECT a.*, p.name AS property_name FROM tenant_applications a JOIN properties p ON p.id = a.property_id
       WHERE a.tenant_id = ? ORDER BY a.created_at DESC`,
    )
      .bind(tenant.id)
      .all<Row>(),
  ]);
  const outstanding = (invoices.results ?? []).reduce(
    (sum, inv) => (['issued', 'partially_paid', 'overdue'].includes(String(inv.status)) ? sum + (Number(inv.total) - Number(inv.amount_paid)) : sum),
    0,
  );
  return jsonOk(
    {
      tenant,
      leases: leases.results ?? [],
      invoices: invoices.results ?? [],
      deposits: deposits.results ?? [],
      applications: applications.results ?? [],
      outstandingBalance: outstanding,
    },
    request,
    env,
  );
}

export async function listTenantsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  if (isStaff(ctx)) {
    const rows = await env.DB.prepare(
      `SELECT t.*, u.email AS account_email FROM tenants t LEFT JOIN users u ON u.id = t.user_id
       ORDER BY t.created_at DESC LIMIT ? OFFSET ?`,
    )
      .bind(pageSize, offset)
      .all<Row>();
    const total = await env.DB.prepare('SELECT COUNT(*) AS total FROM tenants').first<{ total: number }>();
    return jsonOk(
      { results: (rows.results ?? []).map((row) => ({ ...row, national_id_enc: undefined })), total: total?.total ?? 0, page, pageSize },
      request,
      env,
    );
  }
  // Owners only see tenants linked to their own properties.
  const rows = await env.DB.prepare(
    `SELECT DISTINCT t.id, t.tenant_number, t.full_name, t.phone, t.email, t.status, t.created_at
     FROM tenants t
     JOIN leases l ON l.tenant_id = t.id
     JOIN properties p ON p.id = l.property_id
     WHERE p.owner_id = ?
     ORDER BY t.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(ctx.userId, pageSize, offset)
    .all<Row>();
  return jsonOk({ results: rows.results ?? [], page, pageSize }, request, env);
}

// ---------------------------------------------------------------------------
// Tenant applications
// ---------------------------------------------------------------------------

export async function createApplicationRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  const property = propertyId ? await getProperty(env, propertyId) : null;
  if (!property || property.status !== 'active') {
    return jsonError('NOT_FOUND', 'Property is not available for applications.', 404, request, env);
  }
  if (property.rental_model === 'short_term') {
    return jsonError('INVALID_PROPERTY', 'This property is short-stay only.', 400, request, env);
  }
  const tenant = await ensureTenantProfile(env, ctx);
  const existing = await env.DB.prepare(
    `SELECT id FROM tenant_applications WHERE tenant_id = ? AND property_id = ?
       AND status NOT IN ('rejected','withdrawn') LIMIT 1`,
  )
    .bind(tenant.id, propertyId)
    .first<Row>();
  if (existing) {
    return jsonError('APPLICATION_EXISTS', 'You already have an active application for this property.', 409, request, env);
  }
  const unitId = str(body.unitId ?? body.unit_id, 60);
  if (unitId) {
    const unit = await env.DB.prepare('SELECT id FROM property_units WHERE id = ? AND property_id = ?')
      .bind(unitId, propertyId)
      .first<Row>();
    if (!unit) return jsonError('INVALID_UNIT', 'Unit does not belong to this property.', 400, request, env);
  }
  const id = crypto.randomUUID();
  const now = nowIso();
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO tenant_applications
         (id, tenant_id, property_id, unit_id, desired_move_in, occupants, employment_info, income_declared, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?)`,
    ).bind(
      id,
      tenant.id,
      propertyId,
      unitId,
      isDate(body.desiredMoveIn as string) ? body.desiredMoveIn : str(body.desiredMoveIn, 20),
      Math.max(1, intOrNull(body.occupants) ?? 1),
      str(body.employmentInfo ?? body.employment_info, 1000),
      intOrNull(body.incomeDeclared ?? body.income_declared),
      str(body.notes, 1000),
      now,
      now,
    ),
  ];
  const references = Array.isArray(body.references) ? body.references.slice(0, 5) : [];
  for (const ref of references) {
    if (!ref || typeof ref !== 'object') continue;
    const r = ref as Record<string, unknown>;
    const name = str(r.name, 120);
    if (!name) continue;
    statements.push(
      env.DB.prepare(
        `INSERT INTO application_references (id, application_id, tenant_id, name, relationship, phone, email, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        id,
        tenant.id,
        name,
        str(r.relationship, 80),
        str(r.phone, 30),
        str(r.email, 254),
        now,
      ),
    );
  }
  await env.DB.batch(statements);
  await notify(env, {
    userId: String(property.owner_id),
    template: 'new_application',
    title: 'New tenant application',
    body: `${tenant.full_name} applied for ${property.name}.`,
    data: { applicationId: id, propertyId },
  });
  return jsonOk({ id, status: 'submitted' }, request, env, 201);
}

export async function listApplicationsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (isStaff(ctx)) {
    // all
  } else if (ctx.roles.includes('owner') || ctx.roles.includes('host')) {
    where.push('p.owner_id = ?');
    binds.push(ctx.userId);
  } else {
    const tenant = await env.DB.prepare('SELECT id FROM tenants WHERE user_id = ? LIMIT 1').bind(ctx.userId).first<Row>();
    if (!tenant) return jsonOk({ results: [], total: 0, page, pageSize }, request, env);
    where.push('a.tenant_id = ?');
    binds.push(tenant.id);
  }
  const status = str(url.searchParams.get('status'), 40);
  if (status) {
    where.push('a.status = ?');
    binds.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT a.*, p.name AS property_name, p.owner_id, t.full_name AS tenant_name, t.tenant_number
     FROM tenant_applications a
     JOIN properties p ON p.id = a.property_id
     JOIN tenants t ON t.id = a.tenant_id
     ${whereSql}
     ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  return jsonOk({ results: rows.results ?? [], page, pageSize }, request, env);
}

export async function updateApplicationRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const application = await env.DB.prepare(
    `SELECT a.*, p.owner_id, p.name AS property_name FROM tenant_applications a
     JOIN properties p ON p.id = a.property_id WHERE a.id = ?`,
  )
    .bind(id)
    .first<Row>();
  if (!application) return jsonError('NOT_FOUND', 'Application not found.', 404, request, env);
  if (!isStaff(ctx) && application.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this application.', 403, request, env);
  }
  const status = str(body.status, 40);
  const allowed = ['submitted', 'under_review', 'awaiting_information', 'approved', 'rejected', 'withdrawn'];
  if (!status || !allowed.includes(status)) {
    return jsonError('INVALID_STATUS', 'Choose a valid application status.', 400, request, env);
  }
  const rejectionReason = str(body.rejectionReason ?? body.rejection_reason, 1000);
  if (status === 'rejected' && !rejectionReason) {
    return jsonError('REASON_REQUIRED', 'A rejection reason is required.', 400, request, env);
  }
  const now = nowIso();
  await env.DB.prepare(
    `UPDATE tenant_applications SET status = ?, rejection_reason = ?, notes = COALESCE(?, notes),
       reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(status, status === 'rejected' ? rejectionReason : null, str(body.notes, 1000), ctx.userId, now, now, id)
    .run();
  if (status === 'approved' || status === 'rejected') {
    await env.DB.prepare(`UPDATE tenants SET status = ?, updated_at = ? WHERE id = ? AND status IN ('applicant','screening')`)
      .bind(status === 'approved' ? 'approved' : 'applicant', now, application.tenant_id)
      .run();
  }
  const tenantAccount = await env.DB.prepare('SELECT user_id FROM tenants WHERE id = ?').bind(application.tenant_id).first<Row>();
  await notify(env, {
    userId: tenantAccount?.user_id ? String(tenantAccount.user_id) : null,
    template: 'application_status',
    title: `Application ${status.replace(/_/g, ' ')}`,
    body: status === 'rejected'
      ? `Your application for ${application.property_name} was not approved. Reason: ${rejectionReason}`
      : `Your application for ${application.property_name} is now ${status.replace(/_/g, ' ')}.`,
    data: { applicationId: id },
  });
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'application.status_changed',
    entityType: 'tenant_application',
    entityId: id,
    before: { status: application.status },
    after: { status },
    metadata: { rejectionReason },
  });
  return jsonOk({ id, status }, request, env);
}

// ---------------------------------------------------------------------------
// Leases
// ---------------------------------------------------------------------------

function nextPeriod(start: string, frequency: string): { end: string; next: string } {
  const date = new Date(`${start}T00:00:00Z`);
  const months = frequency === 'quarterly' ? 3 : frequency === 'semi_annual' ? 6 : frequency === 'annual' ? 12 : 1;
  const endDate = new Date(date);
  endDate.setUTCMonth(endDate.getUTCMonth() + months);
  endDate.setUTCDate(endDate.getUTCDate() - 1);
  const nextStart = new Date(date);
  nextStart.setUTCMonth(nextStart.getUTCMonth() + months);
  return { end: endDate.toISOString().slice(0, 10), next: nextStart.toISOString().slice(0, 10) };
}

function dueDateFor(periodStart: string, dueDay: number): string {
  const year = periodStart.slice(0, 4);
  const month = periodStart.slice(5, 7);
  const day = String(Math.min(28, Math.max(1, dueDay))).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function createLeaseRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const tenantId = str(body.tenantId ?? body.tenant_id, 60);
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  const unitId = str(body.unitId ?? body.unit_id, 60);
  const startDate = str(body.startDate ?? body.start_date, 10);
  const endDate = str(body.endDate ?? body.end_date, 10);
  const rentAmount = intOrNull(body.rentAmount ?? body.rent_amount);
  const frequency = str(body.billingFrequency ?? body.billing_frequency, 20) ?? 'monthly';

  if (!tenantId || !propertyId) return jsonError('INVALID_INPUT', 'tenantId and propertyId are required.', 400, request, env);
  if (rentAmount === null || rentAmount < 0) return jsonError('INVALID_RENT', 'A valid rent amount is required.', 400, request, env);
  if (!isDate(startDate) || !isDate(endDate) || endDate <= startDate) {
    return jsonError('INVALID_DATES', 'Enter a valid lease start and end date.', 400, request, env);
  }
  if (!['monthly', 'quarterly', 'semi_annual', 'annual'].includes(frequency)) {
    return jsonError('INVALID_FREQUENCY', 'Invalid billing frequency.', 400, request, env);
  }
  const property = await getProperty(env, propertyId);
  if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  if (!canManageProperty(ctx, property)) return jsonError('FORBIDDEN', 'You do not have access to this property.', 403, request, env);
  if (property.rental_model === 'short_term') {
    return jsonError('INVALID_PROPERTY', 'Short-stay properties cannot have long-term leases.', 400, request, env);
  }
  const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first<Row>();
  if (!tenant) return jsonError('NOT_FOUND', 'Tenant not found.', 404, request, env);
  if (unitId) {
    const unit = await env.DB.prepare('SELECT * FROM property_units WHERE id = ? AND property_id = ?')
      .bind(unitId, propertyId)
      .first<Row>();
    if (!unit) return jsonError('INVALID_UNIT', 'Unit does not belong to this property.', 400, request, env);
    if (unit.status === 'occupied') {
      return jsonError('UNIT_OCCUPIED', 'This unit already has an active tenancy.', 409, request, env);
    }
    const active = await env.DB.prepare(
      `SELECT id FROM leases WHERE unit_id = ? AND status IN ('active','pending_signature') LIMIT 1`,
    )
      .bind(unitId)
      .first<Row>();
    if (active) return jsonError('UNIT_ALLOCATED', 'This unit is already allocated to another tenancy.', 409, request, env);
  }

  const id = crypto.randomUUID();
  const agreementNumber = referenceNumber('LEASE');
  const now = nowIso();
  const dueDay = Math.min(28, Math.max(1, intOrNull(body.dueDay ?? body.due_day) ?? 1));
  const grace = Math.max(0, intOrNull(body.gracePeriodDays ?? body.grace_period_days) ?? 5);
  const depositAmount = Math.max(0, intOrNull(body.depositAmount ?? body.deposit_amount) ?? 0);
  const penaltyRateBp = Math.max(0, intOrNull(body.penaltyRateBp ?? body.penalty_rate_bp) ?? 0);
  const lease = {
    agreement_number: agreementNumber,
    tenant_id: tenantId,
    property_id: propertyId,
    unit_id: unitId,
    owner_id: property.owner_id,
    rent_amount: rentAmount,
    billing_frequency: frequency,
    start_date: startDate,
    end_date: endDate,
    due_day: dueDay,
    grace_period_days: grace,
    deposit_amount: depositAmount,
    penalty_rate_bp: penaltyRateBp,
    utilities: body.utilities ?? [],
    terms: body.terms ?? {},
  };

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO leases
         (id, agreement_number, tenant_id, property_id, unit_id, owner_id, rent_amount, currency,
          billing_frequency, start_date, end_date, due_day, grace_period_days, deposit_amount,
          penalty_rate_bp, utilities_json, terms_json, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'UGX', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
    ).bind(
      id,
      agreementNumber,
      tenantId,
      propertyId,
      unitId,
      property.owner_id,
      rentAmount,
      frequency,
      startDate,
      endDate,
      dueDay,
      grace,
      depositAmount,
      penaltyRateBp,
      JSON.stringify(lease.utilities),
      JSON.stringify(lease.terms),
      ctx.userId,
      now,
      now,
    ),
    env.DB.prepare(
      `INSERT INTO lease_versions (id, lease_id, version, changes_json, snapshot_json, created_by, created_at)
       VALUES (?, ?, 1, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), id, JSON.stringify({ created: true }), JSON.stringify(lease), ctx.userId, now),
    env.DB.prepare(
      `INSERT INTO lease_events (id, lease_id, event_type, description, actor_id, created_at)
       VALUES (?, ?, 'created', ?, ?, ?)`,
    ).bind(crypto.randomUUID(), id, `Lease ${agreementNumber} created`, ctx.userId, now),
  ]);

  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'lease.created',
    entityType: 'lease',
    entityId: id,
    after: { agreementNumber, tenantId, propertyId, unitId, rentAmount, frequency },
  });

  // Create the deposit ledger entry if the lease requires a deposit.
  if (depositAmount > 0) {
    await env.DB.prepare(
      `INSERT INTO deposits
         (id, deposit_reference, deposit_type, tenant_id, property_id, unit_id, lease_id, payer_user_id,
          amount_required, status, purpose, created_at, updated_at)
       VALUES (?, ?, 'lease', ?, ?, ?, ?, ?, ?, 'pending', 'Tenancy security deposit', ?, ?)`,
    )
      .bind(crypto.randomUUID(), referenceNumber('DEP'), tenantId, propertyId, unitId, id, tenant.user_id ?? null, depositAmount, now, now)
      .run();
  }

  return jsonOk({ id, agreementNumber, status: 'draft' }, request, env, 201);
}

export async function listLeasesRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (isStaff(ctx)) {
    // all
  } else if (ctx.roles.includes('owner') || ctx.roles.includes('host')) {
    where.push('l.owner_id = ?');
    binds.push(ctx.userId);
  } else {
    const tenant = await env.DB.prepare('SELECT id FROM tenants WHERE user_id = ? LIMIT 1').bind(ctx.userId).first<Row>();
    if (!tenant) return jsonOk({ results: [], total: 0, page, pageSize }, request, env);
    where.push('l.tenant_id = ?');
    binds.push(tenant.id);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT l.*, p.name AS property_name, p.town_name, p.district, u.unit_number, t.full_name AS tenant_name, t.tenant_number,
            (SELECT COALESCE(SUM(CASE WHEN rs.status IN ('due','partially_paid','overdue') THEN rs.amount_due - rs.amount_paid ELSE 0 END), 0)
               FROM rent_schedules rs WHERE rs.lease_id = l.id) AS outstanding_rent
     FROM leases l
     JOIN properties p ON p.id = l.property_id
     LEFT JOIN property_units u ON u.id = l.unit_id
     JOIN tenants t ON t.id = l.tenant_id
     ${whereSql}
     ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  return jsonOk({ results: rows.results ?? [], page, pageSize }, request, env);
}

async function loadLeaseScoped(env: Env, id: string, ctx: AuthContext): Promise<Row | null> {
  const lease = await env.DB.prepare(
    `SELECT l.*, p.name AS property_name, t.full_name AS tenant_name, t.user_id AS tenant_user_id
     FROM leases l JOIN properties p ON p.id = l.property_id JOIN tenants t ON t.id = l.tenant_id
     WHERE l.id = ?`,
  )
    .bind(id)
    .first<Row>();
  if (!lease) return null;
  if (isStaff(ctx) || lease.owner_id === ctx.userId) return lease;
  if (lease.tenant_user_id && lease.tenant_user_id === ctx.userId) return lease;
  return null;
}

export async function leaseDetailRoute(env: Env, id: string, request: Request, ctx: AuthContext): Promise<Response> {
  const lease = await loadLeaseScoped(env, id, ctx);
  if (!lease) return jsonError('NOT_FOUND', 'Lease not found.', 404, request, env);
  if (!isStaff(ctx) && lease.owner_id !== ctx.userId && lease.tenant_user_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this lease.', 403, request, env);
  }
  const [events, versions, schedules, deposits] = await Promise.all([
    env.DB.prepare('SELECT * FROM lease_events WHERE lease_id = ? ORDER BY created_at DESC').bind(id).all<Row>(),
    env.DB.prepare('SELECT id, version, changes_json, created_by, created_at FROM lease_versions WHERE lease_id = ? ORDER BY version DESC').bind(id).all<Row>(),
    env.DB.prepare('SELECT * FROM rent_schedules WHERE lease_id = ? ORDER BY period_start').bind(id).all<Row>(),
    env.DB.prepare('SELECT * FROM deposits WHERE lease_id = ? ORDER BY created_at DESC').bind(id).all<Row>(),
  ]);
  return jsonOk(
    {
      lease,
      events: events.results ?? [],
      versions: versions.results ?? [],
      schedules: schedules.results ?? [],
      deposits: deposits.results ?? [],
    },
    request,
    env,
  );
}

export async function updateLeaseRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const lease = await env.DB.prepare('SELECT * FROM leases WHERE id = ?').bind(id).first<Row>();
  if (!lease) return jsonError('NOT_FOUND', 'Lease not found.', 404, request, env);
  if (!isStaff(ctx) && lease.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this lease.', 403, request, env);
  }

  const action = str(body.action, 40) ?? 'update';
  const now = nowIso();
  const next: Row = { ...lease };
  let eventType = 'updated';
  let eventDescription = 'Lease updated';

  if (action === 'activate') {
    if (lease.status === 'active') return jsonError('ALREADY_ACTIVE', 'Lease is already active.', 409, request, env);
    if (!['draft', 'pending_signature'].includes(String(lease.status))) {
      return jsonError('INVALID_STATE', 'Only draft or pending leases can be activated.', 400, request, env);
    }
    if (lease.unit_id) {
      const unitLease = await env.DB.prepare(
        `SELECT id, agreement_number FROM leases WHERE unit_id = ? AND status = 'active' AND id <> ? LIMIT 1`,
      )
        .bind(lease.unit_id, id)
        .first<Row>();
      if (unitLease) {
        return jsonError('UNIT_ALLOCATED', `This unit already has an active lease (${unitLease.agreement_number}).`, 409, request, env);
      }
    }
    next.status = 'active';
    next.signed_at = lease.signed_at ?? now;
    eventType = 'activated';
    eventDescription = 'Lease activated';
  } else if (action === 'renew') {
    if (lease.status !== 'active') return jsonError('INVALID_STATE', 'Only active leases can be renewed.', 400, request, env);
    const newEnd = str(body.endDate ?? body.end_date, 10);
    if (!isDate(newEnd) || newEnd <= String(lease.end_date)) {
      return jsonError('INVALID_DATE', 'New end date must be after the current end date.', 400, request, env);
    }
    next.end_date = newEnd;
    if (body.rentAmount !== undefined || body.rent_amount !== undefined) {
      const newRent = intOrNull(body.rentAmount ?? body.rent_amount);
      if (newRent === null || newRent < 0) return jsonError('INVALID_RENT', 'Invalid rent amount.', 400, request, env);
      next.rent_amount = newRent;
    }
    eventType = 'renewed';
    eventDescription = `Lease renewed to ${newEnd}`;
  } else if (action === 'terminate') {
    next.status = 'terminated';
    next.terminated_at = now;
    next.termination_reason = str(body.reason, 1000);
    eventType = 'terminated';
    eventDescription = `Lease terminated${next.termination_reason ? `: ${next.termination_reason}` : ''}`;
  } else if (action === 'submit_for_signature') {
    next.status = 'pending_signature';
    eventType = 'sent_for_signature';
    eventDescription = 'Lease sent for signature';
  } else if (action === 'update') {
    for (const field of ['rent_amount', 'deposit_amount', 'penalty_rate_bp', 'due_day', 'grace_period_days']) {
      const camel = field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
      if (body[field] !== undefined || body[camel] !== undefined) {
        const value = intOrNull(body[field] ?? body[camel]);
        if (value === null || value < 0) return jsonError('INVALID_INPUT', `Invalid value for ${field}.`, 400, request, env);
        next[field] = value;
      }
    }
    for (const field of ['end_date', 'start_date', 'billing_frequency', 'utilities_json', 'terms_json']) {
      const camel = field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
      if (body[field] !== undefined || body[camel] !== undefined) {
        next[field] = body[field] ?? body[camel];
      }
    }
    if (body.utilities !== undefined) next.utilities_json = JSON.stringify(body.utilities);
    if (body.terms !== undefined) next.terms_json = JSON.stringify(body.terms);
    eventType = 'amended';
    eventDescription = str(body.reason, 500) ?? 'Lease terms amended';
  } else {
    return jsonError('INVALID_ACTION', 'Unknown lease action.', 400, request, env);
  }

  const versionRow = await env.DB.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM lease_versions WHERE lease_id = ?')
    .bind(id)
    .first<{ v: number }>();
  const version = Number(versionRow?.v ?? 0) + 1;

  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      `UPDATE leases SET rent_amount = ?, end_date = ?, status = ?, signed_at = ?, terminated_at = ?,
         termination_reason = ?, deposit_amount = ?, penalty_rate_bp = ?, due_day = ?, grace_period_days = ?,
         billing_frequency = ?, utilities_json = ?, terms_json = ?, updated_at = ? WHERE id = ?`,
    ).bind(
      next.rent_amount,
      next.end_date,
      next.status,
      next.signed_at ?? null,
      next.terminated_at ?? null,
      next.termination_reason ?? null,
      next.deposit_amount,
      next.penalty_rate_bp,
      next.due_day,
      next.grace_period_days,
      next.billing_frequency,
      next.utilities_json,
      next.terms_json,
      now,
      id,
    ),
    env.DB.prepare(
      `INSERT INTO lease_versions (id, lease_id, version, changes_json, snapshot_json, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      id,
      version,
      JSON.stringify({ previous: { rent_amount: lease.rent_amount, end_date: lease.end_date, status: lease.status }, next: { rent_amount: next.rent_amount, end_date: next.end_date, status: next.status } }),
      JSON.stringify({ rent_amount: next.rent_amount, end_date: next.end_date, billing_frequency: next.billing_frequency, terms: next.terms_json }),
      ctx.userId,
      now,
    ),
    env.DB.prepare(
      `INSERT INTO lease_events (id, lease_id, event_type, description, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), id, eventType, eventDescription, ctx.userId, now),
  ];

  if (next.status === 'active' && lease.status !== 'active') {
    if (next.unit_id) {
      statements.push(env.DB.prepare(`UPDATE property_units SET status = 'occupied', updated_at = ? WHERE id = ?`).bind(now, next.unit_id));
    }
    statements.push(env.DB.prepare(`UPDATE tenants SET status = 'active', updated_at = ? WHERE id = ?`).bind(now, next.tenant_id));
  }
  if (next.status === 'terminated' || next.status === 'expired') {
    if (next.unit_id) {
      statements.push(
        env.DB.prepare(`UPDATE property_units SET status = 'available', updated_at = ? WHERE id = ? AND status = 'occupied'`).bind(now, next.unit_id),
      );
    }
    statements.push(
      env.DB.prepare(`UPDATE tenants SET status = 'moved_out', updated_at = ? WHERE id = ?`).bind(now, next.tenant_id),
    );
  }

  await env.DB.batch(statements);

  const tenantAccount = await env.DB.prepare('SELECT user_id FROM tenants WHERE id = ?').bind(next.tenant_id).first<Row>();
  await notify(env, {
    userId: tenantAccount?.user_id ? String(tenantAccount.user_id) : null,
    template: 'lease_update',
    title: `Tenancy ${eventType}`,
    body: eventDescription,
    data: { leaseId: id },
  });
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: `lease.${eventType}`,
    entityType: 'lease',
    entityId: id,
    before: { status: lease.status, rent_amount: lease.rent_amount, end_date: lease.end_date },
    after: { status: next.status, rent_amount: next.rent_amount, end_date: next.end_date },
  });

  const updated = await env.DB.prepare('SELECT * FROM leases WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

export async function generateScheduleRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const lease = await env.DB.prepare('SELECT * FROM leases WHERE id = ?').bind(id).first<Row>();
  if (!lease) return jsonError('NOT_FOUND', 'Lease not found.', 404, request, env);
  if (!isStaff(ctx) && lease.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this lease.', 403, request, env);
  }
  if (!['active', 'pending_signature'].includes(String(lease.status))) {
    return jsonError('INVALID_STATE', 'Activate the lease before generating a rent schedule.', 400, request, env);
  }
  const body = (await readJson(request)) ?? {};
  const createInvoices = body.createInvoices !== false;

  const statements: D1PreparedStatement[] = [];
  const generated: Array<{ periodStart: string; dueDate: string; amount: number; invoiceId?: string }> = [];
  let cursor = String(lease.start_date);
  let safety = 0;
  while (cursor <= String(lease.end_date) && safety < 240) {
    safety += 1;
    const { end, next } = nextPeriod(cursor, String(lease.billing_frequency));
    const periodEnd = end > String(lease.end_date) ? String(lease.end_date) : end;
    const dueDate = dueDateFor(cursor, Number(lease.due_day ?? 1));
    const amount = Number(lease.rent_amount);
    const now = nowIso();
    const scheduleId = crypto.randomUUID();
    statements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO rent_schedules
           (id, lease_id, period_start, period_end, due_date, amount_due, amount_paid, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      ).bind(scheduleId, id, cursor, periodEnd, dueDate, amount, dueDate <= now.slice(0, 10) ? 'due' : 'upcoming', now, now),
    );
    generated.push({ periodStart: cursor, dueDate, amount });
    if (next <= cursor) break;
    cursor = next;
  }
  if (statements.length > 0) await env.DB.batch(statements);

  let invoiceCount = 0;
  if (createInvoices) {
    const rules = await loadRules(env);
    const rows = await env.DB.prepare(
      `SELECT * FROM rent_schedules WHERE lease_id = ? AND invoice_id IS NULL ORDER BY period_start`,
    )
      .bind(id)
      .all<Row>();
    for (const schedule of rows.results ?? []) {
      const items = [
        {
          itemType: 'rent',
          description: `Rent for ${schedule.period_start} to ${schedule.period_end}`,
          quantity: 1,
          unitAmount: Number(schedule.amount_due),
        },
      ];
      const invoice = await createInvoice(env, {
        invoiceType: 'rent',
        tenantId: String(lease.tenant_id),
        ownerId: String(lease.owner_id),
        leaseId: id,
        propertyId: String(lease.property_id),
        payerUserId: null,
        dueDate: String(schedule.due_date),
        notes: `Rent ${schedule.period_start} to ${schedule.period_end}`,
        sourceKey: `rent:${schedule.id}`,
        pricingSnapshot: snapshotRules(rules),
        items,
        createdBy: ctx.userId,
      });
      await env.DB.prepare('UPDATE rent_schedules SET invoice_id = ?, updated_at = ? WHERE id = ?')
        .bind(invoice.id, nowIso(), schedule.id)
        .run();
      invoiceCount += 1;
    }
  }

  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'lease.schedule_generated',
    entityType: 'lease',
    entityId: id,
    metadata: { periods: generated.length, invoices: invoiceCount },
  });
  return jsonOk({ leaseId: id, periods: generated.length, invoices: invoiceCount, schedule: generated }, request, env);
}

// ---------------------------------------------------------------------------
// Automated rent billing run
// ---------------------------------------------------------------------------

export async function runRentBillingRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin', 'operations_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = (await readJson(request)) ?? {};
  const asOf = isDate(body.asOf as string) ? String(body.asOf) : todayDate();
  const rules = await loadRules(env);

  // Mark overdue schedules and apply late penalties where configured.
  const overdue = await env.DB.prepare(
    `SELECT rs.*, l.grace_period_days, l.tenant_id, l.owner_id, l.property_id, l.rent_amount, l.penalty_rate_bp
     FROM rent_schedules rs JOIN leases l ON l.id = rs.lease_id
     WHERE rs.status IN ('due','upcoming','partially_paid') AND l.status = 'active'
       AND date(rs.due_date, '+' || l.grace_period_days || ' days') < ?`,
  )
    .bind(asOf)
    .all<Row>();
  let overdueCount = 0;
  for (const schedule of overdue.results ?? []) {
    overdueCount += 1;
    await env.DB.prepare(`UPDATE rent_schedules SET status = 'overdue', updated_at = ? WHERE id = ? AND status <> 'paid'`)
      .bind(nowIso(), schedule.id)
      .run();
    if (schedule.invoice_id) {
      await env.DB.prepare(`UPDATE invoices SET status = 'overdue', updated_at = ? WHERE id = ? AND status IN ('issued','partially_paid')`)
        .bind(nowIso(), schedule.invoice_id)
        .run();
    }
    const tenantAccount = await env.DB.prepare('SELECT user_id FROM tenants WHERE id = ?').bind(schedule.tenant_id).first<Row>();
    await notify(env, {
      userId: tenantAccount?.user_id ? String(tenantAccount.user_id) : null,
      template: 'rent_overdue',
      title: 'Rent overdue',
      body: `Rent for ${schedule.period_start} is overdue. Please pay UGX ${Number(schedule.amount_due - schedule.amount_paid).toLocaleString()}.`,
      data: { scheduleId: schedule.id, invoiceId: schedule.invoice_id },
    });
    // Late penalty invoice (once per schedule via source_key).
    if (Number(schedule.penalty_rate_bp) > 0) {
      const overdueAmount = Number(schedule.amount_due) - Number(schedule.amount_paid);
      const penalty = Math.round((overdueAmount * Number(schedule.penalty_rate_bp)) / 10000);
      if (penalty > 0) {
        const existingPenalty = await env.DB.prepare('SELECT id FROM invoices WHERE source_key = ? LIMIT 1')
          .bind(`penalty:${schedule.id}`)
          .first<Row>();
        if (!existingPenalty) {
          await createInvoice(env, {
            invoiceType: 'penalty',
            tenantId: String(schedule.tenant_id),
            ownerId: String(schedule.owner_id),
            leaseId: String(schedule.lease_id),
            propertyId: String(schedule.property_id),
            dueDate: asOf,
            notes: `Late payment penalty for ${schedule.period_start}`,
            sourceKey: `penalty:${schedule.id}`,
            pricingSnapshot: { rule: 'rent_late_penalty', rate_bp: schedule.penalty_rate_bp, snapshot: snapshotRules(rules) },
            items: [{ itemType: 'penalty', description: `Late rent penalty (${schedule.period_start})`, unitAmount: penalty }],
            createdBy: ctx.userId,
          });
        }
      }
    }
  }

  // Generate invoices for due schedules that do not have one yet.
  const due = await env.DB.prepare(
    `SELECT rs.*, l.tenant_id, l.owner_id, l.property_id
     FROM rent_schedules rs JOIN leases l ON l.id = rs.lease_id
     WHERE l.status = 'active' AND rs.invoice_id IS NULL AND rs.due_date <= ? AND rs.status IN ('upcoming','due')
     ORDER BY rs.due_date`,
  )
    .bind(addDays(asOf, 7))
    .all<Row>();
  let invoicesCreated = 0;
  for (const schedule of due.results ?? []) {
    const invoice = await createInvoice(env, {
      invoiceType: 'rent',
      tenantId: String(schedule.tenant_id),
      ownerId: String(schedule.owner_id),
      leaseId: String(schedule.lease_id),
      propertyId: String(schedule.property_id),
      dueDate: String(schedule.due_date),
      notes: `Rent ${schedule.period_start} to ${schedule.period_end}`,
      sourceKey: `rent:${schedule.id}`,
      pricingSnapshot: snapshotRules(rules),
      items: [
        {
          itemType: 'rent',
          description: `Rent for ${schedule.period_start} to ${schedule.period_end}`,
          unitAmount: Number(schedule.amount_due),
        },
      ],
      createdBy: ctx.userId,
    });
    await env.DB.prepare(`UPDATE rent_schedules SET invoice_id = ?, status = CASE WHEN status = 'upcoming' THEN 'due' ELSE status END, updated_at = ? WHERE id = ?`)
      .bind(invoice.id, nowIso(), schedule.id)
      .run();
    invoicesCreated += 1;
    const tenantAccount = await env.DB.prepare('SELECT user_id FROM tenants WHERE id = ?').bind(schedule.tenant_id).first<Row>();
    await notify(env, {
      userId: tenantAccount?.user_id ? String(tenantAccount.user_id) : null,
      template: 'rent_due',
      title: 'Rent invoice ready',
      body: `Rent of UGX ${Number(schedule.amount_due).toLocaleString()} is due on ${schedule.due_date}.`,
      data: { invoiceId: invoice.id, scheduleId: schedule.id },
    });
  }

  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'billing.rent_run',
    metadata: { asOf, overdueCount, invoicesCreated },
  });
  return jsonOk({ asOf, overdueSchedules: overdueCount, invoicesCreated }, request, env);
}

// ---------------------------------------------------------------------------
// Tenant fee invoices (configurable charges)
// ---------------------------------------------------------------------------

export async function createTenantFeeInvoiceRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const code = str(body.feeCode ?? body.fee_code, 60);
  const feeMap: Record<string, string> = {
    booking_reservation: 'tenant_booking_reservation',
    tenancy_agreement: 'tenant_tenancy_agreement',
    viewing: 'tenant_viewing',
  };
  const ruleCode = code ? feeMap[code] ?? code : null;
  if (!ruleCode) return jsonError('INVALID_FEE', 'feeCode is required.', 400, request, env);
  const rules = await loadRules(env);
  const rule = rules.get(ruleCode);
  if (!rule) return jsonError('NOT_FOUND', 'Billing rule not found.', 404, request, env);
  if (!rule.is_active || rule.charge_type === 'free') {
    return jsonError('FEE_NOT_PAYABLE', 'This service is currently free.', 400, request, env);
  }
  // Optional viewing fee requires the tenant to request it explicitly.
  if (rule.is_optional && !bool(body.requested)) {
    return jsonError('REQUEST_REQUIRED', 'This optional fee must be requested explicitly.', 400, request, env);
  }
  const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE user_id = ? LIMIT 1').bind(ctx.userId).first<Row>();
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  const idempotencyRef = str(body.reference, 100);
  const sourceKey = idempotencyRef ? `tenant_fee:${ruleCode}:${idempotencyRef}` : null;
  const amount = fixedRule(rules, ruleCode);
  const invoice = await createInvoice(env, {
    invoiceType: 'tenant_fee',
    tenantId: tenant ? String(tenant.id) : null,
    propertyId,
    payerUserId: ctx.userId,
    dueDate: todayDate(),
    notes: rule.label,
    sourceKey,
    pricingSnapshot: { rule: ruleCode, ruleValue: rule.value, snapshot: snapshotRules(rules) },
    items: [{ itemType: 'tenant_fee', description: rule.label, unitAmount: amount }],
  });
  return jsonOk(
    { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, amount, rule: { code: ruleCode, label: rule.label, charge_type: rule.charge_type, value: rule.value } },
    request,
    env,
    invoice.created ? 201 : 200,
  );
}

// ---------------------------------------------------------------------------
// Management agreements and commissions
// ---------------------------------------------------------------------------

export async function createAgreementRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'property_manager', 'finance_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const type = str(body.agreementType ?? body.agreement_type, 40);
  const allowed = ['tenant_placement', 'rent_collection', 'full_management', 'featured_listing', 'inspection', 'photography'];
  if (!type || !allowed.includes(type)) {
    return jsonError('INVALID_TYPE', 'Choose a valid agreement type.', 400, request, env);
  }
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  if (propertyId) {
    const property = await getProperty(env, propertyId);
    if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
    if (!isStaff(ctx) && property.owner_id !== ctx.userId) {
      return jsonError('FORBIDDEN', 'You do not have access to this property.', 403, request, env);
    }
  }
  // Owner must explicitly agree. Staff cannot force an agreement rate on an owner.
  const ownerAgreed = isStaff(ctx) ? bool(body.ownerAgreed) : true;
  if (!ownerAgreed) return jsonError('OWNER_CONSENT_REQUIRED', 'The owner must explicitly agree to the management agreement.', 400, request, env);

  let rateBp = intOrNull(body.rateBp ?? body.rate_bp);
  let fixedFee = intOrNull(body.fixedFee ?? body.fixed_fee);
  const rules = await loadRules(env);
  const defaultCode: Record<string, string> = {
    tenant_placement: 'commission_tenant_placement',
    rent_collection: 'commission_rent_collection',
    full_management: 'commission_full_management',
    featured_listing: 'owner_featured_listing',
    inspection: 'owner_property_inspection',
  };
  if (rateBp === null && fixedFee === null) {
    const rule = rules.get(defaultCode[type]);
    if (rule?.charge_type === 'percent') rateBp = rule.value;
    else fixedFee = rule?.value ?? fixedRule(rules, defaultCode[type]);
  }
  rateBp = Math.max(0, Math.min(10000, rateBp ?? 0));
  fixedFee = Math.max(0, fixedFee ?? 0);
  const effectiveFrom = isDate(body.effectiveFrom as string) ? String(body.effectiveFrom) : todayDate();
  const id = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO management_agreements
       (id, owner_id, property_id, agreement_type, rate_bp, fixed_fee, effective_from, effective_to,
        status, agreed_by_owner_at, document_url, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      ctx.userId,
      propertyId,
      type,
      rateBp,
      fixedFee,
      effectiveFrom,
      isDate(body.effectiveTo as string) ? String(body.effectiveTo) : null,
      now,
      str(body.documentUrl ?? body.document_url, 500),
      str(body.notes, 1000),
      now,
      now,
    )
    .run();
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'management_agreement.created',
    entityType: 'management_agreement',
    entityId: id,
    after: { type, propertyId, rateBp, fixedFee, effectiveFrom, ownerAgreedAt: now },
  });
  return jsonOk({ id, agreementType: type, rateBp, fixedFee, status: 'active', effectiveFrom }, request, env, 201);
}

export async function listAgreementsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push('a.owner_id = ?');
    binds.push(ctx.userId);
  }
  const propertyId = str(url.searchParams.get('propertyId'), 60);
  if (propertyId) {
    where.push('a.property_id = ?');
    binds.push(propertyId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT a.*, p.name AS property_name FROM management_agreements a
     LEFT JOIN properties p ON p.id = a.property_id ${whereSql}
     ORDER BY a.created_at DESC`,
  )
    .bind(...binds)
    .all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

export async function updateAgreementRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['property_manager', 'finance_admin', 'super_admin', 'owner']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const agreement = await env.DB.prepare('SELECT * FROM management_agreements WHERE id = ?').bind(id).first<Row>();
  if (!agreement) return jsonError('NOT_FOUND', 'Agreement not found.', 404, request, env);
  if (!isStaff(ctx) && agreement.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this agreement.', 403, request, env);
  }
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const status = body.status !== undefined ? String(body.status) : null;
  if (status && !['pending', 'active', 'terminated'].includes(status)) {
    return jsonError('INVALID_STATUS', 'Invalid agreement status.', 400, request, env);
  }
  const rateBp = body.rateBp !== undefined || body.rate_bp !== undefined ? Math.max(0, Math.min(10000, intOrNull(body.rateBp ?? body.rate_bp) ?? 0)) : agreement.rate_bp;
  await env.DB.prepare(
    `UPDATE management_agreements SET status = COALESCE(?, status), rate_bp = ?, fixed_fee = COALESCE(?, fixed_fee),
       effective_to = COALESCE(?, effective_to), notes = COALESCE(?, notes), updated_at = ? WHERE id = ?`,
  )
    .bind(
      status,
      rateBp,
      intOrNull(body.fixedFee ?? body.fixed_fee),
      isDate(body.effectiveTo as string) ? String(body.effectiveTo) : null,
      str(body.notes, 1000),
      nowIso(),
      id,
    )
    .run();
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'management_agreement.updated',
    entityType: 'management_agreement',
    entityId: id,
    before: { status: agreement.status, rate_bp: agreement.rate_bp, fixed_fee: agreement.fixed_fee },
    after: { status: status ?? agreement.status, rate_bp: rateBp },
  });
  const updated = await env.DB.prepare('SELECT * FROM management_agreements WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

export async function listCommissionsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push('c.owner_id = ?');
    binds.push(ctx.userId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT c.*, p.name AS property_name FROM commissions c LEFT JOIN properties p ON p.id = c.property_id
     ${whereSql} ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  return jsonOk({ results: rows.results ?? [], page, pageSize }, request, env);
}

// Re-export helper used by other route modules.
export { getProperty, canManageProperty, parseJsonValue, ruleAmount };
