import type { Env } from '../../types/env';
import type { AuthContext } from '../auth';
import { auditLog, isStaff, notify, requireAuth, requireRoles } from '../auth';
import {
  addDays,
  bool,
  intOrNull,
  isDate,
  jsonError,
  jsonOk,
  nowIso,
  parsePagination,
  readJson,
  str,
  todayDate,
} from '../http';
import type { Row } from '../http';
import { createInvoice, referenceNumber } from '../ledger';
import {
  calculateStayQuote,
  cancellationFee,
  loadRules,
  nightsBetween,
  ruleAmount,
  snapshotRules,
  type BillingRuleView,
  type QuoteLine,
} from '../pricing';

function safeJson<T>(value: unknown, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return fallback;
  }
}

async function getProperty(env: Env, id: string): Promise<Row | null> {
  return env.DB.prepare('SELECT * FROM properties WHERE id = ?').bind(id).first<Row>();
}

async function ensureGuest(env: Env, ctx: AuthContext | null, body: Record<string, unknown>): Promise<Row> {
  if (ctx) {
    const existing = await env.DB.prepare('SELECT * FROM guests WHERE user_id = ? LIMIT 1').bind(ctx.userId).first<Row>();
    const fullName = str(body.guestName ?? body.guest_name, 160) ?? existing?.full_name ?? ctx.displayName ?? 'Guest';
    const phone = str(body.guestPhone ?? body.guest_phone, 30) ?? ctx.phone;
    const email = str(body.guestEmail ?? body.guest_email, 254) ?? ctx.email;
    if (existing) {
      await env.DB.prepare(
        `UPDATE guests SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone), email = COALESCE(?, email), updated_at = ? WHERE id = ?`,
      )
        .bind(str(body.guestName ?? body.guest_name, 160), str(body.guestPhone ?? body.guest_phone, 30), str(body.guestEmail ?? body.guest_email, 254), nowIso(), existing.id)
        .run();
      return (await env.DB.prepare('SELECT * FROM guests WHERE id = ?').bind(existing.id).first<Row>()) ?? existing;
    }
    const id = crypto.randomUUID();
    const now = nowIso();
    await env.DB.prepare(
      `INSERT INTO guests (id, user_id, full_name, email, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, ctx.userId, fullName, email, phone, now, now)
      .run();
    return { id, user_id: ctx.userId, full_name: fullName, email, phone };
  }
  const fullName = str(body.guestName ?? body.guest_name, 160) ?? 'Guest';
  const id = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO guests (id, full_name, email, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, fullName, str(body.guestEmail ?? body.guest_email, 254), str(body.guestPhone ?? body.guest_phone, 30), now, now)
    .run();
  return { id, full_name: fullName };
}

function quoteForProperty(env: Env, property: Row, rules: Map<string, BillingRuleView>, body: Record<string, unknown>, discountAmount = 0) {
  const checkIn = String(body.checkIn ?? body.check_in ?? '');
  const checkOut = String(body.checkOut ?? body.check_out ?? '');
  const nights = nightsBetween(checkIn, checkOut);
  return {
    checkIn,
    checkOut,
    nights,
    quote: calculateStayQuote(
      {
        checkIn,
        checkOut,
        adults: Math.max(1, intOrNull(body.adults) ?? 1),
        children: Math.max(0, intOrNull(body.children) ?? 0),
        nightlyRate: Number(property.nightly_rate ?? property.monthly_rate ?? 0),
        weeklyRate: property.weekly_rate ? Number(property.weekly_rate) : null,
        monthlyRate: property.monthly_rate ? Number(property.monthly_rate) : null,
        cleaningFee: Number(property.cleaning_fee ?? 0),
        extraGuestFee: Number(property.extra_guest_fee ?? 0),
        extraGuestThreshold: Number(property.extra_guest_threshold ?? 0),
        lateCheckout: bool(body.lateCheckout ?? body.late_checkout),
        lateCheckoutFee: Number(property.late_checkout_fee ?? 0),
        securityDeposit: Number(property.security_deposit ?? 0),
        discountAmount,
      },
      rules,
    ),
  };
}

async function validationError(
  env: Env,
  property: Row | null,
  body: Record<string, unknown>,
): Promise<{ code: string; message: string } | null> {
  if (!property) return { code: 'NOT_FOUND', message: 'Property not found.' };
  if (property.status !== 'active') return { code: 'NOT_AVAILABLE', message: 'Property is not available for booking.' };
  if (!['short_term', 'both'].includes(String(property.rental_model))) {
    return { code: 'NOT_SHORT_STAY', message: 'This property does not accept short-stay bookings.' };
  }
  if (!property.nightly_rate || Number(property.nightly_rate) <= 0) {
    return { code: 'PRICING_NOT_SET', message: 'Nightly rate is not configured for this property.' };
  }
  const checkIn = String(body.checkIn ?? body.check_in ?? '');
  const checkOut = String(body.checkOut ?? body.check_out ?? '');
  if (!isDate(checkIn) || !isDate(checkOut)) return { code: 'INVALID_DATES', message: 'Enter valid check-in and check-out dates.' };
  if (checkIn < todayDate()) return { code: 'PAST_DATE', message: 'Check-in date cannot be in the past.' };
  if (nightsBetween(checkIn, checkOut) <= 0) return { code: 'INVALID_DATES', message: 'Check-out must be after check-in.' };
  const guests = (intOrNull(body.adults) ?? 1) + (intOrNull(body.children) ?? 0);
  if (property.max_guests && guests > Number(property.max_guests)) {
    return { code: 'CAPACITY_EXCEEDED', message: `This property allows up to ${property.max_guests} guests.` };
  }
  return null;
}

/** Returns overlapping non-cancelled bookings and blocks (excluding self). */
async function overlappingRanges(
  env: Env,
  propertyId: string,
  unitId: string | null,
  checkIn: string,
  checkOut: string,
  excludeBookingId?: string,
): Promise<{ bookings: Row[]; blocks: Row[] }> {
  // A null unit_id means the booking/block applies to the whole property, so
  // it overlaps every unit. A unit booking also overlaps a property block.
  const bookings = await env.DB.prepare(
    `SELECT id, check_in, check_out, status, unit_id FROM bookings
     WHERE property_id = ?
       AND (? IS NULL OR unit_id IS NULL OR COALESCE(unit_id,'') = ?)
       AND status IN ('pending','awaiting_approval','confirmed','checked_in')
       AND check_in < ? AND check_out > ? AND id <> COALESCE(?, '')`,
  )
    .bind(propertyId, unitId, unitId, checkOut, checkIn, excludeBookingId ?? null)
    .all<Row>();
  const blocks = await env.DB.prepare(
    `SELECT id, start_date, end_date, block_type, unit_id FROM room_blocks
     WHERE property_id = ?
       AND (? IS NULL OR unit_id IS NULL OR COALESCE(unit_id,'') = ?)
       AND start_date < ? AND end_date > ?`,
  )
    .bind(propertyId, unitId, unitId, checkOut, checkIn)
    .all<Row>();
  return { bookings: bookings.results ?? [], blocks: blocks.results ?? [] };
}

async function pickUnit(
  env: Env,
  property: Row,
  requestedUnitId: string | null,
  checkIn: string,
  checkOut: string,
): Promise<{ unit: Row | null } | { error: string }> {
  if (requestedUnitId) {
    const unit = await env.DB.prepare('SELECT * FROM property_units WHERE id = ? AND property_id = ?')
      .bind(requestedUnitId, property.id)
      .first<Row>();
    if (!unit) return { error: 'Unit does not belong to this property.' };
    const overlap = await overlappingRanges(env, String(property.id), String(unit.id), checkIn, checkOut);
    if (overlap.bookings.length > 0 || overlap.blocks.length > 0) return { error: 'This unit is not available for the selected dates.' };
    return { unit };
  }
  const units = await env.DB.prepare(
    `SELECT * FROM property_units WHERE property_id = ? AND status IN ('available','reserved') ORDER BY unit_number`,
  )
    .bind(property.id)
    .all<Row>();
  for (const unit of units.results ?? []) {
    const overlap = await overlappingRanges(env, String(property.id), String(unit.id), checkIn, checkOut);
    if (overlap.bookings.length === 0 && overlap.blocks.length === 0) return { unit };
  }
  if ((units.results ?? []).length > 0) {
    return { error: 'No unit is available for the selected dates.' };
  }
  const propertyOverlap = await overlappingRanges(env, String(property.id), null, checkIn, checkOut);
  if (propertyOverlap.bookings.length > 0 || propertyOverlap.blocks.length > 0) {
    return { error: 'Property is not available for the selected dates.' };
  }
  return { unit: null };
}

// ---------------------------------------------------------------------------
// Quote and availability
// ---------------------------------------------------------------------------

export async function quoteRoute(env: Env, request: Request): Promise<Response> {
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  const property = propertyId ? await getProperty(env, propertyId) : null;
  const invalid = await validationError(env, property, body);
  if (invalid) return jsonError(invalid.code, invalid.message, 400, request, env);
  const rules = await loadRules(env);

  let discountAmount = 0;
  let couponCode: string | null = null;
  const code = str(body.couponCode ?? body.coupon_code, 40);
  if (code) {
    const coupon = await env.DB.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1 LIMIT 1').bind(code.toUpperCase()).first<Row>();
    const today = todayDate();
    if (!coupon) return jsonError('INVALID_COUPON', 'Coupon code is not valid.', 400, request, env);
    if (coupon.valid_from && String(coupon.valid_from) > today) return jsonError('INVALID_COUPON', 'Coupon is not yet active.', 400, request, env);
    if (coupon.valid_until && String(coupon.valid_until) < today) return jsonError('INVALID_COUPON', 'Coupon has expired.', 400, request, env);
    if (coupon.max_redemptions && Number(coupon.redemptions) >= Number(coupon.max_redemptions)) {
      return jsonError('COUPON_EXHAUSTED', 'Coupon has reached its limit.', 400, request, env);
    }
    if (coupon.applies_to && !['booking', 'all', 'short_stay'].includes(String(coupon.applies_to))) {
      return jsonError('INVALID_COUPON', 'Coupon does not apply to bookings.', 400, request, env);
    }
    couponCode = String(coupon.code);
    const base = nightsBetween(String(body.checkIn), String(body.checkOut)) * Number(property!.nightly_rate ?? 0);
    discountAmount = coupon.discount_type === 'percent'
      ? ruleAmount(new Map([['c', { id: '', code: 'c', scope: '', label: '', description: null, charge_type: 'percent', value: Number(coupon.value), applies_to: null, currency: 'UGX', is_active: true, is_optional: false, owner_configurable: false, updated_at: '' }]]), 'c', base).amount
      : Math.round(Number(coupon.value));
  }

  const { quote, nights, checkIn, checkOut } = quoteForProperty(env, property!, rules, body, discountAmount);
  return jsonOk(
    {
      propertyId,
      checkIn,
      checkOut,
      nights,
      adults: Math.max(1, intOrNull(body.adults) ?? 1),
      children: Math.max(0, intOrNull(body.children) ?? 0),
      currency: 'UGX',
      quote,
      couponCode,
    },
    request,
    env,
  );
}

export async function availabilityRoute(env: Env, propertyId: string, url: URL, request: Request): Promise<Response> {
  const property = await getProperty(env, propertyId);
  if (!property || property.status !== 'active') return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  const from = isDate(url.searchParams.get('from')) ? String(url.searchParams.get('from')) : todayDate();
  const toParam = url.searchParams.get('to');
  const to = isDate(toParam) ? String(toParam) : addDays(from, 90);
  const bookings = await env.DB.prepare(
    `SELECT id, unit_id, check_in AS start_date, check_out AS end_date, status, source
     FROM bookings WHERE property_id = ? AND status IN ('confirmed','checked_in','awaiting_approval','pending')
       AND check_in < ? AND check_out > ?`,
  )
    .bind(propertyId, to, from)
    .all<Row>();
  const blocks = await env.DB.prepare(
    `SELECT id, unit_id, start_date, end_date, block_type, summary FROM room_blocks
     WHERE property_id = ? AND start_date < ? AND end_date > ?`,
  )
    .bind(propertyId, to, from)
    .all<Row>();
  const units = await env.DB.prepare(
    `SELECT id, unit_number, status, nightly_rate FROM property_units WHERE property_id = ? AND status <> 'inactive' ORDER BY unit_number`,
  )
    .bind(propertyId)
    .all<Row>();
  return jsonOk(
    {
      propertyId,
      from,
      to,
      timezone: 'Africa/Kampala',
      bookings: bookings.results ?? [],
      blocks: blocks.results ?? [],
      units: units.results ?? [],
      blocked: blocks.results ?? [],
    },
    request,
    env,
  );
}

// ---------------------------------------------------------------------------
// Booking creation and management
// ---------------------------------------------------------------------------

export async function createBookingRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  const property = propertyId ? await getProperty(env, propertyId) : null;
  const invalid = await validationError(env, property, body);
  if (invalid) return jsonError(invalid.code, invalid.message, 400, request, env);

  const checkIn = String(body.checkIn ?? body.check_in);
  const checkOut = String(body.checkOut ?? body.check_out);
  const requestedUnitId = str(body.unitId ?? body.unit_id, 60);
  const unitResult = await pickUnit(env, property!, requestedUnitId, checkIn, checkOut);
  if ('error' in unitResult) return jsonError('NOT_AVAILABLE', unitResult.error, 409, request, env);
  const unit = unitResult.unit;

  const rules = await loadRules(env);
  let discountAmount = 0;
  let couponId: string | null = null;
  const code = str(body.couponCode ?? body.coupon_code, 40);
  if (code) {
    const coupon = await env.DB.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1 LIMIT 1').bind(code.toUpperCase()).first<Row>();
    const today = todayDate();
    if (coupon && (!coupon.valid_from || String(coupon.valid_from) <= today) && (!coupon.valid_until || String(coupon.valid_until) >= today)
      && (!coupon.max_redemptions || Number(coupon.redemptions) < Number(coupon.max_redemptions))) {
      couponId = String(coupon.id);
      const base = quoteForProperty(env, property!, rules, body, 0).quote.accommodationSubtotal;
      discountAmount = coupon.discount_type === 'percent' ? Math.round((base * Number(coupon.value)) / 10000) : Math.round(Number(coupon.value));
    }
  }

  const { quote, nights } = quoteForProperty(env, property!, rules, body, discountAmount);
  const guest = await ensureGuest(env, ctx, body);
  const adults = Math.max(1, intOrNull(body.adults) ?? 1);
  const children = Math.max(0, intOrNull(body.children) ?? 0);
  const instant = property!.instant_booking === 1 && body.requestApproval !== true;
  const bookingId = crypto.randomUUID();
  const bookingReference = referenceNumber('BKG');
  const now = nowIso();
  const source = ['platform', 'manual'].includes(String(body.source)) && (isStaff(ctx) || property!.owner_id === ctx.userId)
    ? String(body.source)
    : 'platform';

  // For instant booking, confirm immediately; the database trigger enforces
  // that no confirmed booking or block overlaps.
  const status = source === 'manual' && isStaff(ctx) ? 'confirmed' : instant ? 'confirmed' : 'awaiting_approval';

  // Insert the booking first so the invoice (which references booking_id) and
  // the deposit ledger row can link to it without foreign key violations.
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO bookings
                   (id, booking_reference, property_id, unit_id, guest_id, user_id, check_in, check_out, nights, adults, children,
          status, source, guest_message, total_accommodation, cleaning_fee, extra_guest_fee, guest_service_fee,
          tax_total, other_fees, total_guest_charge, deposit_amount, platform_commission, owner_payout_amount,
          pricing_snapshot_json, payment_status, invoice_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', NULL, ?, ?)`,
    ).bind(
      bookingId,
      bookingReference,
      property!.id,
      unit ? unit.id : null,
      guest.id,
      ctx.userId,
      checkIn,
      checkOut,
      nights,
      adults,
      children,
      status,
      source,
      str(body.message ?? body.guestMessage ?? body.guest_message, 1000),
      quote.accommodationSubtotal,
      quote.cleaningFee,
      quote.extraGuestFee,
      quote.guestServiceFee,
      quote.taxTotal,
      quote.otherFees + quote.lateCheckoutFee,
      quote.totalGuestCharge,
      quote.securityDeposit,
      quote.platformCommission,
      quote.ownerPayout,
      JSON.stringify({ quote, snapshot: snapshotRules(rules), couponCode: code ?? null }),
      now,
      now,
    ),
    env.DB.prepare(
      `INSERT INTO booking_guests (id, booking_id, guest_id, full_name, age_group, is_primary) VALUES (?, ?, ?, ?, 'adult', 1)`,
    ).bind(crypto.randomUUID(), bookingId, guest.id, guest.full_name),
  ];
  if (couponId) {
    statements.push(
      env.DB.prepare('UPDATE coupons SET redemptions = redemptions + 1 WHERE id = ? AND (max_redemptions IS NULL OR redemptions < max_redemptions)').bind(couponId),
    );
  }
  if (quote.securityDeposit > 0) {
    const depositId = crypto.randomUUID();
    statements.push(
      env.DB.prepare(
        `INSERT INTO deposits
           (id, deposit_reference, deposit_type, guest_id, property_id, unit_id, booking_id, payer_user_id,
            amount_required, status, purpose, created_at, updated_at)
         VALUES (?, ?, 'booking', ?, ?, ?, ?, ?, ?, 'pending', 'Short-stay security deposit', ?, ?)`,
      ).bind(
        depositId,
        referenceNumber('DEP'),
        guest.id,
        property!.id,
        unit ? unit.id : null,
        bookingId,
        ctx.userId,
        quote.securityDeposit,
        now,
        now,
      ),
    );
  }

  try {
    await env.DB.batch(statements);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Booking failed';
    if (message.includes('overlap')) {
      return jsonError('NOT_AVAILABLE', 'Those dates are no longer available.', 409, request, env);
    }
    return jsonError('BOOKING_FAILED', 'The booking could not be created.', 500, request, env);
  }

  const invoice = await createInvoice(env, {
    invoiceType: 'booking',
    guestId: String(guest.id),
    ownerId: String(property!.owner_id),
    bookingId,
    propertyId,
    payerUserId: ctx.userId,
    dueDate: checkIn,
    notes: `Booking ${bookingReference}: ${property!.name}`,
    sourceKey: `booking:${bookingId}`,
    pricingSnapshot: { quote, snapshot: snapshotRules(rules) },
    items: quote.lines
      .filter((line) => line.kind === 'charge' || line.kind === 'fee' || line.kind === 'tax' || line.kind === 'discount')
      .map((line) => ({
        itemType: line.kind === 'discount' ? 'discount' : line.kind,
        description: line.label,
        quantity: 1,
        unitAmount: line.kind === 'discount' ? 0 : line.amount,
        amount: line.amount,
        isRefundable: false,
      })),
    subtotal: quote.accommodationSubtotal + quote.cleaningFee + quote.extraGuestFee + quote.lateCheckoutFee - quote.discountAmount,
    feesTotal: quote.guestServiceFee + quote.otherFees,
    taxTotal: quote.taxTotal,
  });
  await env.DB.prepare('UPDATE bookings SET invoice_id = ?, updated_at = ? WHERE id = ?')
    .bind(invoice.id, nowIso(), bookingId)
    .run();

  await notify(env, {
    userId: String(property!.owner_id),
    template: 'booking_request',
    title: instant ? 'New confirmed booking' : 'New booking request',
    body: `${guest.full_name} requested ${property!.name} from ${checkIn} to ${checkOut}.`,
    data: { bookingId, propertyId: property!.id },
  });
  await notify(env, {
    userId: ctx.userId,
    template: 'booking_created',
    title: instant ? 'Booking confirmed' : 'Booking request received',
    body: `Your booking ${bookingReference} is ${status.replace(/_/g, ' ')}. Pay UGX ${quote.totalGuestCharge + quote.securityDeposit} to secure it.`,
    data: { bookingId, invoiceId: invoice.id },
  });
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'booking.created',
    entityType: 'booking',
    entityId: bookingId,
    after: { reference: bookingReference, propertyId: property!.id, checkIn, checkOut, status, total: quote.totalGuestCharge },
  });

  const bookingRow = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(bookingId).first<Row>();
  const depositRow = await env.DB.prepare('SELECT * FROM deposits WHERE booking_id = ? LIMIT 1').bind(bookingId).first<Row>();
  return jsonOk(
    {
      booking: { ...bookingRow, pricing_snapshot: safeJson(bookingRow?.pricing_snapshot_json, null) },
      invoice: { id: invoice.id, invoiceNumber: invoice.invoiceNumber, total: quote.totalGuestCharge },
      deposit: depositRow ?? null,
      quote,
      paymentRequired: true,
    },
    request,
    env,
    201,
  );
}

