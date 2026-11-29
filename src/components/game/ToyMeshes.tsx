import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralTextures } from '../../game/textures';
import type { ObstacleKind, RaftPieceKind, Vec3Tuple } from '../../game/types';
import {
  HEX_RADIUS,
  generateMeadowHexCenters,
  getHexRingCenters,
  worldToNearestHex,
} from '../../game/hexGrid';
import type { BotId } from '../../game/WorldDirector';
import {
  AnimatedMeadowCritter,
  AnimatedPuddle,
  FishLake,
  InteractiveBush,
  MeadowStream,
  ToyMountainWaterfall,
} from './WorldDetails';

function useToyTextures() {
  const { gl } = useThree();
  return useMemo(
    () => getProceduralTextures(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );
}

/**
 * Partially assembled raft base (two rounded under-hull logs, twine bindings,
 * two top horizontal deck planks with dark peg dots, and grounded contact shadow).
 */
export function RaftBaseMesh() {
  const tex = useToyTextures();

  return (
    <group>
      {/* Left & Right rounded under-hull logs */}
      {[-0.52, 0.52].map((x, idx) => (
        <group key={`skid-${idx}`} position={[x, 0.06, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.125, 0.125, 2.12, 14]} />
            <meshStandardMaterial
              map={tex.oakWood}
              roughness={0.58}
              metalness={0.04}
            />
          </mesh>
          {/* Cut-wood front & back end caps */}
          {[-1.06, 1.06].map((z, cIdx) => (
            <mesh key={`cap-${cIdx}`} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.11, 0.11, 0.03, 12]} />
              <meshStandardMaterial color="#f6d598" roughness={0.75} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Two top horizontal deck planks with dark wooden peg dots */}
      {[-0.72, -0.22].map((z, idx) => (
        <group key={`top-plank-${idx}`} position={[0, 0.17, z]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.65, 0.12, 0.36]} />
            <meshStandardMaterial
              map={tex.pineWood}
              roughness={0.48}
              metalness={0.04}
            />
          </mesh>
          {[-0.68, 0.68].map((px, pIdx) => (
            <mesh key={`dot-${pIdx}`} position={[px, 0.065, 0]}>
              <cylinderGeometry args={[0.038, 0.038, 0.02, 10]} />
              <meshStandardMaterial color="#451a03" roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Twine rope bindings at front joints */}
      {[-0.52, 0.52].map((x) => (
        <mesh
          key={`rope-${x}`}
          position={[x, 0.07, 0.78]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        >
          <torusGeometry args={[0.125, 0.035, 8, 16]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.88} metalness={0} />
        </mesh>
      ))}

      {/* Soft grounded contact shadow beneath the raft */}
      <mesh
        position={[0, -0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={false}
      >
        <planeGeometry args={[2.8, 2.8]} />
        <meshBasicMaterial
          map={tex.contactShadow}
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * Composite wooden toy raft pieces for Level 1 assembly.
 */
export function RaftPieceMesh({ kind }: { kind: RaftPieceKind }) {
  const tex = useToyTextures();

  if (kind === 'leftLog' || kind === 'rightLog') {
    const woodMap = kind === 'leftLog' ? tex.pineWood : tex.oakWood;
    return (
      <group>
        {/* Warm beveled wooden deck plank matching the reference */}
        <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.65, 0.13, 0.36]} />
          <meshStandardMaterial
            map={woodMap}
            roughness={0.48}
            metalness={0.04}
          />
        </mesh>
        {/* Rounded plank rim trim */}
        {[-0.17, 0.17].map((z, idx) => (
          <mesh
            key={`edge-${idx}`}
            position={[0, 0.02, z]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
          >
            <cylinderGeometry args={[0.055, 0.055, 1.63, 10]} />
            <meshStandardMaterial map={woodMap} roughness={0.5} metalness={0.04} />
          </mesh>
        ))}
        {/* Dark wooden peg dots near both ends */}
        {[-0.68, 0.68].map((px, pIdx) => (
          <mesh key={`peg-${pIdx}`} position={[px, 0.09, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 0.025, 10]} />
            <meshStandardMaterial color="#451a03" roughness={0.62} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === 'centerPlank') {
    return (
      <group>
        {/* 3 slatted golden-pine deck boards */}
        {[-0.36, 0, 0.36].map((z, i) => (
          <mesh
            key={`slat-${i}`}
            position={[0, 0.09, z]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.6, 0.13, 0.32]} />
            <meshStandardMaterial
              map={tex.pineWood}
              roughness={0.46}
              metalness={0.04}
            />
          </mesh>
        ))}
        {/* Rich amber end rails */}
        {[-0.7, 0.7].map((x, i) => (
          <mesh
            key={`rail-${i}`}
            position={[x, 0.15, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.16, 0.09, 1.06]} />
            <meshStandardMaterial
              color="#d97706"
              roughness={0.28}
              metalness={0.08}
            />
          </mesh>
        ))}
        {/* 4 cream wooden corner pegs */}
        {[
          [-0.7, -0.4],
          [0.7, -0.4],
          [-0.7, 0.4],
          [0.7, 0.4],
        ].map(([x, z], i) => (
          <mesh key={`peg-${i}`} position={[x, 0.21, z]} castShadow>
            <sphereGeometry args={[0.06, 10, 10]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.4} />
          </mesh>
        ))}
      </group>
    );
  }

  if (
    kind === 'stickLeft' ||
    kind === 'stickRight' ||
    kind === 'stickCross'
  ) {
    return <StickPieceMesh kind={kind} />;
  }

  if (kind === 'bSpine' || kind === 'bTopLoop' || kind === 'bBotLoop') {
    return <LetterBPieceMesh kind={kind} />;
  }

  if (kind === 'cTopArc' || kind === 'cMidArc' || kind === 'cBotArc') {
    return <LetterCPieceMesh kind={kind} />;
  }

  if (kind === 'dSpine' || kind === 'dTopCurve' || kind === 'dBotCurve') {
    return <LetterDPieceMesh kind={kind} />;
  }

  if (
    kind === 'gearCoral' ||
    kind === 'gearGold' ||
    kind === 'gearSky'
  ) {
    return <GearPieceMesh kind={kind} />;
  }

  // sailMast: chunky dowel mast + bold berry-coral striped sail + finial
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.28, 0.32, 0.2, 16]} />
        <meshStandardMaterial
          map={tex.oakWood}
          roughness={0.62}
          metalness={0.04}
        />
      </mesh>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.19, 0.09, 14]} />
        <meshStandardMaterial color="#e11d48" roughness={0.28} metalness={0.06} />
      </mesh>
      <mesh position={[0, 0.94, 0]} castShadow>
        <cylinderGeometry args={[0.065, 0.08, 1.5, 14]} />
        <meshStandardMaterial
          map={tex.pineWood}
          roughness={0.5}
          metalness={0.02}
        />
      </mesh>
      <mesh
        position={[0, 1.4, 0.04]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry args={[0.045, 0.045, 1.08, 12]} />
        <meshStandardMaterial
          map={tex.pineWood}
          roughness={0.5}
          metalness={0.02}
        />
      </mesh>
      <mesh position={[0, 0.98, 0.07]} castShadow receiveShadow>
        <boxGeometry args={[0.96, 0.8, 0.06]} />
        <meshStandardMaterial
          map={tex.sailStripes}
          roughness={0.82}
          metalness={0}
        />
      </mesh>
      <mesh position={[0, 1.74, 0]} castShadow>
        <sphereGeometry args={[0.105, 14, 14]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.22} metalness={0.3} />
      </mesh>
      <mesh
        position={[0.2, 1.6, 0]}
        rotation={[0, 0, -Math.PI / 2]}
        castShadow
      >
        <coneGeometry args={[0.11, 0.36, 4]} />
        <meshStandardMaterial color="#e11d48" roughness={0.7} />
      </mesh>
    </group>
  );
}

/**
 * Area 3 Stick Piece: Rounded wooden branch with colorful ribbon wrap and leaf sprout.
 */
export function StickPieceMesh({
  kind,
}: {
  kind: 'stickLeft' | 'stickRight' | 'stickCross';
}) {
  const tex = useToyTextures();
  const isCross = kind === 'stickCross';
  const ribbonColor =
    kind === 'stickLeft'
      ? '#f59e0b'
      : kind === 'stickRight'
        ? '#10b981'
        : '#0284c7';
  const length = isCross ? 1.18 : 2.15;

  return (
    <group>
      {/* Main rounded wooden branch along Z */}
      <mesh
        position={[0, 0.14, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.16, 0.18, length, 16]} />
        <meshStandardMaterial map={tex.oakWood} roughness={0.56} metalness={0.04} />
      </mesh>

      {/* Light cut-wood ends */}
      {[-length / 2, length / 2].map((z, i) => (
        <mesh
          key={`cap-${i}`}
          position={[0, 0.14, z]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        >
          <cylinderGeometry args={[0.14, 0.14, 0.05, 14]} />
          <meshStandardMaterial color="#fde68a" roughness={0.72} />
        </mesh>
      ))}

      {/* Painted toy ribbon bands */}
      {(isCross ? [0] : [-0.45, 0.45]).map((z, i) => (
        <mesh
          key={`wrap-${i}`}
          position={[0, 0.14, z]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        >
          <cylinderGeometry args={[0.19, 0.19, 0.24, 16]} />
          <meshStandardMaterial color={ribbonColor} roughness={0.28} metalness={0.08} />
        </mesh>
      ))}

      {/* Small wooden sprout & green leaf accent */}
      <mesh position={[0.14, 0.24, -length * 0.22]} rotation={[0.2, 0.4, -0.5]} castShadow>
        <sphereGeometry args={[0.11, 10, 10]} />
        <meshStandardMaterial color="#22c55e" roughness={0.52} />
      </mesh>
    </group>
  );
}

/**
 * Area 3 Letter "A" mossy-stone & wood template pad directly on the meadow.
 */
export function LetterTemplateBase({
  position,
  onTap,
}: {
  position: Vec3Tuple;
  onTap?: () => void;
}) {
  const tex = useToyTextures();

  return (
    <group
      position={position}
      onPointerDown={
        onTap
          ? (e) => {
              e.stopPropagation();
              onTap();
            }
          : undefined
      }
    >
      {/* Grounded contact shadow */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 3.2]} />
        <meshBasicMaterial
          map={tex.contactShadow}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>

      {/* Rounded stone-wood clearing pad */}
      <mesh position={[0, 0.02, 0]} scale={[1.15, 1, 1.05]} receiveShadow>
        <cylinderGeometry args={[1.45, 1.56, 0.09, 28]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.86} />
      </mesh>

      {/* Subtle recessed "A" guide groove printed onto the pad */}
      <group position={[0, 0.08, 0]}>
        <mesh position={[-0.45, 0, 0]} rotation={[0, -0.36, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.03, 2.08]} />
          <meshStandardMaterial color="#d6b88d" roughness={0.75} />
        </mesh>
        <mesh position={[0.45, 0, 0]} rotation={[0, 0.36, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.03, 2.08]} />
          <meshStandardMaterial color="#d6b88d" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.01, 0.24]} receiveShadow>
          <boxGeometry args={[1.08, 0.03, 0.26]} />
          <meshStandardMaterial color="#d6b88d" roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Zone B Letter "B" 3-piece puzzle blocks: spine bar + top & bottom curved D-loops.
 */
export function LetterBPieceMesh({
  kind,
}: {
  kind: 'bSpine' | 'bTopLoop' | 'bBotLoop';
}) {
  const tex = useToyTextures();

  if (kind === 'bSpine') {
    return (
      <group>
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.22, 2.05]} />
          <meshStandardMaterial color="#0284c7" roughness={0.38} metalness={0.05} />
        </mesh>
        {[-0.7, 0.7].map((z, i) => (
          <mesh key={`peg-${i}`} position={[0, 0.27, z]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 0.06, 12]} />
            <meshStandardMaterial map={tex.pineWood} roughness={0.5} />
          </mesh>
        ))}
      </group>
    );
  }

  const isTop = kind === 'bTopLoop';
  const color = isTop ? '#e11d48' : '#f59e0b';
  const radius = isTop ? 0.44 : 0.48;

  return (
    <group>
      <mesh
        position={[-0.28, 0.14, 0]}
        rotation={[Math.PI / 2, 0, -Math.PI / 2]}
        castShadow
        receiveShadow
      >
        <torusGeometry args={[radius, 0.155, 12, 22, Math.PI]} />
        <meshStandardMaterial color={color} roughness={0.36} metalness={0.05} />
      </mesh>
      {/* Straight connecting bar ends */}
      {[-radius, radius].map((z, i) => (
        <mesh key={`arm-${i}`} position={[-0.42, 0.14, z]} castShadow>
          <boxGeometry args={[0.38, 0.22, 0.26]} />
          <meshStandardMaterial color={color} roughness={0.36} metalness={0.05} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Zone B Letter "B" clearing pad with recessed B guide groove.
 */
export function LetterBTemplateBase({
  position,
  onTap,
}: {
  position: Vec3Tuple;
  onTap?: () => void;
}) {
  const tex = useToyTextures();

  return (
    <group
      position={position}
      onPointerDown={
        onTap
          ? (e) => {
              e.stopPropagation();
              onTap();
            }
          : undefined
      }
    >
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 3.2]} />
        <meshBasicMaterial
          map={tex.contactShadow}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.02, 0]} scale={[1.15, 1, 1.05]} receiveShadow>
        <cylinderGeometry args={[1.45, 1.56, 0.09, 28]} />
        <meshStandardMaterial color="#e0f2fe" roughness={0.86} />
      </mesh>
      <group position={[0, 0.08, 0]}>
        <mesh position={[-0.48, 0, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.03, 1.98]} />
          <meshStandardMaterial color="#93c5fd" roughness={0.75} />
        </mesh>
        <mesh position={[-0.08, 0, -0.45]} rotation={[Math.PI / 2, 0, -Math.PI / 2]} receiveShadow>
          <torusGeometry args={[0.44, 0.12, 6, 16, Math.PI]} />
          <meshStandardMaterial color="#93c5fd" roughness={0.75} />
        </mesh>
        <mesh position={[-0.04, 0, 0.48]} rotation={[Math.PI / 2, 0, -Math.PI / 2]} receiveShadow>
          <torusGeometry args={[0.48, 0.12, 6, 16, Math.PI]} />
          <meshStandardMaterial color="#93c5fd" roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Zone C Letter "C" 3-piece curved rainbow blocks.
 */
export function LetterCPieceMesh({
  kind,
}: {
  kind: 'cTopArc' | 'cMidArc' | 'cBotArc';
}) {
  const color =
    kind === 'cTopArc' ? '#e11d48' : kind === 'cMidArc' ? '#f59e0b' : '#10b981';

  if (kind === 'cMidArc') {
    return (
      <group>
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.22, 1.24]} />
          <meshStandardMaterial color={color} roughness={0.36} metalness={0.05} />
        </mesh>
        <mesh position={[0.04, 0.27, 0]} castShadow>
          <sphereGeometry args={[0.09, 10, 10]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.4} />
        </mesh>
      </group>
    );
  }

  const isTop = kind === 'cTopArc';
  return (
    <group>
      <mesh
        position={[0, 0.14, 0]}
        rotation={[0, isTop ? 0.28 : -0.28, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1.18, 0.22, 0.34]} />
        <meshStandardMaterial color={color} roughness={0.36} metalness={0.05} />
      </mesh>
      <mesh position={[0.46, 0.26, isTop ? 0.12 : -0.12]} castShadow>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color="#fffbeb" roughness={0.4} />
      </mesh>
    </group>
  );
}

/**
 * Zone C Letter "C" clearing pad with recessed C guide groove.
 */
export function LetterCTemplateBase({
  position,
  onTap,
}: {
  position: Vec3Tuple;
  onTap?: () => void;
}) {
  const tex = useToyTextures();

  return (
    <group
      position={position}
      onPointerDown={
        onTap
          ? (e) => {
              e.stopPropagation();
              onTap();
            }
          : undefined
      }
    >
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 3.2]} />
        <meshBasicMaterial
          map={tex.contactShadow}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.02, 0]} scale={[1.15, 1, 1.05]} receiveShadow>
        <cylinderGeometry args={[1.45, 1.56, 0.09, 28]} />
        <meshStandardMaterial color="#ffe4e6" roughness={0.86} />
      </mesh>
      <group position={[0, 0.08, 0]}>
        <mesh position={[-0.52, 0, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.03, 1.24]} />
          <meshStandardMaterial color="#fda4af" roughness={0.75} />
        </mesh>
        <mesh position={[0.1, 0, -0.58]} rotation={[0, 0.28, 0]} receiveShadow>
          <boxGeometry args={[1.18, 0.03, 0.28]} />
          <meshStandardMaterial color="#fda4af" roughness={0.75} />
        </mesh>
        <mesh position={[0.1, 0, 0.58]} rotation={[0, -0.28, 0]} receiveShadow>
          <boxGeometry args={[1.18, 0.03, 0.28]} />
          <meshStandardMaterial color="#fda4af" roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Zone D Letter "D" 3-piece magnetic blocks with metallic silver magnet pole tips.
 */
export function LetterDPieceMesh({
  kind,
}: {
  kind: 'dSpine' | 'dTopCurve' | 'dBotCurve';
}) {
  if (kind === 'dSpine') {
    return (
      <group>
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.22, 2.02]} />
          <meshStandardMaterial color="#e11d48" roughness={0.34} metalness={0.14} />
        </mesh>
        {[-0.86, 0.86].map((z, i) => (
          <mesh key={`d-pole-${i}`} position={[0, 0.14, z]} castShadow>
            <boxGeometry args={[0.36, 0.24, 0.24]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.2} metalness={0.78} />
          </mesh>
        ))}
      </group>
    );
  }

  const isTop = kind === 'dTopCurve';
  const color = isTop ? '#0284c7' : '#f59e0b';
  return (
    <group>
      <mesh
        position={[0, 0.14, 0]}
        rotation={[0, isTop ? -0.45 : 0.45, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1.18, 0.22, 0.34]} />
        <meshStandardMaterial color={color} roughness={0.34} metalness={0.15} />
      </mesh>
      <mesh position={[0.42, 0.14, isTop ? 0.18 : -0.18]} castShadow>
        <cylinderGeometry args={[0.14, 0.14, 0.24, 12]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.2} metalness={0.78} />
      </mesh>
    </group>
  );
}

/**
 * Zone D Letter "D" clearing pad with magnetic silver trim & recessed D guide groove.
 */
export function LetterDTemplateBase({
  position,
  onTap,
}: {
  position: Vec3Tuple;
  onTap?: () => void;
}) {
  const tex = useToyTextures();

  return (
    <group
      position={position}
      onPointerDown={
        onTap
          ? (e) => {
              e.stopPropagation();
              onTap();
            }
          : undefined
      }
    >
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 3.2]} />
        <meshBasicMaterial
          map={tex.contactShadow}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.02, 0]} scale={[1.15, 1, 1.05]} receiveShadow>
        <cylinderGeometry args={[1.45, 1.56, 0.09, 28]} />
        <meshStandardMaterial color="#ede9fe" roughness={0.86} />
      </mesh>
      <group position={[0, 0.08, 0]}>
        <mesh position={[-0.52, 0, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.03, 1.98]} />
          <meshStandardMaterial color="#a5b4fc" roughness={0.75} />
        </mesh>
        <mesh position={[0.16, 0, -0.46]} rotation={[0, -0.45, 0]} receiveShadow>
          <boxGeometry args={[1.18, 0.03, 0.28]} />
          <meshStandardMaterial color="#a5b4fc" roughness={0.75} />
        </mesh>
        <mesh position={[0.16, 0, 0.46]} rotation={[0, 0.45, 0]} receiveShadow>
          <boxGeometry args={[1.18, 0.03, 0.28]} />
          <meshStandardMaterial color="#a5b4fc" roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Area 4 Toy Cog/Gear piece with 8 chunky rounded teeth and center peg.
 */
export function GearPieceMesh({
  kind,
}: {
  kind: 'gearCoral' | 'gearGold' | 'gearSky';
}) {
  const color =
    kind === 'gearCoral'
      ? '#e11d48'
      : kind === 'gearGold'
        ? '#f59e0b'
        : '#0284c7';
  const rimColor =
    kind === 'gearCoral'
      ? '#fda4af'
      : kind === 'gearGold'
        ? '#fde68a'
        : '#7dd3fc';

  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y = Math.sin(clock.getElapsedTime() * 1.4) * 0.14;
  });

  return (
    <group ref={groupRef}>
      {/* Main gear disc */}
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.46, 0.48, 0.2, 20]} />
        <meshStandardMaterial color={color} roughness={0.28} metalness={0.08} />
      </mesh>

      {/* 8 chunky rounded toy teeth */}
      {Array.from({ length: 8 }).map((_, i) => {
        const angle = (i / 8) * Math.PI * 2;
        return (
          <mesh
            key={`tooth-${i}`}
            position={[Math.cos(angle) * 0.49, 0.14, Math.sin(angle) * 0.49]}
            rotation={[0, -angle, 0]}
            castShadow
          >
            <boxGeometry args={[0.18, 0.18, 0.18]} />
            <meshStandardMaterial color={color} roughness={0.28} metalness={0.08} />
          </mesh>
        );
      })}

      {/* Cream inner hub & peg */}
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.24, 0.08, 16]} />
        <meshStandardMaterial color={rimColor} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.31, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.1, 12]} />
        <meshStandardMaterial color="#fffbeb" roughness={0.4} />
      </mesh>
    </group>
  );
}

