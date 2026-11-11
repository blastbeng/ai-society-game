import type { ChronicleEvent, PublicWorld, Session, WorldState } from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const err = new Error((body as { error?: string })?.error ?? `HTTP ${res.status}`) as Error & { status: number; body: unknown };
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body as T;
}

export const api = {
  publicWorld: (): Promise<PublicWorld> => request('/api/public/world'),
  me: (): Promise<Session> => request('/api/auth/me'),
  login: (email: string, password: string, code?: string): Promise<Session> =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password, code }) }),
  logout: (): Promise<void> => request('/api/auth/logout', { method: 'POST', body: '{}' }),
  changePassword: (currentPassword: string, newPassword: string): Promise<Session> =>
    request('/api/auth/password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
  totpSetup: (): Promise<{ secret: string; uri: string; qr: string }> =>
    request('/api/auth/totp/setup', { method: 'POST', body: '{}' }),
  totpActivate: (code: string): Promise<{ recoveryCodes: string[] }> =>
    request('/api/auth/totp/activate', { method: 'POST', body: JSON.stringify({ code }) }),
  totpSkip: (): Promise<void> => request('/api/auth/totp/skip', { method: 'POST', body: '{}' }),
  state: (): Promise<WorldState> => request('/api/world/state'),
  chronicle: (limit = 60): Promise<{ events: ChronicleEvent[] }> =>
    request(`/api/chronicle?limit=${limit}`),
  setSpeed: (speed: number, paused: boolean): Promise<PublicWorld> =>
    request('/api/world/speed', { method: 'POST', body: JSON.stringify({ speed, paused }) }),
  resetWorld: (): Promise<PublicWorld> => request('/api/world/reset', { method: 'POST', body: '{}' }),
};

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