export async function listBookingsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (isStaff(ctx)) {
    // all
  } else if (ctx.roles.includes('owner') || ctx.roles.includes('host')) {
    where.push('p.owner_id = ?');
    binds.push(ctx.userId);
  } else {
    where.push('(b.user_id = ? OR g.user_id = ?)');
    binds.push(ctx.userId, ctx.userId);
  }
  const propertyId = str(url.searchParams.get('propertyId'), 60);
  if (propertyId) {
    where.push('b.property_id = ?');
    binds.push(propertyId);
  }
  const status = str(url.searchParams.get('status'), 40);
  if (status) {
    where.push('b.status = ?');
    binds.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT b.*, p.name AS property_name, p.owner_id, p.town_name, COALESCE(g.full_name, 'Guest') AS guest_name,
            g.email AS guest_email, g.phone AS guest_phone
     FROM bookings b
     JOIN properties p ON p.id = b.property_id
     LEFT JOIN guests g ON g.id = b.guest_id
     ${whereSql}
     ORDER BY b.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  return jsonOk({ results: rows.results ?? [], page, pageSize }, request, env);
}

async function loadBookingScoped(env: Env, id: string, ctx: AuthContext): Promise<Row | null> {
  const booking = await env.DB.prepare(
    `SELECT b.*, p.name AS property_name, p.owner_id, p.instant_booking, p.cleaning_fee, p.extra_guest_fee,
            p.extra_guest_threshold, p.security_deposit, p.late_checkout_fee, p.weekly_rate, p.monthly_rate,
            p.nightly_rate, p.max_guests, p.checkin_instructions, p.checkout_instructions, p.rental_model, p.status AS property_status,
            COALESCE(g.full_name, 'Guest') AS guest_name, g.email AS guest_email, g.phone AS guest_phone
     FROM bookings b
     JOIN properties p ON p.id = b.property_id
     LEFT JOIN guests g ON g.id = b.guest_id
     WHERE b.id = ?`,
  )
    .bind(id)
    .first<Row>();
  if (!booking) return null;
  if (isStaff(ctx) || booking.owner_id === ctx.userId) return booking;
  const guest = await env.DB.prepare('SELECT user_id FROM guests WHERE id = ?').bind(booking.guest_id).first<Row>();
  if (booking.user_id === ctx.userId || (guest?.user_id && guest.user_id === ctx.userId)) return booking;
  return null;
}

