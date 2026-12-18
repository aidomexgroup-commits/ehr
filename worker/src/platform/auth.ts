import type { Env } from '../types/env';
import type { Row } from './http';
import { nowIso, readJson, jsonOk, jsonError } from './http';

export const STAFF_ROLES = ['super_admin', 'operations_admin', 'finance_admin', 'property_manager'] as const;
export const FINANCE_ROLES = ['super_admin', 'finance_admin'] as const;

export interface AuthContext {
  userId: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
  status: string;
  legacyRole: string;
  roles: string[];
  permissions: string[];
}

export interface AuditInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  requestId?: string | null;
  metadata?: unknown;
  before?: unknown;
  after?: unknown;
}

export async function auditLog(env: Env, input: AuditInput): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO audit_logs
       (id, actor_user_id, action, entity_type, entity_id, request_id, actor_role,
        metadata_json, before_json, after_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      crypto.randomUUID(),
      input.actorUserId ?? null,
      input.action,
      input.entityType ?? null,
      input.entityId ?? null,
      input.requestId ?? null,
      input.actorRole ?? null,
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.before ? JSON.stringify(input.before) : null,
      input.after ? JSON.stringify(input.after) : null,
      nowIso(),
    )
    .run();
}

export async function notify(
  env: Env,
  input: { userId: string | null; template: string; title: string; body: string; data?: unknown; channel?: string },
): Promise<void> {
  const channel = input.channel ?? 'in_app';
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, channel, template, title, body, data_json, status, sent_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      crypto.randomUUID(),
      input.userId,
      channel,
      input.template,
      input.title,
      input.body,
      input.data ? JSON.stringify(input.data) : null,
      channel === 'in_app' ? 'sent' : 'pending',
      channel === 'in_app' ? nowIso() : null,
      nowIso(),
    )
    .run();
}

// ---------------------------------------------------------------------------
// Crypto helpers
// ---------------------------------------------------------------------------

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function randomToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return toHex(new Uint8Array(signature));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const iterations = 100_000;
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2_sha256$${iterations}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;
  try {
    const salt = fromBase64Url(parts[2]);
    const expected = fromBase64Url(parts[3]);
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const bits = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256),
    );
    if (bits.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < bits.length; i += 1) diff |= bits[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

async function encryptionKey(env: Env): Promise<CryptoKey | null> {
  const secret = env.MFA_ENCRYPTION_KEY || env.SESSION_SECRET;
  if (!secret) return null;
  const material = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', material, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptSensitive(env: Env, plaintext: string): Promise<string | null> {
  const key = await encryptionKey(env);
  if (!key) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return `v1.${toBase64Url(iv)}.${toBase64Url(new Uint8Array(ciphertext))}`;
}

// ---------------------------------------------------------------------------
// Sessions and RBAC
// ---------------------------------------------------------------------------

const SESSION_TTL_DAYS = 7;
export const SESSION_COOKIE = 'erikot_session';

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('Cookie') ?? '';
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return result;
}

export function extractToken(request: Request): string | null {
  const auth = request.headers.get('Authorization') ?? '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim() || null;
  const cookie = parseCookies(request)[SESSION_COOKIE];
  return cookie || null;
}

export async function createSession(env: Env, userId: string, request: Request): Promise<{ token: string; expiresAt: string }> {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expires = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000);
  const ua = request.headers.get('User-Agent') ?? '';
  const uaHash = ua ? await sha256Hex(ua) : null;
  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(crypto.randomUUID(), userId, tokenHash, expires.toISOString(), uaHash, nowIso())
    .run();
  return { token, expiresAt: expires.toISOString() };
}

function legacyRoles(legacyRole: string): string[] {
  if (legacyRole === 'admin') return ['super_admin'];
  if (legacyRole === 'moderator') return ['operations_admin'];
  if (legacyRole === 'advertiser') return ['owner'];
  return [];
}

export async function authenticate(request: Request, env: Env): Promise<AuthContext | null> {
  const token = extractToken(request);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const now = nowIso();
  const row = await env.DB.prepare(
    `SELECT s.id AS session_id, u.id, u.email, u.phone, u.status, u.role,
            COALESCE(ap.display_name, u.email, u.phone) AS display_name
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN advertiser_profiles ap ON ap.user_id = u.id
     WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?
     LIMIT 1`,
  )
    .bind(tokenHash, now)
    .first<Row>();
  if (!row) return null;
  if (row.status !== 'active') return null;

  const roleRows = await env.DB.prepare(
    `SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?`,
  )
    .bind(row.id)
    .all<Row>();
  let roles = (roleRows.results ?? []).map((r) => String(r.code));
  if (roles.length === 0) roles = legacyRoles(String(row.role ?? ''));

  const permRows = await env.DB.prepare(
    `SELECT DISTINCT p.code
     FROM user_roles ur
     JOIN role_permissions rp ON rp.role_id = ur.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = ?`,
  )
    .bind(row.id)
    .all<Row>();
  let permissions = (permRows.results ?? []).map((r) => String(r.code));
  if (roles.includes('super_admin')) {
    permissions = ['*'];
  }

  return {
    userId: String(row.id),
    email: row.email ?? null,
    phone: row.phone ?? null,
    displayName: row.display_name ?? null,
    status: String(row.status),
    legacyRole: String(row.role ?? ''),
    roles,
    permissions,
  };
}

