import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { Character } from '../components/game/Character';
import { findTilePath, isWalkable, smoothWalkPath } from '../world/pathfinding';
import { BRIDGE_DECK_Y, bridgeDecks, buildTerrainGeometry, hash01, type TerrainModel } from '../world/terrain';
import { NPC_INFO, hexDistance, hexToWorld, hexesInRadius, worldToHex, type AxialCoord, type WorldMarker } from '../world/worldTypes';
import { WorldObjects } from './WorldObjects';
import type { CharacterMood, Vec3Tuple } from '../game/types';

const WALK_SPEED = 3.2;

// ---------------------------------------------------------------------------
// Ground, sea, bridges

function Terrain({ model, onTap }: { model: TerrainModel; onTap(x: number, z: number): void }) {
  const geo = useMemo(() => buildTerrainGeometry(model), [model]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh
      geometry={geo}
      receiveShadow
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 8) return; // a drag, not a tap
        e.stopPropagation();
        onTap(e.point.x, e.point.z);
      }}
    >
      <meshStandardMaterial vertexColors roughness={0.92} metalness={0} />
    </mesh>
  );
}

function Sea({ model }: { model: TerrainModel }) {
  const { minX, maxX, minZ, maxZ } = model.bounds;
  const w = maxX - minX + 120;
  const d = maxZ - minZ + 120;
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = Math.sin(clock.getElapsedTime() * 0.8) * 0.012;
  });
  return (
    <>
      <mesh
        ref={ref}
        position={[(minX + maxX) / 2, 0, (minZ + maxZ) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#4cb6ef" transparent opacity={0.72} roughness={0.15} metalness={0.05} depthWrite={false} />
      </mesh>
      {/* Deep sea floor everywhere beyond the map, so the open sea has one colour. */}
      <mesh position={[(minX + maxX) / 2, -0.92, (minZ + maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#2f6fa8" roughness={1} />
      </mesh>
    </>
  );
}

function Bridges({ model }: { model: TerrainModel }) {
  const decks = useMemo(() => bridgeDecks(model), [model]);
  const size = model.size;
  if (!decks.length) return null;
  return (
    <group>
      {decks.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]} rotation={[0, b.angle, 0]}>
          <mesh position={[0, BRIDGE_DECK_Y - 0.06, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.95 * size, 0.1, 1.85 * size]} />
            <meshStandardMaterial color="#c08a52" roughness={0.8} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.47 * size, BRIDGE_DECK_Y + 0.12, 0]} castShadow>
              <boxGeometry args={[0.06, 0.08, 1.85 * size]} />
              <meshStandardMaterial color="#8b5a2b" roughness={0.8} />
            </mesh>
          ))}
          {[-1, 1].flatMap((side) =>
            [-0.7, 0, 0.7].map((zz) => (
              <mesh key={`${side}${zz}`} position={[side * 0.47 * size, BRIDGE_DECK_Y - 0.1, zz * size]} castShadow>
                <cylinderGeometry args={[0.05, 0.05, 0.6, 6]} />
                <meshStandardMaterial color="#7a4b2a" roughness={0.8} />
              </mesh>
            )),
          )}
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Fog clouds over closed regions

const puffGeo = new THREE.SphereGeometry(1, 12, 9);

