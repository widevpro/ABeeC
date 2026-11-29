import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralTextures } from '../../game/textures';
import type { BotMood, Vec3Tuple } from '../../game/types';

/**
 * Zone A Helper: "Allie" the friendly green toy Alligator.
 * Unlocks upon assembling Letter "A", and triggers the Bridge Repair mini-quest when tapped.
 */
export function AllieHelper({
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
      bodyRef.current.position.y = Math.abs(Math.sin(t * 7.5)) * 0.25;
      bodyRef.current.rotation.y = Math.sin(t * 3.6) * 0.45;
    } else if (mood === 'talking') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 6.5)) * 0.12;
      bodyRef.current.rotation.y = Math.sin(t * 2.5) * 0.15;
    } else {
      bodyRef.current.position.y = Math.sin(t * 2.8) * 0.04;
      bodyRef.current.rotation.y = Math.sin(t * 1.4) * 0.12;
    }

    if (tailRef.current) {
      tailRef.current.rotation.y = Math.sin(t * 4.5) * 0.24;
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.z =
        mood === 'waiting'
          ? -1.6 - Math.sin(t * 5.2) * 0.4
          : -1.9 - Math.sin(t * 8) * 0.28;
    }
  });

  if (!visible) return null;

  return (
    <group position={position} scale={1.15}>
      {/* Contact shadow */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.45, 18]} />
        <meshBasicMaterial color="#0c1a28" transparent opacity={0.3} depthWrite={false} />
      </mesh>

      {/* Inviting tap ring */}
      <mesh ref={ringRef} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.58, 0.76, 28]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.9} depthWrite={false} />
      </mesh>

      <group ref={bodyRef}>
        {/* Rounded sturdy feet */}
        {[-0.17, 0.17].map((x, i) => (
          <mesh key={`foot-${i}`} position={[x, 0.09, 0.05]} castShadow>
            <capsuleGeometry args={[0.09, 0.08, 6, 10]} />
            <meshStandardMaterial color="#15803d" roughness={0.65} />
          </mesh>
        ))}

        {/* Plump emerald-green belly torso */}
        <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[0.28, 0.24, 8, 16]} />
          <meshStandardMaterial color="#22c55e" roughness={0.52} />
        </mesh>

        {/* Cream striped belly patch */}
        <mesh position={[0, 0.36, 0.22]} scale={[0.9, 1.1, 0.45]} castShadow>
          <sphereGeometry args={[0.21, 14, 12]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.62} />
        </mesh>

        {/* Sunny yellow neckerchief */}
        <mesh position={[0, 0.58, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.23, 0.065, 8, 18]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.55} />
        </mesh>

        {/* Wagging gator tail */}
        <mesh
          ref={tailRef}
          position={[0, 0.22, -0.34]}
          rotation={[0.35, 0, 0]}
          castShadow
        >
          <coneGeometry args={[0.14, 0.42, 10]} />
          <meshStandardMaterial color="#16a34a" roughness={0.55} />
        </mesh>

        {/* Arms */}
        <mesh position={[-0.32, 0.44, 0.04]} rotation={[0, 0, 0.55]} castShadow>
          <capsuleGeometry args={[0.075, 0.18, 6, 10]} />
          <meshStandardMaterial color="#22c55e" roughness={0.52} />
        </mesh>
        <mesh
          ref={rightArmRef}
          position={[0.32, 0.44, 0.04]}
          rotation={[0, 0, -1.6]}
          castShadow
        >
          <capsuleGeometry args={[0.075, 0.18, 6, 10]} />
          <meshStandardMaterial color="#22c55e" roughness={0.52} />
        </mesh>

        {/* Friendly Gator Head + Rounded Snout */}
        <group position={[0, 0.82, 0.02]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.27, 16, 14]} />
            <meshStandardMaterial color="#22c55e" roughness={0.48} />
          </mesh>
          {/* Rounded snout */}
          <mesh position={[0, -0.04, 0.26]} scale={[1.15, 0.72, 1.25]} castShadow>
            <sphereGeometry args={[0.17, 14, 12]} />
            <meshStandardMaterial color="#4ade80" roughness={0.5} />
          </mesh>
          {/* Cute nostrils */}
          {[-0.07, 0.07].map((x, i) => (
            <mesh key={`nos-${i}`} position={[x, 0.01, 0.44]}>
              <sphereGeometry args={[0.025, 8, 8]} />
              <meshStandardMaterial color="#14532d" roughness={0.4} />
            </mesh>
          ))}
          {/* Glossy eyes */}
          {[-0.12, 0.12].map((x, i) => (
            <group key={`eye-${i}`} position={[x, 0.13, 0.18]}>
              <mesh>
                <sphereGeometry args={[0.075, 12, 12]} />
                <meshStandardMaterial color="#ffffff" roughness={0.2} />
              </mesh>
              <mesh position={[0, 0, 0.045]}>
                <sphereGeometry args={[0.042, 10, 10]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} />
              </mesh>
            </group>
          ))}
          {/* Tiny Explorer Helmet / Crown */}
          <mesh position={[0, 0.27, -0.02]} castShadow>
            <cylinderGeometry args={[0.12, 0.16, 0.11, 8]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.35} />
          </mesh>
        </group>
      </group>

      {/* Generous tap collider */}
      <mesh
        position={[0, 0.68, 0]}
        onPointerDown={(e) => {
          e.stopPropagation();
          onTap();
        }}
      >
        <boxGeometry args={[1.9, 2.2, 1.9]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Zone C Helper: "Coco" the cute coral-peach Toy Cat.
 * Unlocks upon assembling Letter "C", and triggers the Bubble-Rescue mini-quest when tapped.
 */
export function CocoHelper({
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
      bodyRef.current.position.y = Math.abs(Math.sin(t * 6.2)) * 0.12;
      bodyRef.current.rotation.y = Math.sin(t * 2.4) * 0.16;
    } else {
      bodyRef.current.position.y = Math.sin(t * 2.8) * 0.04;
      bodyRef.current.rotation.y = Math.sin(t * 1.4) * 0.12;
    }

    if (tailRef.current) {
      tailRef.current.rotation.z = Math.sin(t * 4.2) * 0.35;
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
    <group position={position} scale={1.18}>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.42, 18]} />
        <meshBasicMaterial color="#0c1a28" transparent opacity={0.3} depthWrite={false} />
      </mesh>

      <mesh ref={ringRef} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.58, 0.76, 28]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.9} depthWrite={false} />
      </mesh>

      <group ref={bodyRef}>
        {/* Cream paws */}
        {[-0.14, 0.14].map((x, i) => (
          <mesh key={`paw-${i}`} position={[x, 0.08, 0.04]} castShadow>
            <sphereGeometry args={[0.095, 10, 10]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.55} />
          </mesh>
        ))}

        {/* Coral-peach rounded kitty torso */}
        <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[0.25, 0.22, 8, 16]} />
          <meshStandardMaterial color="#fb7185" roughness={0.48} />
        </mesh>

        {/* Cream tummy oval */}
        <mesh position={[0, 0.34, 0.2]} scale={[0.85, 1.05, 0.4]} castShadow>
          <sphereGeometry args={[0.19, 14, 12]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.6} />
        </mesh>

        {/* Sky-blue collar + golden bell */}
        <mesh position={[0, 0.54, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.21, 0.045, 8, 18]} />
          <meshStandardMaterial color="#0284c7" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.5, 0.23]} castShadow>
          <sphereGeometry args={[0.065, 10, 10]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.22} metalness={0.4} />
        </mesh>

        {/* Curled cat tail */}
        <mesh
          ref={tailRef}
          position={[0.12, 0.24, -0.28]}
          rotation={[0.55, 0, 0.3]}
          castShadow
        >
          <capsuleGeometry args={[0.055, 0.3, 6, 10]} />
          <meshStandardMaterial color="#fb7185" roughness={0.48} />
        </mesh>

        {/* Arms */}
        <mesh position={[-0.29, 0.42, 0.02]} rotation={[0, 0, 0.48]} castShadow>
          <capsuleGeometry args={[0.07, 0.17, 6, 10]} />
          <meshStandardMaterial color="#fda4af" roughness={0.5} />
        </mesh>
        <mesh
          ref={rightArmRef}
          position={[0.29, 0.42, 0.02]}
          rotation={[0, 0, -1.6]}
          castShadow
        >
          <capsuleGeometry args={[0.07, 0.17, 6, 10]} />
          <meshStandardMaterial color="#fda4af" roughness={0.5} />
        </mesh>

        {/* Kitty Head & Pointed Ears */}
        <group position={[0, 0.78, 0]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.275, 18, 16]} />
            <meshStandardMaterial color="#fda4af" roughness={0.45} />
          </mesh>
          {/* Pointed ears */}
          {[-0.17, 0.17].map((x, i) => (
            <mesh
              key={`ear-${i}`}
              position={[x, 0.24, -0.02]}
              rotation={[0, 0, x < 0 ? 0.28 : -0.28]}
              castShadow
            >
              <coneGeometry args={[0.1, 0.2, 10]} />
              <meshStandardMaterial color="#fb7185" roughness={0.48} />
            </mesh>
          ))}
          {/* Glossy eyes */}
          {[-0.1, 0.1].map((x, i) => (
            <group key={`eye-${i}`} position={[x, 0.03, 0.24]}>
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
          {/* Cute button nose */}
          <mesh position={[0, -0.02, 0.265]}>
            <sphereGeometry args={[0.035, 8, 8]} />
            <meshStandardMaterial color="#e11d48" roughness={0.35} />
          </mesh>
        </group>
      </group>

      <mesh
        position={[0, 0.68, 0]}
        onPointerDown={(e) => {
          e.stopPropagation();
          onTap();
        }}
      >
        <boxGeometry args={[1.9, 2.2, 1.9]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Zone A Mini-Quest Object: Wooden Bridge between Zone A & Zone B.
 * Starts broken/tilted with missing plank bolts and snaps cleanly flat as the child repairs it!
 */
export function BrokenBridgeQuest({
  position,
  repairedCount,
}: {
  position: Vec3Tuple;
  repairedCount: number;
}) {
  const tex = getProceduralTextures();
  const isComplete = repairedCount >= 3;

  return (
    <group position={position}>
      {/* Side posts */}
      {[-0.9, 0.9].map((x, idx) => (
        <mesh key={`post-${idx}`} position={[x, -0.05, 0]} castShadow>
          <cylinderGeometry args={[0.11, 0.12, 0.6, 10]} />
          <meshStandardMaterial map={tex.oakWood} roughness={0.72} />
        </mesh>
      ))}

      {/* 3 bridge planks: tilted/gapped until fixed in Allie's mini-game */}
      {[-0.42, 0, 0.42].map((z, idx) => {
        const fixed = repairedCount > idx;
        return (
          <group
            key={`q-plank-${idx}`}
            position={[fixed ? 0 : idx % 2 === 0 ? -0.25 : 0.25, fixed ? 0.08 : 0.02, z]}
            rotation={[0, fixed ? 0 : idx % 2 === 0 ? 0.28 : -0.32, fixed ? 0 : 0.14]}
          >
            <mesh castShadow receiveShadow>
              <boxGeometry args={[2.15, 0.11, 0.28]} />
              <meshStandardMaterial
                map={tex.pineWood}
                color={fixed ? '#ffffff' : '#d6d3d1'}
                roughness={0.56}
              />
            </mesh>
            {fixed && (
              <mesh position={[0, 0.07, 0]}>
                <cylinderGeometry args={[0.07, 0.07, 0.04, 10]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#f59e0b"
                  emissiveIntensity={0.4}
                  roughness={0.3}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Warm lantern glow on bridge posts once repaired */}
      {isComplete &&
        [-0.9, 0.9].map((x, idx) => (
          <mesh key={`lamp-${idx}`} position={[x, 0.34, 0]}>
            <sphereGeometry args={[0.11, 10, 10]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f59e0b"
              emissiveIntensity={0.9}
            />
          </mesh>
        ))}
    </group>
  );
}

/**
 * Zone B Mini-Quest Buddy: Little Bluebird perched on top of Beeper's Rainbow Arch.
 * Sits in a translucent bubble until all 3 Rainbow Gears are snapped, then flutters free!
 */
export function LittleBirdProp({
  position,
  freed,
}: {
  position: Vec3Tuple;
  freed: boolean;
}) {
  const birdRef = useRef<THREE.Group>(null);
  const leftWingRef = useRef<THREE.Mesh>(null);
  const rightWingRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (birdRef.current) {
      birdRef.current.position.y = freed
        ? Math.abs(Math.sin(t * 7)) * 0.28 + 0.12
        : Math.sin(t * 2.2) * 0.04;
      birdRef.current.rotation.y = freed ? Math.sin(t * 3) * 0.4 : 0;
    }
    const flap = freed ? Math.sin(t * 16) * 0.6 : 0.15;
    if (leftWingRef.current) leftWingRef.current.rotation.z = 0.4 + flap;
    if (rightWingRef.current) rightWingRef.current.rotation.z = -0.4 - flap;
  });

  return (
    <group position={position}>
      <group ref={birdRef}>
        <mesh castShadow>
          <sphereGeometry args={[0.2, 14, 12]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.04, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.06, 0.14, 8]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.35} />
        </mesh>
        {[-0.07, 0.07].map((x, i) => (
          <mesh key={`b-eye-${i}`} position={[x, 0.08, 0.16]}>
            <sphereGeometry args={[0.032, 8, 8]} />
            <meshStandardMaterial color="#0f172a" roughness={0.1} />
          </mesh>
        ))}
        <mesh
          ref={leftWingRef}
          position={[-0.2, 0.02, 0]}
          scale={[0.8, 0.45, 0.9]}
          castShadow
        >
          <sphereGeometry args={[0.13, 10, 8]} />
          <meshStandardMaterial color="#0284c7" roughness={0.42} />
        </mesh>
        <mesh
          ref={rightWingRef}
          position={[0.2, 0.02, 0]}
          scale={[0.8, 0.45, 0.9]}
          castShadow
        >
          <sphereGeometry args={[0.13, 10, 8]} />
          <meshStandardMaterial color="#0284c7" roughness={0.42} />
        </mesh>
      </group>

      {/* Translucent rescue bubble before gears are fixed */}
      {!freed && (
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.38, 16, 14]} />
          <meshStandardMaterial
            color="#e0f2fe"
            transparent
            opacity={0.42}
            roughness={0.12}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Zone C Mini-Quest Object: Beacon Lighthouse + Stranded Baby Sea Turtle.
 * Pops rescue bubbles in Coco's mini-game to bring the baby turtle safely ashore & ignite the beacon!
 */
export function LighthouseQuestProp({
  position,
  rescuedCount,
}: {
  position: Vec3Tuple;
  rescuedCount: number;
}) {
  const beamRef = useRef<THREE.Group>(null);
  const turtleRef = useRef<THREE.Group>(null);
  const complete = rescuedCount >= 3;

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (beamRef.current && complete) {
      beamRef.current.rotation.y += delta * 2.4;
    }
    if (turtleRef.current) {
      const targetX = complete ? -0.45 : 0.72;
      const targetZ = complete ? 0.55 : 0.85;
      turtleRef.current.position.x = THREE.MathUtils.lerp(
        turtleRef.current.position.x,
        targetX,
        0.08,
      );
      turtleRef.current.position.z = THREE.MathUtils.lerp(
        turtleRef.current.position.z,
        targetZ,
        0.08,
      );
      turtleRef.current.position.y = complete
        ? Math.abs(Math.sin(t * 7.2)) * 0.22
        : Math.sin(t * 2.5) * 0.05;
    }
  });

  return (
    <group position={position}>
      {/* Lighthouse tower */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.36, 1.1, 14]} />
        <meshStandardMaterial color="#faf4ea" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.33, 0.26, 14]} />
        <meshStandardMaterial color="#dc4a4a" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.86, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.28, 0.22, 14]} />
        <meshStandardMaterial color="#dc4a4a" roughness={0.45} />
      </mesh>
      {/* Lantern room */}
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.24, 12]} />
        <meshStandardMaterial
          color={complete ? '#fde047' : '#94a3b8'}
          emissive={complete ? '#f59e0b' : '#000000'}
          emissiveIntensity={complete ? 1.15 : 0}
          roughness={0.22}
        />
      </mesh>
      <mesh position={[0, 1.42, 0]} castShadow>
        <coneGeometry args={[0.26, 0.24, 12]} />
        <meshStandardMaterial color="#dc4a4a" roughness={0.45} />
      </mesh>

      {/* Spinning golden light beam when rescued */}
      <group ref={beamRef} position={[0, 1.2, 0]} visible={complete}>
        <mesh position={[0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.28, 1.1, 12]} />
          <meshBasicMaterial color="#fef08a" transparent opacity={0.32} depthWrite={false} />
        </mesh>
      </group>

      {/* Stranded -> Rescued Baby Sea Turtle */}
      <group ref={turtleRef} position={[0.72, 0, 0.85]}>
        <mesh position={[0, 0.12, 0]} scale={[1.1, 0.65, 1.2]} castShadow>
          <sphereGeometry args={[0.2, 12, 10]} />
          <meshStandardMaterial color="#16a34a" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.14, 0.22]} castShadow>
          <sphereGeometry args={[0.1, 10, 10]} />
          <meshStandardMaterial color="#4ade80" roughness={0.48} />
        </mesh>
        {!complete && (
          <mesh position={[0, 0.16, 0]}>
            <sphereGeometry args={[0.32, 14, 12]} />
            <meshStandardMaterial
              color="#bae6fd"
              transparent
              opacity={0.45}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}