export async function bookingDetailRoute(env: Env, id: string, request: Request, ctx: AuthContext): Promise<Response> {
  const booking = await loadBookingScoped(env, id, ctx);
  if (!booking) return jsonError('NOT_FOUND', 'Booking not found.', 404, request, env);
  const invoice = booking.invoice_id
    ? await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(booking.invoice_id).first<Row>()
    : null;
  const items = invoice
    ? (await env.DB.prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order').bind(invoice.id).all<Row>()).results ?? []
    : [];
  const deposit = await env.DB.prepare('SELECT * FROM deposits WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1').bind(id).first<Row>();
  return jsonOk(
    {
      booking: { ...booking, pricing_snapshot: safeJson(booking.pricing_snapshot_json, null) },
      invoice: invoice ? { ...invoice, items } : null,
      deposit,
    },
    request,
    env,
  );
}

export async function updateBookingRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const booking = await loadBookingScoped(env, id, ctx);
  if (!booking) return jsonError('NOT_FOUND', 'Booking not found.', 404, request, env);
  const isOwnerOrStaff = isStaff(ctx) || booking.owner_id === ctx.userId;
  const isGuest = booking.user_id === ctx.userId;
  const action = str(body.action, 40);
  const now = nowIso();

  if (action === 'approve') {
    if (!isOwnerOrStaff) return jsonError('FORBIDDEN', 'Only the host can approve a booking.', 403, request, env);
    if (booking.status !== 'awaiting_approval') return jsonError('INVALID_STATE', 'This booking is not awaiting approval.', 400, request, env);
    try {
      await env.DB.prepare(`UPDATE bookings SET status = 'confirmed', approved_by = ?, updated_at = ? WHERE id = ?`)
        .bind(ctx.userId, now, id)
        .run();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('overlap')) return jsonError('OVERLAP', 'This booking overlaps another confirmed booking or block.', 409, request, env);
      throw error;
    }
    await notify(env, {
      userId: booking.user_id,
      template: 'booking_confirmed',
      title: 'Booking confirmed',
      body: `Your booking ${booking.booking_reference} for ${booking.property_name} is confirmed.`,
      data: { bookingId: id },
    });
  } else if (action === 'decline') {
    if (!isOwnerOrStaff) return jsonError('FORBIDDEN', 'Only the host can decline a booking.', 403, request, env);
    if (!['awaiting_approval', 'pending'].includes(String(booking.status))) {
      return jsonError('INVALID_STATE', 'Only pending bookings can be declined.', 400, request, env);
    }
    await env.DB.prepare(`UPDATE bookings SET status = 'declined', cancelled_at = ?, cancellation_reason = ?, updated_at = ? WHERE id = ?`)
      .bind(now, str(body.reason, 1000) ?? 'Declined by host', now, id)
      .run();
    await notify(env, {
      userId: booking.user_id,
      template: 'booking_declined',
      title: 'Booking declined',
      body: `Your booking ${booking.booking_reference} for ${booking.property_name} was declined.`,
      data: { bookingId: id },
    });
  } else if (action === 'cancel') {
    if (!isOwnerOrStaff && !isGuest) return jsonError('FORBIDDEN', 'You cannot cancel this booking.', 403, request, env);
    if (['cancelled', 'declined', 'checked_out', 'expired'].includes(String(booking.status))) {
      return jsonError('INVALID_STATE', 'This booking cannot be cancelled.', 400, request, env);
    }
    if (String(booking.status) === 'checked_in' && !isOwnerOrStaff) {
      return jsonError('INVALID_STATE', 'Contact the host to cancel after check-in.', 400, request, env);
    }
    const rules = await loadRules(env);
    const fee = isOwnerOrStaff && body.waiveFee === true ? 0 : cancellationFee(rules, Number(booking.total_accommodation));
    const invoice = booking.invoice_id
      ? await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(booking.invoice_id).first<Row>()
      : null;
    const paid = invoice ? Number(invoice.amount_paid) : 0;
    const refundable = Math.max(0, paid - fee);
    const statements: D1PreparedStatement[] = [
      env.DB.prepare(
        `UPDATE bookings SET status = 'cancelled', cancelled_at = ?, cancellation_reason = ?, cancellation_fee = ?, updated_at = ? WHERE id = ?`,
      ).bind(now, str(body.reason, 1000) ?? 'Cancelled', fee, now, id),
    ];
    if (refundable > 0 && invoice) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO refunds (id, payment_id, invoice_id, booking_id, amount, reason, status, requested_by, created_at, updated_at)
           VALUES (?, NULL, ?, ?, ?, ?, 'requested', ?, ?, ?)`,
        ).bind(
          crypto.randomUUID(),
          invoice.id,
          id,
          refundable,
          `Booking ${booking.booking_reference} cancellation refund (cancellation fee UGX ${fee})`,
          ctx.userId,
          now,
          now,
        ),
      );
    }
    await env.DB.batch(statements);
    await notify(env, {
      userId: booking.user_id,
      template: 'booking_cancelled',
      title: 'Booking cancelled',
      body: `Booking ${booking.booking_reference} was cancelled. Cancellation fee: UGX ${fee.toLocaleString()}.`,
      data: { bookingId: id, cancellationFee: fee, refundable },
    });
    await notify(env, {
      userId: String(booking.owner_id),
      template: 'booking_cancelled_host',
      title: 'Booking cancelled',
      body: `Booking ${booking.booking_reference} for ${booking.property_name} was cancelled.`,
      data: { bookingId: id },
    });
  } else if (action === 'check_in') {
    if (!isOwnerOrStaff) return jsonError('FORBIDDEN', 'Only the host or staff can check in a guest.', 403, request, env);
    if (booking.status !== 'confirmed') return jsonError('INVALID_STATE', 'Only confirmed bookings can be checked in.', 400, request, env);
    await env.DB.prepare(`UPDATE bookings SET status = 'checked_in', checked_in_at = ?, updated_at = ? WHERE id = ?`)
      .bind(now, now, id)
      .run();
  } else if (action === 'check_out') {
    if (!isOwnerOrStaff) return jsonError('FORBIDDEN', 'Only the host or staff can check out a guest.', 403, request, env);
    if (booking.status !== 'checked_in') return jsonError('INVALID_STATE', 'Only checked-in bookings can be checked out.', 400, request, env);
    await env.DB.prepare(`UPDATE bookings SET status = 'checked_out', checked_out_at = ?, updated_at = ? WHERE id = ?`)
      .bind(now, now, id)
      .run();
  } else if (action === 'modify' || action === 'extend') {
    if (!isOwnerOrStaff && !isGuest) return jsonError('FORBIDDEN', 'You cannot change this booking.', 403, request, env);
    if (!['pending', 'awaiting_approval', 'confirmed'].includes(String(booking.status))) {
      return jsonError('INVALID_STATE', 'This booking can no longer be changed.', 400, request, env);
    }
    if (String(booking.payment_status) !== 'unpaid') {
      return jsonError('CONTACT_HOST', 'Paid bookings must be changed by the host.', 400, request, env);
    }
    const newCheckIn = str(body.checkIn ?? body.check_in, 10) ?? String(booking.check_in);
    const newCheckOut = str(body.checkOut ?? body.check_out, 10) ?? String(booking.check_out);
    if (!isDate(newCheckIn) || !isDate(newCheckOut) || newCheckOut <= newCheckIn) {
      return jsonError('INVALID_DATES', 'Enter valid check-in and check-out dates.', 400, request, env);
    }
    if (newCheckIn < todayDate() && newCheckIn !== String(booking.check_in)) {
      return jsonError('PAST_DATE', 'Check-in cannot be in the past.', 400, request, env);
    }
    const property = await getProperty(env, String(booking.property_id));
    if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
    const overlap = await overlappingRanges(env, String(booking.property_id), booking.unit_id ? String(booking.unit_id) : null, newCheckIn, newCheckOut, id);
    if (overlap.bookings.length > 0 || overlap.blocks.length > 0) {
      return jsonError('NOT_AVAILABLE', 'The new dates are not available.', 409, request, env);
    }
    if (property.max_guests && Number(property.max_guests) < Number(booking.adults) + Number(booking.children)) {
      return jsonError('CAPACITY_EXCEEDED', 'Guest count exceeds property capacity.', 400, request, env);
    }
    const rules = await loadRules(env);
    const { quote, nights } = quoteForProperty(
      env,
      property,
      rules,
      { checkIn: newCheckIn, checkOut: newCheckOut, adults: booking.adults, children: booking.children },
    );
    const invoice = booking.invoice_id
      ? await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(booking.invoice_id).first<Row>()
      : null;
    const statements: D1PreparedStatement[] = [
      env.DB.prepare(
        `UPDATE bookings SET check_in = ?, check_out = ?, nights = ?, total_accommodation = ?, cleaning_fee = ?,
           extra_guest_fee = ?, guest_service_fee = ?, tax_total = ?, other_fees = ?, total_guest_charge = ?,
           deposit_amount = ?, platform_commission = ?, owner_payout_amount = ?, pricing_snapshot_json = ?, updated_at = ?
         WHERE id = ?`,
      ).bind(
        newCheckIn,
        newCheckOut,
        nights,
        quote.accommodationSubtotal,
        quote.cleaningFee,
        quote.extraGuestFee,
        quote.guestServiceFee,
        quote.taxTotal,
        quote.otherFees + quote.lateCheckoutFee,
        quote.totalGuestCharge,
        quote.securityDeposit,
        quote.platformCommission,
        quote.ownerPayout,
        JSON.stringify({ quote, snapshot: snapshotRules(rules) }),
        now,
        id,
      ),
    ];
    if (invoice && ['issued', 'partially_paid', 'overdue'].includes(String(invoice.status))) {
      statements.push(
        env.DB.prepare(
          `UPDATE invoices SET subtotal = ?, fees_total = ?, tax_total = ?, total = ?, pricing_snapshot_json = ?, updated_at = ? WHERE id = ?`,
        ).bind(
          quote.accommodationSubtotal + quote.cleaningFee + quote.extraGuestFee + quote.lateCheckoutFee - quote.discountAmount,
          quote.guestServiceFee + quote.otherFees,
          quote.taxTotal,
          quote.totalGuestCharge,
          JSON.stringify({ quote, snapshot: snapshotRules(rules) }),
          now,
          invoice.id,
        ),
      );
      statements.push(env.DB.prepare('DELETE FROM invoice_items WHERE invoice_id = ?').bind(invoice.id));
      quote.lines
        .filter((line) => line.kind === 'charge' || line.kind === 'fee' || line.kind === 'tax' || line.kind === 'discount')
        .forEach((line, index) => {
          statements.push(
            env.DB.prepare(
              `INSERT INTO invoice_items (id, invoice_id, item_type, description, quantity, unit_amount, amount, is_refundable, sort_order)
               VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?)`,
            ).bind(
              crypto.randomUUID(),
              invoice.id,
              line.kind === 'discount' ? 'discount' : line.kind,
              line.label,
              line.kind === 'discount' ? 0 : line.amount,
              line.amount,
              index,
            ),
          );
        });
    }
    // Adjust the pending deposit requirement.
    const deposit = await env.DB.prepare(`SELECT * FROM deposits WHERE booking_id = ? AND status = 'pending' LIMIT 1`).bind(id).first<Row>();
    if (deposit) {
      statements.push(env.DB.prepare('UPDATE deposits SET amount_required = ?, updated_at = ? WHERE id = ?').bind(quote.securityDeposit, now, deposit.id));
    }
    try {
      await env.DB.batch(statements);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('overlap')) return jsonError('NOT_AVAILABLE', 'The new dates are not available.', 409, request, env);
      throw error;
    }
    return jsonOk({ bookingId: id, checkIn: newCheckIn, checkOut: newCheckOut, nights, quote }, request, env);
  } else {
    return jsonError('INVALID_ACTION', 'Unknown booking action.', 400, request, env);
  }

  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: `booking.${action}`,
    entityType: 'booking',
    entityId: id,
    before: { status: booking.status },
  });
  const updated = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

// ---------------------------------------------------------------------------
// Room blocks
// ---------------------------------------------------------------------------

export async function createBlockRoute(env: Env, propertyId: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const property = await getProperty(env, propertyId);
  if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  if (!isStaff(ctx) && property.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this property.', 403, request, env);
  }
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const startDate = str(body.startDate ?? body.start_date, 10);
  const endDate = str(body.endDate ?? body.end_date, 10);
  if (!isDate(startDate) || !isDate(endDate) || endDate <= startDate) {
    return jsonError('INVALID_DATES', 'Enter a valid block start and end date.', 400, request, env);
  }
  const unitId = str(body.unitId ?? body.unit_id, 60);
  if (unitId) {
    const unit = await env.DB.prepare('SELECT id FROM property_units WHERE id = ? AND property_id = ?').bind(unitId, propertyId).first<Row>();
    if (!unit) return jsonError('INVALID_UNIT', 'Unit does not belong to this property.', 400, request, env);
  }
  const blockType = str(body.blockType ?? body.block_type, 20) ?? 'owner';
  if (!['owner', 'maintenance', 'external', 'other'].includes(blockType)) {
    return jsonError('INVALID_TYPE', 'Invalid block type.', 400, request, env);
  }
  const overlap = await overlappingRanges(env, propertyId, unitId, startDate, endDate);
  if (overlap.bookings.length > 0) {
    return jsonError('OVERLAP', 'This block overlaps an existing booking.', 409, request, env);
  }
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      `INSERT INTO room_blocks (id, property_id, unit_id, start_date, end_date, block_type, summary, note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, propertyId, unitId, startDate, endDate, blockType, str(body.summary, 200), str(body.note, 1000), ctx.userId, nowIso())
      .run();
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('overlap')) return jsonError('OVERLAP', 'This block overlaps a confirmed booking.', 409, request, env);
    throw error;
  }
  const block = await env.DB.prepare('SELECT * FROM room_blocks WHERE id = ?').bind(id).first<Row>();
  return jsonOk(block, request, env, 201);
}

