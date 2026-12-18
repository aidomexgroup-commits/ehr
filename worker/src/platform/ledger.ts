import type { Env } from '../types/env';
import type { Row } from './http';
import { nowIso, roundUgx } from './http';
import { auditLog, notify } from './auth';
import { collectMoney, isMarzPayConfigured, isMarzPayTestMode } from './marzpay';

export interface InvoiceItemInput {
  itemType: string;
  description: string;
  quantity?: number;
  unitAmount: number;
  amount?: number;
  isRefundable?: boolean;
  metadata?: unknown;
}

export interface CreateInvoiceInput {
  invoiceType: 'rent' | 'booking' | 'subscription' | 'tenant_fee' | 'owner_service' | 'utility' | 'penalty' | 'deposit';
  tenantId?: string | null;
  guestId?: string | null;
  ownerId?: string | null;
  leaseId?: string | null;
  bookingId?: string | null;
  subscriptionId?: string | null;
  propertyId?: string | null;
  payerUserId?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  sourceKey?: string | null;
  pricingSnapshot?: unknown;
  items: InvoiceItemInput[];
  subtotal?: number;
  feesTotal?: number;
  taxTotal?: number;
  createdBy?: string | null;
  status?: string;
}

export function invoiceNumber(prefix = 'INV'): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = crypto.getRandomValues(new Uint8Array(3));
  const suffix = Array.from(random).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${prefix}-${date}-${suffix}`;
}

export function referenceNumber(prefix: string): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(random).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${prefix}-${date}-${suffix}`;
}

export async function createInvoice(env: Env, input: CreateInvoiceInput): Promise<{ id: string; invoiceNumber: string; created: boolean }> {
  if (input.sourceKey) {
    const existing = await env.DB.prepare('SELECT id, invoice_number FROM invoices WHERE source_key = ? LIMIT 1')
      .bind(input.sourceKey)
      .first<Row>();
    if (existing) return { id: String(existing.id), invoiceNumber: String(existing.invoice_number), created: false };
  }
  const items = input.items.map((item, index) => ({
    ...item,
    quantity: item.quantity ?? 1,
    amount: item.amount ?? roundUgx((item.quantity ?? 1) * item.unitAmount),
    sortOrder: index,
  }));
  const subtotal = input.subtotal ?? items.filter((i) => i.itemType !== 'fee' && i.itemType !== 'tax').reduce((sum, i) => sum + i.amount, 0);
  const feesTotal = input.feesTotal ?? items.filter((i) => i.itemType === 'fee').reduce((sum, i) => sum + i.amount, 0);
  const taxTotal = input.taxTotal ?? items.filter((i) => i.itemType === 'tax').reduce((sum, i) => sum + i.amount, 0);
  const total = subtotal + feesTotal + taxTotal;
  const id = crypto.randomUUID();
  const number = invoiceNumber();
  const now = nowIso();
  const statements = [
    env.DB.prepare(
      `INSERT INTO invoices
         (id, invoice_number, invoice_type, tenant_id, guest_id, owner_id, lease_id, booking_id,
          subscription_id, property_id, payer_user_id, currency, subtotal, fees_total, tax_total,
          total, amount_paid, status, due_date, issued_at, pricing_snapshot_json, notes, source_key,
          created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UGX', ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      number,
      input.invoiceType,
      input.tenantId ?? null,
      input.guestId ?? null,
      input.ownerId ?? null,
      input.leaseId ?? null,
      input.bookingId ?? null,
      input.subscriptionId ?? null,
      input.propertyId ?? null,
      input.payerUserId ?? null,
      subtotal,
      feesTotal,
      taxTotal,
      total,
      input.status ?? 'issued',
      input.dueDate ?? null,
      now,
      input.pricingSnapshot ? JSON.stringify(input.pricingSnapshot) : null,
      input.notes ?? null,
      input.sourceKey ?? null,
      input.createdBy ?? null,
      now,
      now,
    ),
    ...items.map((item) =>
      env.DB.prepare(
        `INSERT INTO invoice_items
           (id, invoice_id, item_type, description, quantity, unit_amount, amount, is_refundable, metadata_json, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        id,
        item.itemType,
        item.description,
        item.quantity,
        item.unitAmount,
        item.amount,
        item.isRefundable ? 1 : 0,
        item.metadata ? JSON.stringify(item.metadata) : null,
        item.sortOrder,
      ),
    ),
  ];
  await env.DB.batch(statements);
  return { id, invoiceNumber: number, created: true };
}