function FogRegion({ model, regionId, open }: { model: TerrainModel; regionId: string; open: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const progress = useRef(open ? 1 : 0);
  const puffs = useMemo(() => {
    const out: Array<{ x: number; y: number; z: number; s: number; dx: number; dz: number }> = [];
    const size = model.size;
    for (const t of model.world.tiles) {
      if (t.reg !== regionId) continue;
      const c = hexToWorld(t.q, t.r, size);
      for (let i = 0; i < 2; i++) {
        const a = hash01(t.q, t.r, 60 + i) * Math.PI * 2;
        const d = hash01(t.q, t.r, 70 + i) * 0.45 * size;
        out.push({
          x: c.x + Math.cos(a) * d,
          y: 1.0 + hash01(t.q, t.r, 80 + i) * 0.45,
          z: c.z + Math.sin(a) * d,
          s: (0.95 + hash01(t.q, t.r, 90 + i) * 0.4) * size,
          dx: Math.cos(a),
          dz: Math.sin(a),
        });
      }
    }
    return out;
  }, [model, regionId]);

  const write = (p: number, t: number) => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    puffs.forEach((f, i) => {
      const bob = Math.sin(t * 0.7 + i) * 0.05;
      v.set(f.x + f.dx * p * 2.5, f.y + bob + p * 1.2, f.z + f.dz * p * 2.5);
      const k = Math.max(0.001, 1 - p);
      s.set(f.s * 1.15 * k, f.s * 0.55 * k, f.s * k);
      mesh.setMatrixAt(i, m.compose(v, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (matRef.current) matRef.current.opacity = 0.96 * (1 - p);
    mesh.visible = p < 0.995;
  };

  useLayoutEffect(() => {
    write(progress.current, 0);
    ref.current?.computeBoundingSphere();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puffs]);

  useFrame(({ clock }, delta) => {
    const target = open ? 1 : 0;
    const before = progress.current;
    progress.current = THREE.MathUtils.damp(before, target, 1.8, delta);
    if (Math.abs(progress.current - target) < 0.002) progress.current = target;
    // Gentle drift while closed (cheap: every 4th frame), full updates while opening.
    if (progress.current !== before || (!open && Math.round(clock.getElapsedTime() * 60) % 4 === 0)) {
      write(progress.current, clock.getElapsedTime());
    }
  });

  if (!puffs.length) return null;
  return (
    <instancedMesh ref={ref} args={[puffGeo, undefined, puffs.length]} raycast={() => null}>
      <meshStandardMaterial ref={matRef} color="#ffffff" emissive="#eaf4ff" emissiveIntensity={0.45} roughness={1} transparent opacity={0.96} depthWrite={false} />
    </instancedMesh>
  );
}

// ---------------------------------------------------------------------------
// Mission markers

const starShape = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.3 : 0.13;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
})();
const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
starGeo.center();

function MarkerBeacon({
  marker,
  model,
  done,
  onTap,
}: {
  marker: WorldMarker;
  model: TerrainModel;
  done: boolean;
  onTap(m: WorldMarker): void;
}) {
  const p = hexToWorld(marker.q, marker.r, model.size);
  const y = model.walkHeight(p.x, p.z);
  const ringRef = useRef<THREE.Mesh>(null);
  const floatRef = useRef<THREE.Group>(null);
  const seed = hash01(marker.q, marker.r, 5) * 10;
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + seed;
    if (ringRef.current) {
      const s = 1 + Math.sin(t * 3) * 0.08;
      ringRef.current.scale.set(s, s, 1);
    }
    if (floatRef.current) {
      floatRef.current.position.y = 1.55 + Math.sin(t * 2) * 0.08;
      floatRef.current.rotation.y = t * 1.2;
    }
  });
  const main = marker.type === 'main';
  const color = done ? '#22c55e' : main ? '#facc15' : marker.npc ? NPC_INFO[marker.npc].color : '#a78bfa';
  const handle = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return;
    e.stopPropagation();
    onTap(marker);
  };
  return (
    <group position={[p.x, y, p.z]} onClick={handle}>
      {/* Soft glow on the ground: the only visible hint of a spot on the map. */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.42 * model.size, 0.58 * model.size, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.75} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <circleGeometry args={[0.42 * model.size, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} />
      </mesh>
      {main ? (
        <group ref={floatRef}>
          <mesh geometry={starGeo} castShadow>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.35} metalness={0.2} />
          </mesh>
        </group>
      ) : (
        // A simple helper figure until phase 3 brings the real NPC characters.
        <group position={[0.05, 0, 0]}>
          <mesh position={[0, 0.38, 0]} castShadow>
            <capsuleGeometry args={[0.2, 0.3, 6, 12]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.85, 0]} castShadow>
            <sphereGeometry args={[0.24, 16, 12]} />
            <meshStandardMaterial color={color} roughness={0.5} />
          </mesh>
          {[-0.08, 0.08].map((x) => (
            <mesh key={x} position={[x, 0.88, 0.21]}>
              <sphereGeometry args={[0.035, 8, 8]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
          ))}
          <group ref={floatRef}>
            <mesh geometry={starGeo} position={[0, 0.15, 0]} scale={0.55} castShadow>
              <meshStandardMaterial color={done ? '#22c55e' : '#ffffff'} emissive={color} emissiveIntensity={0.3} />
            </mesh>
          </group>
        </group>
      )}
      {/* Bigger invisible tap target. */}
      <mesh position={[0, 0.7, 0]} visible={false}>
        <cylinderGeometry args={[0.6 * model.size, 0.6 * model.size, 1.6, 8]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Camera and light follow Pip

function CameraRig({ target }: { target: React.MutableRefObject<Vec3Tuple> }) {
  const { camera, size, scene } = useThree();
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const focus = useRef(new THREE.Vector3(...target.current));
  useLayoutEffect(() => {
    if (lightRef.current) scene.add(lightRef.current.target);
  }, [scene]);
  useFrame((_, delta) => {
    const ortho = camera as THREE.OrthographicCamera;
    const aspect = Math.max(0.35, size.width / Math.max(1, size.height));
    const visW = Math.max(9.5, 12.5 * aspect);
    const visH = visW / aspect;
    if (ortho.left !== -visW / 2 || ortho.top !== visH / 2) {
      ortho.left = -visW / 2;
      ortho.right = visW / 2;
      ortho.top = visH / 2;
      ortho.bottom = -visH / 2;
      ortho.updateProjectionMatrix();
    }
    const [x, y, z] = target.current;
    const k = 1 - Math.exp(-4 * delta);
    focus.current.x += (x - focus.current.x) * k;
    focus.current.y += (y - focus.current.y) * k;
    focus.current.z += (z - focus.current.z) * k;
    const f = focus.current;
    camera.position.set(f.x + 0.6, f.y + 10.5, f.z + 8.2);
    camera.lookAt(f.x, f.y, f.z - 0.6);
    if (lightRef.current) {
      lightRef.current.position.set(f.x + 5, 14, f.z + 3);
      lightRef.current.target.position.set(f.x, 0, f.z);
    }
  });
  return (
    <directionalLight
      ref={lightRef}
      color="#fff6e0"
      intensity={1.9}
      castShadow
      shadow-mapSize-width={2048}
      shadow-mapSize-height={2048}
      shadow-camera-near={1}
      shadow-camera-far={40}
      shadow-camera-left={-14}
      shadow-camera-right={14}
      shadow-camera-top={14}
      shadow-camera-bottom={-14}
      shadow-bias={-0.0005}
      shadow-normalBias={0.02}
    />
  );
}

// ---------------------------------------------------------------------------
// The scene

export interface MapWorldSceneProps {
  model: TerrainModel;
  openRegions: ReadonlySet<string>;
  doneMarkers: ReadonlySet<string>;
  /** Called when Pip arrives at a marker he was sent to. */
  onReachMarker(m: WorldMarker): void;
  /** Called when a tap can't be reached (e.g. under the fog). */
  onUnreachable(): void;
}

export function MapWorldScene({ model, openRegions, doneMarkers, onReachMarker, onUnreachable }: MapWorldSceneProps) {
  const startPos = useMemo<Vec3Tuple>(() => {
    const p = hexToWorld(model.world.start.q, model.world.start.r, model.size);
    return [p.x, model.walkHeight(p.x, p.z), p.z];
  }, [model]);
  const posRef = useRef<Vec3Tuple>([...startPos]);
  const rotRef = useRef(0);
  const [mood, setMood] = useState<CharacterMood>('idle');
  const pathRef = useRef<{ pts: Array<{ x: number; z: number }>; seg: number; t: number; marker?: WorldMarker } | null>(null);

  useEffect(() => {
    posRef.current = [...startPos];
    pathRef.current = null;
  }, [startPos]);

  const regionOpen = (c: AxialCoord) => {
    const t = model.tileAt(c);
    return !t?.reg || openRegions.has(t.reg);
  };

  /** Plan a walk to (x, z); if the tile there can't be walked on, aim for the nearest one that can. */
  const walkTo = (x: number, z: number, marker?: WorldMarker): boolean => {
    let goal = worldToHex(x, z, model.size);
    let exact = { x, z };
    if (!isWalkable(model, goal, openRegions)) {
      const near = hexesInRadius(goal, 2)
        .filter((c) => isWalkable(model, c, openRegions))
        .sort((a, b) => hexDistance(a, goal) - hexDistance(b, goal))[0];
      if (!near) return false;
      goal = near;
      exact = hexToWorld(near.q, near.r, model.size);
    }
    const [px, , pz] = posRef.current;
    const start = worldToHex(px, pz, model.size);
    const tiles = findTilePath(model, start, goal, openRegions);
    if (!tiles) return false;
    const pts = smoothWalkPath(model, { x: px, z: pz }, tiles, exact, openRegions);
    pathRef.current = { pts, seg: 0, t: 0, marker };
    setMood('walking');
    return true;
  };

  const onGroundTap = (x: number, z: number) => {
    if (!walkTo(x, z)) onUnreachable();
  };

  const onMarkerTap = (m: WorldMarker) => {
    const p = hexToWorld(m.q, m.r, model.size);
    const [px, , pz] = posRef.current;
    if (Math.hypot(px - p.x, pz - p.z) < 0.9 * model.size) {
      onReachMarker(m);
      return;
    }
    // Stop just in front of the marker, on the side Pip comes from.
    const dx = px - p.x;
    const dz = pz - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const stop = { x: p.x + (dx / len) * 0.55 * model.size, z: p.z + (dz / len) * 0.55 * model.size };
    if (!walkTo(stop.x, stop.z, m) && !walkTo(p.x, p.z, m)) onUnreachable();
  };

  useFrame((_, delta) => {
    const path = pathRef.current;
    if (!path) return;
    let move = WALK_SPEED * Math.min(delta, 0.05);
    const pos = posRef.current;
    while (move > 0 && path.seg < path.pts.length - 1) {
      const a = { x: pos[0], z: pos[2] };
      const b = path.pts[path.seg + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= move) {
        pos[0] = b.x;
        pos[2] = b.z;
        move -= dist;
        path.seg++;
      } else {
        pos[0] += (dx / dist) * move;
        pos[2] += (dz / dist) * move;
        if (dist > 0.01) rotRef.current = Math.atan2(dx, dz);
        move = 0;
      }
    }
    pos[1] = model.walkHeight(pos[0], pos[2]);
    if (path.seg >= path.pts.length - 1) {
      pathRef.current = null;
      setMood('idle');
      if (path.marker) {
        const p = hexToWorld(path.marker.q, path.marker.r, model.size);
        rotRef.current = Math.atan2(p.x - pos[0], p.z - pos[2]);
        onReachMarker(path.marker);
      }
    }
  });

  const closedRegions = model.world.regions.filter((r) => !r.open);

  return (
    <>
      <color attach="background" args={['#4cb6ef']} />
      <fog attach="fog" args={['#7fcaf5', 30, 70]} />
      <hemisphereLight args={['#cfeaff', '#5a8f3f', 0.55]} />
      <CameraRig target={posRef} />

      <Terrain model={model} onTap={onGroundTap} />
      <Sea model={model} />
      <Bridges model={model} />
      <WorldObjects model={model} />

      {model.world.markers
        .filter((m) => regionOpen(m))
        .map((m) => (
          <MarkerBeacon key={m.id} marker={m} model={model} done={doneMarkers.has(m.id)} onTap={onMarkerTap} />
        ))}

      {closedRegions.map((r) => (
        <FogRegion key={r.id} model={model} regionId={r.id} open={openRegions.has(r.id)} />
      ))}

      <Character position={startPos} livePosRef={posRef} liveRotYRef={rotRef} mood={mood} />
    </>
  );
}
