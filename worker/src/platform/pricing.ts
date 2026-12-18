import type { Env } from '../types/env';
import type { Row } from './http';

export interface BillingRuleView {
  id: string;
  code: string;
  scope: string;
  label: string;
  description: string | null;
  charge_type: 'fixed' | 'percent' | 'free';
  value: number;
  applies_to: string | null;
  currency: string;
  is_active: boolean;
  is_optional: boolean;
  owner_configurable: boolean;
  updated_at: string;
}

export function mapRule(row: Row): BillingRuleView {
  return {
    id: String(row.id),
    code: String(row.code),
    scope: String(row.scope),
    label: String(row.label),
    description: row.description ?? null,
    charge_type: row.charge_type,
    value: Number(row.value ?? 0),
    applies_to: row.applies_to ?? null,
    currency: String(row.currency ?? 'UGX'),
    is_active: row.is_active === 1,
    is_optional: row.is_optional === 1,
    owner_configurable: row.owner_configurable === 1,
    updated_at: String(row.updated_at ?? ''),
  };
}

export async function loadRules(env: Env): Promise<Map<string, BillingRuleView>> {
  const rows = await env.DB.prepare('SELECT * FROM billing_rules ORDER BY scope, code').all<Row>();
  const map = new Map<string, BillingRuleView>();
  for (const row of rows.results ?? []) map.set(String(row.code), mapRule(row));
  return map;
}

/** True when a rule is active; free rules always return 0. */
export function ruleAmount(
  rules: Map<string, BillingRuleView>,
  code: string,
  base = 0,
): { amount: number; rule: BillingRuleView | null; applied: boolean } {
  const rule = rules.get(code) ?? null;
  if (!rule || !rule.is_active || rule.charge_type === 'free') {
    return { amount: 0, rule, applied: false };
  }
  if (rule.charge_type === 'fixed') return { amount: Math.round(rule.value), rule, applied: true };
  // Percent: value is in basis points (100 = 1%).
  const amount = Math.round((base * rule.value) / 10000);
  return { amount, rule, applied: true };
}

export function fixedRule(rules: Map<string, BillingRuleView>, code: string): number {
  return ruleAmount(rules, code, 0).amount;
}

export function percentRule(rules: Map<string, BillingRuleView>, code: string, base: number): number {
  return ruleAmount(rules, code, base).amount;
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return NaN;
  return Math.round((end - start) / 86_400_000);
}

export interface StayPricingInput {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  nightlyRate: number;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
  cleaningFee?: number;
  extraGuestFee?: number;
  extraGuestThreshold?: number;
  lateCheckout?: boolean;
  lateCheckoutFee?: number;
  securityDeposit?: number;
  discountAmount?: number;
}

export interface QuoteLine {
  code: string;
  label: string;
  amount: number;
  kind: 'charge' | 'fee' | 'tax' | 'deposit' | 'commission' | 'discount' | 'payout';
}

export interface StayQuote {
  nights: number;
  accommodationSubtotal: number;
  pricingBasis: 'nightly' | 'weekly' | 'monthly';
  cleaningFee: number;
  extraGuestFee: number;
  guestServiceFee: number;
  taxTotal: number;
  otherFees: number;
  lateCheckoutFee: number;
  discountAmount: number;
  totalGuestCharge: number;
  securityDeposit: number;
  amountDueAtBooking: number;
  platformCommission: number;
  ownerPayout: number;
  lines: QuoteLine[];
  rulesVersion: string;
}

/**
 * Calculate a short-stay quote entirely from owner-defined property prices and
 * administrator-defined billing rules. No commercial rate is hardcoded here.
 */