/**
 * Area 4 Rainbow Arch Base with 3 glowing color pedestals for Beeper's gear puzzle.
 */
export function GearArchBase({
  position,
  complete,
}: {
  position: Vec3Tuple;
  complete: boolean;
}) {
  const tex = useToyTextures();
  const archRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!archRef.current) return;
    const t = clock.getElapsedTime();
    archRef.current.position.y = complete ? Math.sin(t * 4) * 0.05 : 0;
  });

  const pedestals: Array<{ x: number; color: string }> = [
    { x: -1.25, color: '#e11d48' },
    { x: 0, color: '#f59e0b' },
    { x: 1.25, color: '#0284c7' },
  ];

  return (
    <group position={position}>
      {/* Grounded contact shadow */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 2.2]} />
        <meshBasicMaterial
          map={tex.contactShadow}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>

      {/* Wooden platform deck */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.7, 0.12, 1.35]} />
        <meshStandardMaterial map={tex.pineWood} roughness={0.52} />
      </mesh>

      {/* 3 color-coded gear pedestals */}
      {pedestals.map((p, idx) => (
        <group key={`ped-${idx}`} position={[p.x, 0.14, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.42, 0.48, 0.1, 18]} />
            <meshStandardMaterial color={p.color} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 0.22, 12]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.42} />
          </mesh>
        </group>
      ))}

      {/* Rainbow arch framing the back of the toy board */}
      <group ref={archRef} position={[0, 0.1, -0.58]}>
        {[
          { radius: 1.72, color: '#e11d48' },
          { radius: 1.54, color: '#f59e0b' },
          { radius: 1.36, color: '#0284c7' },
        ].map((band, i) => (
          <mesh key={`band-${i}`} castShadow>
            <torusGeometry args={[band.radius, 0.09, 10, 28, Math.PI]} />
            <meshStandardMaterial
              color={band.color}
              emissive={band.color}
              emissiveIntensity={complete ? 0.55 : 0.1}
              roughness={0.32}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Civilization IV-style soft 3D cloud/fog cluster veiling locked map areas.
 * Smoothly parts outward and shrinks away once unlocked.
 */
export function FogOfWarClouds({
  unlocked,
  position,
  width = 6.4,
}: {
  unlocked: boolean;
  position: Vec3Tuple;
  width?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const leftClusterRef = useRef<THREE.Group>(null);
  const rightClusterRef = useRef<THREE.Group>(null);
  const revealRef = useRef(unlocked ? 1 : 0);

  const puffs = useMemo(
    () => [
      { pos: [-2.05, 0.14, 1.1] as Vec3Tuple, r: 1.08 },
      { pos: [-1.05, 0.28, 0.25] as Vec3Tuple, r: 1.18 },
      { pos: [-2.1, 0.2, -0.85] as Vec3Tuple, r: 1.1 },
      { pos: [-0.75, 0.16, -1.4] as Vec3Tuple, r: 1.08 },
      { pos: [-0.25, 0.24, 1.25] as Vec3Tuple, r: 1.02 },
    ],
    [],
  );

  useFrame(({ clock }, delta) => {
    if (!groupRef.current || !leftClusterRef.current || !rightClusterRef.current) {
      return;
    }

    const target = unlocked ? 1 : 0;
    revealRef.current = THREE.MathUtils.damp(revealRef.current, target, 4.2, delta);
    const p = revealRef.current;

    if (p > 0.985 && unlocked) {
      groupRef.current.visible = false;
      return;
    }
    groupRef.current.visible = true;

    const t = clock.getElapsedTime();
    const bob = Math.sin(t * 1.1 + position[2]) * 0.06;
    const spread = p * (width * 0.92);
    const scale = Math.max(0.001, 1 - p * 0.98);

    leftClusterRef.current.position.set(-spread, bob, 0);
    leftClusterRef.current.scale.setScalar(scale);

    rightClusterRef.current.position.set(spread, -bob, 0);
    rightClusterRef.current.scale.setScalar(scale);
  });

  const xScale = width / 7.8;

  return (
    <group ref={groupRef} position={position} visible={!unlocked}>
      <group ref={leftClusterRef}>
        {puffs.map((puff, idx) => (
          <mesh
            key={`lc-${idx}`}
            position={[puff.pos[0] * xScale, puff.pos[1], puff.pos[2]]}
            scale={[1.22 * xScale, 0.48, 1.05]}
          >
            <sphereGeometry args={[puff.r, 14, 12]} />
            <meshStandardMaterial
              color="#ffffff"
              roughness={0.95}
              metalness={0}
              transparent
              opacity={0.86}
            />
          </mesh>
        ))}
      </group>
      <group ref={rightClusterRef}>
        {puffs.map((puff, idx) => (
          <mesh
            key={`rc-${idx}`}
            position={[-puff.pos[0] * xScale, puff.pos[1], -puff.pos[2] * 0.72]}
            scale={[1.22 * xScale, 0.48, 1.05]}
          >
            <sphereGeometry args={[puff.r * 1.04, 14, 12]} />
            <meshStandardMaterial
              color="#f0f9ff"
              roughness={0.95}
              metalness={0}
              transparent
              opacity={0.86}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Composite floating pond obstacles for Level 2 with bolder toy contrast.
 */
export function ObstacleMesh({
  kind,
  bobSpeed,
  bobOffset,
  bumpTime = 0,
}: {
  kind: ObstacleKind;
  bobSpeed: number;
  bobOffset: number;
  bumpTime?: number;
}) {
  const tex = useToyTextures();
  const groupRef = useRef<THREE.Group>(null);

  const lilyGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.absarc(0, 0, 0.72, 0.28, Math.PI * 2 - 0.28, false);
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * bobSpeed + bobOffset) * 0.055;
    groupRef.current.rotation.z = Math.sin(t * bobSpeed * 0.7 + bobOffset) * 0.05;

    const sinceBump = t - bumpTime;
    if (bumpTime > 0 && sinceBump >= 0 && sinceBump < 0.7) {
      const decay = Math.exp(-5 * sinceBump);
      const s = 1 + Math.sin(sinceBump * 22) * 0.16 * decay;
      groupRef.current.scale.set(s, 2 - s, s);
    } else {
      groupRef.current.scale.set(1, 1, 1);
    }
  });

  if (kind === 'rock') {
    return (
      <group ref={groupRef}>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.64, 0.74, 28]} />
          <meshBasicMaterial color="#bae6fd" transparent opacity={0.52} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.22, 0]} scale={[1.15, 0.78, 1.0]} castShadow receiveShadow>
          <dodecahedronGeometry args={[0.52, 0]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.82} flatShading />
        </mesh>
        <mesh position={[0.04, 0.5, -0.02]} scale={[1.1, 0.65, 0.95]} castShadow>
          <dodecahedronGeometry args={[0.26, 0]} />
          <meshStandardMaterial color="#84cc16" roughness={0.78} flatShading />
        </mesh>
      </group>
    );
  }

  if (kind === 'duck') {
    return (
      <group ref={groupRef}>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.48, 0.56, 24]} />
          <meshBasicMaterial color="#bae6fd" transparent opacity={0.52} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.2, 0]} scale={[1, 0.82, 1.2]} castShadow receiveShadow>
          <sphereGeometry args={[0.38, 18, 14]} />
          <meshStandardMaterial color="#facc15" roughness={0.32} metalness={0.04} />
        </mesh>
        <mesh position={[0, 0.35, -0.38]} rotation={[-0.6, 0, 0]} castShadow>
          <coneGeometry args={[0.14, 0.26, 10]} />
          <meshStandardMaterial color="#facc15" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.56, 0.22]} castShadow>
          <sphereGeometry args={[0.24, 16, 14]} />
          <meshStandardMaterial color="#fde047" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.52, 0.48]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <coneGeometry args={[0.105, 0.22, 10]} />
          <meshStandardMaterial color="#ea580c" roughness={0.32} />
        </mesh>
        {[-0.1, 0.1].map((x, i) => (
          <mesh key={i} position={[x, 0.61, 0.4]}>
            <sphereGeometry args={[0.042, 8, 8]} />
            <meshStandardMaterial color="#0f172a" roughness={0.12} />
          </mesh>
        ))}
        {[-0.34, 0.34].map((x, i) => (
          <mesh
            key={`wing-${i}`}
            position={[x, 0.24, -0.02]}
            scale={[0.35, 0.7, 1]}
            castShadow
          >
            <sphereGeometry args={[0.22, 12, 10]} />
            <meshStandardMaterial color="#eab308" roughness={0.4} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === 'lilypad') {
    return (
      <group ref={groupRef}>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.74, 0.83, 28]} />
          <meshBasicMaterial color="#bae6fd" transparent opacity={0.5} depthWrite={false} />
        </mesh>
        <mesh geometry={lilyGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color="#6cc24a"
            roughness={0.62}
            metalness={0.02}
          />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const angle = (i / 6) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.16, 0.14, Math.sin(angle) * 0.16]}
              rotation={[0.45, -angle, 0]}
              castShadow
            >
              <sphereGeometry args={[0.12, 10, 10]} />
              <meshStandardMaterial color="#f472b6" roughness={0.45} />
            </mesh>
          );
        })}
        <mesh position={[0, 0.2, 0]} castShadow>
          <sphereGeometry args={[0.11, 12, 10]} />
          <meshStandardMaterial color="#facc15" roughness={0.3} />
        </mesh>
      </group>
    );
  }

  if (kind === 'buoy') {
    return (
      <group ref={groupRef}>
        <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.38, 0.12, 10, 18]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.32, 0.44, 16]} />
          <meshStandardMaterial color="#e11d48" roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.235, 0.265, 0.13, 16]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.64, 0]} castShadow>
          <sphereGeometry args={[0.12, 12, 12]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.2} metalness={0.5} />
        </mesh>
      </group>
    );
  }

  // floatingLog
  return (
    <group ref={groupRef}>
      <mesh
        position={[0, 0.12, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.25, 0.26, 1.32, 14]} />
        <meshStandardMaterial map={tex.oakWood} roughness={0.75} />
      </mesh>
      <mesh position={[0.1, 0.35, 0]} scale={[1.4, 0.5, 0.8]} castShadow>
        <sphereGeometry args={[0.22, 10, 10]} />
        <meshStandardMaterial color="#4d7c0f" roughness={0.82} />
      </mesh>
      <mesh position={[0.12, 0.54, 0]} rotation={[0.2, 0, -0.3]} castShadow>
        <sphereGeometry args={[0.1, 8, 8]} />
        <meshStandardMaterial color="#65a30d" roughness={0.68} />
      </mesh>
      <mesh position={[0.02, 0.52, 0.08]} rotation={[-0.3, 0, 0.3]} castShadow>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshStandardMaterial color="#22c55e" roughness={0.68} />
      </mesh>
    </group>
  );
}

