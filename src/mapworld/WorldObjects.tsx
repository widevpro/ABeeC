import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { hash01, type TerrainModel } from '../world/terrain';
import { OBJECT_INFO, hexToWorld, type ObjectKind } from '../world/worldTypes';

/**
 * Decoration from the map, drawn as soft toy shapes. Each part of each kind is one
 * InstancedMesh, so hundreds of trees cost a handful of draw calls. Every object is
 * nudged and turned a little inside its tile (fixed per tile), so nothing looks gridded.
 */

interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  /** Local transform inside a 1-tile object, before the object's own size. */
  pos: [number, number, number];
  scale?: [number, number, number];
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  roughness?: number;
}

const G = {
  sphere: new THREE.SphereGeometry(1, 14, 10),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  trunk: new THREE.CylinderGeometry(0.7, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  roof: new THREE.ConeGeometry(1, 1, 4),
  rock: new THREE.DodecahedronGeometry(1, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  disc: new THREE.CylinderGeometry(1, 1, 1, 16),
};

const PARTS: Record<ObjectKind, Part[]> = {
  tree: [
    { geo: G.trunk, color: '#8a5a33', pos: [0, 0.26, 0], scale: [0.08, 0.52, 0.08] },
    { geo: G.sphere, color: '#56b04a', pos: [0, 0.78, 0], scale: [0.42, 0.4, 0.42] },
    { geo: G.sphere, color: '#6cc257', pos: [0.18, 0.98, 0.08], scale: [0.27, 0.26, 0.27] },
  ],
  pine: [
    { geo: G.trunk, color: '#7a4b2a', pos: [0, 0.18, 0], scale: [0.07, 0.36, 0.07] },
    { geo: G.cone, color: '#2f8a4f', pos: [0, 0.6, 0], scale: [0.42, 0.62, 0.42] },
    { geo: G.cone, color: '#38a05c', pos: [0, 0.95, 0], scale: [0.3, 0.5, 0.3] },
    { geo: G.cone, color: '#46b469', pos: [0, 1.23, 0], scale: [0.18, 0.36, 0.18] },
  ],
  palm: [
    { geo: G.trunk, color: '#b98a55', pos: [0.06, 0.55, 0], scale: [0.06, 1.1, 0.06], rotZ: -0.12 },
    { geo: G.sphere, color: '#4caf50', pos: [0.13, 1.12, 0], scale: [0.5, 0.1, 0.22], rotY: 0 },
    { geo: G.sphere, color: '#5cbf5c', pos: [0.13, 1.12, 0], scale: [0.5, 0.1, 0.22], rotY: 1.2 },
    { geo: G.sphere, color: '#4caf50', pos: [0.13, 1.12, 0], scale: [0.5, 0.1, 0.22], rotY: 2.3 },
    { geo: G.sphere, color: '#8b5a2b', pos: [0.13, 1.06, 0], scale: [0.07, 0.07, 0.07] },
  ],
  bush: [
    { geo: G.sphere, color: '#5aa846', pos: [0, 0.18, 0], scale: [0.3, 0.24, 0.3] },
    { geo: G.sphere, color: '#6dbb55', pos: [0.2, 0.15, 0.1], scale: [0.2, 0.17, 0.2] },
    { geo: G.sphere, color: '#4e9a3e', pos: [-0.17, 0.13, 0.08], scale: [0.18, 0.15, 0.18] },
  ],
  flowers: [
    { geo: G.sphere, color: '#f472b6', pos: [0.12, 0.08, 0.05], scale: [0.07, 0.07, 0.07] },
    { geo: G.sphere, color: '#facc15', pos: [-0.1, 0.08, 0.12], scale: [0.065, 0.065, 0.065] },
    { geo: G.sphere, color: '#ffffff', pos: [0.02, 0.08, -0.14], scale: [0.065, 0.065, 0.065] },
    { geo: G.sphere, color: '#c084fc', pos: [-0.16, 0.08, -0.06], scale: [0.06, 0.06, 0.06] },
    { geo: G.sphere, color: '#fb7185', pos: [0.2, 0.08, -0.12], scale: [0.06, 0.06, 0.06] },
    { geo: G.sphere, color: '#65a30d', pos: [0, 0.03, 0], scale: [0.3, 0.04, 0.3] },
  ],
  mushroom: [
    { geo: G.cyl, color: '#fff7ed', pos: [0, 0.1, 0], scale: [0.06, 0.2, 0.06] },
    { geo: G.sphere, color: '#ef4444', pos: [0, 0.22, 0], scale: [0.17, 0.1, 0.17] },
    { geo: G.sphere, color: '#ffffff', pos: [0.07, 0.29, 0.04], scale: [0.03, 0.02, 0.03] },
  ],
  rock: [{ geo: G.rock, color: '#a8a29e', pos: [0, 0.12, 0], scale: [0.28, 0.2, 0.24], roughness: 0.9 }],
  boulder: [
    { geo: G.rock, color: '#9c9590', pos: [0, 0.3, 0], scale: [0.55, 0.45, 0.5], roughness: 0.9 },
    { geo: G.rock, color: '#b5afaa', pos: [0.35, 0.14, 0.2], scale: [0.24, 0.18, 0.22], roughness: 0.9 },
  ],
  house: [
    { geo: G.box, color: '#fef3c7', pos: [0, 0.3, 0], scale: [0.8, 0.6, 0.66] },
    { geo: G.roof, color: '#ef4444', pos: [0, 0.82, 0], scale: [0.68, 0.44, 0.58], rotY: Math.PI / 4 },
    { geo: G.box, color: '#92400e', pos: [0, 0.18, 0.34], scale: [0.18, 0.36, 0.03] },
    { geo: G.box, color: '#7dd3fc', pos: [0.24, 0.38, 0.34], scale: [0.16, 0.14, 0.02] },
  ],
  fence: [
    { geo: G.box, color: '#a16207', pos: [-0.4, 0.16, 0], scale: [0.06, 0.32, 0.06] },
    { geo: G.box, color: '#a16207', pos: [0, 0.16, 0], scale: [0.06, 0.32, 0.06] },
    { geo: G.box, color: '#a16207', pos: [0.4, 0.16, 0], scale: [0.06, 0.32, 0.06] },
    { geo: G.box, color: '#ca8a04', pos: [0, 0.22, 0], scale: [0.9, 0.05, 0.03] },
    { geo: G.box, color: '#ca8a04', pos: [0, 0.11, 0], scale: [0.9, 0.05, 0.03] },
  ],
  sign: [
    { geo: G.box, color: '#92400e', pos: [0, 0.22, 0], scale: [0.05, 0.44, 0.05] },
    { geo: G.box, color: '#fbbf24', pos: [0, 0.42, 0.03], scale: [0.42, 0.22, 0.04] },
  ],
  lilypad: [
    { geo: G.disc, color: '#4ade80', pos: [0, 0.015, 0], scale: [0.32, 0.02, 0.32] },
    { geo: G.sphere, color: '#f9a8d4', pos: [0.08, 0.06, 0.04], scale: [0.07, 0.05, 0.07] },
  ],
  duck: [
    { geo: G.sphere, color: '#fde047', pos: [0, 0.1, 0], scale: [0.2, 0.14, 0.15] },
    { geo: G.sphere, color: '#fde047', pos: [0, 0.26, 0.12], scale: [0.11, 0.11, 0.11] },
    { geo: G.cone, color: '#fb923c', pos: [0, 0.25, 0.25], scale: [0.04, 0.09, 0.04], rotX: Math.PI / 2 },
  ],
};

interface Placement {
  kind: ObjectKind;
  matrix: THREE.Matrix4;
}

export function useObjectPlacements(model: TerrainModel): Placement[] {
  return useMemo(() => {
    const out: Placement[] = [];
    const size = model.size;
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const place = (kind: ObjectKind, x: number, z: number, rotY: number, s: number) => {
      const y = OBJECT_INFO[kind].inWater ? 0.01 : model.groundHeight(x, z) - 0.02;
      pos.set(x, y, z);
      quat.setFromAxisAngle(up, rotY);
      scl.setScalar(s * size);
      out.push({ kind, matrix: new THREE.Matrix4().compose(pos, quat, scl) });
    };

    for (const o of model.world.objects) {
      const c = hexToWorld(o.q, o.r, size);
      const jx = (hash01(o.q, o.r, 1) - 0.5) * 0.45 * size;
      const jz = (hash01(o.q, o.r, 2) - 0.5) * 0.45 * size;
      const rot = (o.rot ?? 0) * (Math.PI / 3) + (hash01(o.q, o.r, 3) - 0.5) * 0.6;
      const s = (o.s ?? 1) * (0.9 + hash01(o.q, o.r, 4) * 0.2);
      place(o.kind, c.x + jx, c.z + jz, rot, s);
    }

    // Forest tiles grow a natural cluster of trees.
    const taken = new Set(model.world.objects.map((o) => `${o.q},${o.r}`));
    for (const t of model.world.tiles) {
      if (t.t !== 'forest' || taken.has(`${t.q},${t.r}`)) continue;
      const c = hexToWorld(t.q, t.r, size);
      const n = 2 + Math.floor(hash01(t.q, t.r, 5) * 3);
      for (let i = 0; i < n; i++) {
        const a = hash01(t.q, t.r, 10 + i) * Math.PI * 2;
        const d = (0.2 + hash01(t.q, t.r, 20 + i) * 0.5) * size;
        const kind: ObjectKind = hash01(t.q, t.r, 30 + i) < 0.55 ? 'pine' : 'tree';
        place(kind, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, hash01(t.q, t.r, 40 + i) * 6.28, 0.75 + hash01(t.q, t.r, 50 + i) * 0.45);
      }
    }
    return out;
  }, [model]);
}

function PartBatch({ part, matrices }: { part: Part; matrices: THREE.Matrix4[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const local = useMemo(() => {
    const m = new THREE.Matrix4();
    const e = new THREE.Euler(part.rotX ?? 0, part.rotY ?? 0, part.rotZ ?? 0);
    m.compose(new THREE.Vector3(...part.pos), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(...(part.scale ?? [1, 1, 1])));
    return m;
  }, [part]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    matrices.forEach((obj, i) => mesh.setMatrixAt(i, m.multiplyMatrices(obj, local)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, local]);

  return (
    <instancedMesh ref={ref} args={[part.geo, undefined, matrices.length]} castShadow receiveShadow>
      <meshStandardMaterial color={part.color} roughness={part.roughness ?? 0.7} />
    </instancedMesh>
  );
}

export function WorldObjects({ model }: { model: TerrainModel }) {
  const placements = useObjectPlacements(model);
  const byKind = useMemo(() => {
    const m = new Map<ObjectKind, THREE.Matrix4[]>();
    for (const p of placements) {
      if (!m.has(p.kind)) m.set(p.kind, []);
      m.get(p.kind)!.push(p.matrix);
    }
    return m;
  }, [placements]);

  return (
    <group>
      {[...byKind.entries()].map(([kind, matrices]) =>
        PARTS[kind].map((part, i) => <PartBatch key={`${kind}-${i}-${matrices.length}`} part={part} matrices={matrices} />),
      )}
    </group>
  );
}
