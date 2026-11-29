import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { toyAudio } from '../../game/audio';
import { getProceduralTextures } from '../../game/textures';
import type { BotMood, Vec3Tuple } from '../../game/types';

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.68);
const _hit = new THREE.Vector3();

/**
 * Zone D Helper: "Dotty" the friendly spotted Dalmatian puppy.
 * Unlocks upon assembling Letter "D", and introduces the Magnet Treasure Rescue quest!
 */
export function DottyHelper({
  position,
  visible,
  mood,
  tapEnabled,
  onTap,
}: {
  position: Vec3Tuple;
  visible: boolean;
  mood: BotMood;
  tapEnabled: boolean;
  onTap: () => void;
}) {
  const bodyRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.getElapsedTime();

    if (ringRef.current) {
      ringRef.current.visible = tapEnabled;
      const pulse = 1 + Math.sin(t * 3.8) * 0.1;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
    if (!bodyRef.current) return;

    if (mood === 'cheering') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 7.8)) * 0.28;
      bodyRef.current.rotation.y = Math.sin(t * 3.8) * 0.5;
    } else if (mood === 'talking') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 6.4)) * 0.12;
      bodyRef.current.rotation.y = Math.sin(t * 2.5) * 0.16;
    } else {
      bodyRef.current.position.y = Math.sin(t * 2.9) * 0.04;
      bodyRef.current.rotation.y = Math.sin(t * 1.4) * 0.12;
    }

    if (tailRef.current) {
      tailRef.current.rotation.z = Math.sin(t * 6.5) * 0.42;
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.z =
        mood === 'waiting'
          ? -1.6 - Math.sin(t * 5.2) * 0.42
          : -1.9 - Math.sin(t * 8.5) * 0.3;
    }
  });

  if (!visible) return null;

  return (
    <group position={position} scale={1.16}>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.42, 18]} />
        <meshBasicMaterial color="#0c1a28" transparent opacity={0.3} depthWrite={false} />
      </mesh>

      <mesh ref={ringRef} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.58, 0.76, 28]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.9} depthWrite={false} />
      </mesh>

      <group ref={bodyRef}>
        {/* Paws */}
        {[-0.15, 0.15].map((x, i) => (
          <mesh key={`dpaw-${i}`} position={[x, 0.08, 0.04]} castShadow>
            <sphereGeometry args={[0.095, 10, 10]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
        ))}

        {/* Plump cream-white puppy torso */}
        <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[0.26, 0.22, 8, 16]} />
          <meshStandardMaterial color="#ffffff" roughness={0.48} />
        </mesh>

        {/* Playful dark Dalmatian spots */}
        {[
          [-0.14, 0.38, 0.21, 0.06],
          [0.16, 0.3, 0.19, 0.055],
          [0.05, 0.45, -0.22, 0.065],
        ].map(([sx, sy, sz, sr], i) => (
          <mesh key={`spot-${i}`} position={[sx, sy, sz]}>
            <sphereGeometry args={[sr, 8, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
        ))}

        {/* Red collar + golden U-magnet tag */}
        <mesh position={[0, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.22, 0.05, 8, 18]} />
          <meshStandardMaterial color="#e11d48" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.51, 0.24]} castShadow>
          <sphereGeometry args={[0.068, 10, 10]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.22} metalness={0.4} />
        </mesh>

        {/* Wagging puppy tail */}
        <mesh
          ref={tailRef}
          position={[0.08, 0.24, -0.28]}
          rotation={[0.6, 0, 0.2]}
          castShadow
        >
          <capsuleGeometry args={[0.055, 0.28, 6, 10]} />
          <meshStandardMaterial color="#ffffff" roughness={0.48} />
        </mesh>

        {/* Arms */}
        <mesh position={[-0.3, 0.43, 0.02]} rotation={[0, 0, 0.5]} castShadow>
          <capsuleGeometry args={[0.072, 0.17, 6, 10]} />
          <meshStandardMaterial color="#ffffff" roughness={0.5} />
        </mesh>
        <mesh
          ref={rightArmRef}
          position={[0.3, 0.43, 0.02]}
          rotation={[0, 0, -1.6]}
          castShadow
        >
          <capsuleGeometry args={[0.072, 0.17, 6, 10]} />
          <meshStandardMaterial color="#ffffff" roughness={0.5} />
        </mesh>

        {/* Cute puppy head + floppy dark ears */}
        <group position={[0, 0.8, 0.02]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.275, 18, 16]} />
            <meshStandardMaterial color="#ffffff" roughness={0.45} />
          </mesh>
          {/* Snout */}
          <mesh position={[0, -0.05, 0.23]} scale={[1.05, 0.8, 1.05]} castShadow>
            <sphereGeometry args={[0.14, 14, 12]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
          {/* Button nose */}
          <mesh position={[0, -0.01, 0.36]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial color="#0f172a" roughness={0.25} />
          </mesh>
          {/* Floppy ears */}
          {[-0.25, 0.25].map((x, i) => (
            <mesh
              key={`dear-${i}`}
              position={[x, 0.02, -0.02]}
              rotation={[0.1, 0, x < 0 ? 0.32 : -0.32]}
              scale={[0.55, 1.25, 0.85]}
              castShadow
            >
              <sphereGeometry args={[0.14, 10, 10]} />
              <meshStandardMaterial color="#1e293b" roughness={0.55} />
            </mesh>
          ))}
          {/* Glossy eyes */}
          {[-0.1, 0.1].map((x, i) => (
            <group key={`deye-${i}`} position={[x, 0.06, 0.23]}>
              <mesh>
                <sphereGeometry args={[0.048, 10, 10]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} />
              </mesh>
              <mesh position={[0.015, 0.015, 0.032]}>
                <sphereGeometry args={[0.016, 6, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* Generous invisible tap box */}
      <mesh
        position={[0, 0.68, 0]}
        onPointerDown={(e) => {
          e.stopPropagation();
          onTap();
        }}
      >
        <boxGeometry args={[1.95, 2.2, 1.95]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

interface MetalToyConfig {
  id: string;
  kind: 'star' | 'key' | 'bell';
  startPos: Vec3Tuple;
  dockOffset: Vec3Tuple;
  clingOffset: Vec3Tuple;
  color: string;
}

const METAL_TOYS: MetalToyConfig[] = [
  {
    id: 'mag-star',
    kind: 'star',
    startPos: [-1.62, 0.36, -38.1],
    dockOffset: [-0.85, 0.22, 0],
    clingOffset: [-0.34, 0.06, 0.38],
    color: '#fbbf24',
  },
  {
    id: 'mag-key',
    kind: 'key',
    startPos: [1.62, 0.36, -38.2],
    dockOffset: [0.0, 0.22, 0],
    clingOffset: [0.34, 0.06, 0.38],
    color: '#38bdf8',
  },
  {
    id: 'mag-bell',
    kind: 'bell',
    startPos: [1.78, 0.36, -39.55],
    dockOffset: [0.85, 0.22, 0],
    clingOffset: [0.0, 0.14, 0.44],
    color: '#fb7185',
  },
];

function MetalToyMesh({
  kind,
  color,
  docked,
}: {
  kind: 'star' | 'key' | 'bell';
  color: string;
  docked: boolean;
}) {
  if (kind === 'star') {
    return (
      <group>
        <mesh position={[0, 0.18, 0]} rotation={[0.2, 0.4, 0]} castShadow>
          <octahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial
            color={color}
            emissive={docked ? color : '#78350f'}
            emissiveIntensity={docked ? 0.4 : 0.08}
            roughness={0.22}
            metalness={0.65}
          />
        </mesh>
        <mesh position={[0, 0.18, 0]} rotation={[0.2, 1.18, 0]} castShadow>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color="#fde047"
            roughness={0.22}
            metalness={0.65}
          />
        </mesh>
      </group>
    );
  }

  if (kind === 'key') {
    return (
      <group>
        <mesh position={[0, 0.14, -0.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.17, 0.055, 8, 16]} />
          <meshStandardMaterial
            color={color}
            emissive={docked ? color : '#0369a1'}
            emissiveIntensity={docked ? 0.38 : 0.08}
            roughness={0.2}
            metalness={0.72}
          />
        </mesh>
        <mesh position={[0, 0.14, 0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.42, 10]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.75} />
        </mesh>
        <mesh position={[0.09, 0.14, 0.25]} castShadow>
          <boxGeometry args={[0.14, 0.07, 0.08]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.75} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, 0.19, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.24, 0.3, 14]} />
        <meshStandardMaterial
          color={color}
          emissive={docked ? color : '#9f1239'}
          emissiveIntensity={docked ? 0.38 : 0.08}
          roughness={0.22}
          metalness={0.68}
        />
      </mesh>
      <mesh position={[0, 0.35, 0]} castShadow>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshStandardMaterial color="#fde047" roughness={0.25} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.05, 0]} castShadow>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.2} metalness={0.8} />
      </mesh>
    </group>
  );
}

/**
 * Interactive 3D Magnet Physics Mini-Game in Zone D:
 * - Drag the red & silver U-shaped Horseshoe Magnet across the meadow.
 * - Real proximity magnetic attraction pulls the 3 scattered Metal Toys onto the magnet's poles.
 * - Bring the loaded magnet over Dotty's glowing Magnet Dock to deposit & celebrate!
 * - Includes a playful non-magnetic wooden acorn decoy that stays behind!
 */
export function MagnetQuestArena({
  active,
  completed,
  resetCounter,
  magnetStartPosition,
  dockPosition,
  onInteract,
  onDockedCountChange,
  onSparkle,
}: {
  active: boolean;
  completed: boolean;
  resetCounter: number;
  magnetStartPosition: Vec3Tuple;
  dockPosition: Vec3Tuple;
  onInteract: () => void;
  onDockedCountChange: (count: number) => void;
  onSparkle: (origin: Vec3Tuple) => void;
}) {
  const { camera, gl } = useThree();
  const tex = useMemo(() => getProceduralTextures(), []);

  const magnetRef = useRef<THREE.Group>(null);
  const pulseRingRef = useRef<THREE.Mesh>(null);
  const fieldRingRef = useRef<THREE.Mesh>(null);
  const toyRefs = useRef<Record<string, THREE.Group | null>>({});
  const decoyRef = useRef<THREE.Group>(null);

  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  const grabOffsetRef = useRef<[number, number]>([0, 0]);
  const magnetPosRef = useRef<Vec3Tuple>([...magnetStartPosition]);
  const magnetTargetRef = useRef<Vec3Tuple>([...magnetStartPosition]);

  // Per-toy simulation state: 'loose' | 'clung' | 'docked'
  const toyStateRef = useRef<
    Record<
      string,
      {
        status: 'loose' | 'clung' | 'docked';
        x: number;
        y: number;
        z: number;
        vx: number;
        vz: number;
      }
    >
  >({});

  const [dockedMap, setDockedMap] = useState<Record<string, boolean>>({});
  const dockedCountRef = useRef(0);

  // Initialize / reset toy simulation state
  const initToys = useCallback(() => {
    const map: typeof toyStateRef.current = {};
    for (const toy of METAL_TOYS) {
      map[toy.id] = {
        status: 'loose',
        x: toy.startPos[0],
        y: toy.startPos[1],
        z: toy.startPos[2],
        vx: 0,
        vz: 0,
      };
    }
    toyStateRef.current = map;
    magnetPosRef.current = [...magnetStartPosition];
    magnetTargetRef.current = [...magnetStartPosition];
    dockedCountRef.current = 0;
    setDockedMap({});
  }, [magnetStartPosition]);

  useEffect(() => {
    initToys();
  }, [resetCounter, initToys]);

  const projectToArena = useCallback(
    (clientX: number, clientY: number): Vec3Tuple | null => {
      const rect = gl.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      if (_raycaster.ray.intersectPlane(_dragPlane, _hit)) {
        return [_hit.x, _hit.y, _hit.z];
      }
      return null;
    },
    [camera, gl],
  );

  useEffect(() => {
    if (!dragging || !active) return;

    const handleMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return;
      const hit = projectToArena(ev.clientX, ev.clientY);
      if (!hit) return;
      const nx = THREE.MathUtils.clamp(hit[0] - grabOffsetRef.current[0], -2.6, 2.6);
      const nz = THREE.MathUtils.clamp(hit[2] - grabOffsetRef.current[1], -41.5, -37.5);
      magnetTargetRef.current = [nx, 0.72, nz];
    };

    const handleUp = () => {
      draggingRef.current = false;
      setDragging(false);
      magnetTargetRef.current = [
        magnetTargetRef.current[0],
        0.48,
        magnetTargetRef.current[2],
      ];
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragging, active, projectToArena]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const dt = Math.min(delta, 0.05);

    if (pulseRingRef.current) {
      const p = 1 + Math.sin(t * 3.4) * 0.08;
      pulseRingRef.current.scale.set(p, p, 1);
    }

    if (fieldRingRef.current) {
      const f = 0.8 + ((t * 1.4) % 0.7);
      fieldRingRef.current.scale.set(f, f, 1);
      const mat = fieldRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = active && !completed ? Math.max(0, 0.65 - ((t * 1.4) % 0.7)) : 0;
    }

    // Smooth magnet movement
    if (magnetRef.current) {
      const alpha = 1 - Math.exp(-16 * dt);
      const prevX = magnetPosRef.current[0];
      const prevZ = magnetPosRef.current[2];
      magnetPosRef.current[0] += (magnetTargetRef.current[0] - magnetPosRef.current[0]) * alpha;
      magnetPosRef.current[1] += (magnetTargetRef.current[1] - magnetPosRef.current[1]) * alpha;
      magnetPosRef.current[2] += (magnetTargetRef.current[2] - magnetPosRef.current[2]) * alpha;

      const hover = draggingRef.current ? 0 : Math.sin(t * 2.5) * 0.04;
      magnetRef.current.position.set(
        magnetPosRef.current[0],
        magnetPosRef.current[1] + hover,
        magnetPosRef.current[2],
      );
      const vx = (magnetPosRef.current[0] - prevX) / Math.max(dt, 0.001);
      const vz = (magnetPosRef.current[2] - prevZ) / Math.max(dt, 0.001);
      magnetRef.current.rotation.z = THREE.MathUtils.clamp(-vx * 0.04, -0.25, 0.25);
      magnetRef.current.rotation.x = THREE.MathUtils.clamp(vz * 0.04, -0.25, 0.25);
    }

    const mx = magnetPosRef.current[0];
    const my = magnetPosRef.current[1];
    const mz = magnetPosRef.current[2];

    // Gentle non-magnetic wooden decoy wiggle when magnet passes near
    if (decoyRef.current) {
      const distDecoy = Math.hypot(mx - -1.75, mz - -38.9);
      const shake = active && distDecoy < 1.3 ? Math.sin(t * 28) * 0.06 : 0;
      decoyRef.current.rotation.z = shake;
    }

    // Step magnetic physics for each metal toy
    const distToDock = Math.hypot(mx - dockPosition[0], mz - dockPosition[2]);

    for (const toy of METAL_TOYS) {
      const st = toyStateRef.current[toy.id];
      const meshGroup = toyRefs.current[toy.id];
      if (!st || !meshGroup) continue;

      if (st.status === 'loose' && active && !completed) {
        const dx = mx - st.x;
        const dz = mz - st.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 1.35) {
          // Snap onto magnet pole!
          st.status = 'clung';
          st.vx = 0;
          st.vz = 0;
          toyAudio.playMagnetAttract();
          onSparkle([mx, my + 0.25, mz]);
        } else if (dist < 2.95) {
          // Real magnetic inverse-distance attraction force!
          const pull = (3.0 - dist) * 6.8;
          st.vx += (dx / dist) * pull * dt;
          st.vz += (dz / dist) * pull * dt;
          st.vx *= 0.88;
          st.vz *= 0.88;
          st.x += st.vx * dt;
          st.z += st.vz * dt;
          st.y = 0.36 + (3.0 - dist) * 0.08;
        } else {
          st.y = 0.36 + Math.sin(t * 2.6 + toy.startPos[0]) * 0.03;
        }
      } else if (st.status === 'clung') {
        const targetX = mx + toy.clingOffset[0];
        const targetY = my + toy.clingOffset[1];
        const targetZ = mz + toy.clingOffset[2];
        st.x = THREE.MathUtils.lerp(st.x, targetX, 0.32);
        st.y = THREE.MathUtils.lerp(st.y, targetY, 0.32);
        st.z = THREE.MathUtils.lerp(st.z, targetZ, 0.32);

        // Deposit cleanly onto Dotty's Magnet Dock when magnet passes over dock!
        if (active && distToDock < 1.75) {
          st.status = 'docked';
          st.x = dockPosition[0] + toy.dockOffset[0];
          st.y = dockPosition[1] + toy.dockOffset[1];
          st.z = dockPosition[2] + toy.dockOffset[2];
          dockedCountRef.current += 1;
          toyAudio.playMagnetClink(dockedCountRef.current - 1);
          onSparkle([st.x, st.y + 0.35, st.z]);
          setDockedMap((prev) => ({ ...prev, [toy.id]: true }));
          onDockedCountChange(dockedCountRef.current);
        }
      } else if (st.status === 'docked') {
        st.x = dockPosition[0] + toy.dockOffset[0];
        st.y = dockPosition[1] + toy.dockOffset[1] + Math.sin(t * 3 + toy.dockOffset[0]) * 0.03;
        st.z = dockPosition[2] + toy.dockOffset[2];
      }

      meshGroup.position.set(st.x, st.y, st.z);
      meshGroup.rotation.y =
        st.status === 'clung'
          ? t * 1.4
          : st.status === 'docked'
            ? Math.sin(t * 1.6) * 0.2
            : Math.sin(t * 1.2 + toy.startPos[0]) * 0.15;
    }
  });

  const handleMagnetPointerDown = (e: {
    stopPropagation: () => void;
    clientX?: number;
    clientY?: number;
    nativeEvent?: PointerEvent;
  }) => {
    if (!active || completed) return;
    e.stopPropagation();
    toyAudio.unlock();
    onInteract();
    toyAudio.playPickup();

    const cx = e.nativeEvent?.clientX ?? e.clientX ?? 0;
    const cy = e.nativeEvent?.clientY ?? e.clientY ?? 0;
    const hit = projectToArena(cx, cy);
    if (hit) {
      grabOffsetRef.current = [
        hit[0] - magnetPosRef.current[0],
        hit[2] - magnetPosRef.current[2],
      ];
    } else {
      grabOffsetRef.current = [0, 0];
    }
    draggingRef.current = true;
    setDragging(true);
    magnetTargetRef.current = [magnetPosRef.current[0], 0.72, magnetPosRef.current[2]];
  };

  return (
    <group>
      {/* --- MAGNETIC TREASURE DOCK --- */}
      <group position={dockPosition}>
        <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.3, 1.5]} />
          <meshBasicMaterial
            map={tex.contactShadow}
            transparent
            opacity={0.44}
            depthWrite={false}
          />
        </mesh>

        {/* Wooden sorting deck */}
        <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.85, 0.12, 1.05]} />
          <meshStandardMaterial map={tex.pineWood} roughness={0.5} />
        </mesh>

        {/* 3 Golden Magnetic Pedestals */}
        {METAL_TOYS.map((toy) => {
          const isDocked = Boolean(dockedMap[toy.id]);
          return (
            <group key={`mped-${toy.id}`} position={[toy.dockOffset[0], 0.13, 0]}>
              <mesh castShadow receiveShadow>
                <cylinderGeometry args={[0.32, 0.36, 0.08, 16]} />
                <meshStandardMaterial
                  color={isDocked ? '#fbbf24' : '#cbd5e1'}
                  emissive={isDocked ? '#f59e0b' : '#000000'}
                  emissiveIntensity={isDocked ? 0.35 : 0}
                  roughness={0.3}
                  metalness={0.45}
                />
              </mesh>
            </group>
          );
        })}

        {/* Glowing dock ring when quest is active */}
        {active && !completed && (
          <mesh ref={pulseRingRef} position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.25, 1.48, 28]} />
            <meshBasicMaterial color="#fde047" transparent opacity={0.62} depthWrite={false} />
          </mesh>
        )}
      </group>

      {/* --- NON-MAGNETIC WOODEN ACORN DECOY (stays put when magnet passes!) --- */}
      <group ref={decoyRef} position={[-1.75, 0.36, -38.9]}>
        <mesh position={[0, 0.14, 0]} castShadow>
          <sphereGeometry args={[0.16, 12, 10]} />
          <meshStandardMaterial map={tex.oakWood} roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.27, 0]} castShadow>
          <sphereGeometry args={[0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial color="#78350f" roughness={0.85} />
        </mesh>
      </group>

      {/* --- 3 METAL TOY TREASURES --- */}
      {METAL_TOYS.map((toy) => (
        <group
          key={toy.id}
          ref={(el) => {
            toyRefs.current[toy.id] = el;
          }}
          position={toy.startPos}
          onPointerDown={(e) => {
            // Tapping a loose metal toy slides it slightly closer to the magnet!
            if (!active || completed) return;
            const st = toyStateRef.current[toy.id];
            if (!st || st.status !== 'loose') return;
            e.stopPropagation();
            toyAudio.unlock();
            onInteract();
            st.vx += (magnetPosRef.current[0] - st.x) * 2.4;
            st.vz += (magnetPosRef.current[2] - st.z) * 2.4;
            toyAudio.playPickup();
          }}
        >
          <MetalToyMesh
            kind={toy.kind}
            color={toy.color}
            docked={Boolean(dockedMap[toy.id])}
          />
        </group>
      ))}

      {/* --- CHUNKY 3D U-SHAPED HORSESHOE MAGNET --- */}
      <group ref={magnetRef} position={magnetStartPosition}>
        {/* Animated turquoise magnetic field ring */}
        <mesh ref={fieldRingRef} position={[0, -0.1, 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.58, 0.72, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.5} depthWrite={false} />
        </mesh>

        {/* U-shaped red horseshoe arch */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.36, 0.14, 12, 22, Math.PI]} />
          <meshStandardMaterial color="#e11d48" roughness={0.28} metalness={0.18} />
        </mesh>

        {/* Straight arms */}
        {[-0.36, 0.36].map((x, idx) => (
          <group key={`m-arm-${idx}`} position={[x, 0, 0.15]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.14, 0.14, 0.3, 12]} />
              <meshStandardMaterial color="#e11d48" roughness={0.28} metalness={0.18} />
            </mesh>
            {/* Silver metallic north/south pole tips */}
            <mesh position={[0, 0, 0.23]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.145, 0.145, 0.18, 12]} />
              <meshStandardMaterial
                color="#e2e8f0"
                emissive={active && !completed ? '#38bdf8' : '#000000'}
                emissiveIntensity={active && !completed ? 0.25 : 0}
                roughness={0.18}
                metalness={0.82}
              />
            </mesh>
          </group>
        ))}

        {/* Generous drag collider for toddlers */}
        <mesh position={[0, 0.15, 0.08]} onPointerDown={handleMagnetPointerDown}>
          <boxGeometry args={[1.65, 1.1, 1.65]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