export async function deleteBlockRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const block = await env.DB.prepare('SELECT * FROM room_blocks WHERE id = ?').bind(id).first<Row>();
  if (!block) return jsonError('NOT_FOUND', 'Block not found.', 404, request, env);
  const property = await getProperty(env, String(block.property_id));
  if (!property || (!isStaff(ctx) && property.owner_id !== ctx.userId)) {
    return jsonError('FORBIDDEN', 'You do not have access to this block.', 403, request, env);
  }
  await env.DB.prepare('DELETE FROM room_blocks WHERE id = ?').bind(id).run();
  return jsonOk({ deleted: true }, request, env);
}

// ---------------------------------------------------------------------------
// iCal parsing, export and external calendar sync (attribution: iCal
// approach informed by OpenStay, MIT License, https://github.com/antsal06/openstay)
// ---------------------------------------------------------------------------

export interface IcalEvent {
  uid: string;
  start: string;
  end: string;
  summary: string;
  description?: string;
}

function parseIcalDate(raw: string): string | null {
  const value = raw.trim().replace(/^;.*?:/, '');
  const match = value.match(/^(\d{4})(\d{2})(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const iso = value.slice(0, 10);
  return isDate(iso) ? iso : null;
}

export function parseIcalEvents(text: string): IcalEvent[] {
  const unfolded = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events: IcalEvent[] = [];
  let current: Record<string, string> | null = null;
  for (const line of unfolded) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current) {
        const start = parseIcalDate(current.DTSTART ?? '');
        const end = parseIcalDate(current.DTEND ?? '') ?? (start ? addDays(start, 1) : null);
        if (start && end && end > start) {
          events.push({
            uid: current.UID ?? `${start}-${end}`,
            start,
            end,
            summary: current.SUMMARY ?? 'External booking',
            description: current.DESCRIPTION,
          });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const index = line.indexOf(':');
    if (index < 0) continue;
    const key = line.slice(0, index).split(';')[0];
    current[key] = line.slice(index + 1).trim();
  }
  return events;
}

function icalDate(date: string): string {
  return date.replace(/-/g, '');
}

export async function exportIcalRoute(env: Env, token: string, request: Request): Promise<Response> {
  const connection = await env.DB.prepare(
    'SELECT * FROM external_calendar_connections WHERE export_token = ? LIMIT 1',
  )
    .bind(token)
    .first<Row>();
  let propertyId: string | null = connection ? String(connection.property_id) : null;
  let unitId: string | null = connection?.unit_id ? String(connection.unit_id) : null;
  if (!propertyId) {
    const property = await env.DB.prepare('SELECT id FROM properties WHERE ical_export_token = ? LIMIT 1').bind(token).first<Row>();
    if (!property) return new Response('Calendar not found', { status: 404 });
    propertyId = String(property.id);
  }

  const bookings = await env.DB.prepare(
    `SELECT id, booking_reference, check_in, check_out, status, unit_id FROM bookings
     WHERE property_id = ? AND status IN ('confirmed','checked_in','awaiting_approval','pending')
       AND (? IS NULL OR COALESCE(unit_id,'') = ?)`,
  )
    .bind(propertyId, unitId, unitId ?? '')
    .all<Row>();
  const blocks = await env.DB.prepare(
    `SELECT id, start_date, end_date, block_type, summary FROM room_blocks
     WHERE property_id = ? AND (? IS NULL OR COALESCE(unit_id,'') = ?)`,
  )
    .bind(propertyId, unitId, unitId ?? '')
    .all<Row>();

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Erikot Properties//Booking Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  for (const booking of bookings.results ?? []) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:booking-${booking.id}@erikot.properties`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${icalDate(String(booking.check_in))}`,
      `DTEND;VALUE=DATE:${icalDate(String(booking.check_out))}`,
      `SUMMARY:${booking.status === 'confirmed' ? 'Reserved' : 'Tentative'} - ${booking.booking_reference}`,
      'END:VEVENT',
    );
  }
  for (const block of blocks.results ?? []) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:block-${block.id}@erikot.properties`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${icalDate(String(block.start_date))}`,
      `DTEND;VALUE=DATE:${icalDate(String(block.end_date))}`,
      `SUMMARY:${block.summary ?? `Blocked (${block.block_type})`}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="erikot-calendar.ics"',
      'Cache-Control': 'no-store',
    },
  });
}

export async function createCalendarConnectionRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  const property = propertyId ? await getProperty(env, propertyId) : null;
  if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  if (!isStaff(ctx) && property.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this property.', 403, request, env);
  }
  const channel = str(body.channel, 20);
  if (!channel || !['airbnb', 'booking_com', 'vrbo', 'other'].includes(channel)) {
    return jsonError('INVALID_CHANNEL', 'Choose airbnb, booking_com, vrbo or other.', 400, request, env);
  }
  const icalUrl = str(body.icalUrl ?? body.ical_url, 1000);
  if (!icalUrl) return jsonError('INVALID_URL', 'An iCal URL is required.', 400, request, env);
  let parsed: URL;
  try {
    parsed = new URL(icalUrl);
  } catch {
    return jsonError('INVALID_URL', 'The iCal URL is not valid.', 400, request, env);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return jsonError('INVALID_URL', 'The iCal URL must use http or https.', 400, request, env);
  }
  const unitId = str(body.unitId ?? body.unit_id, 60);
  if (unitId) {
    const unit = await env.DB.prepare('SELECT id FROM property_units WHERE id = ? AND property_id = ?').bind(unitId, propertyId).first<Row>();
    if (!unit) return jsonError('INVALID_UNIT', 'Unit does not belong to this property.', 400, request, env);
  }
  const id = crypto.randomUUID();
  const exportToken = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO external_calendar_connections
       (id, property_id, unit_id, channel, ical_url, export_token, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  )
    .bind(id, propertyId, unitId, channel, icalUrl, exportToken, now, now)
    .run();
  const appOrigin = (env.APP_ORIGIN || 'https://www.erikot.site').replace(/\/+$/, '');
  return jsonOk(
    {
      id,
      channel,
      propertyId,
      unitId,
      exportToken,
      exportUrl: `${appOrigin}/api/v1/ical/${exportToken}.ics`,
      importUrl: icalUrl,
    },
    request,
    env,
    201,
  );
}

export async function listCalendarConnectionsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT c.*, p.name AS property_name, p.owner_id
     FROM external_calendar_connections c JOIN properties p ON p.id = c.property_id
     ORDER BY c.created_at DESC`,
  ).all<Row>();
  const filtered = (rows.results ?? []).filter((row) =>
    isStaff(ctx) || (ctx.roles.includes('owner') || ctx.roles.includes('host') ? row.owner_id === ctx.userId : false),
  );
  const propertyId = str(url.searchParams.get('propertyId'), 60);
  const result = filtered
    .filter((row) => !propertyId || row.property_id === propertyId)
    .map((row) => {
      const copy = { ...row };
      delete copy.ical_url;
      return copy;
    });
  return jsonOk(result, request, env);
}

