import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Vec3Tuple } from '../../game/types';

/**
 * Winding shallow meadow stream (water flow) cutting across the continuous valley grass,
 * complete with animated flowing water sheen, sandy-pebble stream bed, and shore stones.
 */
export function MeadowStream({
  zCenter,
  curvePoints,
}: {
  zCenter: number;
  curvePoints: Vec3Tuple[];
}) {
  const sheenRef = useRef<THREE.Mesh>(null);

  const { waterGeo, bankGeo, stones } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      curvePoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    );
    const waterTube = new THREE.TubeGeometry(curve, 36, 0.56, 8, false);
    const bankTube = new THREE.TubeGeometry(curve, 36, 0.78, 8, false);

    const stoneList: Array<{ pos: Vec3Tuple; r: number; color: string }> = [];
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      const pt = curve.getPoint(t);
      const side = i % 2 === 0 ? 1 : -1;
      stoneList.push({
        pos: [pt.x + (i % 3 === 0 ? 0.2 : -0.2), 0.34, pt.z + side * 0.72],
        r: 0.11 + (i % 3) * 0.025,
        color: i % 2 === 0 ? '#cbd5e1' : '#e2e8f0',
      });
    }
    return { waterGeo: waterTube, bankGeo: bankTube, stones: stoneList };
  }, [curvePoints]);

  useFrame(({ clock }) => {
    if (!sheenRef.current) return;
    const t = clock.getElapsedTime();
    sheenRef.current.position.x = Math.sin(t * 1.4 + zCenter) * 0.08;
  });

  return (
    <group>
      {/* Warm sandy stream rim */}
      <mesh geometry={bankGeo} scale={[1, 0.12, 1]} position={[0, 0.27, 0]} receiveShadow>
        <meshStandardMaterial color="#f6d89c" roughness={0.86} />
      </mesh>
      {/* Flowing sparkling turquoise creek water */}
      <mesh
        ref={sheenRef}
        geometry={waterGeo}
        scale={[1, 0.13, 1]}
        position={[0, 0.31, 0]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.14}
          roughness={0.22}
          metalness={0.05}
        />
      </mesh>
      {/* Stream-side rounded stones */}
      {stones.map((st, idx) => (
        <mesh
          key={`stream-stone-${zCenter}-${idx}`}
          position={st.pos}
          scale={[1.2, 0.65, 0.95]}
          castShadow
        >
          <dodecahedronGeometry args={[st.r, 0]} />
          <meshStandardMaterial color={st.color} roughness={0.86} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Embedded meadow pond / small lake with colorful swimming toy fish.
 * Tapping the lake makes a fish leap joyfully out of the water with splash ripples!
 */
export function FishLake({
  position,
  scale = [1.45, 1, 1.15],
  onTapLake,
}: {
  position: Vec3Tuple;
  scale?: Vec3Tuple;
  onTapLake?: (worldPos: Vec3Tuple) => void;
}) {
  const fish1Ref = useRef<THREE.Group>(null);
  const fish2Ref = useRef<THREE.Group>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const jumpTimerRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (jumpTimerRef.current > 0) {
      jumpTimerRef.current = Math.max(0, jumpTimerRef.current - delta * 1.35);
    }
    const jumpArc = Math.sin(jumpTimerRef.current * Math.PI) * 0.55;

    if (fish1Ref.current) {
      const a = t * 1.35 + position[2];
      const rx = Math.cos(a) * 0.58;
      const rz = Math.sin(a) * 0.42;
      fish1Ref.current.position.set(rx, 0.08 + jumpArc, rz);
      fish1Ref.current.rotation.y = -a + Math.PI / 2;
      fish1Ref.current.rotation.x =
        jumpTimerRef.current > 0 ? (jumpTimerRef.current - 0.5) * 1.1 : 0;
    }

    if (fish2Ref.current) {
      const b = -t * 1.1 + 2.1 + position[0];
      const rx = Math.cos(b) * 0.44;
      const rz = Math.sin(b) * 0.34;
      fish2Ref.current.position.set(rx, 0.06 + Math.sin(t * 3.5) * 0.02, rz);
      fish2Ref.current.rotation.y = -b - Math.PI / 2;
    }

    if (rippleRef.current) {
      const s = 0.85 + ((t * 0.7) % 0.45);
      rippleRef.current.scale.set(s, s, 1);
      const mat = rippleRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.65 - ((t * 0.7) % 0.45);
    }
  });

  const handlePointerDown = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    jumpTimerRef.current = 1;
    onTapLake?.([position[0], position[1] + 0.35, position[2]]);
  };

  return (
    <group position={position} scale={scale}>
      {/* Warm sandy shore rim */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <cylinderGeometry args={[1.15, 1.24, 0.08, 26]} />
        <meshStandardMaterial color="#f6d89c" roughness={0.85} />
      </mesh>

      {/* Luminous pond water */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.98, 1.02, 0.07, 26]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.14}
          roughness={0.2}
          metalness={0.05}
        />
      </mesh>

      {/* Animated water ripple ring */}
      <mesh ref={rippleRef} position={[0, 0.105, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.54, 24]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5} depthWrite={false} />
      </mesh>

      {/* Tiny lilypad */}
      <mesh position={[-0.45, 0.11, -0.25]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.03, 12]} />
        <meshStandardMaterial color="#6cc24a" roughness={0.62} />
      </mesh>

      {/* Fish 1: Bright coral koi */}
      <group ref={fish1Ref}>
        <mesh scale={[0.7, 0.75, 1.45]} castShadow>
          <sphereGeometry args={[0.13, 12, 10]} />
          <meshStandardMaterial color="#fb7185" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, -0.21]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <coneGeometry args={[0.09, 0.14, 4]} />
          <meshStandardMaterial color="#fda4af" roughness={0.35} />
        </mesh>
      </group>

      {/* Fish 2: Golden sunfish */}
      <group ref={fish2Ref}>
        <mesh scale={[0.65, 0.72, 1.35]} castShadow>
          <sphereGeometry args={[0.11, 10, 8]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, -0.18]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <coneGeometry args={[0.075, 0.12, 4]} />
          <meshStandardMaterial color="#fde047" roughness={0.35} />
        </mesh>
      </group>

      {/* Generous invisible tap disc for little fingers */}
      <mesh
        position={[0, 0.18, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={handlePointerDown}
      >
        <circleGeometry args={[1.2, 20]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Interactive berry/blossom bush cluster on the continuous meadow.
 * Bounces cheerfully with musical chimes and sparkles when tapped!
 */
export function InteractiveBush({
  position,
  berryColor = '#fb7185',
  scale = 1.0,
  onTapProp,
}: {
  position: Vec3Tuple;
  berryColor?: string;
  scale?: number;
  onTapProp?: (worldPos: Vec3Tuple) => void;
}) {
  const animRef = useRef<THREE.Group>(null);
  const pulseRef = useRef(0);

  useFrame(({ clock }, delta) => {
    if (!animRef.current) return;
    const t = clock.getElapsedTime();
    if (pulseRef.current > 0) {
      pulseRef.current = Math.max(0, pulseRef.current - delta * 2.2);
      const s = 1 + Math.sin(pulseRef.current * Math.PI * 2) * 0.22;
      animRef.current.scale.set(s, 2 - s, s);
    } else {
      animRef.current.scale.set(1, 1, 1);
      animRef.current.rotation.z = Math.sin(t * 1.8 + position[2]) * 0.025;
    }
  });

  return (
    <group position={position} scale={scale}>
      <group ref={animRef}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <icosahedronGeometry args={[0.32, 1]} />
          <meshStandardMaterial color="#65a30d" roughness={0.82} flatShading />
        </mesh>
        <mesh position={[0.2, 0.16, 0.14]} castShadow>
          <icosahedronGeometry args={[0.22, 1]} />
          <meshStandardMaterial color="#84cc16" roughness={0.82} flatShading />
        </mesh>
        <mesh position={[-0.18, 0.18, 0.12]} castShadow>
          <icosahedronGeometry args={[0.2, 1]} />
          <meshStandardMaterial color="#4d7c0f" roughness={0.82} flatShading />
        </mesh>
        {[
          [0.05, 0.38, 0.22],
          [-0.14, 0.3, 0.24],
          [0.24, 0.26, 0.22],
        ].map(([bx, by, bz], i) => (
          <mesh key={`berry-${i}`} position={[bx, by, bz]} castShadow>
            <sphereGeometry args={[0.065, 8, 8]} />
            <meshStandardMaterial color={berryColor} roughness={0.35} />
          </mesh>
        ))}
        <mesh
          position={[0, 0.25, 0]}
          onPointerDown={(e) => {
            e.stopPropagation();
            pulseRef.current = 1;
            onTapProp?.([position[0], position[1] + 0.4, position[2]]);
          }}
        >
          <sphereGeometry args={[0.68, 10, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Stylized low-poly toy mountain peak with an animated cascading waterfall
 * and foaming splash pool along the valley borders.
 */
export function ToyMountainWaterfall({
  position,
  rotationY = 0,
  scale = 1,
}: {
  position: Vec3Tuple;
  rotationY?: number;
  scale?: number;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const streamMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const cascade1Ref = useRef<THREE.Mesh>(null);
  const cascade2Ref = useRef<THREE.Mesh>(null);
  const mistRef = useRef<THREE.Mesh>(null);
  const foamRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const phase = position[0] * 0.35 + position[2] * 0.25;
    if (rootRef.current) {
      rootRef.current.position.y = position[1] + Math.sin(t * 1.15 + phase) * 0.032;
      rootRef.current.rotation.z = Math.sin(t * 0.8 + phase) * 0.01;
    }
    if (streamMatRef.current) {
      streamMatRef.current.emissiveIntensity = 0.2 + Math.sin(t * 3.6 + phase) * 0.08;
    }
    if (cascade1Ref.current) {
      const f1 = (t * 1.45 + phase) % 1;
      const frac = f1 < 0 ? f1 + 1 : f1;
      cascade1Ref.current.position.y = 1.22 - frac * 0.72;
      cascade1Ref.current.position.z = 0.62 + frac * 0.22;
      cascade1Ref.current.scale.setScalar(0.82 + Math.sin(frac * Math.PI) * 0.3);
    }
    if (cascade2Ref.current) {
      const f2 = (t * 1.45 + 0.5 + phase) % 1;
      const frac = f2 < 0 ? f2 + 1 : f2;
      cascade2Ref.current.position.y = 1.22 - frac * 0.72;
      cascade2Ref.current.position.z = 0.62 + frac * 0.22;
      cascade2Ref.current.scale.setScalar(0.82 + Math.sin(frac * Math.PI) * 0.3);
    }
    if (mistRef.current) {
      const m = (t * 1.1 + phase) % 1;
      const frac = m < 0 ? m + 1 : m;
      mistRef.current.position.y = 0.22 + frac * 0.32;
      mistRef.current.scale.setScalar(0.75 + frac * 0.55);
      const mat = mistRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - frac) * 0.55;
    }
    if (foamRef.current) {
      const s = 0.92 + Math.sin(t * 4.2 + phase) * 0.14;
      foamRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <group ref={rootRef} position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Main chunky mountain peak */}
      <mesh position={[0, 1.05, -0.25]} castShadow receiveShadow>
        <coneGeometry args={[1.45, 2.25, 7]} />
        <meshStandardMaterial color="#64748b" roughness={0.86} flatShading />
      </mesh>
      {/* Snow cap */}
      <mesh position={[0, 1.82, -0.25]} castShadow>
        <coneGeometry args={[0.56, 0.78, 7]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.75} flatShading />
      </mesh>
      {/* Secondary grassy foothill */}
      <mesh position={[-0.95, 0.62, 0.1]} castShadow receiveShadow>
        <coneGeometry args={[0.92, 1.32, 7]} />
        <meshStandardMaterial color="#65a30d" roughness={0.85} flatShading />
      </mesh>
      {/* Waterfall channel */}
      <mesh position={[0.12, 0.86, 0.52]} rotation={[0.38, 0, 0]}>
        <boxGeometry args={[0.42, 1.55, 0.14]} />
        <meshStandardMaterial
          ref={streamMatRef}
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.22}
          roughness={0.2}
        />
      </mesh>
      {/* Animated falling water droplets/ribbons */}
      <mesh ref={cascade1Ref} position={[0.12, 1.0, 0.68]}>
        <sphereGeometry args={[0.13, 8, 8]} />
        <meshStandardMaterial color="#e0f2fe" roughness={0.2} />
      </mesh>
      <mesh ref={cascade2Ref} position={[0.12, 0.75, 0.74]}>
        <sphereGeometry args={[0.11, 8, 8]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.2} />
      </mesh>
      {/* Rising waterfall mist puff */}
      <mesh ref={mistRef} position={[0.12, 0.28, 0.9]}>
        <sphereGeometry args={[0.2, 8, 8]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {/* Splash pool */}
      <mesh position={[0.12, 0.08, 0.92]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.68, 18]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.18}
          roughness={0.22}
        />
      </mesh>
      <mesh ref={foamRef} position={[0.12, 0.1, 0.92]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.45, 18]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.75} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Glossy meadow puddle with gentle animated water ripples.
 */
export function AnimatedPuddle({
  position,
  scale = 1,
  onTapProp,
}: {
  position: Vec3Tuple;
  scale?: number;
  onTapProp?: (worldPos: Vec3Tuple) => void;
}) {
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const t = (clock.getElapsedTime() * 0.65 + position[2]) % 1;
    const s = 0.4 + t * 0.65;
    ringRef.current.scale.set(s, s, 1);
    const mat = ringRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - t) * 0.62;
  });

  return (
    <group
      position={position}
      scale={scale}
      onPointerDown={
        onTapProp
          ? (e) => {
              e.stopPropagation();
              onTapProp([position[0], position[1] + 0.25, position[2]]);
            }
          : undefined
      }
    >
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.25, 0.9, 1]}>
        <circleGeometry args={[0.48, 20]} />
        <meshStandardMaterial
          color="#7dd3fc"
          emissive="#0284c7"
          emissiveIntensity={0.12}
          roughness={0.15}
          metalness={0.08}
        />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.024, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.34, 0.41, 20]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Cheerful animated toy critter (hopping bunny or fluttering butterfly)
 * bringing passive life to each unlocked meadow.
 */
export function AnimatedMeadowCritter({
  kind,
  position,
  color = '#fb7185',
  onTapProp,
}: {
  kind: 'bunny' | 'butterfly';
  position: Vec3Tuple;
  color?: string;
  onTapProp?: (worldPos: Vec3Tuple) => void;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const wingLRef = useRef<THREE.Mesh>(null);
  const wingRRef = useRef<THREE.Mesh>(null);
  const exciteRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (exciteRef.current > 0) {
      exciteRef.current = Math.max(0, exciteRef.current - delta * 1.5);
    }
    if (!rootRef.current) return;

    if (kind === 'butterfly') {
      const a = t * 1.2 + position[2];
      rootRef.current.position.set(
        position[0] + Math.cos(a) * 0.48,
        position[1] + 0.55 + Math.sin(t * 3.4) * 0.14 + exciteRef.current * 0.35,
        position[2] + Math.sin(a * 0.9) * 0.42,
      );
      rootRef.current.rotation.y = -a + Math.PI / 2;
      const flap = Math.sin(t * (14 + exciteRef.current * 10)) * 0.65;
      if (wingLRef.current) wingLRef.current.rotation.z = flap;
      if (wingRRef.current) wingRRef.current.rotation.z = -flap;
    } else {
      const hopPhase = (t * 1.15 + position[0]) % 1;
      const hopArc = hopPhase < 0.45 ? Math.sin((hopPhase / 0.45) * Math.PI) * 0.22 : 0;
      const exciteBoost = Math.sin(exciteRef.current * Math.PI * 2) * 0.18;
      rootRef.current.position.set(
        position[0],
        position[1] + hopArc + Math.max(0, exciteBoost),
        position[2],
      );
      rootRef.current.rotation.y = Math.sin(t * 0.9 + position[2]) * 0.35;
    }
  });

  if (kind === 'butterfly') {
    return (
      <group
        ref={rootRef}
        position={position}
        onPointerDown={
          onTapProp
            ? (e) => {
                e.stopPropagation();
                exciteRef.current = 1;
                onTapProp([position[0], position[1] + 0.6, position[2]]);
              }
            : undefined
        }
      >
        <mesh castShadow>
          <capsuleGeometry args={[0.03, 0.12, 4, 8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} />
        </mesh>
        <mesh ref={wingLRef} position={[-0.1, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <circleGeometry args={[0.13, 10]} />
          <meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.4} />
        </mesh>
        <mesh ref={wingRRef} position={[0.1, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <circleGeometry args={[0.13, 10]} />
          <meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.4} />
        </mesh>
      </group>
    );
  }

  return (
    <group
      ref={rootRef}
      position={position}
      onPointerDown={
        onTapProp
          ? (e) => {
              e.stopPropagation();
              exciteRef.current = 1;
              onTapProp([position[0], position[1] + 0.4, position[2]]);
            }
          : undefined
      }
    >
      <mesh position={[0, 0.14, 0]} scale={[1, 1.05, 1.2]} castShadow>
        <sphereGeometry args={[0.14, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.58} />
      </mesh>
      <mesh position={[0, 0.28, 0.1]} castShadow>
        <sphereGeometry args={[0.105, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      {[-0.045, 0.045].map((x, i) => (
        <mesh
          key={`ear-${i}`}
          position={[x, 0.42, 0.08]}
          rotation={[0.1, 0, x < 0 ? 0.15 : -0.15]}
          castShadow
        >
          <capsuleGeometry args={[0.026, 0.11, 4, 8]} />
          <meshStandardMaterial color={color} roughness={0.58} />
        </mesh>
      ))}
      <mesh position={[0, 0.12, -0.14]} castShadow>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <sphereGeometry args={[0.45, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
