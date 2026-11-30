import { createDefaultWorld } from './defaultWorld';
import { isWorldMap, type WorldMap } from './worldTypes';

const CACHE_KEY = 'abc_world_cache_v1';
const API = `${import.meta.env.BASE_URL}api/world`;

export type WorldSource = 'live' | 'cached' | 'built-in' | 'draft';

/**
 * The published map, kept on the device for offline play. Falls back to the copy from
 * the last visit, then to the map built into the game.
 * mode 'draft' (the editor's Test button) loads the admin's saved draft instead.
 */
export async function loadWorld(mode: 'live' | 'draft'): Promise<{ world: WorldMap; source: WorldSource }> {
  if (mode === 'draft') {
    let token = '';
    try {
      token = localStorage.getItem('abc_admin_token') ?? '';
    } catch {
      // ignore
    }
    const res = await fetch(`${API}/draft`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(res.status === 401 ? 'Sign in to the editor first (?admin).' : `Server error ${res.status}`);
    const body = (await res.json()) as { world: WorldMap | null };
    return { world: body.world && isWorldMap(body.world) ? body.world : createDefaultWorld(), source: 'draft' };
  }

  try {
    const res = await fetch(API, { cache: 'no-store' });
    if (res.ok) {
      const world = (await res.json()) as unknown;
      if (isWorldMap(world)) {
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(world));
        } catch {
          // storage full: the game still runs, just not from cache next time
        }
        return { world, source: 'live' };
      }
    } else if (res.status === 404) {
      return { world: createDefaultWorld(), source: 'built-in' };
    }
  } catch {
    // offline: fall through to the cached copy
  }
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const cached = raw ? (JSON.parse(raw) as unknown) : null;
    if (isWorldMap(cached)) return { world: cached, source: 'cached' };
  } catch {
    // ignore
  }
  return { world: createDefaultWorld(), source: 'built-in' };
}
