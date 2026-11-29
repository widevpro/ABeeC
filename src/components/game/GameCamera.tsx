import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { GamePhase, Vec3Tuple } from '../../game/types';

const _lookTarget = new THREE.Vector3(0, 0.25, 1.45);
const _desiredTarget = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();

interface GameCameraProps {
  phase: GamePhase;
  freeRoam: boolean;
  raftZRef: React.MutableRefObject<number>;
  cameraFocusRef: React.MutableRefObject<{ x: number; z: number } | null>;
  pipPosRef: React.MutableRefObject<Vec3Tuple>;
}

/**
 * Tight, fixed-zoom non-rotatable 2.5D Orthographic Camera.
 * Tuned for portrait mobile screens (390x844), smoothly following Pip across
 * unlocked Alphabet Valley zones while keeping active puzzles cleanly centered.
 */
export function GameCamera({
  phase,
  freeRoam,
  raftZRef,
  cameraFocusRef,
  pipPosRef,
}: GameCameraProps) {
  const { camera, size } = useThree();
  const frustumWidthRef = useRef(5.38);
  const frustumHeightRef = useRef(9.6);

  useFrame((_, delta) => {
    const ortho = camera as THREE.OrthographicCamera;
    if (!ortho.isOrthographicCamera) return;

    const aspect = Math.max(0.35, size.width / Math.max(1, size.height));

    let minW = 5.38;
    let minH = 9.6;
    let targetX = 0;
    let targetY = 0.25;
    let targetZ = 1.45;
    let camOffsetX = 0.55;
    let camOffsetY = 10.2;
    let camOffsetZ = 7.6;

    if (phase === 'launching' || phase === 'crossing') {
      minW = 5.55;
      minH = 10.2;
      const clampedRaftZ = THREE.MathUtils.clamp(raftZRef.current, -5.85, 0.15);
      targetZ = THREE.MathUtils.lerp(-3.15, clampedRaftZ * 0.42 - 1.9, 0.45);
      camOffsetX = 0.65;
      camOffsetY = 10.4;
      camOffsetZ = 8.0;
    } else if (freeRoam) {
      const focusX = cameraFocusRef.current?.x ?? pipPosRef.current[0];
      const focusZ = cameraFocusRef.current?.z ?? pipPosRef.current[2];
      minW = 6.35;
      minH = 11.2;
      targetY = 0.36;
      targetX = THREE.MathUtils.clamp(focusX * 0.46, -2.2, 2.2);
      targetZ = focusZ;
      camOffsetX = 0.7;
      camOffsetY = 10.6;
      camOffsetZ = 8.2;
    } else if (phase === 'stageComplete') {
      const focusX = cameraFocusRef.current?.x ?? pipPosRef.current[0];
      const focusZ = cameraFocusRef.current?.z ?? pipPosRef.current[2];
      minW = 5.95;
      minH = 10.4;
      targetY = 0.42;
      targetX = THREE.MathUtils.clamp(focusX * 0.35, -1.6, 1.6);
      targetZ = focusZ;
      camOffsetX = 0.65;
      camOffsetY = 10.2;
      camOffsetZ = 7.9;
    } else if (phase === 'building' || phase === 'raftReady') {
      minW = phase === 'raftReady' ? 5.35 : 5.38;
      minH = phase === 'raftReady' ? 9.4 : 9.6;
      targetY = 0.25;
      targetZ = phase === 'raftReady' ? 1.35 : 1.45;
      camOffsetX = 0.55;
      camOffsetY = phase === 'raftReady' ? 10.0 : 10.2;
      camOffsetZ = phase === 'raftReady' ? 7.5 : 7.6;
    } else {
      // Unlocked Alphabet Valley: follow cameraFocusRef (Pip exploring or active zone puzzle)
      minW = phase === 'celebrating' ? 5.9 : 5.55;
      minH = phase === 'celebrating' ? 10.4 : 9.9;
      targetY = phase === 'celebrating' ? 0.48 : 0.36;
      camOffsetX = 0.65;
      camOffsetY = phase === 'celebrating' ? 10.1 : 10.2;
      camOffsetZ = phase === 'celebrating' ? 8.0 : 7.8;

      if (cameraFocusRef.current) {
        targetX = THREE.MathUtils.clamp(cameraFocusRef.current.x * 0.28, -1.5, 1.5);
        targetZ = cameraFocusRef.current.z;
      } else if (
        phase === 'zoneA_letter' ||
        phase === 'zoneA_helper' ||
        phase === 'zoneA_quest'
      ) {
        targetZ = phase === 'zoneA_quest' ? -13.6 : -12.0;
      } else if (phase === 'zoneB_letter' || phase === 'zoneB_helper') {
        targetZ = -18.7;
      } else if (phase === 'zoneB_quest') {
        targetZ = -21.3;
      } else if (
        phase === 'zoneC_letter' ||
        phase === 'zoneC_helper' ||
        phase === 'zoneC_quest'
      ) {
        targetZ = phase === 'zoneC_quest' ? -29.2 : -27.8;
      } else if (phase === 'zoneD_letter' || phase === 'zoneD_helper') {
        targetZ = -35.8;
      } else {
        targetZ = phase === 'celebrating' ? -39.5 : -39.2;
      }
    }

    frustumWidthRef.current = THREE.MathUtils.damp(
      frustumWidthRef.current,
      minW,
      4.5,
      delta,
    );
    frustumHeightRef.current = THREE.MathUtils.damp(
      frustumHeightRef.current,
      minH,
      4.5,
      delta,
    );

    const visibleWidth = Math.max(
      frustumWidthRef.current,
      frustumHeightRef.current * aspect,
    );
    const visibleHeight = visibleWidth / aspect;

    ortho.left = -visibleWidth / 2;
    ortho.right = visibleWidth / 2;
    ortho.top = visibleHeight / 2;
    ortho.bottom = -visibleHeight / 2;
    ortho.zoom = 1;
    ortho.near = 0.1;
    ortho.far = 90;
    ortho.updateProjectionMatrix();

    _desiredTarget.set(targetX, targetY, targetZ);
    const tLerp = 1 - Math.exp(-4.5 * delta);
    _lookTarget.lerp(_desiredTarget, tLerp);

    _desiredPos.set(
      _lookTarget.x + camOffsetX,
      _lookTarget.y + camOffsetY,
      _lookTarget.z + camOffsetZ,
    );
    ortho.position.lerp(_desiredPos, tLerp);
    ortho.lookAt(_lookTarget);
  });

  return null;
}