/**
 * Muted backdrop tree placed well outside the interactive puzzle zone.
 */
function BackdropTree({
  position,
  scale = 1,
  foliageColor = '#22c55e',
}: {
  position: Vec3Tuple;
  scale?: number;
  foliageColor?: string;
}) {
  const tex = useToyTextures();
  const rootRef = useRef<THREE.Group>(null);
  const canopyRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const phase = position[0] * 0.4 + position[2] * 0.35;
    if (rootRef.current) {
      rootRef.current.position.y = position[1] + Math.sin(t * 1.45 + phase) * 0.038;
    }
    if (canopyRef.current) {
      canopyRef.current.rotation.z = Math.sin(t * 1.65 + phase) * 0.045;
      canopyRef.current.rotation.x = Math.cos(t * 1.2 + phase) * 0.025;
      const breath = 1 + Math.sin(t * 1.8 + phase) * 0.022;
      canopyRef.current.scale.set(breath, 1 + (breath - 1) * 0.6, breath);
    }
  });

  return (
    <group ref={rootRef} position={position} scale={scale}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.12, 0.18, 0.85, 10]} />
        <meshStandardMaterial map={tex.oakWood} roughness={0.85} />
      </mesh>
      <group ref={canopyRef}>
        <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.54, 14, 12]} />
          <meshStandardMaterial color={foliageColor} roughness={0.78} />
        </mesh>
        <mesh position={[0.2, 1.35, 0.1]} castShadow>
          <sphereGeometry args={[0.36, 12, 10]} />
          <meshStandardMaterial color={foliageColor} roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Continuous Civilization IV-style Alphabet Valley 3D toy world:
 * - Near Shore Meadow (Build the Raft)
 * - Cerulean Pond (Sail across)
 * - Continuous Connected Alphabet Valley (Sunny Landing -> Zone A -> Zone B -> Zone C)
 *   featuring winding water streams, embedded fish lakes, interactive berry bushes,
 *   and stepping bridges spanning each brook.
 */