export function hasAnyRole(ctx: AuthContext, roles: readonly string[]): boolean {
  return ctx.roles.some((role) => roles.includes(role));
}

export function isStaff(ctx: AuthContext): boolean {
  return hasAnyRole(ctx, STAFF_ROLES);
}

export function isFinance(ctx: AuthContext): boolean {
  return hasAnyRole(ctx, FINANCE_ROLES);
}

export function can(ctx: AuthContext, permission: string): boolean {
  return ctx.permissions.includes('*') || ctx.permissions.includes(permission) || isStaff(ctx);
}

export async function requireAuth(
  request: Request,
  env: Env,
): Promise<{ ctx: AuthContext } | { response: Response }> {
  const ctx = await authenticate(request, env);
  if (!ctx) return { response: jsonError('UNAUTHENTICATED', 'Sign in to continue.', 401, request, env) };
  return { ctx };
}

export async function requireRoles(
  request: Request,
  env: Env,
  roles: readonly string[],
): Promise<{ ctx: AuthContext } | { response: Response }> {
  const result = await requireAuth(request, env);
  if ('response' in result) return result;
  if (!hasAnyRole(result.ctx, roles)) {
    return { response: jsonError('FORBIDDEN', 'You do not have access to this action.', 403, request, env) };
  }
  return result;
}

export async function assignRole(env: Env, userId: string, roleCode: string): Promise<void> {
  const role = await env.DB.prepare('SELECT id FROM roles WHERE code = ? LIMIT 1').bind(roleCode).first<Row>();
  if (!role) return;
  await env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)')
    .bind(userId, role.id)
    .run();
}

// ---------------------------------------------------------------------------
// Auth routes
// ---------------------------------------------------------------------------

export async function loginRoute(env: Env, request: Request): Promise<Response> {
  const body = await readJson(request);
  if (!body) return jsonError('INVALID_BODY', 'A JSON body is required.', 400, request, env);

  const identifier = String(body.identifier ?? body.phone ?? body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!identifier || !password) {
    return jsonError('INVALID_CREDENTIALS', 'Enter your phone or email and password.', 400, request, env);
  }

  const user = await env.DB.prepare(
    `SELECT id, email, phone, password_hash, role, status, email_verified_at
     FROM users WHERE lower(email) = ? OR phone = ? OR lower(phone) = ? LIMIT 1`,
  )
    .bind(identifier, identifier, identifier)
    .first<Row>();
  if (!user) {
    return jsonError('INVALID_CREDENTIALS', 'Incorrect phone, email or password.', 401, request, env);
  }
  const valid = await verifyPassword(password, String(user.password_hash));
  if (!valid) {
    return jsonError('INVALID_CREDENTIALS', 'Incorrect phone, email or password.', 401, request, env);
  }
  if (user.status === 'pending') {
    return jsonError('EMAIL_NOT_VERIFIED', 'Verify your email address before signing in.', 403, request, env);
  }
  if (user.status !== 'active') {
    return jsonError('ACCOUNT_UNAVAILABLE', 'This account is not active. Contact support.', 403, request, env);
  }

  const session = await createSession(env, String(user.id), request);
  const ctx = await authenticate(
    new Request('https://internal/auth/me', { headers: { Authorization: `Bearer ${session.token}` } }),
    env,
  );

  await auditLog(env, {
    actorUserId: String(user.id),
    actorRole: ctx?.roles.join(',') ?? null,
    action: 'auth.login',
    entityType: 'user',
    entityId: String(user.id),
  });

  const secure = new URL(env.APP_ORIGIN || 'https://erikot.site').protocol === 'https:' ? '; Secure' : '';
  return jsonOk(
    {
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        displayName: ctx?.displayName ?? null,
        roles: ctx?.roles ?? [],
        permissions: ctx?.permissions ?? [],
      },
    },
    request,
    env,
    200,
    {
      'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(session.token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_DAYS * 86400}${secure}`,
    },
  );
}

export async function logoutRoute(env: Env, request: Request): Promise<Response> {
  const token = extractToken(request);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
      .bind(nowIso(), tokenHash)
      .run();
  }
  const secure = new URL(env.APP_ORIGIN || 'https://erikot.site').protocol === 'https:' ? '; Secure' : '';
  return jsonOk({ loggedOut: true }, request, env, 200, {
    'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`,
  });
}

export async function meRoute(env: Env, request: Request): Promise<Response> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  const { ctx } = auth;
  const tenant = await env.DB.prepare(
    `SELECT id, tenant_number, full_name, status FROM tenants WHERE user_id = ? LIMIT 1`,
  )
    .bind(ctx.userId)
    .first<Row>();
  const owner = await env.DB.prepare('SELECT owner_id, owner_type, company_name, kyc_status FROM owners WHERE owner_id = ? LIMIT 1')
    .bind(ctx.userId)
    .first<Row>();
  const guest = await env.DB.prepare('SELECT id, full_name FROM guests WHERE user_id = ? LIMIT 1')
    .bind(ctx.userId)
    .first<Row>();
  return jsonOk(
    {
      user: {
        id: ctx.userId,
        email: ctx.email,
        phone: ctx.phone,
        displayName: ctx.displayName,
        roles: ctx.roles,
        permissions: ctx.permissions,
      },
      tenant,
      owner,
      guest,
    },
    request,
    env,
  );
}
