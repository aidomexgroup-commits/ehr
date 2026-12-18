// MarzPay provider adapter.
//
// Official API documentation (verified before implementation):
//   Base URL: https://wallet.wearemarz.com/api/v1
//   Auth: HTTP Basic base64(api_key:api_secret)
//   Collect money: POST /collect-money
//     { amount, phone_number, country, reference (UUID v4), method?, currency?,
//       description?, callback_url?, metadata? }
//   Collection lookup: GET /collect-money/{uuid}
//   Disbursement: POST /send-money
//     { amount, phone_number, reference, country, description?, callback_url? }
//   Webhooks: X-MarzPay-Signature: v1=hex, HMAC-SHA256 of
//     `${X-MarzPay-Timestamp}.${rawBody}` with the webhook signing secret.
//   Events: collection.completed / collection.failed / collection.cancelled,
//     disbursement.completed / disbursement.failed / disbursement.cancelled.
//
// Sandbox mode is controlled by the MarzPay merchant account. No endpoint or
// capability beyond the documented API is assumed here. Refunds via provider
// API are not documented in the inspected docs, so refunds stay controlled and
// recorded locally until MarzPay confirms a supported method.

import type { Env } from '../types/env';
import { hmacSha256Hex } from './auth';

export interface MarzPayResponse {
  ok: boolean;
  httpStatus: number;
  status: string | null;
  message: string | null;
  data: any;
  raw: string;
}

export function marzpayBaseUrl(env: Env): string {
  return (env.MARZPAY_BASE_URL || 'https://wallet.wearemarz.com/api/v1').replace(/\/+$/, '');
}

export function isMarzPayConfigured(env: Env): boolean {
  return Boolean(env.MARZPAY_API_KEY && env.MARZPAY_API_SECRET);
}

export function isMarzPayTestMode(env: Env): boolean {
  return env.MARZPAY_TEST_MODE === 'true' || env.MARZPAY_TEST_MODE === '1';
}

function authHeader(env: Env): string {
  return `Basic ${btoa(`${env.MARZPAY_API_KEY ?? ''}:${env.MARZPAY_API_SECRET ?? ''}`)}`;
}

async function call(env: Env, path: string, init: RequestInit): Promise<MarzPayResponse> {
  if (!isMarzPayConfigured(env)) {
    return { ok: false, httpStatus: 503, status: 'error', message: 'MarzPay credentials are not configured', data: null, raw: '' };
  }
  try {
    const response = await fetch(`${marzpayBaseUrl(env)}${path}`, {
      ...init,
      headers: {
        Authorization: authHeader(env),
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init.headers ?? {}),
      },
    });
    const raw = await response.text();
    let parsed: any = null;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null;
    }
    return {
      ok: response.ok && parsed?.status !== 'error',
      httpStatus: response.status,
      status: parsed?.status ?? null,
      message: parsed?.message ?? null,
      data: parsed?.data ?? parsed ?? null,
      raw: raw.slice(0, 4000),
    };
  } catch (error) {
    return {
      ok: false,
      httpStatus: 0,
      status: 'error',
      message: error instanceof Error ? error.message : 'MarzPay request failed',
      data: null,
      raw: '',
    };
  }
}

export interface CollectInput {
  amount: number;
  phoneNumber: string;
  reference: string;
  description?: string;
  callbackUrl?: string;
  metadata?: Array<Record<string, unknown>>;
}

export async function collectMoney(env: Env, input: CollectInput): Promise<MarzPayResponse> {
  const payload: Record<string, unknown> = {
    amount: input.amount,
    phone_number: input.phoneNumber,
    country: env.MARZPAY_COUNTRY || 'UG',
    reference: input.reference,
    method: 'mobile_money',
  };
  if (env.MARZPAY_CURRENCY) payload.currency = env.MARZPAY_CURRENCY;
  if (input.description) payload.description = input.description.slice(0, 255);
  const callbackUrl = input.callbackUrl || env.MARZPAY_CALLBACK_URL;
  if (callbackUrl) payload.callback_url = callbackUrl;
  if (input.metadata) payload.metadata = input.metadata.slice(0, 10);
  return call(env, '/collect-money', { method: 'POST', body: JSON.stringify(payload) });
}