export function EnvironmentWorld({
  celebrating,
  onTapLake,
  onTapProp,
}: {
  celebrating: boolean;
  onTapLake?: (worldPos: Vec3Tuple) => void;
  onTapProp?: (worldPos: Vec3Tuple) => void;
}) {
  const tex = useToyTextures();
  const pinwheelRef = useRef<THREE.Group>(null);
  const waterMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const hillsRef = useRef<THREE.Group>(null);

  // Continuous organic continent shape north of the pond (z = -5.85 to -34.5)
  const { valleySandGeo, valleyGrassGeo } = useMemo(() => {
    const buildValleyShape = (inset: number) => {
      const s = new THREE.Shape();
      // Note: rotated -PI/2 around X later, so shape +Y maps to -Z (north)!
      const w = 6.85 - inset;
      s.moveTo(-3.15 + inset * 0.5, 6.2 + inset * 0.4);
      s.quadraticCurveTo(0, 5.45 + inset * 0.5, 3.15 - inset * 0.5, 6.2 + inset * 0.4);
      s.bezierCurveTo(w * 0.88, 6.6, w, 9.5, w, 12.8);
      s.bezierCurveTo(w + 0.35, 16.5, w - 0.3, 21.5, w, 26.5);
      s.bezierCurveTo(w + 0.3, 32.0, w - 0.3, 38.5, 3.75 - inset * 0.4, 43.8 - inset * 0.5);
      s.quadraticCurveTo(0, 44.9 - inset * 0.6, -3.75 + inset * 0.4, 43.8 - inset * 0.5);
      s.bezierCurveTo(-(w - 0.3), 38.5, -(w + 0.3), 32.0, -w, 26.5);
      s.bezierCurveTo(-(w - 0.3), 21.5, -(w + 0.35), 16.5, -w, 12.8);
      s.bezierCurveTo(-w, 9.5, -w * 0.88, 6.6, -3.15 + inset * 0.5, 6.2 + inset * 0.4);
      return s;
    };

    const sandShape = buildValleyShape(0);
    const sandGeo = new THREE.ExtrudeGeometry(sandShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.16,
      bevelSegments: 2,
      curveSegments: 20,
    });
    sandGeo.rotateX(-Math.PI / 2);

    const grassShape = buildValleyShape(0.42);
    const grassGeo = new THREE.ExtrudeGeometry(grassShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.12,
      bevelSegments: 2,
      curveSegments: 20,
    });
    grassGeo.rotateX(-Math.PI / 2);

    return { valleySandGeo: sandGeo, valleyGrassGeo: grassGeo };
  }, []);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (waterMatRef.current && waterMatRef.current.map) {
      waterMatRef.current.map.offset.x = t * 0.016;
      waterMatRef.current.map.offset.y = Math.sin(t * 0.35) * 0.03;
    }
    if (pinwheelRef.current) {
      const spinSpeed = celebrating ? 8.0 : 2.1;
      pinwheelRef.current.rotation.z -= delta * spinSpeed;
    }
    if (hillsRef.current) {
      hillsRef.current.position.y = Math.sin(t * 0.85) * 0.045;
    }
  });

  const pinwheelColors = ['#e11d48', '#f59e0b', '#0284c7', '#16a34a'];

  return (
    <group>
      {/* Rich luminous cerulean ocean & pond water */}
      <mesh position={[0, 0.05, -12]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial
          ref={waterMatRef}
          map={tex.waterRipples}
          color="#6dc7fc"
          roughness={0.28}
          metalness={0.04}
        />
      </mesh>

      {/* --- PROLOGUE: NEAR SHORE (Curved meadow, white foam rim, pebbles & edge flora) --- */}
      <group position={[0, 0, 4.15]}>
        <mesh position={[0, 0.08, -0.15]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.45, 1.12, 1]}>
          <ringGeometry args={[3.35, 3.85, 48]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.78} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.12, -0.05]} scale={[1.42, 0.35, 1.08]} receiveShadow>
          <cylinderGeometry args={[3.5, 3.72, 0.46, 36]} />
          <meshStandardMaterial map={tex.sandyShore} roughness={0.86} />
        </mesh>
        <mesh position={[0, 0.24, 0.05]} scale={[1.4, 0.4, 1.06]} receiveShadow>
          <cylinderGeometry args={[3.38, 3.55, 0.56, 36]} />
          <meshStandardMaterial map={tex.grassMeadow} roughness={0.86} />
        </mesh>
        <mesh position={[0, 0.24, 3.2]} scale={[1.45, 0.4, 1.55]} receiveShadow>
          <cylinderGeometry args={[3.38, 3.55, 0.56, 36]} />
          <meshStandardMaterial map={tex.grassMeadow} roughness={0.86} />
        </mesh>

        {[-1.35, -1.05, -0.72, -0.35, 0.05, 0.45, 0.82, 1.18].map((ang, idx) => {
          const px = Math.sin(ang) * 4.55;
          const pz = -Math.cos(ang) * 3.45;
          const color = idx % 2 === 0 ? '#cbd5e1' : '#e2e8f0';
          return (
            <mesh
              key={`pebble-${idx}`}
              position={[px, 0.3, pz]}
              rotation={[0.2 * idx, idx, 0.15]}
              scale={[1.15, 0.65, 0.95]}
              castShadow
            >
              <dodecahedronGeometry args={[0.16 + (idx % 2) * 0.04, 0]} />
              <meshStandardMaterial color={color} roughness={0.88} flatShading />
            </mesh>
          );
        })}

        <group position={[-2.55, 0.36, -2.55]}>
          {[
            { x: 0, z: 0, s: 1 },
            { x: -0.22, z: 0.18, s: 0.72 },
          ].map((m, idx) => (
            <group key={`mush-${idx}`} position={[m.x, 0, m.z]} scale={m.s}>
              <mesh position={[0, 0.07, 0]} castShadow>
                <cylinderGeometry args={[0.04, 0.05, 0.14, 8]} />
                <meshStandardMaterial color="#fef3c7" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.15, 0]} castShadow>
                <sphereGeometry args={[0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
                <meshStandardMaterial color="#ef4444" roughness={0.55} />
              </mesh>
            </group>
          ))}
        </group>

        <group position={[-2.75, 0.28, -3.25]}>
          {[-0.08, 0.08].map((x, idx) => (
            <group key={`reed-${idx}`} position={[x, 0, idx * 0.06]}>
              <mesh position={[0, 0.25, 0]}>
                <cylinderGeometry args={[0.02, 0.025, 0.5, 6]} />
                <meshStandardMaterial color="#4d7c0f" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.42, 0]}>
                <capsuleGeometry args={[0.045, 0.12, 4, 8]} />
                <meshStandardMaterial color="#78350f" roughness={0.85} />
              </mesh>
            </group>
          ))}
        </group>

        <InteractiveBush
          position={[-1.55, 0.36, 1.35]}
          berryColor="#fb7185"
          scale={0.85}
          onTapProp={onTapProp}
        />
        <InteractiveBush
          position={[1.65, 0.36, 1.25]}
          berryColor="#facc15"
          scale={0.88}
          onTapProp={onTapProp}
        />

        {[
          [-2.35, 0.36, -2.6],
          [1.82, 0.36, 1.55],
        ].map(([fx, fy, fz], idx) => (
          <mesh key={`starflower-${idx}`} position={[fx, fy, fz]} castShadow>
            <dodecahedronGeometry args={[0.075, 0]} />
            <meshStandardMaterial color="#facc15" roughness={0.5} />
          </mesh>
        ))}

        <BackdropTree position={[-4.6, 0.2, -1.2]} scale={1.05} foliageColor="#65a30d" />
        <BackdropTree position={[4.7, 0.2, -1.0]} scale={1.1} foliageColor="#4d7c0f" />
      </group>

      {/* --- CONTINUOUS ALPHABET VALLEY PLAY FIELD (z = -5.6 to -35.0) --- */}
      <group>
        {/* Continuous sandy coastline (top at y = 0.23) */}
        <mesh geometry={valleySandGeo} position={[0, 0.03, 0]} receiveShadow>
          <meshStandardMaterial map={tex.sandyShore} roughness={0.85} />
        </mesh>
        {/* Continuous lush meadow turf (top at y = 0.32) */}
        <mesh geometry={valleyGrassGeo} position={[0, 0.1, 0]} receiveShadow>
          <meshStandardMaterial map={tex.grassMeadow} roughness={0.82} />
        </mesh>

        {/* Welcoming wooden pier at Sunny Landing (z = -5.8) */}
        <group position={[0, 0.16, -5.8]}>
          {[-0.7, 0.7].map((x, idx) => (
            <mesh key={`pier-post-${idx}`} position={[x, 0.16, 0.35]} castShadow>
              <cylinderGeometry args={[0.1, 0.11, 0.68, 10]} />
              <meshStandardMaterial map={tex.oakWood} roughness={0.7} />
            </mesh>
          ))}
          {[-0.35, 0, 0.35].map((z, idx) => (
            <mesh key={`pier-plank-${idx}`} position={[0, 0.07, z]} castShadow receiveShadow>
              <boxGeometry args={[2.15, 0.1, 0.3]} />
              <meshStandardMaterial map={tex.pineWood} roughness={0.55} />
            </mesh>
          ))}
          {[-0.7, 0.7].map((x, idx) => (
            <mesh key={`lantern-${idx}`} position={[x, 0.54, 0.35]}>
              <sphereGeometry args={[0.14, 12, 12]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={celebrating ? 1.0 : 0.45}
                roughness={0.22}
              />
            </mesh>
          ))}
        </group>

        {/* Spinning Pinwheel Beacon at Sunny Landing right bank */}
        <group position={[2.25, 0.38, -7.25]} scale={1.15}>
          <mesh position={[0, 0.95, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.12, 1.9, 12]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.42} />
          </mesh>
          <group ref={pinwheelRef} position={[0, 1.85, 0.12]}>
            <mesh>
              <sphereGeometry args={[0.15, 12, 12]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.22} metalness={0.25} />
            </mesh>
            {pinwheelColors.map((c, idx) => (
              <group key={idx} rotation={[0, 0, (idx * Math.PI) / 2]}>
                <mesh position={[0.3, 0.11, 0]} rotation={[0.15, 0, 0.35]} castShadow>
                  <boxGeometry args={[0.5, 0.28, 0.05]} />
                  <meshStandardMaterial color={c} roughness={0.32} />
                </mesh>
              </group>
            ))}
          </group>
        </group>

        {/* --- WINDING WATER FLOWS (4 Meadow Creeks crossing the continuous valley) --- */}
        <MeadowStream
          zCenter={-9.05}
          curvePoints={[
            [-6.95, 0, -8.45],
            [-2.8, 0, -9.25],
            [0.0, 0, -9.05],
            [2.8, 0, -8.85],
            [6.95, 0, -9.45],
          ]}
        />
        <MeadowStream
          zCenter={-16.15}
          curvePoints={[
            [-6.95, 0, -16.7],
            [-2.8, 0, -15.85],
            [0.0, 0, -16.15],
            [2.8, 0, -16.45],
            [6.95, 0, -15.65],
          ]}
        />
        <MeadowStream
          zCenter={-24.85}
          curvePoints={[
            [-6.95, 0, -24.25],
            [-2.8, 0, -25.1],
            [0.0, 0, -24.85],
            [2.8, 0, -24.55],
            [6.95, 0, -25.3],
          ]}
        />
        <MeadowStream
          zCenter={-33.2}
          curvePoints={[
            [-6.95, 0, -33.7],
            [-2.8, 0, -32.95],
            [0.0, 0, -33.2],
            [2.8, 0, -33.5],
            [6.95, 0, -32.7],
          ]}
        />

        {/* --- STEPPING BRIDGE 1 (Sunny Landing -> Zone A over Creek 1, z = -9.05) --- */}
        <group position={[0, 0.28, -9.05]}>
          {[-0.85, 0.85].map((x, idx) => (
            <mesh key={`br1-post-${idx}`} position={[x, -0.05, 0]} castShadow>
              <cylinderGeometry args={[0.1, 0.11, 0.55, 10]} />
              <meshStandardMaterial map={tex.oakWood} roughness={0.72} />
            </mesh>
          ))}
          {[-0.4, 0, 0.4].map((z, idx) => (
            <mesh key={`br1-plank-${idx}`} position={[0, 0.14, z]} castShadow receiveShadow>
              <boxGeometry args={[2.1, 0.1, 0.28]} />
              <meshStandardMaterial map={tex.pineWood} roughness={0.56} />
            </mesh>
          ))}
        </group>

        {/* --- STEPPING BRIDGE 3 (Zone B -> Zone C over Creek 3, z = -24.85) --- */}
        <group position={[0, 0.28, -24.85]}>
          {[-0.85, 0.85].map((x, idx) => (
            <mesh key={`br3-post-${idx}`} position={[x, -0.05, 0]} castShadow>
              <cylinderGeometry args={[0.1, 0.11, 0.55, 10]} />
              <meshStandardMaterial map={tex.oakWood} roughness={0.72} />
            </mesh>
          ))}
          {[-0.45, -0.15, 0.15, 0.45].map((z, idx) => (
            <mesh key={`br3-plank-${idx}`} position={[0, 0.14, z]} castShadow receiveShadow>
              <boxGeometry args={[2.1, 0.1, 0.26]} />
              <meshStandardMaterial map={tex.pineWood} roughness={0.56} />
            </mesh>
          ))}
        </group>

        {/* --- STEPPING BRIDGE 4 (Zone C -> Zone D over Creek 4, z = -33.2) --- */}
        <group position={[0, 0.28, -33.2]}>
          {[-0.85, 0.85].map((x, idx) => (
            <mesh key={`br4-post-${idx}`} position={[x, -0.05, 0]} castShadow>
              <cylinderGeometry args={[0.1, 0.11, 0.55, 10]} />
              <meshStandardMaterial map={tex.oakWood} roughness={0.72} />
            </mesh>
          ))}
          {[-0.45, -0.15, 0.15, 0.45].map((z, idx) => (
            <mesh key={`br4-plank-${idx}`} position={[0, 0.14, z]} castShadow receiveShadow>
              <boxGeometry args={[2.1, 0.1, 0.26]} />
              <meshStandardMaterial map={tex.pineWood} roughness={0.56} />
            </mesh>
          ))}
        </group>

        {/* --- EMBEDDED MEADOW FISH LAKES (Interactive water features in the continuous field) --- */}
        <FishLake
          position={[3.85, 0.31, -13.45]}
          scale={[1.28, 1, 1.05]}
          onTapLake={onTapLake}
        />
        <FishLake
          position={[-3.95, 0.31, -23.0]}
          scale={[1.25, 1, 1.05]}
          onTapLake={onTapLake}
        />
        <FishLake
          position={[3.8, 0.31, -28.9]}
          scale={[1.25, 1, 1.1]}
          onTapLake={onTapLake}
        />
        <FishLake
          position={[3.85, 0.31, -37.2]}
          scale={[1.22, 1, 1.05]}
          onTapLake={onTapLake}
        />

        {/* --- INTERACTIVE BERRY/BLOSSOM BUSHES ALONG VALLEY BORDERS --- */}
        <InteractiveBush position={[-3.75, 0.33, -7.2]} berryColor="#fb7185" onTapProp={onTapProp} />
        <InteractiveBush position={[-3.95, 0.33, -12.6]} berryColor="#facc15" onTapProp={onTapProp} />
        <InteractiveBush position={[3.8, 0.33, -11.4]} berryColor="#38bdf8" onTapProp={onTapProp} />
        <InteractiveBush position={[-4.05, 0.33, -18.8]} berryColor="#fb7185" onTapProp={onTapProp} />
        <InteractiveBush position={[3.95, 0.33, -19.6]} berryColor="#facc15" onTapProp={onTapProp} />
        <InteractiveBush position={[3.85, 0.33, -22.8]} berryColor="#a855f7" onTapProp={onTapProp} />
        <InteractiveBush position={[-3.95, 0.33, -27.8]} berryColor="#fb7185" onTapProp={onTapProp} />
        <InteractiveBush position={[-3.75, 0.33, -31.8]} berryColor="#facc15" onTapProp={onTapProp} />
        <InteractiveBush position={[-3.95, 0.33, -36.5]} berryColor="#38bdf8" onTapProp={onTapProp} />
        <InteractiveBush position={[3.85, 0.33, -41.5]} berryColor="#fb7185" onTapProp={onTapProp} />

        {/* --- ANIMATED MOUNTAIN WATERFALLS FRAMING THE VALLEY --- */}
        <ToyMountainWaterfall position={[-5.95, 0.22, -11.35]} rotationY={0.58} scale={0.96} />
        <ToyMountainWaterfall position={[5.95, 0.22, -18.55]} rotationY={-0.58} scale={0.98} />
        <ToyMountainWaterfall position={[-5.95, 0.22, -26.85]} rotationY={0.58} scale={1.0} />
        <ToyMountainWaterfall position={[5.95, 0.22, -35.6]} rotationY={-0.58} scale={0.98} />

        {/* --- ANIMATED GLOSSY PUDDLES --- */}
        <AnimatedPuddle position={[2.85, 0.34, -10.35]} scale={0.95} onTapProp={onTapProp} />
        <AnimatedPuddle position={[-2.9, 0.34, -19.25]} scale={0.92} onTapProp={onTapProp} />
        <AnimatedPuddle position={[2.9, 0.34, -27.25]} scale={0.96} onTapProp={onTapProp} />
        <AnimatedPuddle position={[-2.95, 0.34, -36.1]} scale={0.92} onTapProp={onTapProp} />

        {/* --- ANIMATED MEADOW CRITTERS (BUNNIES & BUTTERFLIES) --- */}
        <AnimatedMeadowCritter kind="butterfly" position={[-2.2, 0.4, -7.2]} color="#fb7185" onTapProp={onTapProp} />
        <AnimatedMeadowCritter kind="bunny" position={[-3.35, 0.34, -13.6]} color="#fef3c7" onTapProp={onTapProp} />
        <AnimatedMeadowCritter kind="butterfly" position={[2.4, 0.4, -18.2]} color="#facc15" onTapProp={onTapProp} />
        <AnimatedMeadowCritter kind="bunny" position={[3.2, 0.34, -21.9]} color="#fde68a" onTapProp={onTapProp} />
        <AnimatedMeadowCritter kind="butterfly" position={[-2.5, 0.4, -27.5]} color="#38bdf8" onTapProp={onTapProp} />
        <AnimatedMeadowCritter kind="bunny" position={[-3.35, 0.34, -38.6]} color="#f8fafc" onTapProp={onTapProp} />

        {/* --- FRAMING VALLEY TREES --- */}
        <BackdropTree position={[-5.75, 0.25, -7.8]} scale={1.05} foliageColor="#65a30d" />
        <BackdropTree position={[5.75, 0.25, -7.4]} scale={1.1} foliageColor="#84cc16" />
        <BackdropTree position={[-5.85, 0.25, -13.2]} scale={1.1} foliageColor="#4d7c0f" />
        <BackdropTree position={[5.85, 0.25, -14.8]} scale={1.05} foliageColor="#65a30d" />
        <BackdropTree position={[-5.8, 0.25, -20.2]} scale={1.12} foliageColor="#65a30d" />
        <BackdropTree position={[5.8, 0.25, -20.8]} scale={1.08} foliageColor="#84cc16" />
        <BackdropTree position={[-5.85, 0.25, -29.2]} scale={1.12} foliageColor="#65a30d" />
        <BackdropTree position={[5.85, 0.25, -31.0]} scale={1.1} foliageColor="#84cc16" />
        <BackdropTree position={[-5.8, 0.25, -38.8]} scale={1.12} foliageColor="#4d7c0f" />
        <BackdropTree position={[5.8, 0.25, -40.2]} scale={1.08} foliageColor="#65a30d" />
      </group>

      {/* Distant muted horizon hills */}
      <group ref={hillsRef}>
        <mesh position={[-9.5, 0.3, -46.5]} scale={[1.8, 0.5, 1.0]}>
          <sphereGeometry args={[4.5, 16, 10]} />
          <meshStandardMaterial color="#84cc16" roughness={0.92} />
        </mesh>
        <mesh position={[8.5, 0.4, -47.5]} scale={[2.0, 0.6, 1.0]}>
          <sphereGeometry args={[4.8, 16, 10]} />
          <meshStandardMaterial color="#65a30d" roughness={0.92} />
        </mesh>
      </group>
    </group>
  );
}

