import { HEX_DIRECTIONS, TERRAIN_INFO, hexDistance, hexToWorld, tileKey, worldToHex, type AxialCoord, type TerrainType } from './worldTypes';
import type { TerrainModel } from './terrain';

/** Extra cost of walking through some terrain, so Pip prefers paths and open grass. */
const STEP_COST: Partial<Record<TerrainType, number>> = { path: 0.8, forest: 1.4, hill: 1.3, sand: 1.05 };

export function isWalkable(model: TerrainModel, c: AxialCoord, openRegions: ReadonlySet<string>): boolean {
  const t = model.tileAt(c);
  if (!t || !TERRAIN_INFO[t.t].walkable) return false;
  return !t.reg || openRegions.has(t.reg);
}

/** A* over walkable, open tiles. Returns the tiles from start to goal (inclusive), or null. */
export function findTilePath(
  model: TerrainModel,
  start: AxialCoord,
  goal: AxialCoord,
  openRegions: ReadonlySet<string>,
  maxNodes = 8000,
): AxialCoord[] | null {
  if (!isWalkable(model, goal, openRegions)) return null;
  const startKey = tileKey(start.q, start.r);
  const goalKey = tileKey(goal.q, goal.r);
  const came = new Map<string, string>();
  const cost = new Map<string, number>([[startKey, 0]]);
  const coords = new Map<string, AxialCoord>([[startKey, start]]);
  // Small binary heap of [priority, key].
  const heap: Array<[number, string]> = [[hexDistance(start, goal), startKey]];
  const push = (item: [number, string]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): [number, string] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  let visited = 0;
  while (heap.length && visited < maxNodes) {
    const [, key] = pop();
    if (key === goalKey) break;
    visited++;
    const cur = coords.get(key)!;
    const curCost = cost.get(key)!;
    for (const d of HEX_DIRECTIONS) {
      const n = { q: cur.q + d.q, r: cur.r + d.r };
      if (!isWalkable(model, n, openRegions)) continue;
      const nk = tileKey(n.q, n.r);
      const t = model.tileAt(n)!;
      const c = curCost + (STEP_COST[t.t] ?? 1);
      if (c < (cost.get(nk) ?? Infinity)) {
        cost.set(nk, c);
        came.set(nk, key);
        coords.set(nk, n);
        push([c + hexDistance(n, goal), nk]);
      }
    }
  }
  if (!came.has(goalKey) && goalKey !== startKey) return null;
  const path: AxialCoord[] = [];
  let k: string | undefined = goalKey;
  while (k) {
    path.push(coords.get(k)!);
    k = came.get(k);
  }
  return path.reverse();
}

/**
 * Turns a tile path into a smooth walking line: from Pip's exact position, through the
 * tile centres, to the exact tapped point; corners are rounded (Chaikin), and points
 * are kept on walkable ground.
 */
export function smoothWalkPath(
  model: TerrainModel,
  from: { x: number; z: number },
  tiles: AxialCoord[],
  to: { x: number; z: number },
  openRegions: ReadonlySet<string>,
): Array<{ x: number; z: number }> {
  let pts = [from, ...tiles.slice(1, -1).map((c) => hexToWorld(c.q, c.r, model.size)), to];
  for (let iter = 0; iter < 3 && pts.length > 2; iter++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      next.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    next.push(pts[pts.length - 1]);
    // Never round a corner off the land (e.g. across water next to a bridge).
    const safe = next.filter((p, i) => {
      if (i === 0 || i === next.length - 1) return true;
      const c = worldToHex(p.x, p.z, model.size);
      return isWalkable(model, c, openRegions);
    });
    if (safe.length < next.length) break;
    pts = safe;
  }
  return pts;
}
