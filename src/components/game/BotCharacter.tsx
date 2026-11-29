import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BotMood, Vec3Tuple } from '../../game/types';

interface BotCharacterProps {
  position: Vec3Tuple;
  mood: BotMood;
  tapEnabled: boolean;
  onTap: () => void;
}

/**
 * Friendly wooden/enamel helper toy robot ("Beeper") in Area 4.
 * Kids tap Beeper to hear playful robot bleeps, see visual icon speech,
 * and pop out the 3-Gear Rainbow Arch puzzle.
 */
export function BotCharacter({
  position,
  mood,
  tapEnabled,
  onTap,
}: BotCharacterProps) {
  const bodyRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Group>(null);
  const antennaRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (ringRef.current) {
      ringRef.current.visible = tapEnabled;
      const pulse = 1 + Math.sin(t * 3.8) * 0.1;
      ringRef.current.scale.set(pulse, pulse, 1);
    }

    if (
      !bodyRef.current ||
      !leftArmRef.current ||
      !rightArmRef.current ||
      !headRef.current ||
      !antennaRef.current
    ) {
      return;
    }

    if (mood === 'cheering') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 7.5)) * 0.28;
      bodyRef.current.rotation.y = Math.sin(t * 3.6) * 0.55;
      leftArmRef.current.rotation.z = 2.2 + Math.sin(t * 10) * 0.35;
      rightArmRef.current.rotation.z = -2.2 - Math.sin(t * 10) * 0.35;
      headRef.current.rotation.z = Math.sin(t * 6) * 0.12;
      antennaRef.current.scale.setScalar(1.18 + Math.sin(t * 12) * 0.15);
    } else if (mood === 'talking') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 6)) * 0.1;
      bodyRef.current.rotation.y = Math.sin(t * 2.4) * 0.16;
      leftArmRef.current.rotation.z = 0.7 + Math.sin(t * 8) * 0.45;
      rightArmRef.current.rotation.z = -1.3 - Math.cos(t * 8) * 0.45;
      headRef.current.rotation.z = Math.sin(t * 5) * 0.08;
      antennaRef.current.scale.setScalar(1.15 + Math.sin(t * 14) * 0.18);
    } else {
      // Friendly waiting wave inviting the child to tap Beeper
      bodyRef.current.position.y = Math.sin(t * 2.8) * 0.04;
      bodyRef.current.rotation.y = Math.sin(t * 1.4) * 0.12;
      leftArmRef.current.rotation.z = 0.45 + Math.sin(t * 2.8) * 0.12;
      rightArmRef.current.rotation.z = -1.65 - Math.sin(t * 5.2) * 0.42;
      headRef.current.rotation.z = Math.sin(t * 2.0) * 0.06;
      antennaRef.current.scale.setScalar(1 + Math.sin(t * 4.5) * 0.1);
    }
  });

  return (
    <group position={position} scale={1.2}>
      {/* Grounded contact shadow */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.42, 18]} />
        <meshBasicMaterial
          color="#0c1a28"
          transparent
          opacity={0.32}
          depthWrite={false}
        />
      </mesh>

      {/* Inviting glowing tap ring when waiting */}
      <mesh
        ref={ringRef}
        position={[0, 0.03, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.58, 0.76, 28]} />
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={0.9}
          depthWrite={false}
        />
      </mesh>

      <group ref={bodyRef}>
        {/* Rounded toy treads / feet */}
        {[-0.17, 0.17].map((x, idx) => (
          <mesh key={`foot-${idx}`} position={[x, 0.1, 0]} castShadow>
            <capsuleGeometry args={[0.1, 0.12, 6, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.2} />
          </mesh>
        ))}

        {/* Chunky enamel cream & teal torso */}
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.58, 0.52, 0.44]} />
          <meshStandardMaterial color="#14b8a6" roughness={0.32} metalness={0.08} />
        </mesh>

        {/* Cream chest plate & rainbow color dial */}
        <mesh position={[0, 0.42, 0.23]} castShadow>
          <boxGeometry args={[0.4, 0.32, 0.05]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.4} />
        </mesh>
        <mesh position={[-0.1, 0.42, 0.265]}>
          <sphereGeometry args={[0.045, 10, 10]} />
          <meshStandardMaterial color="#e11d48" roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.42, 0.265]}>
          <sphereGeometry args={[0.045, 10, 10]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.25} />
        </mesh>
        <mesh position={[0.1, 0.42, 0.265]}>
          <sphereGeometry args={[0.045, 10, 10]} />
          <meshStandardMaterial color="#0284c7" roughness={0.25} />
        </mesh>

        {/* Articulated waving arms */}
        <mesh
          ref={leftArmRef}
          position={[-0.38, 0.46, 0]}
          rotation={[0, 0, 0.45]}
          castShadow
        >
          <capsuleGeometry args={[0.075, 0.22, 6, 10]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.38} />
        </mesh>
        <mesh
          ref={rightArmRef}
          position={[0.38, 0.46, 0]}
          rotation={[0, 0, -1.6]}
          castShadow
        >
          <capsuleGeometry args={[0.075, 0.22, 6, 10]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.38} />
        </mesh>

        {/* Expressive Rounded Visor Head */}
        <group ref={headRef} position={[0, 0.88, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.56, 0.42, 0.42]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.34} />
          </mesh>

          {/* Dark glossy visor */}
          <mesh position={[0, 0.01, 0.215]}>
            <boxGeometry args={[0.42, 0.22, 0.04]} />
            <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.2} />
          </mesh>

          {/* Happy glowing cyan LED eyes */}
          {[-0.1, 0.1].map((x, idx) => (
            <mesh key={`visor-eye-${idx}`} position={[x, 0.03, 0.24]}>
              <sphereGeometry args={[0.055, 12, 12]} />
              <meshStandardMaterial
                color="#38bdf8"
                emissive="#38bdf8"
                emissiveIntensity={0.85}
                roughness={0.15}
              />
            </mesh>
          ))}

          {/* Ear dials */}
          {[-0.31, 0.31].map((x, idx) => (
            <mesh
              key={`ear-${idx}`}
              position={[x, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
              castShadow
            >
              <cylinderGeometry args={[0.1, 0.1, 0.08, 14]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.32} />
            </mesh>
          ))}

          {/* Spring Antenna + Glowing Tip */}
          <mesh position={[0, 0.29, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.04, 0.18, 10]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.5} />
          </mesh>
          <mesh ref={antennaRef} position={[0, 0.41, 0]}>
            <sphereGeometry args={[0.09, 14, 14]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f59e0b"
              emissiveIntensity={0.9}
              roughness={0.2}
            />
          </mesh>
        </group>
      </group>

      {/* Generous invisible tap collider so small fingers can tap Beeper effortlessly */}
      <mesh
        position={[0, 0.72, 0]}
        onPointerDown={(e) => {
          e.stopPropagation();
          onTap();
        }}
      >
        <boxGeometry args={[1.9, 2.3, 1.9]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
