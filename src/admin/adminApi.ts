import type { WorldIssue, WorldMap } from '../world/worldTypes';

const TOKEN_KEY = 'abc_admin_token';
const API = `${import.meta.env.BASE_URL}api/world`;

export function getStoredToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function storeToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Private mode: the admin types the password again next time.
  }
}

export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: WorldIssue[] = [],
  ) {
    super(message);
  }
}

async function call<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new AdminApiError('No connection to the server.', 0);
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; issues?: WorldIssue[] };
  if (!res.ok) throw new AdminApiError(body.error || `Server error ${res.status}`, res.status, body.issues);
  return body as T;
}

export const adminApi = {
  loadDraft: (token: string) =>
    call<{ source: 'draft' | 'live' | 'none'; world: WorldMap | null }>(token, '/draft'),
  saveDraft: (token: string, world: WorldMap) =>
    call<{ ok: true; savedAt: number }>(token, '/draft', { method: 'PUT', body: JSON.stringify(world) }),
  publish: (token: string) => call<{ ok: true; publishedAt: number }>(token, '/publish', { method: 'POST' }),
  history: (token: string) =>
    call<{ items: Array<{ file: string; publishedAt: number; name: string }> }>(token, '/history'),
  restore: (token: string, file: string) =>
    call<{ ok: true; world: WorldMap }>(token, '/restore', { method: 'POST', body: JSON.stringify({ file }) }),
};
