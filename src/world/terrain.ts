import * as THREE from 'three';
import {
  HEX_DIRECTIONS,
  TERRAIN_INFO,
  hexToWorld,
  tileKey,
  worldToHex,
  type AxialCoord,
  type TerrainType,
  type WorldMap,
  type WorldTile,
} from './worldTypes';

/**
 * Turns the hex map into one smooth landscape (docs/WORLD_EDITOR_PLAN.md, rule 8):
 * every point blends the heights and colours of the tiles around it, so coasts come out
 * rounded, colours fade into each other and heights become gentle hills. Players never
 * see the hexes. All sizes are in world units; the sea surface is y = 0.
 */

export const SEA_LEVEL = 0;
export const BRIDGE_DECK_Y = 0.3;

/** Ground height of each terrain before blending. */
const BASE_HEIGHT: Record<TerrainType, number> = {
  deep: -0.9,
  water: -0.3,
  sand: 0.12,
  grass: 0.3,
  path: 0.28,
  forest: 0.32,
  hill: 0.34,
  mountain: 0.4,
  bridge: -0.3, // the ground under a bridge is water; the deck is a separate mesh
};
const HEIGHT_STEP = 0.42;
const EMPTY_HEIGHT = BASE_HEIGHT.deep;

/** Ground colours (a little richer than the editor's flat swatches). */
const GROUND_COLOR: Record<TerrainType, THREE.Color> = {
  deep: new THREE.Color('#3f86c0'),
  water: new THREE.Color('#e9d7a2'),
  sand: new THREE.Color('#f3dc9e'),
  grass: new THREE.Color('#7fca5a'),
  path: new THREE.Color('#dcb27a'),
  forest: new THREE.Color('#5aa548'),
  hill: new THREE.Color('#97cd5c'),
  mountain: new THREE.Color('#a39a92'),
  bridge: new THREE.Color('#e9d7a2'),
};
const SNOW = new THREE.Color('#f8fafc');
const DEEP_BED = new THREE.Color('#2f6fa8');

