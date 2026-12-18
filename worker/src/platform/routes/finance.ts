import type { Env } from '../../types/env';
import type { AuthContext } from '../auth';
import { auditLog, hasAnyRole, isFinance, isStaff, notify, requireAuth, requireRoles, sha256Hex } from '../auth';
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
import {
  applySuccessfulPayment,
  createInvoice,
  initiatePayment,
  markPaymentFailed,
  postLedger,
  referenceNumber,
} from '../ledger';
import {
  calcCommission,
  fixedRule,
  loadRules,
  ruleAmount,
  snapshotRules,
  type QuoteLine,
} from '../pricing';
import {
  getCollection,
  getDisbursement,
  isMarzPayConfigured,
  isMarzPayTestMode,
  normalizeTransaction,
  sendMoney,
  verifyWebhookSignature,
} from '../marzpay';

function addMonths(dateStr: string, months: number): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

function parseJson(value: unknown): any {
  if (!value) return null;
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Public pricing disclosure
// ---------------------------------------------------------------------------

export async function publicPricingRoute(env: Env, url: URL, request: Request): Promise<Response> {
  if (url.pathname.endsWith('/plans')) {
    const rows = await env.DB.prepare('SELECT * FROM pricing_plans WHERE is_active = 1 ORDER BY sort_order').all<Row>();
    return jsonOk(
      (rows.results ?? []).map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        monthlyPrice: row.monthly_price,
        annualPrice: row.annual_price,
        currency: row.currency,
        features: parseJson(row.features_json) ?? [],
        maxProperties: row.max_properties,
      })),
      request,
      env,
    );
  }
  const rows = await env.DB.prepare('SELECT * FROM billing_rules WHERE is_active = 1 ORDER BY scope, label').all<Row>();
  return jsonOk(
    (rows.results ?? []).map((row) => ({
      code: row.code,
      scope: row.scope,
      label: row.label,
      description: row.description,
      chargeType: row.charge_type,
      value: row.value,
      appliesTo: row.applies_to,
      currency: row.currency,
      optional: row.is_optional === 1,
      unit: row.charge_type === 'percent' ? 'basis_points' : 'UGX',
    })),
    request,
    env,
  );
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

async function canAccessInvoice(env: Env, ctx: AuthContext, invoice: Row): Promise<boolean> {
  if (isStaff(ctx)) return true;
  if (invoice.payer_user_id === ctx.userId) return true;
  if (invoice.owner_id === ctx.userId) return true;
  if (invoice.tenant_id) {
    const tenant = await env.DB.prepare('SELECT user_id FROM tenants WHERE id = ?').bind(invoice.tenant_id).first<Row>();
    if (tenant?.user_id === ctx.userId) return true;
  }
  if (invoice.guest_id) {
    const guest = await env.DB.prepare('SELECT user_id FROM guests WHERE id = ?').bind(invoice.guest_id).first<Row>();
    if (guest?.user_id === ctx.userId) return true;
  }
  return false;
}

export async function listInvoicesRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push(`(i.payer_user_id = ? OR i.owner_id = ?
      OR i.tenant_id IN (SELECT id FROM tenants WHERE user_id = ?)
      OR i.guest_id IN (SELECT id FROM guests WHERE user_id = ?))`);
    binds.push(ctx.userId, ctx.userId, ctx.userId, ctx.userId);
  }
  const status = str(url.searchParams.get('status'), 40);
  if (status) {
    where.push('i.status = ?');
    binds.push(status);
  }
  const type = str(url.searchParams.get('type'), 40);
  if (type) {
    where.push('i.invoice_type = ?');
    binds.push(type);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT i.*, t.full_name AS tenant_name, p.name AS property_name
     FROM invoices i LEFT JOIN tenants t ON t.id = i.tenant_id LEFT JOIN properties p ON p.id = i.property_id
     ${whereSql} ORDER BY i.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  const total = await env.DB.prepare(`SELECT COUNT(*) AS total FROM invoices i ${whereSql}`)
    .bind(...binds)
    .first<{ total: number }>();
  return jsonOk({ results: rows.results ?? [], total: total?.total ?? 0, page, pageSize }, request, env);
}

export async function invoiceDetailRoute(env: Env, id: string, request: Request, ctx: AuthContext): Promise<Response> {
  const invoice = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(id).first<Row>();
  if (!invoice) return jsonError('NOT_FOUND', 'Invoice not found.', 404, request, env);
  if (!(await canAccessInvoice(env, ctx, invoice))) {
    return jsonError('FORBIDDEN', 'You do not have access to this invoice.', 403, request, env);
  }
  const [items, payments, rules] = await Promise.all([
    env.DB.prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order').bind(id).all<Row>(),
    env.DB.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY created_at DESC').bind(id).all<Row>(),
    loadRules(env),
  ]);
  const balance = Math.max(0, Number(invoice.total) - Number(invoice.amount_paid));
  let securityDeposit = 0;
  if (invoice.invoice_type === 'booking' && invoice.booking_id) {
    const pendingDeposit = await env.DB.prepare(
      `SELECT amount_required, amount_received FROM deposits WHERE booking_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
    )
      .bind(invoice.booking_id)
      .first<Row>();
    if (pendingDeposit) {
      securityDeposit = Math.max(0, Number(pendingDeposit.amount_required) - Number(pendingDeposit.amount_received));
    }
  }
  const feePreview = balance > 0 ? ruleAmount(rules, 'tenant_payment_convenience_fee', balance + securityDeposit).amount : 0;
  return jsonOk(
    {
      invoice: { ...invoice, pricingSnapshot: parseJson(invoice.pricing_snapshot_json) },
      items: items.results ?? [],
      payments: payments.results ?? [],
      balance,
      paymentPreview: {
        balance,
        securityDeposit,
        convenienceFee: feePreview,
        total: balance + securityDeposit + feePreview,
      },
    },
    request,
    env,
  );
}

// ---------------------------------------------------------------------------
// Payment initiation, verification and webhook
// ---------------------------------------------------------------------------

export async function initiatePaymentRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const invoiceId = str(body.invoiceId ?? body.invoice_id, 60);
  const phoneNumber = str(body.phoneNumber ?? body.phone_number, 30);
  if (!invoiceId) return jsonError('INVALID_INPUT', 'invoiceId is required.', 400, request, env);
  if (!phoneNumber) return jsonError('INVALID_PHONE', 'Enter the mobile money phone number.', 400, request, env);

  const invoice = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(invoiceId).first<Row>();
  if (!invoice) return jsonError('NOT_FOUND', 'Invoice not found.', 404, request, env);
  if (!(await canAccessInvoice(env, ctx, invoice))) {
    return jsonError('FORBIDDEN', 'You do not have access to this invoice.', 403, request, env);
  }
  if (invoice.status === 'void') return jsonError('INVOICE_VOID', 'This invoice is void.', 400, request, env);
  const balance = Math.max(0, Number(invoice.total) - Number(invoice.amount_paid));
  if (balance <= 0) return jsonError('ALREADY_PAID', 'This invoice is already paid.', 400, request, env);
  const rules = await loadRules(env);

  let depositPortion = 0;
  let depositId: string | null = null;
  const metadata: Record<string, unknown> = {
    invoiceId,
    invoiceType: invoice.invoice_type,
    ownerId: invoice.owner_id ?? null,
    propertyId: invoice.property_id ?? null,
    leaseId: invoice.lease_id ?? null,
    bookingId: invoice.booking_id ?? null,
  };

  if (invoice.invoice_type === 'booking' && invoice.booking_id) {
    const booking = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(invoice.booking_id).first<Row>();
    if (booking) {
      const deposit = await env.DB.prepare(
        `SELECT * FROM deposits WHERE booking_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
      )
        .bind(booking.id)
        .first<Row>();
      if (deposit) {
        depositPortion = Math.max(0, Number(deposit.amount_required) - Number(deposit.amount_received));
        depositId = String(deposit.id);
      }
      const property = await env.DB.prepare('SELECT owner_id FROM properties WHERE id = ?').bind(booking.property_id).first<Row>();
      metadata.ownerId = property?.owner_id ?? invoice.owner_id ?? null;
      metadata.propertyId = booking.property_id;
      metadata.bookingId = booking.id;
      metadata.guestServiceFee = Number(booking.guest_service_fee ?? 0);
      metadata.totalGuestCharge = Number(booking.total_guest_charge ?? 0);
      metadata.depositId = depositId;
      const commissionRule = rules.get('short_stay_platform_commission');
      metadata.commission = {
        type: 'short_stay',
        ownerId: property?.owner_id ?? invoice.owner_id,
        propertyId: booking.property_id,
        bookingId: booking.id,
        basisAmount: Number(booking.total_accommodation ?? 0),
        rateBp: commissionRule?.charge_type === 'percent' ? commissionRule.value : 0,
        amount: Number(booking.platform_commission ?? 0),
        period: String(booking.check_in ?? '').slice(0, 7),
      };
    }
  } else if (invoice.invoice_type === 'rent' && invoice.property_id) {
    const agreement = await env.DB.prepare(
      `SELECT * FROM management_agreements
       WHERE owner_id = ? AND (property_id = ? OR property_id IS NULL) AND status = 'active'
         AND agreement_type IN ('rent_collection','full_management')
         AND effective_from <= ? AND (effective_to IS NULL OR effective_to >= ?)
       ORDER BY CASE WHEN property_id = ? THEN 0 ELSE 1 END,
                CASE WHEN agreement_type = 'rent_collection' THEN 0 ELSE 1 END
       LIMIT 1`,
    )
      .bind(invoice.owner_id, invoice.property_id, todayDate(), todayDate(), invoice.property_id)
      .first<Row>();
    if (agreement && Number(agreement.rate_bp) > 0) {
      identifierCommission(metadata, {
        agreementId: String(agreement.id),
        type: String(agreement.agreement_type),
        ownerId: String(invoice.owner_id),
        propertyId: String(invoice.property_id),
        leaseId: invoice.lease_id ?? null,
        basisAmount: balance,
        rateBp: Number(agreement.rate_bp),
        period: String(invoice.due_date ?? todayDate()).slice(0, 7),
      });
    }
  }

  const baseForFee = balance + depositPortion;
  const convenienceFee = ruleAmount(rules, 'tenant_payment_convenience_fee', baseForFee).amount;

  let result;
  try {
    result = await initiatePayment(env, {
      paymentType: invoice.invoice_type === 'rent' ? 'rent'
        : invoice.invoice_type === 'booking' ? 'booking'
        : invoice.invoice_type === 'subscription' ? 'subscription'
        : invoice.invoice_type === 'owner_service' ? 'owner_service'
        : 'tenant_fee',
      invoiceId,
      payerUserId: ctx.userId,
      phoneNumber,
      invoiceAmount: balance,
      convenienceFee,
      depositPortion,
      description: `Invoice ${invoice.invoice_number}`,
      metadata: {
        ...metadata,
        subscriptionId: invoice.subscription_id ?? undefined,
        subscriptionStartsAt: invoice.invoice_type === 'subscription' ? parseJson(invoice.pricing_snapshot_json)?.subscriptionStartsAt : undefined,
        subscriptionEndsAt: invoice.invoice_type === 'subscription' ? parseJson(invoice.pricing_snapshot_json)?.subscriptionEndsAt : undefined,
      },
    });
  } catch (error) {
    return jsonError('PAYMENT_INIT_FAILED', error instanceof Error ? error.message : 'Payment could not be started.', 400, request, env);
  }
  if (!invoice.payer_user_id) {
    await env.DB.prepare('UPDATE invoices SET payer_user_id = ?, updated_at = ? WHERE id = ?').bind(ctx.userId, nowIso(), invoiceId).run();
  }
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'payment.initiated',
    entityType: 'payment',
    entityId: String(result.payment.id),
    metadata: { invoiceId, total: result.totalAmount, provider: result.provider, breakdown: result.breakdown },
  });
  return jsonOk(
    {
      paymentId: result.payment.id,
      paymentReference: result.payment.payment_reference,
      status: result.payment.status,
      providerReference: result.payment.provider_reference,
      breakdown: result.breakdown,
      provider: result.provider,
      invoice: { id: invoiceId, invoiceNumber: invoice.invoice_number, balance },
    },
    request,
    env,
    201,
  );
}

function identifierCommission(metadata: Record<string, unknown>, c: {
  agreementId?: string | null;
  type: string;
  ownerId: string;
  propertyId?: string | null;
  leaseId?: string | null;
  bookingId?: string | null;
  basisAmount: number;
  rateBp: number;
  period: string;
}): void {
  metadata.commission = {
    ...c,
    amount: calcCommission(c.rateBp, c.basisAmount),
  };
}