export async function syncCalendarConnectionRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'operations_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const connection = await env.DB.prepare('SELECT * FROM external_calendar_connections WHERE id = ?').bind(id).first<Row>();
  if (!connection) return jsonError('NOT_FOUND', 'Calendar connection not found.', 404, request, env);
  const property = await getProperty(env, String(connection.property_id));
  if (!property || (!isStaff(ctx) && property.owner_id !== ctx.userId)) {
    return jsonError('FORBIDDEN', 'You do not have access to this calendar.', 403, request, env);
  }
  const now = nowIso();
  let feedText = '';
  try {
    const response = await fetch(String(connection.ical_url), { headers: { Accept: 'text/calendar, text/plain;q=0.9' } });
    if (!response.ok) throw new Error(`Calendar feed responded with ${response.status}`);
    feedText = await response.text();
    if (feedText.length > 2_000_000) throw new Error('Calendar feed is too large');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Calendar fetch failed';
    await env.DB.prepare('UPDATE external_calendar_connections SET last_synced_at = ?, last_status = ?, last_error = ?, updated_at = ? WHERE id = ?')
      .bind(now, 'error', message.slice(0, 500), now, id)
      .run();
    return jsonError('SYNC_FAILED', `Could not import the calendar feed. ${message}`, 502, request, env);
  }

  const events = parseIcalEvents(feedText);
  const existingEvents = await env.DB.prepare('SELECT * FROM external_calendar_events WHERE connection_id = ?').bind(id).all<Row>();
  const existingByUid = new Map<string, Row>();
  for (const row of existingEvents.results ?? []) existingByUid.set(String(row.external_uid), row);
  const seen = new Set<string>();
  let inserted = 0;
  let updated = 0;
  let removed = 0;
  let blocksCreated = 0;
  let conflicts = 0;
  const conflictDetails: Array<{ uid: string; start: string; end: string }> = [];

  for (const event of events) {
    const uid = event.uid.slice(0, 200);
    seen.add(uid);
    const existing = existingByUid.get(uid);
    const eventId = existing ? String(existing.id) : crypto.randomUUID();
    if (!existing) {
      await env.DB.prepare(
        `INSERT INTO external_calendar_events
           (id, connection_id, property_id, unit_id, external_uid, start_date, end_date, summary, description, raw_json, last_seen_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(eventId, id, connection.property_id, connection.unit_id ?? null, uid, event.start, event.end, event.summary.slice(0, 300), event.description ?? null, JSON.stringify(event), now, now)
        .run();
      inserted += 1;
    } else {
      await env.DB.prepare(
        `UPDATE external_calendar_events SET start_date = ?, end_date = ?, summary = ?, description = ?, last_seen_at = ? WHERE id = ?`,
      )
        .bind(event.start, event.end, event.summary.slice(0, 300), event.description ?? null, now, eventId)
        .run();
      updated += 1;
    }

    const unitId = connection.unit_id ? String(connection.unit_id) : null;
    const over = await overlappingRanges(env, String(connection.property_id), unitId, event.start, event.end);
    if (over.bookings.length > 0) {
      conflicts += 1;
      conflictDetails.push({ uid, start: event.start, end: event.end });
      continue;
    }
    try {
      await env.DB.prepare(
        `INSERT INTO room_blocks
           (id, property_id, unit_id, start_date, end_date, block_type, source_connection_id, external_uid, summary, created_at)
         VALUES (?, ?, ?, ?, ?, 'external', ?, ?, ?, ?)
         ON CONFLICT(source_connection_id, external_uid) WHERE external_uid IS NOT NULL
         DO UPDATE SET start_date = excluded.start_date, end_date = excluded.end_date, summary = excluded.summary`,
      )
        .bind(crypto.randomUUID(), connection.property_id, unitId, event.start, event.end, id, uid, `${connection.channel} · ${event.summary}`.slice(0, 300), now)
        .run();
      blocksCreated += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('overlap')) {
        conflicts += 1;
        conflictDetails.push({ uid, start: event.start, end: event.end });
      }
    }
  }

  // Remove events (and their blocks) that disappeared from the feed.
  for (const [uid, row] of existingByUid.entries()) {
    if (seen.has(uid)) continue;
    await env.DB.prepare('DELETE FROM external_calendar_events WHERE id = ?').bind(row.id).run();
    await env.DB.prepare('DELETE FROM room_blocks WHERE source_connection_id = ? AND external_uid = ?').bind(id, uid).run();
    removed += 1;
  }
  // Remove blocks for events that are now conflicting (do not leave stale blocks).
  for (const conflict of conflictDetails) {
    await env.DB.prepare('DELETE FROM room_blocks WHERE source_connection_id = ? AND external_uid = ?').bind(id, conflict.uid).run();
  }

  const status = conflicts > 0 ? 'completed_with_conflicts' : 'success';
  await env.DB.prepare(
    'UPDATE external_calendar_connections SET last_synced_at = ?, last_status = ?, last_error = NULL, updated_at = ? WHERE id = ?',
  )
    .bind(now, status, now, id)
    .run();
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'calendar.sync',
    entityType: 'external_calendar_connection',
    entityId: id,
    metadata: { inserted, updated, removed, blocksCreated, conflicts },
  });
  return jsonOk(
    {
      connectionId: id,
      channel: connection.channel,
      status,
      importedEvents: events.length,
      inserted,
      updated,
      removed,
      blocksCreated,
      conflicts,
      conflictDetails,
      syncedAt: now,
      note: 'Calendar sync uses iCal (not the official Airbnb or Booking.com APIs).',
    },
    request,
    env,
  );
}

// ---------------------------------------------------------------------------
// Reviews and self check-in
// ---------------------------------------------------------------------------

export async function createReviewRoute(env: Env, bookingId: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const booking = await loadBookingScoped(env, bookingId, ctx);
  if (!booking) return jsonError('NOT_FOUND', 'Booking not found.', 404, request, env);
  if (!['checked_out', 'checked_in'].includes(String(booking.status)) && !isStaff(ctx)) {
    return jsonError('NOT_ELIGIBLE', 'Reviews can be posted after your stay.', 400, request, env);
  }
  const rating = intOrNull(body.rating);
  if (!rating || rating < 1 || rating > 5) return jsonError('INVALID_RATING', 'Rating must be between 1 and 5.', 400, request, env);
  const existing = await env.DB.prepare('SELECT id FROM property_reviews WHERE booking_id = ? LIMIT 1').bind(bookingId).first<Row>();
  if (existing) return jsonError('REVIEW_EXISTS', 'You already reviewed this booking.', 409, request, env);
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO property_reviews (id, property_id, booking_id, guest_id, user_id, rating, title, body, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`,
  )
    .bind(id, booking.property_id, bookingId, booking.guest_id, ctx.userId, rating, str(body.title, 160), str(body.body, 3000), nowIso())
    .run();
  return jsonOk({ id, rating }, request, env, 201);
}

export async function propertyReviewsRoute(env: Env, propertyId: string, request: Request): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT r.id, r.rating, r.title, r.body, r.created_at, COALESCE(g.full_name, 'Guest') AS guest_name
     FROM property_reviews r LEFT JOIN guests g ON g.id = r.guest_id
     WHERE r.property_id = ? AND r.status = 'published' ORDER BY r.created_at DESC LIMIT 100`,
  )
    .bind(propertyId)
    .all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

export async function checkinLinkRoute(env: Env, bookingId: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const booking = await loadBookingScoped(env, bookingId, ctx);
  if (!booking) return jsonError('NOT_FOUND', 'Booking not found.', 404, request, env);
  const appOrigin = (env.APP_ORIGIN || 'https://www.erikot.site').replace(/\/+$/, '');
  return jsonOk(
    {
      bookingId,
      bookingReference: booking.booking_reference,
      checkInUrl: `${appOrigin}/checkin/${booking.booking_reference}`,
      instructions: {
        checkin: booking.checkin_instructions ?? null,
        checkout: booking.checkout_instructions ?? null,
        houseRules: booking.house_rules ?? null,
      },
      note: 'Generate a QR code from checkInUrl on the guest confirmation page.',
    },
    request,
    env,
  );
}

export { bool };
