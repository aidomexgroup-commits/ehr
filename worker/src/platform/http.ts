import type { Env } from '../types/env';

export type Row = Record<string, any>;

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function corsHeaders(request: Request, env: Env): Headers {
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

export function jsonOk(
  data: unknown,
  request: Request,
  env: Env,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = corsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  if (extraHeaders) for (const [key, value] of Object.entries(extraHeaders)) headers.append(key, value);
  return new Response(JSON.stringify({ data, meta: { requestId: crypto.randomUUID() } }), { status, headers });
}

export function jsonError(
  code: string,
  message: string,
  status: number,
  request: Request,
  env: Env,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = corsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (extraHeaders) for (const [key, value] of Object.entries(extraHeaders)) headers.append(key, value);
  return new Response(
    JSON.stringify({ error: { code, message, requestId: crypto.randomUUID() } }),
    { status, headers },
  );
}

export function preflight(request: Request, env: Env): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request, env) });
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function str(value: unknown, maxLength = 500): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

export function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function bool(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

export function intOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

export function roundUgx(value: number): number {
  return Math.round(value);
}

export function isDate(value: string | null): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isPhone(value: string): boolean {
  return /^\+?[0-9\s-]{9,15}$/.test(value);
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/[^\d+]/g, '');
  if (digits.startsWith('0') && digits.length === 10) return `+256${digits.slice(1)}`;
  return digits;
}

export function parseIntParam(url: URL, name: string, fallback: number, max = 100): number {
  const raw = Number(url.searchParams.get(name) ?? '');
  if (!Number.isFinite(raw) || raw <= 0) return fallback;
  return Math.min(max, Math.floor(raw));
}

export function parsePagination(url: URL): { page: number; pageSize: number; offset: number } {
  const page = parseIntParam(url, 'page', 1, 100000);
  const pageSize = parseIntParam(url, 'pageSize', 20, 100);
  return { page, pageSize, offset: (page - 1) * pageSize };
}