export async function listPaymentsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push('payer_user_id = ?');
    binds.push(ctx.userId);
  }
  const status = str(url.searchParams.get('status'), 40);
  if (status) {
    where.push('status = ?');
    binds.push(status);
  }
  const invoiceId = str(url.searchParams.get('invoiceId'), 60);
  if (invoiceId) {
    where.push('invoice_id = ?');
    binds.push(invoiceId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT * FROM payments ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  const total = await env.DB.prepare(`SELECT COUNT(*) AS total FROM payments ${whereSql}`)
    .bind(...binds)
    .first<{ total: number }>();
  return jsonOk({ results: rows.results ?? [], total: total?.total ?? 0, page, pageSize }, request, env);
}

export async function paymentDetailRoute(env: Env, id: string, request: Request, ctx: AuthContext): Promise<Response> {
  const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first<Row>();
  if (!payment) return jsonError('NOT_FOUND', 'Payment not found.', 404, request, env);
  if (!isStaff(ctx) && payment.payer_user_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this payment.', 403, request, env);
  }
  const [attempts, reconciliation, invoice] = await Promise.all([
    env.DB.prepare('SELECT * FROM payment_attempts WHERE payment_id = ? ORDER BY created_at DESC').bind(id).all<Row>(),
    env.DB.prepare('SELECT * FROM payment_reconciliation WHERE payment_id = ? ORDER BY reconciled_at DESC').bind(id).all<Row>(),
    payment.invoice_id ? env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(payment.invoice_id).first<Row>() : Promise.resolve(null),
  ]);
  return jsonOk(
    {
      payment: { ...payment, metadata: parseJson(payment.metadata_json) },
      attempts: attempts.results ?? [],
      reconciliation: reconciliation.results ?? [],
      invoice,
      receipt: {
        paymentReference: payment.payment_reference,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        paidAt: payment.paid_at,
        invoiceNumber: invoice?.invoice_number ?? null,
      },
    },
    request,
    env,
  );
}

async function verifyProviderPayment(env: Env, payment: Row): Promise<{ status: string; amount: number | null; charge: number | null; netAmount: number | null; uuid: string | null } | null> {
  if (!isMarzPayConfigured(env)) {
    if (isMarzPayTestMode(env)) {
      return { status: 'completed', amount: Number(payment.amount), charge: 0, netAmount: Number(payment.amount), uuid: payment.provider_tx_uuid ?? null };
    }
    return null;
  }
  const identifier = payment.provider_tx_uuid || payment.provider_reference;
  if (!identifier) return null;
  const result = await getCollection(env, String(identifier));
  if (!result.ok) return null;
  const tx = normalizeTransaction(result.data);
  return { status: tx.status ?? 'unknown', amount: tx.amount, charge: tx.charge, netAmount: tx.netAmount, uuid: tx.uuid };
}

export async function verifyPaymentRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first<Row>();
  if (!payment) return jsonError('NOT_FOUND', 'Payment not found.', 404, request, env);
  if (!isStaff(ctx) && payment.payer_user_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this payment.', 403, request, env);
  }
  if (payment.status === 'successful') {
    return jsonOk({ payment, status: 'successful', alreadyConfirmed: true }, request, env);
  }
  const body = (await readJson(request)) ?? {};
  if (isMarzPayTestMode(env) && !isMarzPayConfigured(env) && body.simulation === 'failed') {
    await markPaymentFailed(env, id, 'Simulated failure in test mode');
    const updated = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first<Row>();
    return jsonOk({ payment: updated, status: 'failed', testMode: true }, request, env);
  }
  const verified = await verifyProviderPayment(env, payment);
  if (!verified) {
    return jsonError('PROVIDER_UNAVAILABLE', 'The payment could not be verified with the provider yet.', 502, request, env);
  }
  if (verified.status === 'completed') {
    const result = await applySuccessfulPayment(env, id, {
      providerTxUuid: verified.uuid,
      providerAmount: verified.amount,
      providerCharge: verified.charge,
      providerNetAmount: verified.netAmount,
      source: 'verification',
    });
    if (!result.ok) {
      return jsonError('PAYMENT_REJECTED', result.reason === 'amount_mismatch' ? 'Provider amount does not match the expected amount.' : 'Payment could not be confirmed.', 409, request, env);
    }
    return jsonOk({ payment: result.payment, status: 'successful' }, request, env);
  }
  if (['failed', 'cancelled', 'expired'].includes(String(verified.status))) {
    await markPaymentFailed(env, id, `Provider status: ${verified.status}`);
  }
  const updated = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first<Row>();
  return jsonOk({ payment: updated, status: updated?.status ?? payment.status }, request, env);
}

export async function marzpayWebhookRoute(env: Env, request: Request): Promise<Response> {
  const rawBody = await request.text();
  const payloadHash = await sha256Hex(rawBody);
  const existing = await env.DB.prepare('SELECT * FROM payment_webhook_events WHERE payload_hash = ? LIMIT 1').bind(payloadHash).first<Row>();
  if (existing) {
    // Only a fully processed event is a duplicate. Unprocessed events (for
    // example an earlier invalid-signature attempt or a failed provider check)
    // may be retried by the provider, so clear the placeholder and reprocess.
    if (existing.processed === 1) {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    await env.DB.prepare('DELETE FROM payment_webhook_events WHERE id = ?').bind(existing.id).run();
  }

  let body: any = null;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ received: false, error: 'Invalid JSON' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }
  const eventType = typeof body?.event_type === 'string' ? body.event_type.slice(0, 80) : null;
  const tx = normalizeTransaction(body?.transaction ?? body);
  const signature = await verifyWebhookSignature(env, rawBody, request);
  const eventId = crypto.randomUUID();
  const now = nowIso();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO payment_webhook_events
       (id, provider, event_type, provider_reference, transaction_uuid, signature_valid, payload_hash,
        raw_payload_json, processed, received_at)
     VALUES (?, 'marzpay', ?, ?, ?, ?, ?, ?, 0, ?)`,
  )
    .bind(
      eventId,
      eventType,
      tx.reference,
      tx.uuid,
      signature.valid ? 1 : 0,
      payloadHash,
      rawBody.slice(0, 20000),
      now,
    )
    .run();

  const finish = async (processed: boolean, result: string, status: number): Promise<Response> => {
    await env.DB.prepare(
      'UPDATE payment_webhook_events SET processed = ?, processing_result = ?, processed_at = ? WHERE id = ?',
    )
      .bind(processed ? 1 : 0, result.slice(0, 500), nowIso(), eventId)
      .run();
    return new Response(JSON.stringify({ received: processed, result }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  if (signature.enforced && !signature.valid) {
    return finish(false, 'invalid_signature', 401);
  }
  if (!eventType) return finish(false, 'missing_event_type', 400);

  // Provider transaction verification is mandatory before confirming success.
  const verifyWithProvider = async (identifier: string, eventName: string): Promise<{ ok: boolean; tx: ReturnType<typeof normalizeTransaction> | null; reason?: string }> => {
    if (isMarzPayConfigured(env)) {
      const response = eventName.startsWith('disbursement') ? await getDisbursement(env, identifier) : await getCollection(env, identifier);
      if (!response.ok) return { ok: false, tx: null, reason: 'provider_verification_failed' };
      const normalized = normalizeTransaction(response.data);
      if (normalized.status !== 'completed') return { ok: false, tx: normalized, reason: 'provider_status_not_completed' };
      return { ok: true, tx: normalized };
    }
    if (isMarzPayTestMode(env)) return { ok: true, tx: null };
    return { ok: false, tx: null, reason: 'provider_not_configured' };
  };

  if (eventType.startsWith('collection.')) {
    if (!tx.reference) return finish(false, 'missing_reference', 400);
    const payment = await env.DB.prepare('SELECT * FROM payments WHERE provider_reference = ? LIMIT 1')
      .bind(tx.reference)
      .first<Row>();
    if (!payment) return finish(false, 'unknown_payment_reference', 200);

    if (eventType === 'collection.completed' && tx.status === 'completed') {
      const identifier = tx.uuid || tx.reference;
      const verified = await verifyWithProvider(String(identifier), eventType);
      if (!verified.ok) {
        return finish(false, verified.reason ?? 'verification_failed', 200);
      }
      const checked = verified.tx ?? tx;
      if (checked.amount !== null && checked.amount !== undefined && Math.round(checked.amount) !== Number(payment.amount)) {
        await applySuccessfulPayment(env, String(payment.id), {
          providerTxUuid: checked.uuid,
          providerAmount: checked.amount,
          source: 'webhook',
        });
        return finish(false, 'amount_mismatch', 200);
      }
      const result = await applySuccessfulPayment(env, String(payment.id), {
        providerTxUuid: checked.uuid ?? tx.uuid,
        providerAmount: checked.amount ?? tx.amount,
        providerCharge: checked.charge ?? tx.charge,
        providerNetAmount: checked.netAmount ?? tx.netAmount,
        source: 'webhook',
      });
      return finish(result.ok, result.ok ? (result.alreadyProcessed ? 'duplicate_payment' : 'payment_confirmed') : result.reason ?? 'failed', 200);
    }
    if (eventType === 'collection.failed' || eventType === 'collection.cancelled') {
      await markPaymentFailed(env, String(payment.id), `Provider event: ${eventType}`);
      return finish(true, 'payment_failed', 200);
    }
    return finish(false, `unhandled_event:${eventType}`, 200);
  }

  if (eventType.startsWith('disbursement.')) {
    if (!tx.reference) return finish(false, 'missing_reference', 400);
    const payout = await env.DB.prepare('SELECT * FROM owner_payouts WHERE provider_reference = ? LIMIT 1')
      .bind(tx.reference)
      .first<Row>();
    if (!payout) return finish(false, 'unknown_payout_reference', 200);
    if (eventType === 'disbursement.completed' && tx.status === 'completed') {
      const verified = await verifyWithProvider(String(tx.uuid || tx.reference), eventType);
      if (!verified.ok) return finish(false, verified.reason ?? 'verification_failed', 200);
      const checked = verified.tx ?? tx;
      if (checked.amount !== null && checked.amount !== undefined && Math.round(checked.amount) !== Number(payout.amount)) {
        return finish(false, 'amount_mismatch', 200);
      }
      await env.DB.prepare(
        `UPDATE owner_payouts SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ? AND status IN ('pending','processing')`,
      )
        .bind(nowIso(), nowIso(), payout.id)
        .run();
      await postLedger(
        env,
        String(payout.id),
        [
          { accountCode: '2000', direction: 'debit', amount: Number(payout.amount) },
          { accountCode: '1100', direction: 'credit', amount: Number(payout.amount) },
        ],
        'owner_payout',
        String(payout.id),
        'Owner payout completed',
      );
      await notify(env, {
        userId: String(payout.owner_id),
        template: 'payout_completed',
        title: 'Payout completed',
        body: `Your payout ${payout.payout_reference} of UGX ${Number(payout.amount).toLocaleString()} was completed.`,
        data: { payoutId: payout.id },
      });
      await auditLog(env, { action: 'payout.completed', entityType: 'owner_payout', entityId: String(payout.id), metadata: { source: 'webhook' } });
      return finish(true, 'payout_completed', 200);
    }
    if (eventType === 'disbursement.failed' || eventType === 'disbursement.cancelled') {
      await env.DB.prepare(
        `UPDATE owner_payouts SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ? AND status IN ('pending','processing')`,
      )
        .bind(`Provider event: ${eventType}`, nowIso(), payout.id)
        .run();
      await notify(env, {
        userId: String(payout.owner_id),
        template: 'payout_failed',
        title: 'Payout failed',
        body: `Your payout ${payout.payout_reference} could not be completed.`,
        data: { payoutId: payout.id },
      });
      return finish(true, 'payout_failed', 200);
    }
    return finish(false, `unhandled_event:${eventType}`, 200);
  }

  return finish(false, 'unhandled_event', 200);
}

// ---------------------------------------------------------------------------
// Deposits and refunds
// ---------------------------------------------------------------------------

export async function listDepositsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push(`(payer_user_id = ? OR tenant_id IN (SELECT id FROM tenants WHERE user_id = ?)
      OR guest_id IN (SELECT id FROM guests WHERE user_id = ?))`);
    binds.push(ctx.userId, ctx.userId, ctx.userId);
  }
  const status = str(url.searchParams.get('status'), 40);
  if (status) {
    where.push('status = ?');
    binds.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT * FROM deposits ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  return jsonOk({ results: rows.results ?? [], page, pageSize }, request, env);
}

export async function refundDepositRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const deposit = await env.DB.prepare('SELECT * FROM deposits WHERE id = ?').bind(id).first<Row>();
  if (!deposit) return jsonError('NOT_FOUND', 'Deposit not found.', 404, request, env);
  if (!['held', 'pending', 'partially_refunded'].includes(String(deposit.status))) {
    return jsonError('INVALID_STATE', 'This deposit cannot be refunded.', 400, request, env);
  }
  const received = Number(deposit.amount_received);
  if (received <= 0) return jsonError('NO_FUNDS', 'No deposit funds have been received.', 400, request, env);
  const rawDeductions = Array.isArray(body.deductions) ? body.deductions.slice(0, 20) : [];
  const deductions: Array<{ reason: string; amount: number; evidence?: string }> = [];
  let deductionsTotal = 0;
  for (const raw of rawDeductions) {
    if (!raw || typeof raw !== 'object') continue;
    const d = raw as Record<string, unknown>;
    const reason = str(d.reason, 300);
    const amount = Math.max(0, Math.round(Number(d.amount ?? 0)));
    if (!reason || !Number.isFinite(amount) || amount <= 0) {
      return jsonError('INVALID_DEDUCTION', 'Each deduction needs a reason and a positive amount.', 400, request, env);
    }
    deductions.push({ reason, amount, evidence: str(d.evidence, 300) ?? undefined });
    deductionsTotal += amount;
  }
  if (deductionsTotal > received) {
    return jsonError('DEDUCTION_EXCEEDS_DEPOSIT', 'Deductions cannot exceed the deposit received.', 400, request, env);
  }
  if (deductionsTotal > 0 && !str(body.deductionNotes ?? body.deduction_notes, 1000)) {
    return jsonError('DEDUCTION_NOTES_REQUIRED', 'Add a supporting note for deposit deductions.', 400, request, env);
  }
  const refundAmount = received - deductionsTotal;
  const status = refundAmount <= 0 ? 'forfeited' : refundAmount < received ? 'partially_refunded' : 'refunded';
  const now = nowIso();
  const refundId = crypto.randomUUID();
  const pairing = parseJson(deposit.deduction_details_json) ?? [];
  const deductionDetails = Array.isArray(pairing) ? [...pairing, ...deductions] : deductions;
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      `UPDATE deposits SET status = ?, deductions_total = ?, deduction_details_json = ?, refund_amount = ?,
         refunded_at = ?, authorized_by = ?, updated_at = ? WHERE id = ?`,
    ).bind(status, deductionsTotal, JSON.stringify(deductionDetails), refundAmount, now, ctx.userId, now, id),
  ];
  if (refundAmount > 0) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO refunds (id, payment_id, deposit_id, booking_id, amount, reason, status, requested_by, approved_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?)`,
      ).bind(
        refundId,
        deposit.payment_id ?? null,
        id,
        deposit.booking_id ?? null,
        refundAmount,
        str(body.reason, 500) ?? 'Security deposit refund',
        ctx.userId,
        ctx.userId,
        now,
        now,
      ),
    );
  }
  await env.DB.batch(statements);
  await notify(env, {
    userId: deposit.payer_user_id ?? null,
    template: 'deposit_refund',
    title: 'Deposit refund processed',
    body: `Your deposit refund of UGX ${refundAmount.toLocaleString()} was approved. Deductions: UGX ${deductionsTotal.toLocaleString()}.`,
    data: { depositId: id, refundId: refundAmount > 0 ? refundId : null },
  });
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'deposit.refund_authorized',
    entityType: 'deposit',
    entityId: id,
    metadata: { refundAmount, deductionsTotal, status },
  });
  return jsonOk({ depositId: id, status, refundAmount, deductionsTotal, refundId: refundAmount > 0 ? refundId : null, note: 'Refund is marked approved. Complete it only after the funds are sent back.' }, request, env);
}