// ---------------------------------------------------------------------------
// Double-entry ledger
// ---------------------------------------------------------------------------

export interface LedgerLine {
  /** Ledger account code, for example 1000 or 4000. */
  accountCode: string;
  direction: 'debit' | 'credit';
  amount: number;
}

export async function postLedger(
  env: Env,
  groupId: string,
  lines: LedgerLine[],
  referenceType: string,
  referenceId: string,
  description: string,
): Promise<void> {
  const filtered = lines.filter((line) => line.amount > 0);
  if (filtered.length === 0) return;
  const existing = await env.DB.prepare('SELECT COUNT(*) AS total FROM ledger_entries WHERE entry_group_id = ?')
    .bind(groupId)
    .first<{ total: number }>();
  if ((existing?.total ?? 0) > 0) return;

  const accounts = await env.DB.prepare('SELECT id, code FROM ledger_accounts').all<Row>();
  const byCode = new Map<string, string>();
  for (const row of accounts.results ?? []) byCode.set(String(row.code), String(row.id));
  const now = nowIso();
  const statements = filtered
    .map((line) => {
      const accountId = byCode.get(line.accountCode);
      if (!accountId) return null;
      return env.DB.prepare(
        `INSERT INTO ledger_entries
           (id, entry_group_id, account_id, direction, amount, currency, reference_type, reference_id, description, created_at)
         VALUES (?, ?, ?, ?, ?, 'UGX', ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        groupId,
        accountId,
        line.direction,
        Math.round(line.amount),
        referenceType,
        referenceId,
        description,
        now,
      );
    })
    .filter((statement): statement is D1PreparedStatement => Boolean(statement));
  if (statements.length > 0) await env.DB.batch(statements);
}

// ---------------------------------------------------------------------------
// Payment initiation
// ---------------------------------------------------------------------------

export interface InitiatePaymentInput {
  paymentType: 'rent' | 'booking' | 'subscription' | 'tenant_fee' | 'owner_service' | 'deposit' | 'other';
  invoiceId?: string | null;
  payerUserId?: string | null;
  phoneNumber: string;
  invoiceAmount: number;
  convenienceFee?: number;
  depositPortion?: number;
  description: string;
  metadata?: Record<string, unknown>;
}

export interface InitiatePaymentResult {
  payment: Row;
  totalAmount: number;
  breakdown: { invoiceAmount: number; convenienceFee: number; depositPortion: number; total: number };
  provider: { configured: boolean; testMode: boolean; mode: 'live' | 'test'; message: string | null };
}

export async function initiatePayment(env: Env, input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
  const invoiceAmount = Math.max(0, Math.round(input.invoiceAmount));
  const convenienceFee = Math.max(0, Math.round(input.convenienceFee ?? 0));
  const depositPortion = Math.max(0, Math.round(input.depositPortion ?? 0));
  const totalAmount = invoiceAmount + convenienceFee + depositPortion;
  if (totalAmount <= 0) throw new Error('Payment amount must be greater than zero.');
  if (!input.phoneNumber) throw new Error('A phone number is required for payment.');

  // Reuse a recent pending/processing payment for the same invoice to prevent
  // duplicate collection prompts.
  if (input.invoiceId) {
    const existing = await env.DB.prepare(
      `SELECT * FROM payments WHERE invoice_id = ? AND status IN ('pending','processing')
       ORDER BY created_at DESC LIMIT 1`,
    )
      .bind(input.invoiceId)
      .first<Row>();
    if (existing) {
      const meta = existing.metadata_json ? JSON.parse(String(existing.metadata_json)) : {};
      return {
        payment: existing,
        totalAmount: Number(existing.amount),
        breakdown: {
          invoiceAmount: Number(meta.invoiceAmount ?? invoiceAmount),
          convenienceFee: Number(meta.convenienceFee ?? convenienceFee),
          depositPortion: Number(meta.depositPortion ?? depositPortion),
          total: Number(existing.amount),
        },
        provider: {
          configured: isMarzPayConfigured(env),
          testMode: isMarzPayTestMode(env),
          mode: isMarzPayTestMode(env) ? 'test' : 'live',
          message: 'An existing pending payment was reused.',
        },
      };
    }
  }

  const id = crypto.randomUUID();
  const providerReference = crypto.randomUUID(); // UUID v4 required by MarzPay
  const internalReference = referenceNumber('PAY');
  const now = nowIso();
  const metadata = {
    ...(input.metadata ?? {}),
    invoiceAmount,
    convenienceFee,
    depositPortion,
  };
  const configured = isMarzPayConfigured(env);
  const testMode = isMarzPayTestMode(env);
  const initialStatus = configured ? 'processing' : testMode ? 'pending' : 'failed';
  const failureReason = !configured && !testMode ? 'MarzPay credentials are not configured' : null;

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO payments
         (id, payment_reference, invoice_id, payer_user_id, payment_type, provider, provider_reference,
          amount, currency, phone_number, status, failure_reason, metadata_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'marzpay', ?, ?, 'UGX', ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      internalReference,
      input.invoiceId ?? null,
      input.payerUserId ?? null,
      input.paymentType,
      providerReference,
      totalAmount,
      input.phoneNumber,
      initialStatus,
      failureReason,
      JSON.stringify(metadata),
      now,
      now,
    ),
    env.DB.prepare(
      `INSERT INTO payment_attempts (id, payment_id, provider, provider_reference, request_json, status, error, created_at)
       VALUES (?, ?, 'marzpay', ?, ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      id,
      providerReference,
      JSON.stringify({ amount: totalAmount, phone_number: input.phoneNumber, description: input.description }),
      configured ? 'initiated' : testMode ? 'test_mode_pending' : 'failed',
      failureReason,
      now,
    ),
  ]);

  let providerMessage: string | null = null;
  if (configured) {
    const response = await collectMoney(env, {
      amount: totalAmount,
      phoneNumber: input.phoneNumber,
      reference: providerReference,
      description: input.description,
      metadata: [
        { paymentId: id },
        { paymentType: input.paymentType },
        ...(input.invoiceId ? [{ invoiceId: input.invoiceId }] : []),
      ],
    });
    const tx = response.data?.transaction ?? {};
    const txUuid = tx.uuid ? String(tx.uuid) : null;
    const ok = response.ok && (response.status === 'success' || response.httpStatus === 200 || response.httpStatus === 201);
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE payments SET status = ?, provider_tx_uuid = ?, failure_reason = ?, updated_at = ? WHERE id = ?`,
      ).bind(ok ? 'processing' : 'failed', txUuid, ok ? null : response.message ?? 'MarzPay collection failed', nowIso(), id),
      env.DB.prepare(
        `UPDATE payment_attempts SET response_json = ?, status = ?, error = ? WHERE payment_id = ? AND provider_reference = ?`,
      ).bind(
        JSON.stringify({ httpStatus: response.httpStatus, status: response.status, data: response.data }).slice(0, 4000),
        ok ? 'accepted' : 'failed',
        ok ? null : response.message ?? 'MarzPay collection failed',
        id,
        providerReference,
      ),
    ]);
    providerMessage = ok ? 'Payment prompt sent. Complete it on your phone.' : response.message ?? 'MarzPay collection could not be started.';
  } else if (testMode) {
    providerMessage = 'MarzPay test mode is enabled. Simulate the webhook or use payment verification to complete this payment.';
  } else {
    providerMessage = 'MarzPay is not configured. Set the MarzPay secrets to accept payments.';
  }

  const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first<Row>();
  return {
    payment: payment ?? { id, payment_reference: internalReference, amount: totalAmount, status: initialStatus },
    totalAmount,
    breakdown: { invoiceAmount, convenienceFee, depositPortion, total: totalAmount },
    provider: { configured, testMode, mode: testMode ? 'test' : 'live', message: providerMessage },
  };
}

// ---------------------------------------------------------------------------
// Confirmed payment application (idempotent)
// ---------------------------------------------------------------------------

export interface PaymentConfirmation {
  providerTxUuid?: string | null;
  providerAmount?: number | null;
  providerCharge?: number | null;
  providerNetAmount?: number | null;
  source: 'webhook' | 'verification' | 'staff';
}

export interface ApplyResult {
  ok: boolean;
  reason?: string;
  alreadyProcessed?: boolean;
  payment?: Row;
}

/**
 * Mark a payment successful only after provider confirmation. Validates the
 * amount, updates the invoice, deposit, commissions and ledger in one batch.
 */
export async function applySuccessfulPayment(
  env: Env,
  paymentId: string,
  confirmation: PaymentConfirmation,
): Promise<ApplyResult> {
  const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(paymentId).first<Row>();
  if (!payment) return { ok: false, reason: 'payment_not_found' };
  if (payment.status === 'successful') return { ok: true, alreadyProcessed: true, payment };

  if (confirmation.providerAmount !== undefined && confirmation.providerAmount !== null) {
    if (Math.round(confirmation.providerAmount) !== Number(payment.amount)) {
      await env.DB.prepare(
        `INSERT INTO payment_reconciliation
           (id, payment_id, provider_tx_uuid, expected_amount, provider_amount, status, notes, reconciled_at)
         VALUES (?, ?, ?, ?, ?, 'mismatch', ?, ?)`,
      )
        .bind(
          crypto.randomUUID(),
          paymentId,
          confirmation.providerTxUuid ?? payment.provider_tx_uuid ?? null,
          Number(payment.amount),
          Math.round(confirmation.providerAmount),
          'Provider amount does not match expected payment amount',
          nowIso(),
        )
        .run();
      await auditLog(env, {
        action: 'payment.amount_mismatch',
        entityType: 'payment',
        entityId: paymentId,
        metadata: { expected: payment.amount, provider: confirmation.providerAmount },
      });
      return { ok: false, reason: 'amount_mismatch' };
    }
  }

  const meta = payment.metadata_json ? JSON.parse(String(payment.metadata_json)) : {};
  const invoiceAmount = Math.round(Number(meta.invoiceAmount ?? payment.amount));
  const convenienceFee = Math.round(Number(meta.convenienceFee ?? 0));
  const depositPortion = Math.round(Number(meta.depositPortion ?? 0));
  const totalAmount = Number(payment.amount);
  const now = nowIso();
  const statements: D1PreparedStatement[] = [];

  statements.push(
    env.DB.prepare(
      `UPDATE payments
       SET status = 'successful', provider_tx_uuid = COALESCE(?, provider_tx_uuid), paid_at = ?,
           failure_reason = NULL, metadata_json = ?, updated_at = ?
       WHERE id = ? AND status IN ('pending','processing','failed')`,
    ).bind(
      confirmation.providerTxUuid ?? null,
      now,
      JSON.stringify({
        ...meta,
        providerCharge: confirmation.providerCharge ?? null,
        providerNetAmount: confirmation.providerNetAmount ?? null,
        confirmedVia: confirmation.source,
      }),
      now,
      paymentId,
    ),
  );

  // Invoice settlement.
  let invoice: Row | null = null;
  let appliedToInvoice = 0;
  if (payment.invoice_id) {
    invoice = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(payment.invoice_id).first<Row>();
    if (invoice) {
      const balance = Math.max(0, Number(invoice.total) - Number(invoice.amount_paid));
      const applied = Math.min(balance, invoiceAmount);
      appliedToInvoice = applied;
      const newPaid = Number(invoice.amount_paid) + applied;
      const fullyPaid = newPaid >= Number(invoice.total);
      statements.push(
        env.DB.prepare(
          `UPDATE invoices SET amount_paid = ?, status = ?, paid_at = CASE WHEN ? = 1 THEN ? ELSE paid_at END, updated_at = ? WHERE id = ?`,
        ).bind(newPaid, fullyPaid ? 'paid' : newPaid > 0 ? 'partially_paid' : invoice.status, fullyPaid ? 1 : 0, now, now, invoice.id),
      );
      if (invoice.invoice_type === 'rent') {
        // Keep the rent schedule in step with the invoice balance.
        statements.push(
          env.DB.prepare(
            `UPDATE rent_schedules
             SET amount_paid = MIN(amount_due, amount_paid + ?),
                 status = CASE WHEN amount_paid + ? >= amount_due THEN 'paid'
                               WHEN amount_paid + ? > 0 THEN 'partially_paid'
                               ELSE status END,
                 updated_at = ?
             WHERE invoice_id = ? AND status <> 'cancelled'`,
          ).bind(applied, applied, applied, now, invoice.id),
        );
      }
    }
  }

  // Deposit ledger (held separately from revenue).
  let deposit: Row | null = null;
  if (meta.depositId) {
    deposit = await env.DB.prepare('SELECT * FROM deposits WHERE id = ?').bind(meta.depositId).first<Row>();
    if (deposit) {
      const received = Number(deposit.amount_received) + depositPortion;
      const status = received >= Number(deposit.amount_required) && Number(deposit.amount_required) > 0 ? 'held' : deposit.status;
      statements.push(
        env.DB.prepare(
          `UPDATE deposits SET amount_received = ?, status = CASE WHEN status = 'pending' AND ? = 'held' THEN 'held' ELSE status END,
             payment_id = COALESCE(payment_id, ?), updated_at = ? WHERE id = ?`,
        ).bind(received, status, paymentId, now, deposit.id),
      );
    }
  }

  // Booking payment state and commission record.
  if (meta.bookingId) {
    const bookingStatus = depositPortion > 0 || invoiceAmount >= Number(meta.totalGuestCharge ?? invoiceAmount) ? 'paid' : 'partially_paid';
    statements.push(
      env.DB.prepare(`UPDATE bookings SET payment_status = ?, updated_at = ? WHERE id = ?`).bind(bookingStatus, now, meta.bookingId),
    );
  }
  // Owner subscription activation or renewal after confirmed payment.
  if (meta.subscriptionId) {
    const startsAt = meta.subscriptionStartsAt ? String(meta.subscriptionStartsAt) : null;
    const endsAt = meta.subscriptionEndsAt ? String(meta.subscriptionEndsAt) : null;
    if (endsAt) {
      statements.push(
        env.DB.prepare(
          `UPDATE owner_subscriptions SET status = 'active', starts_at = COALESCE(?, starts_at), ends_at = ?, invoice_id = COALESCE(invoice_id, ?), updated_at = ? WHERE id = ?`,
        ).bind(startsAt, endsAt, payment.invoice_id ?? null, now, meta.subscriptionId),
      );
    } else {
      statements.push(
        env.DB.prepare(`UPDATE owner_subscriptions SET status = 'active', updated_at = ? WHERE id = ?`).bind(now, meta.subscriptionId),
      );
    }
  }
  if (meta.commission && Number(meta.commission.amount) > 0) {
    const c = meta.commission;
    statements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO commissions
           (id, agreement_id, owner_id, property_id, lease_id, booking_id, commission_type, basis_amount, rate_bp, amount, currency, period, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UGX', ?, 'collected', ?)`,
      ).bind(
        crypto.randomUUID(),
        c.agreementId ?? null,
        c.ownerId,
        c.propertyId ?? null,
        c.leaseId ?? null,
        c.bookingId ?? null,
        c.type,
        Number(c.basisAmount ?? 0),
        Number(c.rateBp ?? 0),
        Number(c.amount),
        c.period ?? now.slice(0, 7),
        now,
      ),
    );
  }

  await env.DB.batch(statements);

  // Double-entry ledger split.
  const ownerId = meta.ownerId ?? invoice?.owner_id ?? null;
  if (payment.payment_type === 'deposit' && !meta.invoiceAmount) {
    await postLedger(
      env,
      paymentId,
      [
        { accountCode: '1100', direction: 'debit', amount: totalAmount },
        { accountCode: '2100', direction: 'credit', amount: totalAmount },
      ],
      'payment',
      paymentId,
      'Security deposit collection',
    );
  } else {
    const commissionAmount = Math.round(Number(meta.commission?.amount ?? 0));
    const guestServiceFee = Math.round(Number(meta.guestServiceFee ?? 0));
    const lines: LedgerLine[] = [
      { accountCode: '1100', direction: 'debit', amount: totalAmount },
      { accountCode: '2100', direction: 'credit', amount: depositPortion },
    ];
    const incomeBase = Math.max(0, invoiceAmount - depositPortion);
    const feeIncome = convenienceFee;
    if (payment.payment_type === 'booking') {
      const platformTake = commissionAmount + guestServiceFee;
      const ownerPayable = Math.max(0, incomeBase - platformTake);
      lines.push({ accountCode: '2000', direction: 'credit', amount: ownerPayable });
      lines.push({ accountCode: '4300', direction: 'credit', amount: commissionAmount });
      lines.push({ accountCode: '4200', direction: 'credit', amount: guestServiceFee + feeIncome });
      const remainder = incomeBase + feeIncome - ownerPayable - commissionAmount - guestServiceFee - feeIncome;
      if (remainder > 0) lines.push({ accountCode: '2000', direction: 'credit', amount: remainder });
      if (remainder < 0) lines.push({ accountCode: '5100', direction: 'debit', amount: -remainder });
    } else if (payment.payment_type === 'rent') {
      const ownerPayable = Math.max(0, incomeBase - commissionAmount);
      lines.push({ accountCode: '2000', direction: 'credit', amount: ownerPayable });
      lines.push({ accountCode: '4300', direction: 'credit', amount: commissionAmount });
      lines.push({ accountCode: '4200', direction: 'credit', amount: feeIncome });
      const remainder = incomeBase + feeIncome - ownerPayable - commissionAmount - feeIncome;
      if (remainder > 0) lines.push({ accountCode: '2000', direction: 'credit', amount: remainder });
    } else if (payment.payment_type === 'subscription') {
      lines.push({ accountCode: '4400', direction: 'credit', amount: incomeBase });
      lines.push({ accountCode: '4200', direction: 'credit', amount: feeIncome });
    } else if (payment.payment_type === 'owner_service') {
      lines.push({ accountCode: '4300', direction: 'credit', amount: incomeBase });
      lines.push({ accountCode: '4200', direction: 'credit', amount: feeIncome });
    } else {
      lines.push({ accountCode: '4200', direction: 'credit', amount: incomeBase + feeIncome });
    }
    // Balance check: any rounding residual goes to owner payable / expense.
    const debits = lines.filter((l) => l.direction === 'debit').reduce((s, l) => s + l.amount, 0);
    const credits = lines.filter((l) => l.direction === 'credit').reduce((s, l) => s + l.amount, 0);
    if (credits < debits) lines.push({ accountCode: '2000', direction: 'credit', amount: debits - credits });
    if (credits > debits) lines.push({ accountCode: '5100', direction: 'debit', amount: credits - debits });
    await postLedger(env, paymentId, lines, 'payment', paymentId, `${payment.payment_type} payment confirmed`);
  }

  // Reconciliation record for confirmed provider payments.
  if (confirmation.providerAmount !== undefined && confirmation.providerAmount !== null) {
    await env.DB.prepare(
      `INSERT INTO payment_reconciliation
         (id, payment_id, provider_tx_uuid, expected_amount, provider_amount, provider_charge,
          provider_net_amount, difference, status, reconciled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'matched', ?)`,
    )
      .bind(
        crypto.randomUUID(),
        paymentId,
        confirmation.providerTxUuid ?? null,
        Number(payment.amount),
        Math.round(confirmation.providerAmount),
        confirmation.providerCharge ?? null,
        confirmation.providerNetAmount ?? null,
        Math.round(confirmation.providerAmount) - Number(payment.amount),
        now,
      )
      .run();
  }

  await notify(env, {
    userId: payment.payer_user_id ?? null,
    template: 'payment_successful',
    title: 'Payment confirmed',
    body: `Your payment ${payment.payment_reference} of UGX ${Number(payment.amount).toLocaleString()} was confirmed.`,
    data: { paymentId, invoiceId: payment.invoice_id },
  });
  if (ownerId) {
    await notify(env, {
      userId: String(ownerId),
      template: 'payment_successful_owner',
      title: 'Payment received',
      body: `A payment of UGX ${totalAmount.toLocaleString()} was received for your property.`,
      data: { paymentId, invoiceId: payment.invoice_id },
    });
  }
  await auditLog(env, {
    action: 'payment.confirmed',
    entityType: 'payment',
    entityId: paymentId,
    metadata: { amount: totalAmount, source: confirmation.source, invoiceId: payment.invoice_id },
  });

  const updated = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(paymentId).first<Row>();
  return { ok: true, payment: updated ?? payment };
}

export async function markPaymentFailed(env: Env, paymentId: string, reason: string): Promise<void> {
  const payment = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(paymentId).first<Row>();
  if (!payment || payment.status === 'successful') return;
  await env.DB.prepare(
    `UPDATE payments SET status = 'failed', failure_reason = ?, updated_at = ?
     WHERE id = ? AND status IN ('pending','processing')`,
  )
    .bind(reason.slice(0, 500), nowIso(), paymentId)
    .run();
  await notify(env, {
    userId: payment.payer_user_id ?? null,
    template: 'payment_failed',
    title: 'Payment failed',
    body: `Your payment ${payment.payment_reference} could not be completed. ${reason}`,
    data: { paymentId },
  });
}
