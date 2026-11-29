import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Vec3Tuple } from '../../game/types';

interface BurstProps {
  origin: Vec3Tuple;
  triggerId: number;
  count?: number;
}

const CONFETTI_COLORS = ['#fbbf24', '#fb7185', '#38bdf8', '#4ade80', '#f472b6'];

/**
 * Lightweight pooled 3D celebration sparkles & star confetti.
 * Uses a fixed small array of meshes (zero per-frame GC).
 */
export function SparkleBurst({ origin, triggerId, count = 18 }: BurstProps) {
  const groupRef = useRef<THREE.Group>(null);
  const lastTriggerRef = useRef(0);
  const ageRef = useRef(99);

  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.25;
        const speed = 1.6 + (i % 4) * 0.55;
        return {
          vx: Math.cos(angle) * speed,
          vy: 2.8 + (i % 5) * 0.55,
          vz: Math.sin(angle) * speed,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          spin: (i % 2 === 0 ? 1 : -1) * (4 + (i % 3)),
        };
      }),
    [count],
  );

  useFrame((_, delta) => {
    if (triggerId !== lastTriggerRef.current) {
      lastTriggerRef.current = triggerId;
      ageRef.current = 0;
    }

    if (!groupRef.current) return;
    ageRef.current += delta;
    const t = ageRef.current;

    if (t > 2.2) {
      groupRef.current.visible = false;
      return;
    }

    groupRef.current.visible = true;
    const children = groupRef.current.children;
    for (let i = 0; i < children.length; i++) {
      const mesh = children[i] as THREE.Mesh;
      const p = particles[i];
      mesh.position.set(
        origin[0] + p.vx * t,
        origin[1] + p.vy * t - 3.6 * t * t,
        origin[2] + p.vz * t,
      );
      mesh.rotation.x += p.spin * delta;
      mesh.rotation.y += p.spin * 0.7 * delta;
      const fade = Math.max(0.001, 1 - t / 2.2);
      mesh.scale.setScalar(fade * 0.16);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {particles.map((p, i) => (
        <mesh key={i}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color={p.color}
            emissive={p.color}
            emissiveIntensity={0.45}
            roughness={0.3}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Expanding water ripple rings trailing gently behind the sailing raft.
 */
export function WaterWake({
  raftPosRef,
  raftSpeedRef,
  active,
}: {
  raftPosRef: React.MutableRefObject<[number, number]>;
  raftSpeedRef: React.MutableRefObject<number>;
  active: boolean;
}) {
  const ringsRef = useRef<THREE.Group>(null);
  const ringData = useMemo(
    () => [
      { x: 0, z: 0, age: 0.0 },
      { x: 0, z: 0, age: 0.35 },
      { x: 0, z: 0, age: 0.7 },
    ],
    [],
  );

  useFrame((_, delta) => {
    if (!ringsRef.current) return;
    ringsRef.current.visible = active;
    if (!active) return;

    const children = ringsRef.current.children;
    for (let i = 0; i < ringData.length; i++) {
      const r = ringData[i];
      r.age += delta * (0.85 + raftSpeedRef.current * 0.2);
      if (r.age >= 1) {
        r.age = 0;
        r.x = raftPosRef.current[0];
        r.z = raftPosRef.current[1];
      }
      const mesh = children[i] as THREE.Mesh;
      mesh.position.set(r.x, 0.03, r.z);
      const scale = 0.75 + r.age * 1.35;
      mesh.scale.set(scale, scale, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - r.age) * 0.42;
    }
  });

  return (
    <group ref={ringsRef} visible={false}>
      {ringData.map((_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.75, 0.88, 24]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.35}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