export async function listRefundsRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin', 'operations_admin']);
  if ('response' in auth) return auth.response;
  const status = str(url.searchParams.get('status'), 40);
  const rows = status
    ? await env.DB.prepare('SELECT * FROM refunds WHERE status = ? ORDER BY created_at DESC LIMIT 200').bind(status).all<Row>()
    : await env.DB.prepare('SELECT * FROM refunds ORDER BY created_at DESC LIMIT 200').all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

export async function createRefundRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const paymentId = str(body.paymentId ?? body.payment_id, 60);
  const invoiceId = str(body.invoiceId ?? body.invoice_id, 60);
  const depositId = str(body.depositId ?? body.deposit_id, 60);
  const bookingId = str(body.bookingId ?? body.booking_id, 60);
  const amount = Math.round(Number(body.amount ?? 0));
  const reason = str(body.reason, 500);
  if (!reason) return jsonError('REASON_REQUIRED', 'A refund reason is required.', 400, request, env);
  if (!Number.isFinite(amount) || amount <= 0) return jsonError('INVALID_AMOUNT', 'Enter a positive refund amount.', 400, request, env);
  if (paymentId) {
    const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(paymentId).first<Row>();
    if (!payment) return jsonError('NOT_FOUND', 'Payment not found.', 404, request, env);
    if (payment.status !== 'successful') return jsonError('NOT_REFUNDABLE', 'Only successful payments can be refunded.', 400, request, env);
    if (amount > Number(payment.amount)) return jsonError('INVALID_AMOUNT', 'Refund cannot exceed the payment amount.', 400, request, env);
  }
  const id = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO refunds (id, payment_id, invoice_id, deposit_id, booking_id, amount, reason, status, requested_by, approved_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?)`,
  )
    .bind(id, paymentId, invoiceId, depositId, bookingId, amount, reason, ctx.userId, ctx.userId, now, now)
    .run();
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'refund.approved',
    entityType: 'refund',
    entityId: id,
    metadata: { amount, paymentId, invoiceId, depositId, reason },
  });
  return jsonOk({ id, status: 'approved', amount, note: 'Approved refund. Complete only after the funds are returned to the payer.' }, request, env, 201);
}

export async function updateRefundRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const refund = await env.DB.prepare('SELECT * FROM refunds WHERE id = ?').bind(id).first<Row>();
  if (!refund) return jsonError('NOT_FOUND', 'Refund not found.', 404, request, env);
  const action = str(body.action, 20);
  const now = nowIso();
  if (action === 'complete') {
    if (!['approved', 'processing', 'requested'].includes(String(refund.status))) {
      return jsonError('INVALID_STATE', 'This refund cannot be completed.', 400, request, env);
    }
    if (!str(body.confirmationReference ?? body.confirmation_reference, 200) && !str(body.notes, 500)) {
      return jsonError('CONFIRMATION_REQUIRED', 'Provide a provider reference or note confirming the refund was sent.', 400, request, env);
    }
    await env.DB.prepare(
      `UPDATE refunds SET status = 'completed', provider_reference = COALESCE(?, provider_reference), completed_at = ?, approved_by = COALESCE(approved_by, ?), updated_at = ? WHERE id = ?`,
    )
      .bind(str(body.confirmationReference ?? body.confirmation_reference, 200), now, ctx.userId, now, id)
      .run();
    if (refund.payment_id) {
      const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(refund.payment_id).first<Row>();
      if (payment) {
        const totalRefunded = await env.DB.prepare(
          `SELECT COALESCE(SUM(amount), 0) AS total FROM refunds WHERE payment_id = ? AND status = 'completed'`,
        )
          .bind(refund.payment_id)
          .first<{ total: number }>();
        const refunded = Number(totalRefunded?.total ?? 0);
        await env.DB.prepare('UPDATE payments SET status = ?, updated_at = ? WHERE id = ?')
          .bind(refunded >= Number(payment.amount) ? 'refunded' : 'partially_refunded', now, payment.id)
          .run();
      }
    }
    await postLedger(
      env,
      `refund:${id}`,
      refund.deposit_id
        ? [
            { accountCode: '2100', direction: 'debit', amount: Number(refund.amount) },
            { accountCode: '1100', direction: 'credit', amount: Number(refund.amount) },
          ]
        : [
            { accountCode: '5100', direction: 'debit', amount: Number(refund.amount) },
            { accountCode: '1100', direction: 'credit', amount: Number(refund.amount) },
          ],
      'refund',
      id,
      'Refund completed',
    );
  } else if (action === 'reject') {
    await env.DB.prepare(`UPDATE refunds SET status = 'rejected', approved_by = ?, updated_at = ? WHERE id = ?`)
      .bind(ctx.userId, now, id)
      .run();
  } else {
    return jsonError('INVALID_ACTION', 'Use action complete or reject.', 400, request, env);
  }
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: `refund.${action}`,
    entityType: 'refund',
    entityId: id,
    before: { status: refund.status },
    metadata: { amount: refund.amount, providerReference: str(body.confirmationReference ?? body.confirmation_reference, 200) },
  });
  const updated = await env.DB.prepare('SELECT * FROM refunds WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

// ---------------------------------------------------------------------------
// Owner subscriptions
// ---------------------------------------------------------------------------

export async function ownerSubscriptionRoute(env: Env, request: Request, ctx: AuthContext): Promise<Response> {
  const current = await env.DB.prepare(
    `SELECT s.*, p.name AS plan_name, p.code AS plan_code, p.features_json, p.max_properties
     FROM owner_subscriptions s JOIN pricing_plans p ON p.id = s.plan_id
     WHERE s.owner_id = ? AND s.status = 'active' AND s.ends_at >= ? ORDER BY s.ends_at DESC LIMIT 1`,
  )
    .bind(ctx.userId, todayDate())
    .first<Row>();
  const history = await env.DB.prepare(
    `SELECT s.*, p.name AS plan_name, p.code AS plan_code FROM owner_subscriptions s
     JOIN pricing_plans p ON p.id = s.plan_id WHERE s.owner_id = ? ORDER BY s.created_at DESC LIMIT 20`,
  )
    .bind(ctx.userId)
    .all<Row>();
  const plans = await env.DB.prepare('SELECT * FROM pricing_plans WHERE is_active = 1 ORDER BY sort_order').all<Row>();
  return jsonOk(
    {
      current: current ? { ...current, features: parseJson(current.features_json) ?? [] } : null,
      history: history.results ?? [],
      plans: (plans.results ?? []).map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        monthlyPrice: p.monthly_price,
        annualPrice: p.annual_price,
        features: parseJson(p.features_json) ?? [],
        maxProperties: p.max_properties,
      })),
    },
    request,
    env,
  );
}

export async function createSubscriptionRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const planId = str(body.planId ?? body.plan_id, 60);
  const planCode = str(body.planCode ?? body.plan_code, 40);
  const plan = planId
    ? await env.DB.prepare('SELECT * FROM pricing_plans WHERE id = ? AND is_active = 1').bind(planId).first<Row>()
    : planCode
      ? await env.DB.prepare('SELECT * FROM pricing_plans WHERE code = ? AND is_active = 1').bind(planCode).first<Row>()
      : null;
  if (!plan) return jsonError('NOT_FOUND', 'Subscription plan not found.', 404, request, env);
  const cycle = str(body.billingCycle ?? body.billing_cycle, 20) ?? 'monthly';
  if (!['monthly', 'annual'].includes(cycle)) {
    return jsonError('INVALID_CYCLE', 'Billing cycle must be monthly or annual.', 400, request, env);
  }
  const amount = cycle === 'annual' ? Number(plan.annual_price) : Number(plan.monthly_price);
  const startsAt = todayDate();
  const endsAt = addMonths(startsAt, cycle === 'annual' ? 12 : 1);
  const id = crypto.randomUUID();
  const now = nowIso();
  // Ensure the owner record exists.
  await env.DB.prepare(
    `INSERT OR IGNORE INTO owners (owner_id, owner_type, phone, payout_phone, created_at, updated_at) VALUES (?, 'individual', ?, ?, ?, ?)`,
  )
    .bind(ctx.userId, ctx.phone, ctx.phone, now, now)
    .run();
  if (amount <= 0) {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO owner_subscriptions
           (id, owner_id, plan_id, billing_cycle, amount, status, starts_at, ends_at, auto_renew, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 'active', ?, ?, 1, ?, ?)`,
      ).bind(id, ctx.userId, plan.id, cycle, startsAt, endsAt, now, now),
      env.DB.prepare(
        `UPDATE owner_subscriptions SET status = 'cancelled', updated_at = ? WHERE owner_id = ? AND id <> ? AND status = 'active'`,
      ).bind(now, ctx.userId, id),
    ]);
    return jsonOk({ subscriptionId: id, plan: plan.code, status: 'active', amount: 0, invoice: null }, request, env, 201);
  }
  await env.DB.prepare(
    `INSERT INTO owner_subscriptions
       (id, owner_id, plan_id, billing_cycle, amount, status, starts_at, ends_at, auto_renew, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'past_due', ?, ?, 1, ?, ?)`,
  )
    .bind(id, ctx.userId, plan.id, cycle, amount, startsAt, endsAt, now, now)
    .run();
  const invoice = await createInvoice(env, {
    invoiceType: 'subscription',
    ownerId: ctx.userId,
    subscriptionId: id,
    payerUserId: ctx.userId,
    dueDate: startsAt,
    notes: `${plan.name} subscription (${cycle})`,
    sourceKey: `subscription:${id}:${startsAt}`,
    pricingSnapshot: { subscriptionStartsAt: startsAt, subscriptionEndsAt: endsAt, planCode: plan.code, cycle },
    items: [{ itemType: 'subscription', description: `${plan.name} — ${cycle} subscription`, unitAmount: amount }],
    createdBy: ctx.userId,
  });
  await env.DB.prepare('UPDATE owner_subscriptions SET invoice_id = ? WHERE id = ?').bind(invoice.id, id).run();
  return jsonOk(
    { subscriptionId: id, plan: plan.code, status: 'past_due', amount, invoice: { id: invoice.id, invoiceNumber: invoice.invoiceNumber, total: amount } },
    request,
    env,
    201,
  );
}

