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
