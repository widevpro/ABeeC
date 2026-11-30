/**
 * AbeeC world map format (version 1), shared by the game, the admin editor and the server.
 * See docs/WORLD_EDITOR_PLAN.md. Coordinates are axial hex coordinates (q, r), pointy-top.
 */

export const WORLD_FORMAT_VERSION = 1;

export const WORLD_LIMITS = {
  tiles: 6000,
  objects: 1500,
  markers: 100,
  regions: 30,
  /** Tiles may be painted only inside this distance from (0, 0). */
  radius: 60,
  nameLength: 40,
  titleLength: 60,
} as const;

// ---------------------------------------------------------------------------
// Terrain

export const TERRAIN_TYPES = [
  'deep',
  'water',
  'sand',
  'grass',
  'path',
  'forest',
  'hill',
  'mountain',
  'bridge',
] as const;
export type TerrainType = (typeof TERRAIN_TYPES)[number];

export const TERRAIN_INFO: Record<
  TerrainType,
  { label: string; color: string; walkable: boolean }
> = {
  deep: { label: 'Deep sea', color: '#1d6fb8', walkable: false },
  water: { label: 'Shallow water', color: '#4fb3ee', walkable: false },
  sand: { label: 'Sand', color: '#f4dc9c', walkable: true },
  grass: { label: 'Grass', color: '#8fd16a', walkable: true },
  path: { label: 'Path', color: '#d9b27c', walkable: true },
  forest: { label: 'Forest', color: '#4f9d4a', walkable: true },
  hill: { label: 'Hill', color: '#a6c95b', walkable: true },
  mountain: { label: 'Mountain', color: '#9b8f86', walkable: false },
  bridge: { label: 'Bridge', color: '#b7814a', walkable: true },
};

export const MAX_TILE_HEIGHT = 3;

// ---------------------------------------------------------------------------
// Objects (decoration)

export const OBJECT_KINDS = [
  'tree',
  'pine',
  'palm',
  'bush',
  'flowers',
  'mushroom',
  'rock',
  'boulder',
  'house',
  'fence',
  'sign',
  'lilypad',
  'duck',
] as const;
export type ObjectKind = (typeof OBJECT_KINDS)[number];

export const OBJECT_INFO: Record<ObjectKind, { label: string; icon: string; inWater?: boolean }> = {
  tree: { label: 'Tree', icon: '🌳' },
  pine: { label: 'Pine', icon: '🌲' },
  palm: { label: 'Palm', icon: '🌴' },
  bush: { label: 'Bush', icon: '🌿' },
  flowers: { label: 'Flowers', icon: '🌸' },
  mushroom: { label: 'Mushroom', icon: '🍄' },
  rock: { label: 'Rock', icon: '🪨' },
  boulder: { label: 'Boulder', icon: '⛰️' },
  house: { label: 'House', icon: '🏠' },
  fence: { label: 'Fence', icon: '🚧' },
  sign: { label: 'Sign', icon: '🪧' },
  lilypad: { label: 'Lily pad', icon: '🪷', inWater: true },
  duck: { label: 'Duck', icon: '🦆', inWater: true },
};

// ---------------------------------------------------------------------------
// Markers and missions

export type MarkerType = 'main' | 'side';

export const NPC_IDS = ['allie', 'beeper', 'coco', 'dotty'] as const;
export type NpcId = (typeof NPC_IDS)[number];

export const NPC_INFO: Record<NpcId, { name: string; color: string; icon: string }> = {
  allie: { name: 'Allie', color: '#22c55e', icon: '🐊' },
  beeper: { name: 'Beeper', color: '#38bdf8', icon: '🤖' },
  coco: { name: 'Coco', color: '#f472b6', icon: '🐱' },
  dotty: { name: 'Dotty', color: '#f59e0b', icon: '🐶' },
};