export async function updateSubscriptionRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const subscription = await env.DB.prepare('SELECT * FROM owner_subscriptions WHERE id = ?').bind(id).first<Row>();
  if (!subscription) return jsonError('NOT_FOUND', 'Subscription not found.', 404, request, env);
  if (!isStaff(ctx) && subscription.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this subscription.', 403, request, env);
  }
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const action = str(body.action, 30);
  if (action === 'cancel') {
    await env.DB.prepare(`UPDATE owner_subscriptions SET status = 'cancelled', auto_renew = 0, updated_at = ? WHERE id = ?`)
      .bind(nowIso(), id)
      .run();
  } else if (action === 'auto_renew') {
    await env.DB.prepare('UPDATE owner_subscriptions SET auto_renew = ?, updated_at = ? WHERE id = ?')
      .bind(bool(body.autoRenew ?? body.auto_renew) ? 1 : 0, nowIso(), id)
      .run();
  } else {
    return jsonError('INVALID_ACTION', 'Use action cancel or auto_renew.', 400, request, env);
  }
  const updated = await env.DB.prepare('SELECT * FROM owner_subscriptions WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

export async function runSubscriptionRenewalsRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const today = todayDate();
  const due = await env.DB.prepare(
    `SELECT s.*, p.name AS plan_name FROM owner_subscriptions s JOIN pricing_plans p ON p.id = s.plan_id
     WHERE s.status = 'active' AND s.auto_renew = 1 AND s.ends_at <= ?`,
  )
    .bind(addDays(today, 3))
    .all<Row>();
  let created = 0;
  for (const sub of due.results ?? []) {
    const startsAt = addDays(String(sub.ends_at), 1);
    const endsAt = addMonths(startsAt, String(sub.billing_cycle) === 'annual' ? 12 : 1);
    const existing = await env.DB.prepare('SELECT id FROM invoices WHERE source_key = ? LIMIT 1')
      .bind(`subscription:${sub.id}:${startsAt}`)
      .first<Row>();
    if (existing) continue;
    const invoice = await createInvoice(env, {
      invoiceType: 'subscription',
      ownerId: String(sub.owner_id),
      subscriptionId: String(sub.id),
      payerUserId: String(sub.owner_id),
      dueDate: startsAt,
      notes: `${sub.plan_name} renewal (${sub.billing_cycle})`,
      sourceKey: `subscription:${sub.id}:${startsAt}`,
      pricingSnapshot: { subscriptionStartsAt: startsAt, subscriptionEndsAt: endsAt, renewal: true },
      items: [{ itemType: 'subscription', description: `${sub.plan_name} renewal — ${sub.billing_cycle}`, unitAmount: Number(sub.amount) }],
      createdBy: ctx.userId,
    });
    await notify(env, {
      userId: String(sub.owner_id),
      template: 'subscription_renewal',
      title: 'Subscription renewal invoice',
      body: `Your ${sub.plan_name} subscription renews on ${startsAt}. Invoice ${invoice.invoiceNumber} is ready.`,
      data: { invoiceId: invoice.id, subscriptionId: sub.id },
    });
    created += 1;
  }
  await auditLog(env, { actorUserId: ctx.userId, action: 'subscription.renewals_run', metadata: { checked: (due.results ?? []).length, created } });
  return jsonOk({ checked: (due.results ?? []).length, invoicesCreated: created }, request, env);
}

// ---------------------------------------------------------------------------
// Expenses, owner statements and payouts
// ---------------------------------------------------------------------------

export async function createExpenseRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'host', 'property_manager', 'finance_admin', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  let ownerId = ctx.userId;
  if (propertyId) {
    const property = await env.DB.prepare('SELECT owner_id FROM properties WHERE id = ?').bind(propertyId).first<Row>();
    if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
    if (!isStaff(ctx) && property.owner_id !== ctx.userId) {
      return jsonError('FORBIDDEN', 'You do not have access to this property.', 403, request, env);
    }
    ownerId = isStaff(ctx) && str(body.ownerId ?? body.owner_id, 60) ? String(body.ownerId ?? body.owner_id) : String(property.owner_id);
  } else if (isStaff(ctx) && str(body.ownerId ?? body.owner_id, 60)) {
    ownerId = String(body.ownerId ?? body.owner_id);
  }
  const category = str(body.category, 60);
  const description = str(body.description, 1000);
  const amount = Math.round(Number(body.amount ?? 0));
  const expenseDate = isDate(body.expenseDate as string) ? String(body.expenseDate) : todayDate();
  if (!category || !description) return jsonError('INVALID_INPUT', 'Category and description are required.', 400, request, env);
  if (!Number.isFinite(amount) || amount < 0) return jsonError('INVALID_AMOUNT', 'Enter a valid expense amount.', 400, request, env);
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO expenses (id, owner_id, property_id, unit_id, lease_id, booking_id, category, description, amount,
       expense_date, receipt_url, status, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recorded', ?, ?)`,
  )
    .bind(
      id,
      ownerId,
      propertyId,
      str(body.unitId ?? body.unit_id, 60),
      str(body.leaseId ?? body.lease_id, 60),
      str(body.bookingId ?? body.booking_id, 60),
      category,
      description,
      amount,
      expenseDate,
      str(body.receiptUrl ?? body.receipt_url, 500),
      ctx.userId,
      nowIso(),
    )
    .run();
  const created = await env.DB.prepare('SELECT * FROM expenses WHERE id = ?').bind(id).first<Row>();
  return jsonOk(created, request, env, 201);
}