export function calculateStayQuote(
  input: StayPricingInput,
  rules: Map<string, BillingRuleView>,
): StayQuote {
  const nights = nightsBetween(input.checkIn, input.checkOut);

  // Pick the best available long-stay rate when the owner configured one.
  let accommodationSubtotal = 0;
  let pricingBasis: StayQuote['pricingBasis'] = 'nightly';
  if (nights >= 28 && input.monthlyRate && input.monthlyRate > 0) {
    const months = Math.floor(nights / 30);
    const remainder = nights - months * 30;
    accommodationSubtotal = months * input.monthlyRate + remainder * input.nightlyRate;
    pricingBasis = 'monthly';
  } else if (nights >= 7 && input.weeklyRate && input.weeklyRate > 0) {
    const weeks = Math.floor(nights / 7);
    const remainder = nights - weeks * 7;
    accommodationSubtotal = weeks * input.weeklyRate + remainder * input.nightlyRate;
    pricingBasis = 'weekly';
  } else {
    accommodationSubtotal = nights * input.nightlyRate;
  }
  accommodationSubtotal = Math.round(accommodationSubtotal);

  const guests = Math.max(0, Math.floor(input.adults || 0) + Math.floor(input.children || 0));
  const threshold = Math.max(0, Math.floor(input.extraGuestThreshold || 0));
  const extraGuests = threshold > 0 ? Math.max(0, guests - threshold) : 0;
  const extraGuestFee = Math.round(extraGuests * (input.extraGuestFee || 0) * nights);
  const cleaningFee = Math.round(input.cleaningFee || 0);
  const lateCheckoutFee = input.lateCheckout ? Math.round(input.lateCheckoutFee || 0) : 0;

  const guestService = ruleAmount(rules, 'short_stay_guest_service_fee', accommodationSubtotal);
  const tax = ruleAmount(rules, 'short_stay_tax', accommodationSubtotal);
  const commission = ruleAmount(rules, 'short_stay_platform_commission', accommodationSubtotal);
  const discountAmount = Math.max(0, Math.round(input.discountAmount || 0));

  const guestServiceFee = guestService.amount;
  const taxTotal = tax.amount;
  const platformCommission = commission.amount;
  const otherFees = 0;
  const securityDeposit = Math.max(0, Math.round(input.securityDeposit || 0));

  const totalGuestCharge = Math.max(
    0,
    accommodationSubtotal + cleaningFee + extraGuestFee + lateCheckoutFee + guestServiceFee + taxTotal + otherFees - discountAmount,
  );
  const amountDueAtBooking = totalGuestCharge + securityDeposit;
  // Owner receives eligible accommodation plus owner-set charges, less the
  // platform commission. Provider payment deductions are recorded on payment.
  const ownerPayout = Math.max(0, accommodationSubtotal + cleaningFee + extraGuestFee + lateCheckoutFee - platformCommission);

  const lines: QuoteLine[] = [
    {
      code: 'accommodation',
      label: `Accommodation (${nights} night${nights === 1 ? '' : 's'}, ${pricingBasis})`,
      amount: accommodationSubtotal,
      kind: 'charge',
    },
  ];
  if (cleaningFee > 0) lines.push({ code: 'cleaning_fee', label: 'Cleaning fee', amount: cleaningFee, kind: 'charge' });
  if (extraGuestFee > 0) {
    lines.push({ code: 'extra_guest_fee', label: 'Additional guest fee', amount: extraGuestFee, kind: 'charge' });
  }
  if (lateCheckoutFee > 0) {
    lines.push({ code: 'late_checkout_fee', label: 'Late checkout fee', amount: lateCheckoutFee, kind: 'charge' });
  }
  if (discountAmount > 0) lines.push({ code: 'discount', label: 'Discount', amount: -discountAmount, kind: 'discount' });
  lines.push({
    code: 'guest_service_fee',
    label: guestService.rule?.label ?? 'Guest service fee',
    amount: guestServiceFee,
    kind: 'fee',
  });
  if (taxTotal > 0) lines.push({ code: 'tax', label: tax.rule?.label ?? 'Taxes', amount: taxTotal, kind: 'tax' });
  if (otherFees > 0) lines.push({ code: 'other', label: 'Other disclosed fees', amount: otherFees, kind: 'fee' });
  lines.push({
    code: 'security_deposit',
    label: 'Refundable security deposit',
    amount: securityDeposit,
    kind: 'deposit',
  });
  lines.push({
    code: 'platform_commission',
    label: commission.rule?.label ?? 'Platform commission',
    amount: platformCommission,
    kind: 'commission',
  });
  lines.push({ code: 'owner_payout', label: 'Estimated owner payout', amount: ownerPayout, kind: 'payout' });

  return {
    nights,
    accommodationSubtotal,
    pricingBasis,
    cleaningFee,
    extraGuestFee,
    guestServiceFee,
    taxTotal,
    otherFees,
    lateCheckoutFee,
    discountAmount,
    totalGuestCharge,
    securityDeposit,
    amountDueAtBooking,
    platformCommission,
    ownerPayout,
    lines,
    rulesVersion: rulesSnapshot(rules),
  };
}

/** Stable snapshot of rules used for an invoice or booking so totals can be audited. */
export function rulesSnapshot(rules: Map<string, BillingRuleView>): string {
  const hash = Array.from(rules.values())
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((rule) => `${rule.code}:${rule.charge_type}:${rule.value}:${rule.is_active ? 1 : 0}`)
    .join('|');
  let value = 2166136261;
  for (let i = 0; i < hash.length; i += 1) {
    value ^= hash.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(16).padStart(8, '0');
}

export function snapshotRules(rules: Map<string, BillingRuleView>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const rule of rules.values()) {
    result[rule.code] = {
      charge_type: rule.charge_type,
      value: rule.value,
      is_active: rule.is_active,
      label: rule.label,
    };
  }
  return result;
}

export function calcCommission(rateBp: number, basisAmount: number): number {
  if (!Number.isFinite(rateBp) || !Number.isFinite(basisAmount)) return 0;
  return Math.round((basisAmount * rateBp) / 10000);
}

export function convenienceFee(rules: Map<string, BillingRuleView>, paymentBase: number): number {
  return ruleAmount(rules, 'tenant_payment_convenience_fee', paymentBase).amount;
}

export function cancellationFee(rules: Map<string, BillingRuleView>, accommodationSubtotal: number): number {
  return ruleAmount(rules, 'short_stay_cancellation_fee', accommodationSubtotal).amount;
}

export function summaryForRules(rules: Map<string, BillingRuleView>, scope: string): BillingRuleView[] {
  return Array.from(rules.values()).filter((rule) => rule.scope === scope && rule.is_active);
}