export const MISSION_TYPES = [
  'raft-build',
  'pond-crossing',
  'letter-build',
  'bridge-repair',
  'gear-arch',
  'turtle-rescue',
  'magnet-dock',
  'treasure-hunt',
] as const;
export type MissionType = (typeof MISSION_TYPES)[number];

export const LETTERS = ['A', 'B', 'C', 'D'] as const;
export type MissionLetter = (typeof LETTERS)[number];

export const MISSION_INFO: Record<
  MissionType,
  {
    label: string;
    description: string;
    /** Which marker type it is usually placed as (the editor suggests it). */
    usualType: MarkerType;
    needsLetter?: boolean;
    needsWater?: boolean;
  }
> = {
  'raft-build': {
    label: 'Build the raft',
    description: 'Drag the logs and the sail onto the raft.',
    usualType: 'main',
  },
  'pond-crossing': {
    label: 'Cross the water',
    description: 'Steer the raft across the water, around ducks and rocks.',
    usualType: 'main',
    needsWater: true,
  },
  'letter-build': {
    label: 'Build a letter',
    description: 'Put the letter together from its pieces.',
    usualType: 'main',
    needsLetter: true,
  },
  'bridge-repair': {
    label: 'Fix the bridge',
    description: 'Put the missing planks back into the bridge.',
    usualType: 'side',
  },
  'gear-arch': {
    label: 'Rainbow gear arch',
    description: 'Fit the gears to start the arch and free the bird.',
    usualType: 'side',
  },
  'turtle-rescue': {
    label: 'Rescue the turtle',
    description: 'Bring the turtle home and light the lighthouse.',
    usualType: 'side',
  },
  'magnet-dock': {
    label: 'Magnet rescue',
    description: 'Pull the toys to the dock with the magnet.',
    usualType: 'side',
  },
  'treasure-hunt': {
    label: 'Treasure hunt',
    description: 'Find the stars, gems or acorns hidden around the region.',
    usualType: 'side',
  },
};

// ---------------------------------------------------------------------------
// The map

export interface AxialCoord {
  q: number;
  r: number;
}

export interface WorldRegion {
  id: string;
  name: string;
  color: string;
  /** Open from the start (no fog). */
  open?: boolean;
}

export interface WorldTile extends AxialCoord {
  t: TerrainType;
  /** Height step, 0 (default) to MAX_TILE_HEIGHT. */
  h?: number;
  /** Region id; tiles without a region belong to no fog area (always visible). */
  reg?: string;
}

export interface WorldObject extends AxialCoord {
  id: string;
  kind: ObjectKind;
  /** Turn in 60° steps (0..5). */
  rot?: number;
  /** Size multiplier (0.5..2). */
  s?: number;
}

export interface WorldMarker extends AxialCoord {
  id: string;
  type: MarkerType;
  mission: MissionType;
  title?: string;
  params?: { letter?: MissionLetter };
  /** Side missions: the NPC who gives it (stands on the marker). */
  npc?: NpcId;
  /** Main missions: regions opened when it is done. */
  unlocks?: string[];
}

export interface WorldMap {
  v: typeof WORLD_FORMAT_VERSION;
  name: string;
  hexSize: number;
  start: AxialCoord;
  regions: WorldRegion[];
  tiles: WorldTile[];
  objects: WorldObject[];
  markers: WorldMarker[];
}

// ---------------------------------------------------------------------------
// Hex helpers

export function tileKey(q: number, r: number): string {
  return `${q},${r}`;
}

export const HEX_DIRECTIONS: ReadonlyArray<AxialCoord> = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** The tile itself plus its 6 neighbours (radius 1), or just the tile (radius 0). */
export function hexesInRadius(center: AxialCoord, radius: number): AxialCoord[] {
  const out: AxialCoord[] = [];
  for (let dq = -radius; dq <= radius; dq++) {
    for (let dr = Math.max(-radius, -dq - radius); dr <= Math.min(radius, -dq + radius); dr++) {
      out.push({ q: center.q + dq, r: center.r + dr });
    }
  }
  return out;
}