export async function listExpensesRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push('e.owner_id = ?');
    binds.push(ctx.userId);
  }
  const propertyId = str(url.searchParams.get('propertyId'), 60);
  if (propertyId) {
    where.push('e.property_id = ?');
    binds.push(propertyId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT e.*, p.name AS property_name FROM expenses e LEFT JOIN properties p ON p.id = e.property_id
     ${whereSql} ORDER BY e.expense_date DESC, e.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<Row>();
  return jsonOk({ results: rows.results ?? [], page, pageSize }, request, env);
}

export async function generateStatementRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin', 'operations_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const ownerId = str(body.ownerId ?? body.owner_id, 60);
  const periodStart = str(body.periodStart ?? body.period_start, 10);
  const periodEnd = str(body.periodEnd ?? body.period_end, 10);
  if (!ownerId || !isDate(periodStart) || !isDate(periodEnd) || periodEnd < periodStart) {
    return jsonError('INVALID_INPUT', 'ownerId, periodStart and periodEnd are required.', 400, request, env);
  }
  const owner = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(ownerId).first<Row>();
  if (!owner) return jsonError('NOT_FOUND', 'Owner not found.', 404, request, env);

  const rentPaid = await env.DB.prepare(
    `SELECT COALESCE(SUM(amount_paid), 0) AS total FROM invoices
     WHERE owner_id = ? AND invoice_type = 'rent' AND paid_at >= ? AND paid_at < ?`,
  )
    .bind(ownerId, `${periodStart}T00:00:00.000Z`, `${addDays(periodEnd, 1)}T00:00:00.000Z`)
    .first<{ total: number }>();
  const shortStay = await env.DB.prepare(
    `SELECT COALESCE(SUM(b.total_accommodation + b.cleaning_fee + b.extra_guest_fee), 0) AS total
     FROM bookings b JOIN properties p ON p.id = b.property_id
     WHERE p.owner_id = ? AND b.status NOT IN ('cancelled','declined') AND b.check_out BETWEEN ? AND ?`,
  )
    .bind(ownerId, periodStart, periodEnd)
    .first<{ total: number }>();
  const commissionsRow = await env.DB.prepare(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM commissions
     WHERE owner_id = ? AND created_at >= ? AND created_at < ? AND status <> 'waived'`,
  )
    .bind(ownerId, `${periodStart}T00:00:00.000Z`, `${addDays(periodEnd, 1)}T00:00:00.000Z`)
    .first<{ total: number }>();
  const expensesRow = await env.DB.prepare(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE owner_id = ? AND expense_date BETWEEN ? AND ?`,
  )
    .bind(ownerId, periodStart, periodEnd)
    .first<{ total: number }>();
  const priorPayouts = await env.DB.prepare(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM owner_payouts
     WHERE owner_id = ? AND status IN ('completed','processing') AND created_at >= ? AND created_at < ?`,
  )
    .bind(ownerId, `${periodStart}T00:00:00.000Z`, `${addDays(periodEnd, 1)}T00:00:00.000Z`)
    .first<{ total: number }>();

  const grossRent = Number(rentPaid?.total ?? 0);
  const grossShortStay = Number(shortStay?.total ?? 0);
  const commissionsTotal = Number(commissionsRow?.total ?? 0);
  const expensesTotal = Number(expensesRow?.total ?? 0);
  const otherDeductions = Number(priorPayouts?.total ?? 0);
  const netPayout = Math.max(0, grossRent + grossShortStay - commissionsTotal - expensesTotal - otherDeductions);
  const id = crypto.randomUUID();
  const number = referenceNumber('STMT');
  await env.DB.prepare(
    `INSERT INTO owner_statements
       (id, statement_number, owner_id, period_start, period_end, gross_rent, gross_short_stay, gross_other,
        management_fees, commissions_total, expenses_total, other_deductions, net_payout, status, generated_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'issued', ?, ?)`,
  )
    .bind(
      id,
      number,
      ownerId,
      periodStart,
      periodEnd,
      grossRent,
      grossShortStay,
      commissionsTotal,
      commissionsTotal,
      expensesTotal,
      otherDeductions,
      netPayout,
      nowIso(),
      nowIso(),
    )
    .run();
  await notify(env, {
    userId: ownerId,
    template: 'owner_statement',
    title: 'Owner statement ready',
    body: `Statement ${number} for ${periodStart} to ${periodEnd} is ready. Net payout: UGX ${netPayout.toLocaleString()}.`,
    data: { statementId: id },
  });
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'statement.generated',
    entityType: 'owner_statement',
    entityId: id,
    metadata: { ownerId, periodStart, periodEnd, netPayout },
  });
  const statement = await env.DB.prepare('SELECT * FROM owner_statements WHERE id = ?').bind(id).first<Row>();
  return jsonOk(statement, request, env, 201);
}

export async function listStatementsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push('owner_id = ?');
    binds.push(ctx.userId);
  }
  const ownerId = str(url.searchParams.get('ownerId'), 60);
  if (ownerId && isStaff(ctx)) {
    where.push('owner_id = ?');
    binds.push(ownerId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(`SELECT * FROM owner_statements ${whereSql} ORDER BY period_start DESC LIMIT 100`)
    .bind(...binds)
    .all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

export async function createPayoutRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const ownerId = str(body.ownerId ?? body.owner_id, 60);
  const statementId = str(body.statementId ?? body.statement_id, 60);
  const method = str(body.payoutMethod ?? body.payout_method, 20) ?? 'manual';
  if (!ownerId) return jsonError('INVALID_INPUT', 'ownerId is required.', 400, request, env);
  if (!['manual', 'marzpay', 'bank'].includes(method)) return jsonError('INVALID_METHOD', 'Choose manual, marzpay or bank.', 400, request, env);
  const owner = await env.DB.prepare('SELECT id, phone FROM users WHERE id = ?').bind(ownerId).first<Row>();
  if (!owner) return jsonError('NOT_FOUND', 'Owner not found.', 404, request, env);
  let amount = intOrNull(body.amount);
  let statement: Row | null = null;
  if (statementId) {
    statement = await env.DB.prepare('SELECT * FROM owner_statements WHERE id = ?').bind(statementId).first<Row>();
    if (!statement) return jsonError('NOT_FOUND', 'Statement not found.', 404, request, env);
    if (statement.owner_id !== ownerId) return jsonError('INVALID_INPUT', 'Statement does not belong to this owner.', 400, request, env);
    if (amount === null) amount = Number(statement.net_payout);
    const existing = await env.DB.prepare(
      `SELECT id FROM owner_payouts WHERE statement_id = ? AND status IN ('pending','processing','completed') LIMIT 1`,
    )
      .bind(statementId)
      .first<Row>();
    if (existing) return jsonError('PAYOUT_EXISTS', 'A payout already exists for this statement.', 409, request, env);
  }
  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return jsonError('INVALID_AMOUNT', 'A positive payout amount is required.', 400, request, env);
  }
  const phoneNumber = str(body.phoneNumber ?? body.phone_number, 30);
  if (method === 'marzpay') {
    if (!phoneNumber) return jsonError('INVALID_PHONE', 'A phone number is required for MarzPay payouts.', 400, request, env);
    if (!isMarzPayConfigured(env)) {
      return jsonError('PROVIDER_NOT_CONFIGURED', 'MarzPay is not configured. Use the manual payout workflow.', 503, request, env);
    }
  }
  const id = crypto.randomUUID();
  const payoutReference = referenceNumber('PAYOUT');
  const providerReference = crypto.randomUUID();
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO owner_payouts
       (id, payout_reference, owner_id, statement_id, amount, payout_method, phone_number, status,
        provider_reference, approved_by, approved_at, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      payoutReference,
      ownerId,
      statementId,
      amount,
      method,
      phoneNumber,
      method === 'marzpay' ? providerReference : null,
      ctx.userId,
      now,
      str(body.notes, 1000),
      now,
      now,
    )
    .run();

  let status = 'pending';
  let providerNote: string | null = null;
  if (method === 'marzpay') {
    const result = await sendMoney(env, {
      amount,
      phoneNumber: phoneNumber!,
      reference: providerReference,
      description: `Owner payout ${payoutReference}`,
      metadata: [{ payoutId: id }, { ownerId }],
    });
    if (result.ok) {
      status = 'processing';
      await env.DB.prepare(`UPDATE owner_payouts SET status = 'processing', updated_at = ? WHERE id = ?`).bind(nowIso(), id).run();
      providerNote = 'Payout sent to MarzPay. Completion awaits the MarzPay disbursement webhook.';
    } else {
      status = 'failed';
      await env.DB.prepare(`UPDATE owner_payouts SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ?`)
        .bind((result.message ?? 'MarzPay payout failed').slice(0, 500), nowIso(), id)
        .run();
      providerNote = result.message ?? 'MarzPay payout failed';
    }
  }
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'payout.created',
    entityType: 'owner_payout',
    entityId: id,
    metadata: { ownerId, amount, method, statementId, status },
  });
  const payout = await env.DB.prepare('SELECT * FROM owner_payouts WHERE id = ?').bind(id).first<Row>();
  return jsonOk({ payout, providerNote, note: 'A payout is not complete until confirmation is recorded.' }, request, env, 201);
}

export async function updatePayoutRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const payout = await env.DB.prepare('SELECT * FROM owner_payouts WHERE id = ?').bind(id).first<Row>();
  if (!payout) return jsonError('NOT_FOUND', 'Payout not found.', 404, request, env);
  if (payout.status === 'completed') return jsonError('ALREADY_COMPLETED', 'This payout is already completed.', 409, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const action = str(body.action, 20);
  const now = nowIso();
  if (action === 'complete') {
    if (payout.payout_method === 'marzpay' && !str(body.confirmationReference ?? body.confirmation_reference, 200)) {
      return jsonError('CONFIRMATION_REQUIRED', 'Provide the MarzPay confirmation reference before completing this payout.', 400, request, env);
    }
    if (!str(body.confirmationReference ?? body.confirmation_reference, 200) && !str(body.notes, 500)) {
      return jsonError('CONFIRMATION_REQUIRED', 'Provide a payment reference or note confirming the payout was sent.', 400, request, env);
    }
    await env.DB.prepare(
      `UPDATE owner_payouts SET status = 'completed', completed_at = ?, notes = COALESCE(?, notes), failure_reason = NULL, updated_at = ? WHERE id = ?`,
    )
      .bind(now, str(body.notes, 1000), now, id)
      .run();
    await postLedger(
      env,
      id,
      [
        { accountCode: '2000', direction: 'debit', amount: Number(payout.amount) },
        { accountCode: '1100', direction: 'credit', amount: Number(payout.amount) },
      ],
      'owner_payout',
      id,
      'Owner payout completed',
    );
    if (payout.statement_id) {
      await env.DB.prepare(`UPDATE owner_statements SET status = 'paid' WHERE id = ?`).bind(payout.statement_id).run();
    }
    await notify(env, {
      userId: String(payout.owner_id),
      template: 'payout_completed',
      title: 'Payout completed',
      body: `Your payout ${payout.payout_reference} of UGX ${Number(payout.amount).toLocaleString()} was completed.`,
      data: { payoutId: id },
    });
  } else if (action === 'fail' || action === 'cancel') {
    await env.DB.prepare(
      `UPDATE owner_payouts SET status = ?, failure_reason = ?, updated_at = ? WHERE id = ?`,
    )
      .bind(action === 'fail' ? 'failed' : 'cancelled', str(body.reason, 500), now, id)
      .run();
  } else {
    return jsonError('INVALID_ACTION', 'Use action complete, fail or cancel.', 400, request, env);
  }
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: `payout.${action}`,
    entityType: 'owner_payout',
    entityId: id,
    before: { status: payout.status },
    metadata: { amount: payout.amount, ownerId: payout.owner_id, confirmation: str(body.confirmationReference ?? body.confirmation_reference, 200) },
  });
  const updated = await env.DB.prepare('SELECT * FROM owner_payouts WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

export async function listPayoutsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!isStaff(ctx)) {
    where.push('owner_id = ?');
    binds.push(ctx.userId);
  }
  const status = str(url.searchParams.get('status'), 30);
  if (status) {
    where.push('status = ?');
    binds.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(`SELECT * FROM owner_payouts ${whereSql} ORDER BY created_at DESC LIMIT 200`)
    .bind(...binds)
    .all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

// ---------------------------------------------------------------------------
// Maintenance and work orders
// ---------------------------------------------------------------------------

export async function createMaintenanceRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const propertyId = str(body.propertyId ?? body.property_id, 60);
  const property = propertyId ? await env.DB.prepare('SELECT * FROM properties WHERE id = ?').bind(propertyId).first<Row>() : null;
  if (!property) return jsonError('NOT_FOUND', 'Property not found.', 404, request, env);
  const categories = ['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'internet', 'appliances', 'general'];
  const category = str(body.category, 40) ?? 'general';
  const description = str(body.description, 3000);
  if (!categories.includes(category)) return jsonError('INVALID_CATEGORY', 'Choose a valid maintenance category.', 400, request, env);
  if (!description) return jsonError('INVALID_DESCRIPTION', 'Describe the maintenance problem.', 400, request, env);

  let tenantId: string | null = null;
  if (isStaff(ctx) || property.owner_id === ctx.userId) {
    tenantId = str(body.tenantId ?? body.tenant_id, 60);
  } else {
    const tenant = await env.DB.prepare('SELECT id FROM tenants WHERE user_id = ? LIMIT 1').bind(ctx.userId).first<Row>();
    const hasLease = tenant
      ? await env.DB.prepare(`SELECT id FROM leases WHERE tenant_id = ? AND property_id = ? AND status = 'active' LIMIT 1`)
          .bind(tenant.id, propertyId)
          .first<Row>()
      : null;
    if (!hasLease) return jsonError('FORBIDDEN', 'You can only submit maintenance requests for your tenancy.', 403, request, env);
    tenantId = String(tenant!.id);
  }
  const unitId = str(body.unitId ?? body.unit_id, 60);
  if (unitId) {
    const unit = await env.DB.prepare('SELECT id FROM property_units WHERE id = ? AND property_id = ?').bind(unitId, propertyId).first<Row>();
    if (!unit) return jsonError('INVALID_UNIT', 'Unit does not belong to this property.', 400, request, env);
  }
  const priority = str(body.priority, 20) ?? 'normal';
  if (!['low', 'normal', 'high', 'urgent'].includes(priority)) return jsonError('INVALID_PRIORITY', 'Invalid priority.', 400, request, env);
  const id = crypto.randomUUID();
  const requestNumber = referenceNumber('MNT');
  await env.DB.prepare(
    `INSERT INTO maintenance_requests
       (id, request_number, property_id, unit_id, tenant_id, submitted_by, category, description, photos_json,
        priority, preferred_visit_at, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
  )
    .bind(
      id,
      requestNumber,
      propertyId,
      unitId,
      tenantId,
      ctx.userId,
      category,
      description,
      JSON.stringify(Array.isArray(body.photos) ? body.photos.slice(0, 10) : []),
      priority,
      str(body.preferredVisitAt ?? body.preferred_visit_at, 50),
      nowIso(),
      nowIso(),
    )
    .run();
  await notify(env, {
    userId: String(property.owner_id),
    template: 'maintenance_new',
    title: 'New maintenance request',
    body: `${requestNumber} (${category}, ${priority}): ${description.slice(0, 160)}`,
    data: { requestId: id, propertyId },
  });
  const created = await env.DB.prepare('SELECT * FROM maintenance_requests WHERE id = ?').bind(id).first<Row>();
  return jsonOk(created, request, env, 201);
}

export async function listMaintenanceRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (isStaff(ctx)) {
    // all
  } else if (ctx.roles.includes('owner') || ctx.roles.includes('host')) {
    where.push('p.owner_id = ?');
    binds.push(ctx.userId);
  } else {
    where.push('(m.submitted_by = ? OR m.tenant_id IN (SELECT id FROM tenants WHERE user_id = ?))');
    binds.push(ctx.userId, ctx.userId);
  }
  const status = str(url.searchParams.get('status'), 30);
  if (status) {
    where.push('m.status = ?');
    binds.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT m.*, p.name AS property_name, u.unit_number
     FROM maintenance_requests m JOIN properties p ON p.id = m.property_id
     LEFT JOIN property_units u ON u.id = m.unit_id
     ${whereSql} ORDER BY m.created_at DESC LIMIT 200`,
  )
    .bind(...binds)
    .all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

async function loadMaintenanceScoped(env: Env, id: string, ctx: AuthContext): Promise<Row | null> {
  const row = await env.DB.prepare(
    `SELECT m.*, p.owner_id FROM maintenance_requests m JOIN properties p ON p.id = m.property_id WHERE m.id = ?`,
  )
    .bind(id)
    .first<Row>();
  if (!row) return null;
  if (isStaff(ctx) || row.owner_id === ctx.userId || row.submitted_by === ctx.userId) return row;
  if (row.tenant_id) {
    const tenant = await env.DB.prepare('SELECT user_id FROM tenants WHERE id = ?').bind(row.tenant_id).first<Row>();
    if (tenant?.user_id === ctx.userId) return row;
  }
  return null;
}

export async function updateMaintenanceRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const existing = await loadMaintenanceScoped(env, id, ctx);
  if (!existing) return jsonError('NOT_FOUND', 'Maintenance request not found.', 404, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const canManage = isStaff(ctx) || existing.owner_id === ctx.userId;
  if (!canManage) return jsonError('FORBIDDEN', 'Only staff or the property owner can update this request.', 403, request, env);
  const status = str(body.status, 30);
  const allowed = ['open', 'assigned', 'in_progress', 'awaiting_approval', 'completed', 'cancelled'];
  if (!status || !allowed.includes(status)) return jsonError('INVALID_STATUS', 'Invalid maintenance status.', 400, request, env);
  await env.DB.prepare('UPDATE maintenance_requests SET status = ?, updated_at = ? WHERE id = ?')
    .bind(status, nowIso(), id)
    .run();
  const submitter = await env.DB.prepare('SELECT user_id FROM tenants WHERE id = ?').bind(existing.tenant_id).first<Row>();
  await notify(env, {
    userId: existing.submitted_by ?? (submitter?.user_id ? String(submitter.user_id) : null),
    template: 'maintenance_update',
    title: 'Maintenance update',
    body: `Request ${existing.request_number} is now ${status.replace(/_/g, ' ')}.`,
    data: { requestId: id },
  });
  await auditLog(env, { actorUserId: ctx.userId, actorRole: ctx.roles.join(','), action: 'maintenance.status_changed', entityType: 'maintenance_request', entityId: id, before: { status: existing.status }, after: { status } });
  const updated = await env.DB.prepare('SELECT * FROM maintenance_requests WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

export async function createWorkOrderRoute(env: Env, requestId: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['owner', 'property_manager', 'operations_admin', 'maintenance', 'super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const existing = await env.DB.prepare(
    `SELECT m.*, p.owner_id FROM maintenance_requests m JOIN properties p ON p.id = m.property_id WHERE m.id = ?`,
  )
    .bind(requestId)
    .first<Row>();
  if (!existing) return jsonError('NOT_FOUND', 'Maintenance request not found.', 404, request, env);
  if (!isStaff(ctx) && !ctx.roles.includes('maintenance') && existing.owner_id !== ctx.userId) {
    return jsonError('FORBIDDEN', 'You do not have access to this request.', 403, request, env);
  }
  const body = (await readJson(request)) ?? {};
  const estimate = intOrNull(body.estimateAmount ?? body.estimate_amount);
  if (estimate !== null && (estimate < 0 || estimate > 100_000_000)) {
    return jsonError('INVALID_ESTIMATE', 'Enter a valid estimate amount.', 400, request, env);
  }
  const id = crypto.randomUUID();
  const approvalStatus = estimate !== null && estimate > 0 ? 'pending' : 'not_required';
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO work_orders (id, request_id, property_id, assigned_to, estimate_amount, approval_status, status, work_notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
    ).bind(
      id,
      requestId,
      existing.property_id,
      str(body.assignedTo ?? body.assigned_to, 60),
      estimate,
      approvalStatus,
      str(body.notes, 2000),
      nowIso(),
      nowIso(),
    ),
    env.DB.prepare(`UPDATE maintenance_requests SET status = ?, updated_at = ? WHERE id = ?`)
      .bind(approvalStatus === 'pending' ? 'awaiting_approval' : 'assigned', nowIso(), requestId),
  ]);
  if (approvalStatus === 'pending') {
    await notify(env, {
      userId: String(existing.owner_id),
      template: 'maintenance_estimate',
      title: 'Maintenance estimate needs approval',
      body: `Estimate of UGX ${estimate!.toLocaleString()} for request ${existing.request_number} needs your approval.`,
      data: { requestId, workOrderId: id },
    });
  }
  const workOrder = await env.DB.prepare('SELECT * FROM work_orders WHERE id = ?').bind(id).first<Row>();
  return jsonOk(workOrder, request, env, 201);
}

export async function updateWorkOrderRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const order = await env.DB.prepare(
    `SELECT w.*, m.owner_id, m.tenant_id, m.request_number, m.submitted_by FROM work_orders w
     JOIN (SELECT m.*, p.owner_id FROM maintenance_requests m JOIN properties p ON p.id = m.property_id) m ON m.id = w.request_id
     WHERE w.id = ?`,
  )
    .bind(id)
    .first<Row>();
  if (!order) return jsonError('NOT_FOUND', 'Work order not found.', 404, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const isOwner = order.owner_id === ctx.userId;
  const isTenant = order.submitted_by === ctx.userId || (order.tenant_id && ctx.userId === order.tenant_id);
  const manager = isStaff(ctx) || isOwner || ctx.roles.includes('maintenance');
  const now = nowIso();
  const updates: string[] = [];
  const binds: unknown[] = [];

  if (body.approvalStatus !== undefined || body.approval_status !== undefined) {
    if (!isStaff(ctx) && !isOwner) return jsonError('FORBIDDEN', 'Only the owner or staff can approve estimates.', 403, request, env);
    const approval = String(body.approvalStatus ?? body.approval_status);
    if (!['approved', 'rejected'].includes(approval)) return jsonError('INVALID_APPROVAL', 'Approval must be approved or rejected.', 400, request, env);
    updates.push('approval_status = ?', 'approved_by = ?');
    binds.push(approval, ctx.userId);
    if (approval === 'approved') {
      await env.DB.prepare(`UPDATE maintenance_requests SET status = 'in_progress', updated_at = ? WHERE id = ?`).bind(now, order.request_id).run();
    }
  }
  if (body.status !== undefined) {
    const status = String(body.status);
    if (!['open', 'in_progress', 'completed', 'cancelled'].includes(status)) return jsonError('INVALID_STATUS', 'Invalid work order status.', 400, request, env);
    if (!manager && status !== 'cancelled') return jsonError('FORBIDDEN', 'Only assigned staff or the owner can update this work order.', 403, request, env);
    if (order.approval_status === 'pending' && status === 'in_progress') {
      return jsonError('APPROVAL_PENDING', 'The estimate must be approved before work starts.', 400, request, env);
    }
    updates.push('status = ?');
    binds.push(status);
    if (status === 'completed') {
      updates.push('completed_at = ?');
      binds.push(now);
      const expense = intOrNull(body.expenseAmount ?? body.expense_amount);
      if (expense !== null && expense > 0) {
        const expenseId = crypto.randomUUID();
        await env.DB.prepare(
          `INSERT INTO expenses (id, owner_id, property_id, category, description, amount, expense_date, status, created_by, created_at)
           VALUES (?, ?, ?, 'maintenance', ?, ?, ?, 'recorded', ?, ?)`,
        )
          .bind(expenseId, order.owner_id, order.property_id, `Work order for ${order.request_number}`, expense, todayDate(), ctx.userId, now)
          .run();
        updates.push('expense_id = ?');
        binds.push(expenseId);
      }
      await env.DB.prepare(`UPDATE maintenance_requests SET status = 'completed', updated_at = ? WHERE id = ?`).bind(now, order.request_id).run();
    }
  }
  if (body.workNotes !== undefined || body.work_notes !== undefined) {
    updates.push('work_notes = ?');
    binds.push(str(body.workNotes ?? body.work_notes, 3000));
  }
  if (body.tenantFeedback !== undefined || body.tenant_feedback !== undefined || body.rating !== undefined) {
    if (!isTenant && !isStaff(ctx)) return jsonError('FORBIDDEN', 'Only the tenant can give feedback.', 403, request, env);
    const rating = intOrNull(body.rating ?? body.tenantFeedbackRating ?? body.tenant_feedback_rating);
    if (rating !== null && (rating < 1 || rating > 5)) return jsonError('INVALID_RATING', 'Rating must be 1 to 5.', 400, request, env);
    updates.push('tenant_feedback_rating = COALESCE(?, tenant_feedback_rating)', 'tenant_feedback = COALESCE(?, tenant_feedback)');
    binds.push(rating, str(body.tenantFeedback ?? body.tenant_feedback ?? body.feedback, 2000));
  }
  if (body.assignedTo !== undefined || body.assigned_to !== undefined) {
    if (!manager) return jsonError('FORBIDDEN', 'Only staff or the owner can assign work orders.', 403, request, env);
    updates.push('assigned_to = ?');
    binds.push(str(body.assignedTo ?? body.assigned_to, 60));
  }
  if (updates.length === 0) return jsonOk(order, request, env);
  updates.push('updated_at = ?');
  binds.push(now);
  await env.DB.prepare(`UPDATE work_orders SET ${updates.join(', ')} WHERE id = ?`).bind(...binds, id).run();
  await auditLog(env, { actorUserId: ctx.userId, actorRole: ctx.roles.join(','), action: 'work_order.updated', entityType: 'work_order', entityId: id, metadata: { changes: updates.map((u) => u.split(' ')[0]) } });
  const updated = await env.DB.prepare('SELECT * FROM work_orders WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

// ---------------------------------------------------------------------------
// Administration: dashboard, pricing control, coupons, reconciliation, audit
// ---------------------------------------------------------------------------

export async function adminDashboardRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin', 'operations_admin', 'property_manager']);
  if ('response' in auth) return auth.response;
  const [properties, tenants, owners, activeLeases, units, bookings, outstanding, revenueRows, commissions, refunds, payoutsPending, failedPayments, recentPayments, recentBookings, ledger] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active FROM properties`).first<Row>(),
    env.DB.prepare(`SELECT COUNT(*) AS active FROM tenants WHERE status = 'active'`).first<Row>(),
    env.DB.prepare(`SELECT COUNT(DISTINCT owner_id) AS total FROM owners`).first<Row>(),
    env.DB.prepare(`SELECT COUNT(*) AS active FROM leases WHERE status = 'active'`).first<Row>(),
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'occupied' THEN 1 ELSE 0 END) AS occupied FROM property_units`).first<Row>(),
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN status IN ('pending','awaiting_approval','confirmed','checked_in','checked_out') THEN 1 ELSE 0 END) AS active FROM bookings`).first<Row>(),
    env.DB.prepare(`SELECT COALESCE(SUM(total - amount_paid), 0) AS total FROM invoices WHERE status IN ('issued','partially_paid','overdue')`).first<Row>(),
    env.DB.prepare(
      `SELECT payment_type, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
       FROM payments WHERE status = 'successful' GROUP BY payment_type`,
    ).all<Row>(),
    env.DB.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM commissions WHERE status <> 'waived'`).first<Row>(),
    env.DB.prepare(`SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM refunds WHERE status = 'completed'`).first<Row>(),
    env.DB.prepare(`SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM owner_payouts WHERE status IN ('pending','processing')`).first<Row>(),
    env.DB.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'failed'`).first<Row>(),
    env.DB.prepare(`SELECT * FROM payments ORDER BY created_at DESC LIMIT 10`).all<Row>(),
    env.DB.prepare(`SELECT b.*, p.name AS property_name FROM bookings b JOIN properties p ON p.id = b.property_id ORDER BY b.created_at DESC LIMIT 10`).all<Row>(),
    env.DB.prepare(
      `SELECT a.code, a.name, a.type,
              COALESCE(SUM(CASE WHEN e.direction = 'debit' THEN e.amount ELSE 0 END), 0) AS debits,
              COALESCE(SUM(CASE WHEN e.direction = 'credit' THEN e.amount ELSE 0 END), 0) AS credits
       FROM ledger_accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id
       GROUP BY a.id ORDER BY a.code`,
    ).all<Row>(),
  ]);
  const unitTotal = Number(units?.total ?? 0);
  const revenue = Object.fromEntries(
    (revenueRows.results ?? []).map((row) => [String(row.payment_type), { count: Number(row.count), total: Number(row.total) }]),
  );
  return jsonOk(
    {
      properties: { total: Number(properties?.total ?? 0), active: Number(properties?.active ?? 0) },
      tenants: { active: Number(tenants?.active ?? 0) },
      owners: { total: Number(owners?.total ?? 0) },
      leases: { active: Number(activeLeases?.active ?? 0) },
      occupancy: {
        unitsTotal: unitTotal,
        unitsOccupied: Number(units?.occupied ?? 0),
        rate: unitTotal > 0 ? Math.round((Number(units?.occupied ?? 0) / unitTotal) * 1000) / 10 : 0,
      },
      bookings: { total: Number(bookings?.total ?? 0), active: Number(bookings?.active ?? 0) },
      outstandingInvoices: Number(outstanding?.total ?? 0),
      revenueByType: revenue,
      revenueTotal: Object.values(revenue).reduce((sum, item) => sum + item.total, 0),
      commissions: Number(commissions?.total ?? 0),
      subscriptionsRevenue: revenue.subscription?.total ?? 0,
      refunds: { total: Number(refunds?.total ?? 0), count: Number(refunds?.count ?? 0) },
      payouts: { pendingTotal: Number(payoutsPending?.total ?? 0), pendingCount: Number(payoutsPending?.count ?? 0) },
      failedPayments: { count: Number(failedPayments?.count ?? 0), total: Number(failedPayments?.total ?? 0) },
      marzpay: { configured: isMarzPayConfigured(env), testMode: isMarzPayTestMode(env) },
      recentPayments: recentPayments.results ?? [],
      recentBookings: recentBookings.results ?? [],
      ledgerTrialBalance: ledger.results ?? [],
    },
    request,
    env,
  );
}

