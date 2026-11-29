import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Vec3Tuple } from '../../game/types';

interface MissionHexTubeProps {
  position: Vec3Tuple;
  visible: boolean;
  hasMission?: boolean;
  variant?: 'helper' | 'start';
  onEnter: () => void;
}

/**
 * GTA-style glowing yellow hexagonal tube placed beside an unlocked bot helper
 * or at a zone entrance to start its mission.
 * Tapping it (or walking Pip inside during Free Roam) moves Pip onto the marker
 * and launches the interactive dialog.
 */
export function MissionHexTube({
  position,
  visible,
  hasMission = true,
  variant = 'helper',
  onEnter,
}: MissionHexTubeProps) {
  const tubeRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const baseRingRef = useRef<THREE.Mesh>(null);
  const beaconCrystalRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.getElapsedTime();
    const pulse = 1 + Math.sin(t * 3.4) * 0.06;

    if (tubeRef.current) {
      tubeRef.current.scale.set(pulse, 1 + Math.sin(t * 2.6) * 0.08, pulse);
    }
    if (haloRef.current) {
      haloRef.current.position.y = 0.82 + Math.sin(t * 3.0) * 0.09;
      haloRef.current.scale.set(pulse, pulse, 1);
    }
    if (baseRingRef.current) {
      const ringPulse = 1 + Math.sin(t * 4.2) * 0.08;
      baseRingRef.current.scale.set(ringPulse, ringPulse, 1);
    }
    if (beaconCrystalRef.current) {
      beaconCrystalRef.current.position.y = 1.15 + Math.sin(t * 3.6) * 0.1;
      beaconCrystalRef.current.rotation.y = t * 1.9;
    }
  });

  if (!visible) return null;

  const isStart = variant === 'start';
  const tubeColor = isStart ? '#fbbf24' : hasMission ? '#facc15' : '#fde68a';
  const emissiveColor = isStart ? '#f97316' : hasMission ? '#f59e0b' : '#eab308';

  return (
    <group position={position}>
      {/* Grounded yellow hexagonal pad ring */}
      <mesh
        ref={baseRingRef}
        position={[0, 0.025, 0]}
        rotation={[-Math.PI / 2, 0, Math.PI / 6]}
      >
        <ringGeometry args={[0.42, 0.65, 6]} />
        <meshBasicMaterial
          color={tubeColor}
          transparent
          opacity={0.94}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Translucent GTA-style vertical hexagonal marker tube */}
      <mesh
        ref={tubeRef}
        position={[0, 0.46, 0]}
        rotation={[0, Math.PI / 6, 0]}
      >
        <cylinderGeometry args={[0.58, 0.58, 0.94, 6, 1, true]} />
        <meshStandardMaterial
          color={tubeColor}
          emissive={emissiveColor}
          emissiveIntensity={isStart ? 0.95 : hasMission ? 0.85 : 0.45}
          transparent
          opacity={hasMission ? 0.4 : 0.24}
          roughness={0.2}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Bobbing upper hexagonal halo */}
      <mesh
        ref={haloRef}
        position={[0, 0.82, 0]}
        rotation={[-Math.PI / 2, 0, Math.PI / 6]}
      >
        <ringGeometry args={[0.48, 0.6, 6]} />
        <meshBasicMaterial
          color="#fef08a"
          transparent
          opacity={0.85}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Floating spinning crystal marker on beacons that offer a mission */}
      {(isStart || hasMission) && (
        <mesh ref={beaconCrystalRef} position={[0, 1.15, 0]} castShadow>
          <octahedronGeometry args={[isStart ? 0.24 : 0.2, 0]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={0.65}
            roughness={0.18}
            metalness={0.25}
          />
        </mesh>
      )}

      {/* Generous invisible tap hitbox */}
      <mesh
        position={[0, 0.6, 0]}
        onPointerDown={(e) => {
          e.stopPropagation();
          onEnter();
        }}
      >
        <cylinderGeometry args={[0.85, 0.85, 1.45, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