export async function getCollection(env: Env, identifier: string): Promise<MarzPayResponse> {
  return call(env, `/collect-money/${encodeURIComponent(identifier)}`, { method: 'GET' });
}

export interface SendMoneyInput {
  amount: number;
  phoneNumber: string;
  reference: string;
  description?: string;
  callbackUrl?: string;
  metadata?: Array<Record<string, unknown>>;
}

export async function sendMoney(env: Env, input: SendMoneyInput): Promise<MarzPayResponse> {
  const payload: Record<string, unknown> = {
    amount: input.amount,
    phone_number: input.phoneNumber,
    country: env.MARZPAY_COUNTRY || 'UG',
    reference: input.reference,
  };
  if (env.MARZPAY_CURRENCY) payload.currency = env.MARZPAY_CURRENCY;
  if (input.description) payload.description = input.description.slice(0, 255);
  const callbackUrl = input.callbackUrl || env.MARZPAY_CALLBACK_URL;
  if (callbackUrl) payload.callback_url = callbackUrl;
  if (input.metadata) payload.metadata = input.metadata.slice(0, 10);
  return call(env, '/send-money', { method: 'POST', body: JSON.stringify(payload) });
}

export async function getDisbursement(env: Env, identifier: string): Promise<MarzPayResponse> {
  return call(env, `/send-money/${encodeURIComponent(identifier)}`, { method: 'GET' });
}

/**
 * Verify the MarzPay webhook signature (when signing is enabled in the
 * MarzPay dashboard). Returns enforced=false when no secret is configured so
 * the caller can still require provider transaction verification.
 */
export async function verifyWebhookSignature(
  env: Env,
  rawBody: string,
  request: Request,
): Promise<{ valid: boolean; enforced: boolean }> {
  const secret = env.MARZPAY_WEBHOOK_SECRET;
  if (!secret) return { valid: false, enforced: false };
  const timestamp = request.headers.get('X-MarzPay-Timestamp') ?? '';
  const signatureHeader = request.headers.get('X-MarzPay-Signature') ?? '';
  const expected = await hmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  const received = (signatureHeader.match(/v1=([a-f0-9]+)/i) || [])[1]?.toLowerCase() ?? '';
  return { valid: received.length > 0 && received === expected, enforced: true };
}

/** Extract a normalised transaction record from a collection response or webhook. */
export function normalizeTransaction(data: any): {
  uuid: string | null;
  reference: string | null;
  status: string | null;
  amount: number | null;
  currency: string | null;
  charge: number | null;
  netAmount: number | null;
} {
  const tx = data?.transaction ?? data ?? {};
  const collection = data?.collection ?? {};
  const amountObj = collection.amount ?? tx.amount ?? null;
  const amountRaw =
    typeof amountObj === 'object' && amountObj !== null
      ? amountObj.raw ?? amountObj.amount ?? null
      : amountObj;
  const chargeRaw = tx.charge ?? collection.charge ?? null;
  const netRaw = tx.net_amount ?? collection.net_amount ?? null;
  return {
    uuid: tx.uuid ? String(tx.uuid) : null,
    reference: tx.reference ? String(tx.reference) : null,
    status: tx.status ? String(tx.status) : null,
    amount: amountRaw === null || amountRaw === undefined ? null : Number(amountRaw),
    currency:
      (typeof amountObj === 'object' && amountObj !== null ? amountObj.currency : null) ??
      tx.currency ??
      collection.currency ??
      null,
    charge: chargeRaw === null || chargeRaw === undefined ? null : Number(chargeRaw),
    netAmount: netRaw === null || netRaw === undefined ? null : Number(netRaw),
  };
}