export async function adminBillingRulesRoute(env: Env, request: Request, ctx: AuthContext): Promise<Response> {
  if (request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM billing_rules ORDER BY scope, label').all<Row>();
    return jsonOk(rows.results ?? [], request, env);
  }
  return jsonError('METHOD_NOT_ALLOWED', 'Use GET to list rules or PATCH to update a rule.', 405, request, env);
}

export async function updateBillingRuleRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const rule = await env.DB.prepare('SELECT * FROM billing_rules WHERE id = ? OR code = ? LIMIT 1')
    .bind(id, id)
    .first<Row>();
  if (!rule) return jsonError('NOT_FOUND', 'Billing rule not found.', 404, request, env);
  const reason = str(body.reason, 500);
  if (!reason) return jsonError('REASON_REQUIRED', 'A reason for the pricing change is required.', 400, request, env);

  const next = { ...rule };
  if (body.chargeType !== undefined || body.charge_type !== undefined) {
    const type = String(body.chargeType ?? body.charge_type);
    if (!['fixed', 'percent', 'free'].includes(type)) return jsonError('INVALID_TYPE', 'chargeType must be fixed, percent or free.', 400, request, env);
    next.charge_type = type;
  }
  if (body.value !== undefined) {
    const value = intOrNull(body.value);
    if (value === null || value < 0) return jsonError('INVALID_VALUE', 'Value must be a non-negative integer.', 400, request, env);
    if (next.charge_type === 'percent' && value > 10000) return jsonError('INVALID_VALUE', 'Percent values use basis points (100 = 1%); maximum is 10000 (100%).', 400, request, env);
    if (next.charge_type === 'free' && value !== 0) return jsonError('INVALID_VALUE', 'Free rules must have value 0.', 400, request, env);
    next.value = value;
  }
  if (body.label !== undefined) next.label = str(body.label, 120) ?? rule.label;
  if (body.description !== undefined) next.description = str(body.description, 500);
  if (body.isActive !== undefined || body.is_active !== undefined) next.is_active = bool(body.isActive ?? body.is_active) ? 1 : 0;
  if (body.isOptional !== undefined || body.is_optional !== undefined) next.is_optional = bool(body.isOptional ?? body.is_optional) ? 1 : 0;
  if (body.ownerConfigurable !== undefined || body.owner_configurable !== undefined) {
    next.owner_configurable = bool(body.ownerConfigurable ?? body.owner_configurable) ? 1 : 0;
  }

  // Protected free services must stay free.
  if (['tenant_registration', 'tenant_browsing', 'tenant_enquiry', 'tenant_maintenance_request'].includes(String(rule.code))) {
    if (next.charge_type !== 'free' || next.value !== 0 || next.is_active !== 1) {
      return jsonError('FREE_SERVICE_PROTECTED', 'Registration, browsing, enquiries and maintenance requests must remain free.', 400, request, env);
    }
  }

  const now = nowIso();
  const before = { charge_type: rule.charge_type, value: rule.value, is_active: rule.is_active, is_optional: rule.is_optional, label: rule.label, description: rule.description };
  const after = { charge_type: next.charge_type, value: next.value, is_active: next.is_active, is_optional: next.is_optional, label: next.label, description: next.description };
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE billing_rules SET charge_type = ?, value = ?, label = ?, description = ?, is_active = ?, is_optional = ?,
         owner_configurable = ?, updated_by = ?, updated_at = ? WHERE id = ?`,
    ).bind(next.charge_type, next.value, next.label, next.description ?? null, next.is_active, next.is_optional, next.owner_configurable, ctx.userId, now, rule.id),
    env.DB.prepare(
      `INSERT INTO pricing_change_log (id, rule_table, rule_id, rule_code, previous_value_json, new_value_json, changed_by, reason, created_at)
       VALUES (?, 'billing_rules', ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), rule.id, rule.code, JSON.stringify(before), JSON.stringify(after), ctx.userId, reason, now),
  ]);
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'billing_rule.updated',
    entityType: 'billing_rule',
    entityId: String(rule.id),
    before,
    after,
    metadata: { reason },
  });
  const updated = await env.DB.prepare('SELECT * FROM billing_rules WHERE id = ?').bind(rule.id).first<Row>();
  return jsonOk(updated, request, env);
}

