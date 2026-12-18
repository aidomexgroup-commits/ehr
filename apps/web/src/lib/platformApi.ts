// Client helpers for the ERIKOT PROPERTIES platform API.
// The session token is stored in localStorage and sent as a Bearer token.
// Payment secrets and provider credentials never live in the browser.

const TOKEN_KEY = 'erikot_token';

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore storage failures
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export type ApiResult<T = any> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number };

function apiBase(): string {
  const base = (import.meta.env as any).VITE_API_BASE_URL ?? '';
  return base ? String(base).replace(/\/+$/, '') : '';
}

export async function platformFetch<T = any>(
  path: string,
  init?: RequestInit & { auth?: boolean },
): Promise<ApiResult<T>> {
  const token = init?.auth === false ? null : getToken();
  const url = `${apiBase()}/api/v1${path.startsWith('/') ? path : `/${path}`}`;
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      const message = body?.error?.message ?? body?.message ?? res.statusText ?? 'Request failed';
      return { ok: false, error: String(message), status: res.status };
    }
    return { ok: true, data: (body?.data ?? body) as T, status: res.status };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Network request failed', status: 0 };
  }
}

export const platformApi = {
  login: (identifier: string, password: string) =>
    platformFetch<{ token: string; user: any }>('/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ identifier, password }),
    }),
  logout: () => platformFetch('/auth/logout', { method: 'POST' }),
  me: () => platformFetch('/auth/me'),
  get: <T = any>(path: string) => platformFetch<T>(path),
  post: <T = any>(path: string, body?: unknown) =>
    platformFetch<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T = any>(path: string, body?: unknown) =>
    platformFetch<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }),
  delete: <T = any>(path: string) => platformFetch<T>(path, { method: 'DELETE' }),
};
