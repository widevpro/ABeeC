import type { GamePhase, Vec3Tuple } from './types';

export interface HexCell {
  id: string;
  q: number;
  r: number;
  position: Vec3Tuple;
  area: 'area1' | 'sunny' | 'zoneA' | 'zoneB' | 'zoneC' | 'zoneD';
  kind: 'meadow' | 'bridge' | 'helper' | 'start';
}

export interface UnlockedZones {
  zoneA: boolean;
  zoneB: boolean;
  zoneC: boolean;
  zoneD: boolean;
}

export const HEX_RADIUS = 0.72;
const SQRT3 = Math.sqrt(3);

export function axialToWorld(
  q: number,
  r: number,
  hexSize: number = HEX_RADIUS,
  origin: [number, number, number] = [0, 0.36, 0],
): Vec3Tuple {
  const x = origin[0] + hexSize * SQRT3 * (q + r / 2);
  const z = origin[2] + hexSize * 1.5 * r;
  return [x, origin[1], z];
}

export function worldToNearestHex(
  wx: number,
  wz: number,
  hexSize: number = HEX_RADIUS,
  origin: [number, number, number] = [0, 0.36, 0],
): { q: number; r: number; center: Vec3Tuple } {
  const dx = wx - origin[0];
  const dz = wz - origin[2];
  const fq = ((SQRT3 / 3) * dx - (1 / 3) * dz) / hexSize;
  const fr = ((2 / 3) * dz) / hexSize;
  const fs = -fq - fr;

  let rq = Math.round(fq);
  let rr = Math.round(fr);
  const rs = Math.round(fs);

  const qDiff = Math.abs(rq - fq);
  const rDiff = Math.abs(rr - fr);
  const sDiff = Math.abs(rs - fs);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }

  return {
    q: rq,
    r: rr,
    center: axialToWorld(rq, rr, hexSize, origin),
  };
}

const AXIAL_DIRECTIONS: Array<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function getHexRingCenters(
  center: Vec3Tuple,
  hexSize: number = 0.62,
): Vec3Tuple[] {
  const spacing = hexSize * SQRT3;
  return AXIAL_DIRECTIONS.map((_, i) => {
    const angle = (Math.PI / 3) * i;
    return [
      center[0] + Math.cos(angle) * spacing,
      center[1],
      center[2] + Math.sin(angle) * spacing,
    ];
  });
}

export function generateMeadowHexCenters(
  centerX: number,
  y: number,
  centerZ: number,
  hexRadius: number,
  radiusX: number,
  radiusZ: number,
): Vec3Tuple[] {
  const centers: Vec3Tuple[] = [];
  const range = 22;
  for (let r = -range; r <= range; r++) {
    for (let q = -range; q <= range; q++) {
      const [wx, wy, wz] = axialToWorld(q, r, hexRadius, [centerX, y, centerZ]);
      const nx = (wx - centerX) / radiusX;
      const nz = (wz - centerZ) / radiusZ;
      if (nx * nx + nz * nz <= 1.0) {
        centers.push([wx, wy, wz]);
      }
    }
  }
  return centers;
}