/** Deterministic 0..1 random from integers (same map → same look for every player). */
export function hash01(a: number, b: number, salt = 0): number {
  let h = (a * 374761393 + b * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash01(xi, zi, 7);
  const b = hash01(xi + 1, zi, 7);
  const c = hash01(xi, zi + 1, 7);
  const d = hash01(xi + 1, zi + 1, 7);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export interface TerrainModel {
  world: WorldMap;
  size: number;
  tiles: Map<string, WorldTile>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  tileAt(c: AxialCoord): WorldTile | undefined;
  /** Smoothed ground height (sea floor under water). */
  groundHeight(x: number, z: number): number;
  /** Where Pip's feet go: the ground, or the deck on a bridge. */
  walkHeight(x: number, z: number): number;
  /** Height at (x, z); also writes the blended ground colour into `color` when given. */
  sample(x: number, z: number, color: THREE.Color | null): number;
}

export function createTerrainModel(world: WorldMap): TerrainModel {
  const size = world.hexSize;
  const tiles = new Map<string, WorldTile>();
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const t of world.tiles) {
    tiles.set(tileKey(t.q, t.r), t);
    const p = hexToWorld(t.q, t.r, size);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  if (!world.tiles.length) {
    minX = minZ = -5;
    maxX = maxZ = 5;
  }
  const tileAt = (c: AxialCoord) => tiles.get(tileKey(c.q, c.r));

  const kernelR = 1.45 * size;
  const tileHeight = (t: WorldTile | undefined) =>
    t ? BASE_HEIGHT[t.t] + (TERRAIN_INFO[t.t].walkable || t.t === 'mountain' ? (t.h ?? 0) * HEIGHT_STEP : 0) : EMPTY_HEIGHT;

  /** Weighted blend over the tile under (x, z) and two rings around it. */
  const sample = (x: number, z: number, wantColor: THREE.Color | null): number => {
    const c = worldToHex(x, z, size);
    let wSum = 0;
    let hSum = 0;
    let peaks = 0;
    if (wantColor) wantColor.setRGB(0, 0, 0);
    for (let dq = -2; dq <= 2; dq++) {
      for (let dr = Math.max(-2, -dq - 2); dr <= Math.min(2, -dq + 2); dr++) {
        const q = c.q + dq;
        const r = c.r + dr;
        const p = hexToWorld(q, r, size);
        const d = Math.hypot(x - p.x, z - p.z);
        if (d >= kernelR) continue;
        const k = 1 - (d / kernelR) ** 2;
        const w = k * k;
        const t = tiles.get(tileKey(q, r));
        wSum += w;
        hSum += w * tileHeight(t);
        if (wantColor) {
          const col = t ? GROUND_COLOR[t.t] : DEEP_BED;
          wantColor.r += col.r * w;
          wantColor.g += col.g * w;
          wantColor.b += col.b * w;
        }
        // Mountains and hills rise above the blend as peaks and bumps.
        if (t?.t === 'mountain') {
          const m = Math.max(0, 1 - d / (0.98 * size));
          peaks += 1.7 * m ** 1.6;
        } else if (t?.t === 'hill') {
          const m = Math.max(0, 1 - (d / (1.15 * size)) ** 2);
          peaks += 0.32 * m * m;
        }
      }
    }
    if (wSum <= 0) return EMPTY_HEIGHT;
    if (wantColor) wantColor.multiplyScalar(1 / wSum);
    let h = hSum / wSum + peaks;
    if (h > 0.05) h += (valueNoise(x * 1.3, z * 1.3) - 0.5) * 0.07;
    return h;
  };

  const groundHeight = (x: number, z: number) => sample(x, z, null);

  const walkHeight = (x: number, z: number) => {
    const t = tileAt(worldToHex(x, z, size));
    const g = groundHeight(x, z);
    return t?.t === 'bridge' ? Math.max(g, BRIDGE_DECK_Y) : Math.max(g, 0.05);
  };

  return {
    world,
    size,
    tiles,
    bounds: { minX, maxX, minZ, maxZ },
    tileAt,
    groundHeight,
    walkHeight,
    sample,
  };
}

/** One smooth vertex-coloured mesh for the whole map (sea floor included). */
export function buildTerrainGeometry(model: TerrainModel): THREE.BufferGeometry {
  const { size, bounds, sample } = model;
  const margin = 3 * size;
  const minX = bounds.minX - margin;
  const minZ = bounds.minZ - margin;
  const w = bounds.maxX - bounds.minX + margin * 2;
  const d = bounds.maxZ - bounds.minZ + margin * 2;
  // ~0.22 tile per cell, capped so huge maps stay light on phones (≤ ~160k vertices).
  const step = Math.max(size * 0.22, Math.sqrt((w * d) / 160000));
  const nx = Math.ceil(w / step) + 1;
  const nz = Math.ceil(d / step) + 1;

  const positions = new Float32Array(nx * nz * 3);
  const colors = new Float32Array(nx * nz * 3);
  const col = new THREE.Color();
  const tmp = new THREE.Color();
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = minX + ix * step;
      const z = minZ + iz * step;
      const h = sample(x, z, col);
      // Under water: fade toward deep blue with depth; high peaks get snow caps.
      if (h < 0) col.lerp(DEEP_BED, Math.min(1, -h / 0.85) * 0.85);
      if (h > 1.45) col.lerp(SNOW, Math.min(1, (h - 1.45) / 0.35));
      const n = 0.96 + valueNoise(x * 2.1, z * 2.1) * 0.08;
      tmp.copy(col).multiplyScalar(n);
      const i = (iz * nx + ix) * 3;
      positions[i] = x;
      positions[i + 1] = h;
      positions[i + 2] = z;
      colors[i] = tmp.r;
      colors[i + 1] = tmp.g;
      colors[i + 2] = tmp.b;
    }
  }
  const indices = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let k = 0;
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix;
      const b = a + 1;
      const c = a + nx;
      const e = c + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Bridge decks: each one runs along the line of walkable tiles it connects. */
export function bridgeDecks(model: TerrainModel): Array<{ x: number; z: number; angle: number }> {
  const out: Array<{ x: number; z: number; angle: number }> = [];
  const walk = (c: AxialCoord) => {
    const t = model.tileAt(c);
    return !!t && TERRAIN_INFO[t.t].walkable;
  };
  for (const t of model.world.tiles) {
    if (t.t !== 'bridge') continue;
    let dir = -1;
    for (let i = 0; i < 3; i++) {
      const a = HEX_DIRECTIONS[i];
      const b = HEX_DIRECTIONS[i + 3];
      if (walk({ q: t.q + a.q, r: t.r + a.r }) && walk({ q: t.q + b.q, r: t.r + b.r })) {
        dir = i;
        break;
      }
    }
    if (dir < 0) dir = HEX_DIRECTIONS.findIndex((a) => walk({ q: t.q + a.q, r: t.r + a.r }));
    const dv = HEX_DIRECTIONS[Math.max(0, dir) % 3];
    const v = hexToWorld(dv.q, dv.r, 1);
    const p = hexToWorld(t.q, t.r, model.size);
    out.push({ x: p.x, z: p.z, angle: Math.atan2(v.x, v.z) });
  }
  return out;
}