/** Pointy-top axial -> flat world (x, z), matching src/game/hexGrid.ts. */
export function hexToWorld(q: number, r: number, size: number): { x: number; z: number } {
  return { x: size * Math.sqrt(3) * (q + r / 2), z: size * 1.5 * r };
}

export function worldToHex(x: number, z: number, size: number): AxialCoord {
  const fq = ((Math.sqrt(3) / 3) * x - (1 / 3) * z) / size;
  const fr = ((2 / 3) * z) / size;
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 };
}

// ---------------------------------------------------------------------------
// Checks

export interface WorldIssue {
  level: 'error' | 'warning';
  message: string;
  at?: AxialCoord;
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);
const isColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const isId = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s);

/**
 * Structural check used by the server before saving (errors block saving) and by the
 * editor for the warnings list (warnings never block saving a draft).
 */
export function checkWorld(input: unknown): WorldIssue[] {
  const issues: WorldIssue[] = [];
  const err = (message: string, at?: AxialCoord) => issues.push({ level: 'error', message, at });
  const warn = (message: string, at?: AxialCoord) => issues.push({ level: 'warning', message, at });

  if (!input || typeof input !== 'object') {
    err('The map is not an object.');
    return issues;
  }
  const w = input as Partial<WorldMap>;
  if (w.v !== WORLD_FORMAT_VERSION) err(`Unknown map version (expected ${WORLD_FORMAT_VERSION}).`);
  if (typeof w.name !== 'string' || !w.name.trim() || w.name.length > WORLD_LIMITS.nameLength) {
    err('The map needs a name (up to 40 characters).');
  }
  if (typeof w.hexSize !== 'number' || w.hexSize < 0.4 || w.hexSize > 4) err('Tile size must be 0.4–4.');
  if (!Array.isArray(w.regions) || !Array.isArray(w.tiles) || !Array.isArray(w.objects) || !Array.isArray(w.markers)) {
    err('The map is missing regions, tiles, objects or markers.');
    return issues;
  }
  if (w.regions.length > WORLD_LIMITS.regions) err(`Too many regions (max ${WORLD_LIMITS.regions}).`);
  if (w.tiles.length > WORLD_LIMITS.tiles) err(`Too many tiles (max ${WORLD_LIMITS.tiles}).`);
  if (w.objects.length > WORLD_LIMITS.objects) err(`Too many objects (max ${WORLD_LIMITS.objects}).`);
  if (w.markers.length > WORLD_LIMITS.markers) err(`Too many markers (max ${WORLD_LIMITS.markers}).`);

  const regionIds = new Set<string>();
  for (const reg of w.regions) {
    if (!reg || !isId(reg.id) || regionIds.has(reg.id)) {
      err('A region has a missing or repeated id.');
      continue;
    }
    regionIds.add(reg.id);
    if (typeof reg.name !== 'string' || reg.name.length > WORLD_LIMITS.nameLength) err(`Region "${reg.id}" has a bad name.`);
    if (!isColor(reg.color)) err(`Region "${reg.id}" has a bad colour.`);
  }

  const tiles = new Map<string, WorldTile>();
  for (const t of w.tiles) {
    if (!t || !isInt(t.q) || !isInt(t.r) || !(TERRAIN_TYPES as readonly string[]).includes(t.t)) {
      err('A tile has bad coordinates or terrain.');
      continue;
    }
    const key = tileKey(t.q, t.r);
    if (tiles.has(key)) err('Two tiles share one place.', t);
    tiles.set(key, t);
    if (hexDistance(t, { q: 0, r: 0 }) > WORLD_LIMITS.radius) err('A tile is outside the map area.', t);
    if (t.h !== undefined && (!isInt(t.h) || t.h < 0 || t.h > MAX_TILE_HEIGHT)) err('A tile has a bad height.', t);
    if (t.reg !== undefined && !regionIds.has(t.reg)) err(`A tile uses unknown region "${t.reg}".`, t);
  }

  const walkable = (c: AxialCoord): boolean => {
    const tile = tiles.get(tileKey(c.q, c.r));
    return !!tile && TERRAIN_INFO[tile.t].walkable;
  };

  if (!w.start || !isInt(w.start.q) || !isInt(w.start.r)) err("Pip's start tile is missing.");
  else if (!walkable(w.start)) warn("Pip's start tile is not on walkable land.", w.start);

  const ids = new Set<string>();
  for (const o of w.objects) {
    if (!o || !isId(o.id) || ids.has(o.id) || !isInt(o.q) || !isInt(o.r) || !(OBJECT_KINDS as readonly string[]).includes(o.kind)) {
      err('An object has a bad id, place or kind.');
      continue;
    }
    ids.add(o.id);
    if (o.rot !== undefined && (!isInt(o.rot) || o.rot < 0 || o.rot > 5)) err('An object has a bad turn.', o);
    if (o.s !== undefined && (typeof o.s !== 'number' || o.s < 0.5 || o.s > 2)) err('An object has a bad size.', o);
    const tile = tiles.get(tileKey(o.q, o.r));
    const wet = !tile || !TERRAIN_INFO[tile.t].walkable;
    if (OBJECT_INFO[o.kind].inWater && !wet) warn(`${OBJECT_INFO[o.kind].label} is on land.`, o);
    if (!OBJECT_INFO[o.kind].inWater && wet && tile?.t !== 'mountain') warn(`${OBJECT_INFO[o.kind].label} is in the water.`, o);
  }

  const markerPlaces = new Set<string>();
  for (const m of w.markers) {
    if (!m || !isId(m.id) || ids.has(m.id) || !isInt(m.q) || !isInt(m.r)) {
      err('A marker has a bad id or place.');
      continue;
    }
    ids.add(m.id);
    if (m.type !== 'main' && m.type !== 'side') err('A marker has a bad type.', m);
    if (!(MISSION_TYPES as readonly string[]).includes(m.mission)) {
      err('A marker has an unknown mission.', m);
      continue;
    }
    if (m.title !== undefined && (typeof m.title !== 'string' || m.title.length > WORLD_LIMITS.titleLength)) {
      err('A marker title is too long.', m);
    }
    const info = MISSION_INFO[m.mission];
    if (info.needsLetter && !(LETTERS as readonly string[]).includes(m.params?.letter ?? '')) {
      warn(`"${info.label}" needs a letter.`, m);
    }
    if (m.npc !== undefined && !(NPC_IDS as readonly string[]).includes(m.npc)) err('A marker has an unknown NPC.', m);
    if (m.type === 'side' && !m.npc) warn(`Side mission "${info.label}" has no NPC.`, m);
    for (const u of m.unlocks ?? []) {
      if (!regionIds.has(u)) err(`A marker opens unknown region "${u}".`, m);
    }
    if (m.type === 'main' && !(m.unlocks ?? []).length) warn(`Main mission "${info.label}" opens no region.`, m);
    if (!walkable(m)) warn(`Marker "${m.title || info.label}" is not on walkable land.`, m);
    const key = tileKey(m.q, m.r);
    if (markerPlaces.has(key)) warn('Two markers share one tile.', m);
    markerPlaces.add(key);
  }

  // Every closed region should be opened by some main marker.
  const opened = new Set(w.markers.flatMap((m) => (m.type === 'main' ? m.unlocks ?? [] : [])));
  for (const reg of w.regions) {
    if (!reg.open && !opened.has(reg.id)) warn(`Region "${reg.name}" is never opened by a main mission.`);
  }
  return issues;
}

export function isWorldMap(input: unknown): input is WorldMap {
  return !checkWorld(input).some((i) => i.level === 'error');
}