export const WALKABLE_HEX_CELLS: HexCell[] = [
  // Prologue Near-shore meadow hexes
  { id: 'hex-a1-shore-l', q: -1, r: 0, position: [-1.32, 0.34, 0.58], area: 'area1', kind: 'meadow' },
  { id: 'hex-a1-shore-c', q: 0, r: 0, position: [0.0, 0.34, 0.48], area: 'area1', kind: 'meadow' },
  { id: 'hex-a1-shore-r', q: 1, r: 0, position: [1.32, 0.34, 0.58], area: 'area1', kind: 'meadow' },
  { id: 'hex-a1-south-r', q: 1, r: 2, position: [1.45, 0.34, 3.85], area: 'area1', kind: 'meadow' },

  // Sunny Landing (north shore of main pond)
  { id: 'hex-sunny-w', q: -1, r: 0, position: [-1.65, 0.36, -7.25], area: 'sunny', kind: 'meadow' },
  { id: 'hex-sunny-e', q: 1, r: 0, position: [1.65, 0.36, -7.35], area: 'sunny', kind: 'meadow' },

  // Zone A: Letter "A" + Allie + Creek 1 Bridge
  { id: 'hex-za-bridge-s', q: 0, r: -1, position: [0.0, 0.36, -9.05], area: 'zoneA', kind: 'bridge' },
  { id: 'hex-za-west', q: -1, r: 1, position: [-2.05, 0.36, -11.35], area: 'zoneA', kind: 'meadow' },
  { id: 'hex-za-start', q: 1, r: 1, position: [1.95, 0.36, -11.85], area: 'zoneA', kind: 'start' },
  { id: 'hex-za-east', q: 2, r: 1, position: [2.75, 0.36, -13.1], area: 'zoneA', kind: 'meadow' },
  { id: 'hex-za-helper', q: 0, r: 1, position: [-1.05, 0.36, -14.2], area: 'zoneA', kind: 'helper' },

  // Zone B: Letter "B" + Beeper + Rainbow Gear Arch
  { id: 'hex-zb-bridge', q: 0, r: -1, position: [0.0, 0.36, -16.15], area: 'zoneB', kind: 'bridge' },
  { id: 'hex-zb-west', q: -1, r: 1, position: [-2.05, 0.36, -18.15], area: 'zoneB', kind: 'meadow' },
  { id: 'hex-zb-start', q: 1, r: 1, position: [1.95, 0.36, -18.85], area: 'zoneB', kind: 'start' },
  { id: 'hex-zb-east', q: 2, r: 1, position: [2.75, 0.36, -19.8], area: 'zoneB', kind: 'meadow' },
  { id: 'hex-zb-helper', q: 0, r: 1, position: [-1.25, 0.36, -21.2], area: 'zoneB', kind: 'helper' },
  { id: 'hex-zb-arch-e', q: 1, r: 2, position: [2.5, 0.36, -22.2], area: 'zoneB', kind: 'meadow' },

  // Zone C: Letter "C" + Coco + Lighthouse & Sea Turtle Rescue
  { id: 'hex-zc-bridge', q: 0, r: -1, position: [0.0, 0.36, -24.85], area: 'zoneC', kind: 'bridge' },
  { id: 'hex-zc-west', q: -1, r: 1, position: [-2.05, 0.36, -27.2], area: 'zoneC', kind: 'meadow' },
  { id: 'hex-zc-start', q: 1, r: 1, position: [1.95, 0.36, -28.05], area: 'zoneC', kind: 'start' },
  { id: 'hex-zc-east', q: 2, r: 1, position: [2.75, 0.36, -28.8], area: 'zoneC', kind: 'meadow' },
  { id: 'hex-zc-helper', q: 0, r: 1, position: [-1.05, 0.36, -30.25], area: 'zoneC', kind: 'helper' },

  // Zone D: Letter "D" + Dotty + Magnet Toy Arena
  { id: 'hex-zd-bridge', q: 0, r: -1, position: [0.0, 0.36, -33.2], area: 'zoneD', kind: 'bridge' },
  { id: 'hex-zd-west', q: -1, r: 1, position: [-2.05, 0.36, -35.2], area: 'zoneD', kind: 'meadow' },
  { id: 'hex-zd-start', q: 1, r: 1, position: [1.95, 0.36, -36.05], area: 'zoneD', kind: 'start' },
  { id: 'hex-zd-east', q: 2, r: 1, position: [2.75, 0.36, -36.8], area: 'zoneD', kind: 'meadow' },
  { id: 'hex-zd-helper', q: 0, r: 1, position: [-1.15, 0.36, -39.55], area: 'zoneD', kind: 'helper' },
  { id: 'hex-zd-dock', q: 1, r: 2, position: [2.35, 0.36, -40.75], area: 'zoneD', kind: 'meadow' },
];

/**
 * Returns all walkable hex tiles across every unlocked territory so Pip
 * can freely revisit and interact with previously discovered areas.
 */
export function getUnlockedHexCells(
  phase: GamePhase,
  unlocked: UnlockedZones,
): HexCell[] {
  if (phase === 'building' || phase === 'raftReady') {
    return WALKABLE_HEX_CELLS.filter((c) => c.area === 'area1');
  }
  if (phase === 'launching' || phase === 'crossing') {
    return [];
  }

  return WALKABLE_HEX_CELLS.filter((cell) => {
    if (cell.area === 'sunny' || cell.area === 'zoneA') return unlocked.zoneA;
    if (cell.area === 'zoneB') return unlocked.zoneB;
    if (cell.area === 'zoneC') return unlocked.zoneC;
    if (cell.area === 'zoneD') return unlocked.zoneD;
    return false;
  });
}