export async function adminPricingPlansRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  if (request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM pricing_plans ORDER BY sort_order').all<Row>();
    return jsonOk(rows.results ?? [], request, env);
  }
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const reason = str(body.reason, 500);
  if (!reason) return jsonError('REASON_REQUIRED', 'A reason for the plan change is required.', 400, request, env);
  const code = str(body.code, 40);
  const name = str(body.name, 120);
  if (!code || !name) return jsonError('INVALID_INPUT', 'code and name are required.', 400, request, env);
  const monthly = Math.max(0, intOrNull(body.monthlyPrice ?? body.monthly_price) ?? 0);
  const annual = Math.max(0, intOrNull(body.annualPrice ?? body.annual_price) ?? 0);
  const id = crypto.randomUUID();
  const now = nowIso();
  try {
    await env.DB.prepare(
      `INSERT INTO pricing_plans (id, code, name, description, monthly_price, annual_price, features_json, max_properties, is_active, sort_order, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        code,
        name,
        str(body.description, 500),
        monthly,
        annual,
        JSON.stringify(Array.isArray(body.features) ? body.features.slice(0, 40) : []),
        intOrNull(body.maxProperties ?? body.max_properties),
        bool(body.isActive ?? body.is_active ?? true) ? 1 : 0,
        Math.max(0, intOrNull(body.sortOrder ?? body.sort_order) ?? 0),
        ctx.userId,
        now,
        now,
      )
      .run();
  } catch {
    return jsonError('PLAN_EXISTS', 'A plan with that code already exists.', 409, request, env);
  }
  await env.DB.prepare(
    `INSERT INTO pricing_change_log (id, rule_table, rule_id, rule_code, previous_value_json, new_value_json, changed_by, reason, created_at)
     VALUES (?, 'pricing_plans', ?, ?, NULL, ?, ?, ?, ?)`,
  )
    .bind(crypto.randomUUID(), id, code, JSON.stringify({ monthly_price: monthly, annual_price: annual, name }), ctx.userId, reason, now)
    .run();
  await auditLog(env, { actorUserId: ctx.userId, actorRole: ctx.roles.join(','), action: 'pricing_plan.created', entityType: 'pricing_plan', entityId: id, after: { code, monthly, annual }, metadata: { reason } });
  const created = await env.DB.prepare('SELECT * FROM pricing_plans WHERE id = ?').bind(id).first<Row>();
  return jsonOk(created, request, env, 201);
}

export async function updatePricingPlanRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const plan = await env.DB.prepare('SELECT * FROM pricing_plans WHERE id = ?').bind(id).first<Row>();
  if (!plan) return jsonError('NOT_FOUND', 'Pricing plan not found.', 404, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const reason = str(body.reason, 500);
  if (!reason) return jsonError('REASON_REQUIRED', 'A reason for the plan change is required.', 400, request, env);
  const next = {
    name: str(body.name, 120) ?? plan.name,
    description: body.description !== undefined ? str(body.description, 500) : plan.description,
    monthly_price: body.monthlyPrice !== undefined || body.monthly_price !== undefined
      ? Math.max(0, intOrNull(body.monthlyPrice ?? body.monthly_price) ?? 0) : plan.monthly_price,
    annual_price: body.annualPrice !== undefined || body.annual_price !== undefined
      ? Math.max(0, intOrNull(body.annualPrice ?? body.annual_price) ?? 0) : plan.annual_price,
    features_json: Array.isArray(body.features) ? JSON.stringify(body.features.slice(0, 40)) : plan.features_json,
    max_properties: (body.maxProperties !== undefined || body.max_properties !== undefined)
      ? intOrNull(body.maxProperties ?? body.max_properties) : plan.max_properties,
    is_active: (body.isActive !== undefined || body.is_active !== undefined) ? (bool(body.isActive ?? body.is_active) ? 1 : 0) : plan.is_active,
    sort_order: (body.sortOrder !== undefined || body.sort_order !== undefined) ? Math.max(0, intOrNull(body.sortOrder ?? body.sort_order) ?? 0) : plan.sort_order,
  };
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE pricing_plans SET name = ?, description = ?, monthly_price = ?, annual_price = ?, features_json = ?,
         max_properties = ?, is_active = ?, sort_order = ?, updated_by = ?, updated_at = ? WHERE id = ?`,
    ).bind(next.name, next.description ?? null, next.monthly_price, next.annual_price, next.features_json, next.max_properties, next.is_active, next.sort_order, ctx.userId, now, id),
    env.DB.prepare(
      `INSERT INTO pricing_change_log (id, rule_table, rule_id, rule_code, previous_value_json, new_value_json, changed_by, reason, created_at)
       VALUES (?, 'pricing_plans', ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      id,
      plan.code,
      JSON.stringify({ name: plan.name, monthly_price: plan.monthly_price, annual_price: plan.annual_price, features: parseJson(plan.features_json), max_properties: plan.max_properties }),
      JSON.stringify(next),
      ctx.userId,
      reason,
      now,
    ),
  ]);
  await auditLog(env, { actorUserId: ctx.userId, actorRole: ctx.roles.join(','), action: 'pricing_plan.updated', entityType: 'pricing_plan', entityId: id, before: { monthly_price: plan.monthly_price, annual_price: plan.annual_price }, after: next, metadata: { reason } });
  const updated = await env.DB.prepare('SELECT * FROM pricing_plans WHERE id = ?').bind(id).first<Row>();
  return jsonOk(updated, request, env);
}

export async function couponsRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin', 'operations_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  if (request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM coupons ORDER BY created_at DESC LIMIT 200').all<Row>();
    return jsonOk(rows.results ?? [], request, env);
  }
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const code = str(body.code, 40)?.toUpperCase();
  const discountType = str(body.discountType ?? body.discount_type, 20) ?? 'percent';
  const value = intOrNull(body.value);
  if (!code || !['percent', 'fixed'].includes(discountType) || value === null || value <= 0) {
    return jsonError('INVALID_INPUT', 'code, discountType and a positive value are required.', 400, request, env);
  }
  if (discountType === 'percent' && value > 10000) return jsonError('INVALID_VALUE', 'Percent coupons use basis points (100 = 1%).', 400, request, env);
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      `INSERT INTO coupons (id, code, description, discount_type, value, applies_to, max_redemptions, valid_from, valid_until, is_active, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        code,
        str(body.description, 300),
        discountType,
        value,
        str(body.appliesTo ?? body.applies_to, 40) ?? 'booking',
        intOrNull(body.maxRedemptions ?? body.max_redemptions),
        str(body.validFrom ?? body.valid_from, 20),
        str(body.validUntil ?? body.valid_until, 20),
        bool(body.isActive ?? body.is_active ?? true) ? 1 : 0,
        ctx.userId,
        nowIso(),
      )
      .run();
  } catch {
    return jsonError('COUPON_EXISTS', 'A coupon with that code already exists.', 409, request, env);
  }
  const created = await env.DB.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first<Row>();
  return jsonOk(created, request, env, 201);
}

export async function waiveInvoiceRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const invoice = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(id).first<Row>();
  if (!invoice) return jsonError('NOT_FOUND', 'Invoice not found.', 404, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const reason = str(body.reason, 500);
  if (!reason) return jsonError('REASON_REQUIRED', 'A reason for the waiver is required.', 400, request, env);
  const balance = Math.max(0, Number(invoice.total) - Number(invoice.amount_paid));
  const waiveAmount = intOrNull(body.amount) ?? balance;
  if (waiveAmount <= 0 || waiveAmount > balance) {
    return jsonError('INVALID_AMOUNT', 'Waiver amount must be between 1 and the outstanding balance.', 400, request, env);
  }
  const newTotal = Number(invoice.total) - waiveAmount;
  const fullyPaid = Number(invoice.amount_paid) >= newTotal;
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare(`UPDATE invoices SET total = ?, status = ?, paid_at = CASE WHEN ? = 1 THEN ? ELSE paid_at END, updated_at = ? WHERE id = ?`)
      .bind(newTotal, fullyPaid ? 'paid' : invoice.status, fullyPaid ? 1 : 0, now, now, id),
    env.DB.prepare(
      `INSERT INTO invoice_items (id, invoice_id, item_type, description, quantity, unit_amount, amount, is_refundable, sort_order)
       VALUES (?, ?, 'fee', ?, 1, ?, ?, 0, 999)`,
    ).bind(crypto.randomUUID(), id, `Waiver approved: ${reason}`, -waiveAmount, -waiveAmount),
  ]);
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'invoice.waived',
    entityType: 'invoice',
    entityId: id,
    before: { total: invoice.total, balance },
    after: { total: newTotal, waived: waiveAmount },
    metadata: { reason },
  });
  const updated = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(id).first<Row>();
  return jsonOk({ invoice: updated, waived: waiveAmount }, request, env);
}

export async function suspendUserRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'operations_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  if (id === ctx.userId) return jsonError('INVALID_ACTION', 'You cannot suspend your own account.', 400, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const reason = str(body.reason, 500);
  if (!reason) return jsonError('REASON_REQUIRED', 'A reason is required to suspend an account.', 400, request, env);
  const user = await env.DB.prepare('SELECT id, status FROM users WHERE id = ?').bind(id).first<Row>();
  if (!user) return jsonError('NOT_FOUND', 'User not found.', 404, request, env);
  const action = str(body.action, 20) ?? 'suspend';
  const status = action === 'reinstate' ? 'active' : 'suspended';
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').bind(status, nowIso(), id),
    env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(nowIso(), id),
  ]);
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: `user.${action}`,
    entityType: 'user',
    entityId: id,
    before: { status: user.status },
    after: { status },
    metadata: { reason },
  });
  return jsonOk({ id, status }, request, env);
}

