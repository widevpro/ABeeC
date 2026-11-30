import {
  hexDistance,
  hexesInRadius,
  type WorldMap,
  type WorldTile,
} from './worldTypes';

/**
 * Starter map used until the admin publishes one: a home island and a second island
 * under fog, opened by building the raft. Phase 4 replaces it with today's world
 * rebuilt in the editor.
 */
function island(cq: number, cr: number, radius: number, reg: string): WorldTile[] {
  const tiles: WorldTile[] = [];
  for (const c of hexesInRadius({ q: cq, r: cr }, radius + 1)) {
    const d = hexDistance(c, { q: cq, r: cr });
    tiles.push({ q: c.q, r: c.r, t: d <= radius - 1 ? 'grass' : d === radius ? 'sand' : 'water', reg });
  }
  return tiles;
}

export function createDefaultWorld(): WorldMap {
  const tiles = new Map<string, WorldTile>();
  for (const t of [...island(0, 0, 4, 'home'), ...island(4, -11, 4, 'zoneA')]) {
    const key = `${t.q},${t.r}`;
    const prev = tiles.get(key);
    // Land wins over water where the two islands' shores overlap.
    if (!prev || prev.t === 'water') tiles.set(key, t);
  }
  return {
    v: 1,
    name: 'Alphabet Island',
    hexSize: 1,
    start: { q: -1, r: 1 },
    regions: [
      { id: 'home', name: 'Home Meadow', color: '#84cc16', open: true },
      { id: 'zoneA', name: 'Letter A Island', color: '#f59e0b' },
    ],
    tiles: [...tiles.values()],
    objects: [
      { id: 'o-tree-1', kind: 'tree', q: -2, r: -1 },
      { id: 'o-tree-2', kind: 'tree', q: 2, r: 1 },
      { id: 'o-flowers-1', kind: 'flowers', q: 0, r: 2 },
      { id: 'o-pine-1', kind: 'pine', q: 5, r: -12 },
    ],
    markers: [
      {
        id: 'm-raft',
        type: 'main',
        mission: 'raft-build',
        q: 1,
        r: -2,
        title: 'Build the raft',
        unlocks: ['zoneA'],
      },
      {
        id: 'm-letter-a',
        type: 'main',
        mission: 'letter-build',
        q: 4,
        r: -11,
        title: 'Build the A',
        params: { letter: 'A' },
      },
      {
        id: 'm-allie',
        type: 'side',
        mission: 'bridge-repair',
        npc: 'allie',
        q: 2,
        r: -10,
        title: 'Fix the bridge',
      },
    ],
  };
}