export interface HelperRingMarker {
  id: BotId;
  pos: Vec3Tuple;
  hasMission: boolean;
  onEnter: () => void;
}

export interface MainQuestAreaMarker {
  pos: Vec3Tuple;
  onEnter: () => void;
}

/**
 * Hexagonal world overlay:
 * - Full grid lines remain hidden by default and only appear in edit/debug mode.
 * - During movement, only the current and next directional hex cells gently light up.
 * - Unlocked helper avatars sit on a dark-teal hex ringed by 6 yellow interaction hex cells.
 * - The active Main Quest Area renders a glowing teal hex cluster; repaired zones show a warm golden meadow glow.
 */
export function HexGridBoard({
  showEditGrid,
  enabled,
  pipPosRef,
  moveDirRef,
  activeHelpers,
  activeQuestArea,
  repairedZones,
}: {
  showEditGrid: boolean;
  enabled: boolean;
  pipPosRef: React.MutableRefObject<Vec3Tuple>;
  moveDirRef: React.MutableRefObject<{ x: number; z: number }>;
  activeHelpers: HelperRingMarker[];
  activeQuestArea: MainQuestAreaMarker | null;
  repairedZones: Vec3Tuple[];
}) {
  const dirGroup1Ref = useRef<THREE.Group>(null);
  const dirFill1MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const dirRim1MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const dirGroup2Ref = useRef<THREE.Group>(null);
  const dirFill2MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const dirRim2MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const dirAlphaRef = useRef(0);
  const questPulseRef = useRef<THREE.Group>(null);
  const helperRingsRef = useRef<THREE.Group>(null);

  const gridGeo = useMemo(() => {
    const centers = [
      ...generateMeadowHexCenters(0, 0.368, 3.25, HEX_RADIUS, 3.6, 2.55),
      ...generateMeadowHexCenters(0, 0.335, -24.5, HEX_RADIUS, 5.95, 18.8),
    ];

    const positions: number[] = [];
    for (const [cx, cy, cz] of centers) {
      for (let i = 0; i < 6; i++) {
        const a0 = (Math.PI / 3) * i + Math.PI / 6;
        const a1 = (Math.PI / 3) * ((i + 1) % 6) + Math.PI / 6;
        positions.push(
          cx + Math.cos(a0) * (HEX_RADIUS * 0.96),
          cy,
          cz + Math.sin(a0) * (HEX_RADIUS * 0.96),
          cx + Math.cos(a1) * (HEX_RADIUS * 0.96),
          cy,
          cz + Math.sin(a1) * (HEX_RADIUS * 0.96),
        );
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  }, []);

  const activeQuestCluster = useMemo(() => {
    if (!activeQuestArea) return null;
    const ring1 = getHexRingCenters(activeQuestArea.pos, 0.72);
    return {
      center: activeQuestArea.pos,
      ring1,
    };
  }, [activeQuestArea]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    // Directional movement hex highlight (ONLY visible in edit/debug mode while moving)
    const dir = moveDirRef.current;
    const mag = Math.hypot(dir.x, dir.z);
    const moving = showEditGrid && enabled && mag > 0.08;
    dirAlphaRef.current = THREE.MathUtils.damp(
      dirAlphaRef.current,
      moving ? 1 : 0,
      moving ? 12 : 8,
      delta,
    );
    const alpha = dirAlphaRef.current;

    if (dirGroup1Ref.current && dirGroup2Ref.current) {
      if (!showEditGrid || alpha < 0.02) {
        dirGroup1Ref.current.visible = false;
        dirGroup2Ref.current.visible = false;
      } else {
        const [px, py, pz] = pipPosRef.current;
        const curHex = worldToNearestHex(px, pz, HEX_RADIUS, [0, py + 0.022, 0]);
        dirGroup1Ref.current.visible = true;
        dirGroup1Ref.current.position.set(curHex.center[0], py + 0.022, curHex.center[2]);

        if (dirFill1MatRef.current) dirFill1MatRef.current.opacity = 0.26 * alpha;
        if (dirRim1MatRef.current) dirRim1MatRef.current.opacity = 0.72 * alpha;

        if (mag > 0.08) {
          const nx = dir.x / mag;
          const nz = dir.z / mag;
          const nextHex = worldToNearestHex(
            px + nx * (HEX_RADIUS * 1.45),
            pz + nz * (HEX_RADIUS * 1.45),
            HEX_RADIUS,
            [0, py + 0.022, 0],
          );
          const sameHex = nextHex.q === curHex.q && nextHex.r === curHex.r;
          dirGroup2Ref.current.visible = !sameHex;
          if (!sameHex) {
            dirGroup2Ref.current.position.set(
              nextHex.center[0],
              py + 0.024,
              nextHex.center[2],
            );
            if (dirFill2MatRef.current) dirFill2MatRef.current.opacity = 0.38 * alpha;
            if (dirRim2MatRef.current) dirRim2MatRef.current.opacity = 0.88 * alpha;
          }
        } else {
          dirGroup2Ref.current.visible = false;
        }
      }
    }

    if (questPulseRef.current) {
      const s = 1 + Math.sin(t * 2.8) * 0.025;
      questPulseRef.current.scale.set(s, 1, s);
    }

    if (helperRingsRef.current) {
      const s = 1 + Math.sin(t * 3.2) * 0.03;
      for (const child of helperRingsRef.current.children) {
        child.scale.set(s, 1, s);
      }
    }
  });

  return (
    <group>
      {/* Full hex grid lines & directional hex cells are ONLY visible in Edit/Debug mode */}
      <lineSegments geometry={gridGeo} visible={showEditGrid}>
        <lineBasicMaterial color="#f7fee7" transparent opacity={0.28} depthWrite={false} />
      </lineSegments>

      <group
        ref={dirGroup1Ref}
        visible={false}
        rotation={[-Math.PI / 2, 0, Math.PI / 6]}
      >
        <mesh>
          <circleGeometry args={[HEX_RADIUS * 0.88, 6]} />
          <meshBasicMaterial
            ref={dirFill1MatRef}
            color="#fef9c3"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
        <mesh>
          <ringGeometry args={[HEX_RADIUS * 0.78, HEX_RADIUS * 0.92, 6]} />
          <meshBasicMaterial
            ref={dirRim1MatRef}
            color="#fde047"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      </group>

      <group
        ref={dirGroup2Ref}
        visible={false}
        rotation={[-Math.PI / 2, 0, Math.PI / 6]}
      >
        <mesh>
          <circleGeometry args={[HEX_RADIUS * 0.9, 6]} />
          <meshBasicMaterial
            ref={dirFill2MatRef}
            color="#bef264"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
        <mesh>
          <ringGeometry args={[HEX_RADIUS * 0.8, HEX_RADIUS * 0.95, 6]} />
          <meshBasicMaterial
            ref={dirRim2MatRef}
            color="#fef08a"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Helper Avatar Interaction Zones: hex markup in edit mode, smooth warm circular aura in normal play */}
      <group ref={helperRingsRef}>
        {activeHelpers.map((helper) => {
          if (!showEditGrid) {
            return (
              <group
                key={`helper-ring-${helper.id}`}
                position={[helper.pos[0], 0.352, helper.pos[2]]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <mesh
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    helper.onEnter();
                  }}
                >
                  <circleGeometry args={[1.45, 32]} />
                  <meshBasicMaterial
                    color={helper.hasMission ? '#fef08a' : '#fef9c3'}
                    transparent
                    opacity={helper.hasMission ? 0.2 : 0.1}
                    depthWrite={false}
                  />
                </mesh>
                <mesh>
                  <ringGeometry args={[1.38, 1.48, 32]} />
                  <meshBasicMaterial
                    color={helper.hasMission ? '#facc15' : '#fde047'}
                    transparent
                    opacity={helper.hasMission ? 0.68 : 0.38}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            );
          }

          const ringCells = getHexRingCenters(helper.pos, 0.62);
          return (
            <group key={`helper-ring-${helper.id}`}>
              <group
                position={[helper.pos[0], 0.355, helper.pos[2]]}
                rotation={[-Math.PI / 2, 0, Math.PI / 6]}
              >
                <mesh
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    helper.onEnter();
                  }}
                >
                  <circleGeometry args={[0.56, 6]} />
                  <meshBasicMaterial
                    color="#0f766e"
                    transparent
                    opacity={0.78}
                    depthWrite={false}
                  />
                </mesh>
                <mesh>
                  <ringGeometry args={[0.49, 0.58, 6]} />
                  <meshBasicMaterial
                    color="#2dd4bf"
                    transparent
                    opacity={0.9}
                    depthWrite={false}
                  />
                </mesh>
              </group>

              {ringCells.map((cellPos, idx) => (
                <group
                  key={`helper-yhex-${helper.id}-${idx}`}
                  position={[cellPos[0], 0.352, cellPos[2]]}
                  rotation={[-Math.PI / 2, 0, Math.PI / 6]}
                >
                  <mesh
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      helper.onEnter();
                    }}
                  >
                    <circleGeometry args={[0.54, 6]} />
                    <meshBasicMaterial
                      color={helper.hasMission ? '#fef08a' : '#fef9c3'}
                      transparent
                      opacity={helper.hasMission ? 0.56 : 0.38}
                      depthWrite={false}
                    />
                  </mesh>
                  <mesh>
                    <ringGeometry args={[0.47, 0.56, 6]} />
                    <meshBasicMaterial
                      color={helper.hasMission ? '#facc15' : '#fde047'}
                      transparent
                      opacity={helper.hasMission ? 0.92 : 0.7}
                      depthWrite={false}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          );
        })}
      </group>

      {/* Main Quest Area: hex markup in edit mode, smooth circular aqua glow in normal play */}
      {activeQuestArea && activeQuestCluster && (
        showEditGrid ? (
          <group
            ref={questPulseRef}
            position={[activeQuestCluster.center[0], 0.35, activeQuestCluster.center[2]]}
          >
            <group rotation={[-Math.PI / 2, 0, Math.PI / 6]}>
              <mesh
                onPointerDown={(e) => {
                  e.stopPropagation();
                  activeQuestArea.onEnter();
                }}
              >
                <circleGeometry args={[0.68, 6]} />
                <meshBasicMaterial
                  color="#99f6e4"
                  transparent
                  opacity={0.34}
                  depthWrite={false}
                />
              </mesh>
              <mesh>
                <ringGeometry args={[0.6, 0.69, 6]} />
                <meshBasicMaterial
                  color="#2dd4bf"
                  transparent
                  opacity={0.82}
                  depthWrite={false}
                />
              </mesh>
            </group>

            {activeQuestCluster.ring1.map((p, idx) => (
              <group
                key={`quest-teal-${idx}`}
                position={[
                  p[0] - activeQuestCluster.center[0],
                  0,
                  p[2] - activeQuestCluster.center[2],
                ]}
                rotation={[-Math.PI / 2, 0, Math.PI / 6]}
              >
                <mesh
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    activeQuestArea.onEnter();
                  }}
                >
                  <circleGeometry args={[0.66, 6]} />
                  <meshBasicMaterial
                    color="#5eead4"
                    transparent
                    opacity={0.32}
                    depthWrite={false}
                  />
                </mesh>
                <mesh>
                  <ringGeometry args={[0.58, 0.67, 6]} />
                  <meshBasicMaterial
                    color="#14b8a6"
                    transparent
                    opacity={0.78}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            ))}
          </group>
        ) : (
          <group
            ref={questPulseRef}
            position={[activeQuestCluster.center[0], 0.35, activeQuestCluster.center[2]]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <mesh
              onPointerDown={(e) => {
                e.stopPropagation();
                activeQuestArea.onEnter();
              }}
            >
              <circleGeometry args={[1.75, 36]} />
              <meshBasicMaterial
                color="#5eead4"
                transparent
                opacity={0.18}
                depthWrite={false}
              />
            </mesh>
            <mesh>
              <ringGeometry args={[1.66, 1.78, 36]} />
              <meshBasicMaterial
                color="#14b8a6"
                transparent
                opacity={0.62}
                depthWrite={false}
              />
            </mesh>
          </group>
        )
      )}

      {/* Repaired Section Glow for completed zones */}
      {repairedZones.map((zonePos, idx) => (
        <group
          key={`repaired-zone-${idx}`}
          position={[zonePos[0], 0.348, zonePos[2]]}
          rotation={[-Math.PI / 2, 0, showEditGrid ? Math.PI / 6 : 0]}
        >
          <mesh>
            <ringGeometry args={[1.42, 1.6, showEditGrid ? 6 : 36]} />
            <meshBasicMaterial
              color="#bef264"
              transparent
              opacity={0.45}
              depthWrite={false}
            />
          </mesh>
          <mesh>
            <ringGeometry args={[1.62, 1.74, showEditGrid ? 6 : 36]} />
            <meshBasicMaterial
              color="#fde047"
              transparent
              opacity={0.38}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