export async function assignUserRolesRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin']);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const user = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(id).first<Row>();
  if (!user) return jsonError('NOT_FOUND', 'User not found.', 404, request, env);
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);
  const roles = Array.isArray(body.roles) ? body.roles.filter((r): r is string => typeof r === 'string') : [];
  const reason = str(body.reason, 500);
  if (!reason) return jsonError('REASON_REQUIRED', 'A reason is required for role changes.', 400, request, env);
  const valid = await env.DB.prepare('SELECT id, code FROM roles').all<Row>();
  const byCode = new Map<string, string>();
  for (const row of valid.results ?? []) byCode.set(String(row.code), String(row.id));
  const previous = await env.DB.prepare(
    'SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?',
  )
    .bind(id)
    .all<Row>();
  const statements: D1PreparedStatement[] = [env.DB.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(id)];
  for (const code of roles) {
    const roleId = byCode.get(code);
    if (!roleId) return jsonError('INVALID_ROLE', `Unknown role: ${code}`, 400, request, env);
    statements.push(env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)').bind(id, roleId, ctx.userId));
  }
  await env.DB.batch(statements);
  await auditLog(env, {
    actorUserId: ctx.userId,
    actorRole: ctx.roles.join(','),
    action: 'user.roles_changed',
    entityType: 'user',
    entityId: id,
    before: { roles: (previous.results ?? []).map((r) => r.code) },
    after: { roles },
    metadata: { reason },
  });
  return jsonOk({ userId: id, roles }, request, env);
}

export async function reconcilePaymentRoute(env: Env, id: string, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first<Row>();
  if (!payment) return jsonError('NOT_FOUND', 'Payment not found.', 404, request, env);
  if (!isMarzPayConfigured(env)) {
    return jsonError('PROVIDER_NOT_CONFIGURED', 'MarzPay credentials are required for reconciliation.', 503, request, env);
  }
  const identifier = payment.provider_tx_uuid || payment.provider_reference;
  const response = await getCollection(env, String(identifier));
  if (!response.ok) return jsonError('PROVIDER_ERROR', response.message ?? 'MarzPay lookup failed.', 502, request, env);
  const tx = normalizeTransaction(response.data);
  if (tx.status === 'completed' && payment.status !== 'successful') {
    const applied = await applySuccessfulPayment(env, id, {
      providerTxUuid: tx.uuid,
      providerAmount: tx.amount,
      providerCharge: tx.charge,
      providerNetAmount: tx.netAmount,
      source: 'verification',
    });
    if (!applied.ok) {
      return jsonError('AMOUNT_MISMATCH', 'Provider amount does not match the expected amount. Recorded as a mismatch.', 409, request, env);
    }
  }
  const reconciliation = await env.DB.prepare(
    'SELECT * FROM payment_reconciliation WHERE payment_id = ? ORDER BY reconciled_at DESC LIMIT 1',
  )
    .bind(id)
    .first<Row>();
  const updated = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first<Row>();
  return jsonOk({ payment: updated, providerStatus: tx.status, providerAmount: tx.amount, reconciliation: reconciliation ?? null }, request, env);
}

export async function adminReconciliationListRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin']);
  if ('response' in auth) return auth.response;
  const status = str(url.searchParams.get('status'), 30);
  const rows = status
    ? await env.DB.prepare(
        `SELECT p.*, r.status AS reconciliation_status, r.difference FROM payments p
         LEFT JOIN payment_reconciliation r ON r.payment_id = p.id
         WHERE p.status = ? ORDER BY p.created_at DESC LIMIT 200`,
      ).bind(status).all<Row>()
    : await env.DB.prepare(
        `SELECT p.*, r.status AS reconciliation_status, r.difference FROM payments p
         LEFT JOIN payment_reconciliation r ON r.payment_id = p.id
         WHERE p.status IN ('pending','processing','failed','successful')
         ORDER BY p.created_at DESC LIMIT 200`,
      ).all<Row>();
  return jsonOk(rows.results ?? [], request, env);
}

export async function auditLogsRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin', 'operations_admin']);
  if ('response' in auth) return auth.response;
  const { page, pageSize, offset } = parsePagination(url);
  const where: string[] = [];
  const binds: unknown[] = [];
  const action = str(url.searchParams.get('action'), 80);
  if (action) {
    where.push('action LIKE ?');
    binds.push(`${action}%`);
  }
  const entityType = str(url.searchParams.get('entityType'), 60);
  if (entityType) {
    where.push('entity_type = ?');
    binds.push(entityType);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...binds, pageSize, offset)
    .all<Row>();
  const pricing = await env.DB.prepare('SELECT * FROM pricing_change_log ORDER BY created_at DESC LIMIT 100').all<Row>();
  return jsonOk({ logs: rows.results ?? [], pricingChanges: pricing.results ?? [], page, pageSize }, request, env);
}

export async function adminReportsRoute(env: Env, url: URL, request: Request): Promise<Response> {
  const auth = await requireRoles(request, env, ['super_admin', 'finance_admin', 'operations_admin']);
  if ('response' in auth) return auth.response;
  const to = isDate(url.searchParams.get('to')) ? String(url.searchParams.get('to')) : todayDate();
  const from = isDate(url.searchParams.get('from')) ? String(url.searchParams.get('from')) : addDays(to, -29);
  const fromIso = `${from}T00:00:00.000Z`;
  const toIso = `${addDays(to, 1)}T00:00:00.000Z`;
  const [byType, daily, commissions, refunds, payouts, outstanding, bookings, ledger] = await Promise.all([
    env.DB.prepare(
      `SELECT payment_type, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM payments
       WHERE status = 'successful' AND paid_at >= ? AND paid_at < ? GROUP BY payment_type`,
    ).bind(fromIso, toIso).all<Row>(),
    env.DB.prepare(
      `SELECT substr(paid_at, 1, 10) AS day, payment_type, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
       FROM payments WHERE status = 'successful' AND paid_at >= ? AND paid_at < ?
       GROUP BY day, payment_type ORDER BY day DESC`,
    ).bind(fromIso, toIso).all<Row>(),
    env.DB.prepare(
      `SELECT commission_type, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM commissions
       WHERE created_at >= ? AND created_at < ? AND status <> 'waived' GROUP BY commission_type`,
    ).bind(fromIso, toIso).all<Row>(),
    env.DB.prepare(
      `SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM refunds
       WHERE created_at >= ? AND created_at < ? GROUP BY status`,
    ).bind(fromIso, toIso).all<Row>(),
    env.DB.prepare(
      `SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM owner_payouts
       WHERE created_at >= ? AND created_at < ? GROUP BY status`,
    ).bind(fromIso, toIso).all<Row>(),
    env.DB.prepare(
      `SELECT invoice_type, COUNT(*) AS count, COALESCE(SUM(total - amount_paid), 0) AS outstanding
       FROM invoices WHERE status IN ('issued','partially_paid','overdue') GROUP BY invoice_type`,
    ).all<Row>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(total_guest_charge), 0) AS guest_charges,
              COALESCE(SUM(platform_commission), 0) AS commissions, COALESCE(SUM(owner_payout_amount), 0) AS owner_payouts
       FROM bookings WHERE check_in >= ? AND check_in <= ? AND status NOT IN ('cancelled','declined','expired')`,
    ).bind(from, to).first<Row>(),
    env.DB.prepare(
      `SELECT a.code, a.name, a.type,
              COALESCE(SUM(CASE WHEN e.direction = 'debit' THEN e.amount ELSE 0 END), 0) AS debits,
              COALESCE(SUM(CASE WHEN e.direction = 'credit' THEN e.amount ELSE 0 END), 0) AS credits
       FROM ledger_accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id AND e.created_at >= ? AND e.created_at < ?
       GROUP BY a.id ORDER BY a.code`,
    ).bind(fromIso, toIso).all<Row>(),
  ]);
  return jsonOk(
    {
      from,
      to,
      revenueByType: byType.results ?? [],
      dailyCollections: daily.results ?? [],
      commissions: commissions.results ?? [],
      refunds: refunds.results ?? [],
      payouts: payouts.results ?? [],
      outstandingReceivables: outstanding.results ?? [],
      bookingPerformance: bookings ?? {},
      trialBalance: ledger.results ?? [],
    },
    request,
    env,
  );
}

export async function ownerReportsRoute(env: Env, url: URL, request: Request, ctx: AuthContext): Promise<Response> {
  const to = isDate(url.searchParams.get('to')) ? String(url.searchParams.get('to')) : todayDate();
  const from = isDate(url.searchParams.get('from')) ? String(url.searchParams.get('from')) : addDays(to, -29);
  const [properties, rentPaid, bookings, commissions, expenses, payouts, statements] = await Promise.all([
    env.DB.prepare(
      `SELECT p.id, p.name, p.property_type, p.status, p.rental_model,
              (SELECT COUNT(*) FROM bookings b WHERE b.property_id = p.id AND b.status NOT IN ('cancelled','declined')) AS bookings,
              (SELECT COALESCE(SUM(b.total_guest_charge), 0) FROM bookings b WHERE b.property_id = p.id AND b.payment_status = 'paid') AS booking_revenue,
              (SELECT COALESCE(SUM(i.amount_paid), 0) FROM invoices i WHERE i.property_id = p.id AND i.invoice_type = 'rent') AS rent_collected
       FROM properties p WHERE p.owner_id = ? ORDER BY p.created_at DESC`,
    ).bind(ctx.userId).all<Row>(),
    env.DB.prepare(
      `SELECT COALESCE(SUM(amount_paid), 0) AS total FROM invoices WHERE owner_id = ? AND invoice_type = 'rent' AND paid_at >= ? AND paid_at < ?`,
    ).bind(ctx.userId, `${from}T00:00:00.000Z`, `${addDays(to, 1)}T00:00:00.000Z`).first<Row>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(b.total_guest_charge), 0) AS guest_charges,
              COALESCE(SUM(b.platform_commission), 0) AS commissions, COALESCE(SUM(b.owner_payout_amount), 0) AS owner_payouts
       FROM bookings b JOIN properties p ON p.id = b.property_id
       WHERE p.owner_id = ? AND b.check_in >= ? AND b.check_in <= ? AND b.status NOT IN ('cancelled','declined','expired')`,
    ).bind(ctx.userId, from, to).first<Row>(),
    env.DB.prepare(
      `SELECT commission_type, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM commissions
       WHERE owner_id = ? AND created_at >= ? AND created_at < ? AND status <> 'waived' GROUP BY commission_type`,
    ).bind(ctx.userId, `${from}T00:00:00.000Z`, `${addDays(to, 1)}T00:00:00.000Z`).all<Row>(),
    env.DB.prepare(
      `SELECT category, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM expenses
       WHERE owner_id = ? AND expense_date BETWEEN ? AND ? GROUP BY category`,
    ).bind(ctx.userId, from, to).all<Row>(),
    env.DB.prepare(
      `SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM owner_payouts
       WHERE owner_id = ? GROUP BY status`,
    ).bind(ctx.userId).all<Row>(),
    env.DB.prepare('SELECT * FROM owner_statements WHERE owner_id = ? ORDER BY period_start DESC LIMIT 12').bind(ctx.userId).all<Row>(),
  ]);
  return jsonOk(
    {
      from,
      to,
      properties: properties.results ?? [],
      rentCollected: Number(rentPaid?.total ?? 0),
      bookings: bookings ?? {},
      commissions: commissions.results ?? [],
      expenses: expenses.results ?? [],
      payouts: payouts.results ?? [],
      statements: statements.results ?? [],
      occupancy: {
        unitsTotal: (properties.results ?? []).length,
      },
    },
    request,
    env,
  );
}

export async function notificationsRoute(env: Env, request: Request, ctx: AuthContext): Promise<Response> {
  if (request.method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
    )
      .bind(ctx.userId)
      .all<Row>();
    return jsonOk(rows.results ?? [], request, env);
  }
  const body = (await readJson(request)) ?? {};
  if (body.markAllRead === true) {
    await env.DB.prepare(`UPDATE notifications SET status = 'read' WHERE user_id = ? AND status <> 'read'`).bind(ctx.userId).run();
  }
  return jsonOk({ updated: true }, request, env);
}

export { hasAnyRole, fixedRule, isFinance };
