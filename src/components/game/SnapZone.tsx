import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RaftPieceKind, SnapZoneConfig } from '../../game/types';

interface SnapZoneProps {
  zone: SnapZoneConfig;
  occupied: boolean;
  activeDraggingKind: RaftPieceKind | null;
  isHovered: boolean;
}

/**
 * Storybook translucent slot indicator.
 * Subtle ivory silhouettes at rest, lighting up warmly when the matching toy piece is dragged nearby.
 */
export function SnapZone({
  zone,
  occupied,
  activeDraggingKind,
  isHovered,
}: SnapZoneProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const ghostRef = useRef<THREE.Mesh>(null);
  const isMatching = activeDraggingKind === zone.acceptsKind;

  useFrame(({ clock }) => {
    if (occupied) return;
    const t = clock.getElapsedTime();

    if (ringRef.current) {
      const pulse = isHovered
        ? 1.14 + Math.sin(t * 10) * 0.08
        : isMatching
          ? 1.05 + Math.sin(t * 6) * 0.07
          : 0.98 + Math.sin(t * 2.4) * 0.03;
      ringRef.current.scale.setScalar(pulse);
    }

    if (ghostRef.current) {
      const mat = ghostRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = isHovered ? 0.72 : isMatching ? 0.54 : 0.28;
    }
  });

  if (occupied) return null;

  const isPlank = zone.acceptsKind === 'leftLog' || zone.acceptsKind === 'rightLog';
  const isMast = zone.acceptsKind === 'sailMast';
  const isStick =
    zone.acceptsKind === 'stickLeft' ||
    zone.acceptsKind === 'stickRight' ||
    zone.acceptsKind === 'stickCross';
  const isBSpine = zone.acceptsKind === 'bSpine';
  const isBTop = zone.acceptsKind === 'bTopLoop';
  const isBBot = zone.acceptsKind === 'bBotLoop';
  const isCMid = zone.acceptsKind === 'cMidArc';
  const isCArm = zone.acceptsKind === 'cTopArc' || zone.acceptsKind === 'cBotArc';
  const isDSpine = zone.acceptsKind === 'dSpine';
  const isDCurve =
    zone.acceptsKind === 'dTopCurve' || zone.acceptsKind === 'dBotCurve';
  const isGear =
    zone.acceptsKind === 'gearCoral' ||
    zone.acceptsKind === 'gearGold' ||
    zone.acceptsKind === 'gearSky';
  const stickLen = zone.acceptsKind === 'stickCross' ? 1.15 : 2.1;

  return (
    <group position={zone.position} rotation={zone.rotation}>
      {/* Subtle ring marker */}
      <mesh
        ref={ringRef}
        position={[0, isMast ? 0.16 : isGear ? 0.18 : 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry
          args={[
            isMast ? 0.26 : isGear ? 0.46 : isStick ? 0.24 : 0.34,
            isMast ? 0.38 : isGear ? 0.6 : isStick ? 0.36 : 0.48,
            24,
          ]}
        />
        <meshBasicMaterial
          color={isHovered ? '#fde047' : isMatching ? zone.highlightColor : '#fffbeb'}
          transparent
          opacity={isHovered ? 0.95 : isMatching ? 0.78 : isPlank ? 0.12 : 0.22}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Clean translucent storybook silhouette */}
      <mesh
        ref={ghostRef}
        position={[
          isBTop || isBBot ? -0.22 : 0,
          isMast ? 0.62 : isGear ? 0.18 : isPlank ? 0 : 0.14,
          0,
        ]}
        rotation={
          isStick
            ? [Math.PI / 2, 0, 0]
            : isBTop || isBBot
              ? [Math.PI / 2, 0, -Math.PI / 2]
              : zone.acceptsKind === 'cTopArc'
                ? [0, 0.28, 0]
                : zone.acceptsKind === 'cBotArc'
                  ? [0, -0.28, 0]
                  : zone.acceptsKind === 'dTopCurve'
                    ? [0, -0.45, 0]
                    : zone.acceptsKind === 'dBotCurve'
                      ? [0, 0.45, 0]
                      : [0, 0, 0]
        }
      >
        {isPlank ? (
          <boxGeometry args={[1.64, 0.1, 0.36]} />
        ) : isStick ? (
          <cylinderGeometry args={[0.16, 0.17, stickLen, 14]} />
        ) : isBSpine || isDSpine ? (
          <boxGeometry args={[0.34, 0.2, 2.02]} />
        ) : isBTop ? (
          <torusGeometry args={[0.44, 0.14, 10, 18, Math.PI]} />
        ) : isBBot ? (
          <torusGeometry args={[0.48, 0.14, 10, 18, Math.PI]} />
        ) : isCMid ? (
          <boxGeometry args={[0.34, 0.2, 1.24]} />
        ) : isCArm ? (
          <boxGeometry args={[1.18, 0.2, 0.34]} />
        ) : isDCurve ? (
          <boxGeometry args={[1.18, 0.2, 0.34]} />
        ) : isGear ? (
          <cylinderGeometry args={[0.45, 0.47, 0.18, 20]} />
        ) : isMast ? (
          <cylinderGeometry args={[0.075, 0.26, 1.12, 12]} />
        ) : (
          <boxGeometry args={[1.56, 0.14, 1.04]} />
        )}
        <meshStandardMaterial
          color={isHovered || isMatching ? zone.highlightColor : '#fffbeb'}
          emissive={isHovered || isMatching ? zone.highlightColor : '#fef3c7'}
          emissiveIntensity={isHovered ? 0.55 : isMatching ? 0.32 : 0.1}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
