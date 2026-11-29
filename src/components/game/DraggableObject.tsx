import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RAFT_SCALE } from '../../game/LevelManager';
import type { RaftPieceConfig, SnapZoneConfig, Vec3Tuple } from '../../game/types';
import { GameObject } from './GameObject';
import { RaftPieceMesh } from './ToyMeshes';

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.7);
const _hit = new THREE.Vector3();

export interface DragBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const DEFAULT_DRAG_BOUNDS: DragBounds = {
  minX: -3.0,
  maxX: 3.0,
  minZ: 0.2,
  maxZ: 6.2,
};

interface DraggableObjectProps {
  piece: RaftPieceConfig;
  targetZone: SnapZoneConfig | null;
  snappedZone: SnapZoneConfig | null;
  anchorPosition: Vec3Tuple;
  scaleFactor?: number;
  dragBounds?: DragBounds;
  dragPlaneY?: number;
  enabled: boolean;
  onDragStart: (piece: RaftPieceConfig) => void;
  onDragMove: (piece: RaftPieceConfig, worldPos: Vec3Tuple) => void;
  onDragEnd: (piece: RaftPieceConfig, worldPos: Vec3Tuple) => void;
}

/**
 * Tactile finger-friendly DraggableObject for wooden raft pieces, Area 3 sticks, and Area 4 gears.
 * - Sits on a bright circular touch pad so kids immediately recognize movable toys.
 * - Shows a glowing 3D beaded arc guiding straight to the matching SnapZone while dragging.
 */
export function DraggableObject({
  piece,
  targetZone,
  snappedZone,
  anchorPosition,
  scaleFactor = RAFT_SCALE,
  dragBounds = DEFAULT_DRAG_BOUNDS,
  dragPlaneY = 0.82,
  enabled,
  onDragStart,
  onDragMove,
  onDragEnd,
}: DraggableObjectProps) {
  const { camera, gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Group>(null);
  const guideGroupRef = useRef<THREE.Group>(null);

  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  const grabOffsetRef = useRef<[number, number]>([0, 0]);
  const targetPosRef = useRef<Vec3Tuple>([...piece.startPosition]);
  const currentPosRef = useRef<Vec3Tuple>([...piece.startPosition]);

  const guideBeads = useMemo(() => [0.2, 0.38, 0.56, 0.74, 0.9], []);

  const targetWorldPos = useMemo<Vec3Tuple | null>(() => {
    if (!targetZone) return null;
    return [
      anchorPosition[0] + targetZone.position[0] * scaleFactor,
      anchorPosition[1] + targetZone.position[1] * scaleFactor + 0.35,
      anchorPosition[2] + targetZone.position[2] * scaleFactor,
    ];
  }, [targetZone, anchorPosition, scaleFactor]);

  useEffect(() => {
    if (!snappedZone) {
      targetPosRef.current = [...piece.startPosition];
      if (!draggingRef.current) {
        currentPosRef.current = [...piece.startPosition];
      }
    } else {
      targetPosRef.current = [
        anchorPosition[0] + snappedZone.position[0] * scaleFactor,
        anchorPosition[1] + snappedZone.position[1] * scaleFactor,
        anchorPosition[2] + snappedZone.position[2] * scaleFactor,
      ];
    }
  }, [snappedZone, piece.startPosition, anchorPosition, scaleFactor]);

  const projectToDragPlane = (clientX: number, clientY: number): Vec3Tuple | null => {
    const rect = gl.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, camera);
    _dragPlane.constant = -dragPlaneY;
    if (_raycaster.ray.intersectPlane(_dragPlane, _hit)) {
      return [_hit.x, _hit.y, _hit.z];
    }
    return null;
  };

  useEffect(() => {
    if (!dragging) return;

    const handleMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return;
      const world = projectToDragPlane(ev.clientX, ev.clientY);
      if (!world) return;
      const clampedX = THREE.MathUtils.clamp(
        world[0] - grabOffsetRef.current[0],
        dragBounds.minX,
        dragBounds.maxX,
      );
      const clampedZ = THREE.MathUtils.clamp(
        world[2] - grabOffsetRef.current[1],
        dragBounds.minZ,
        dragBounds.maxZ,
      );
      targetPosRef.current = [clampedX, dragPlaneY, clampedZ];
      onDragMove(piece, targetPosRef.current);
    };

    const handleUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      setDragging(false);

      const dropPos = targetPosRef.current;
      targetPosRef.current = [...piece.startPosition];
      onDragEnd(piece, dropPos);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragging, piece, dragBounds, dragPlaneY, onDragMove, onDragEnd]);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current || snappedZone) return;
    const t = clock.getElapsedTime();

    const speed = draggingRef.current ? 28 : 12;
    const alpha = 1 - Math.exp(-speed * delta);
    currentPosRef.current[0] +=
      (targetPosRef.current[0] - currentPosRef.current[0]) * alpha;
    currentPosRef.current[1] +=
      (targetPosRef.current[1] - currentPosRef.current[1]) * alpha;
    currentPosRef.current[2] +=
      (targetPosRef.current[2] - currentPosRef.current[2]) * alpha;

    const bob = draggingRef.current
      ? 0
      : Math.sin(t * 2.5 + piece.startPosition[0] * 1.3) * 0.045;

    groupRef.current.position.set(
      currentPosRef.current[0],
      currentPosRef.current[1] + bob,
      currentPosRef.current[2],
    );

    const targetRotY = draggingRef.current
      ? (targetZone?.rotation[1] ?? piece.startRotation[1])
      : piece.startRotation[1];
    groupRef.current.rotation.y = THREE.MathUtils.damp(
      groupRef.current.rotation.y,
      targetRotY,
      10,
      delta,
    );

    const targetScale = draggingRef.current ? scaleFactor * 1.08 : scaleFactor;
    const nextScale = THREE.MathUtils.damp(
      groupRef.current.scale.x,
      targetScale,
      12,
      delta,
    );
    groupRef.current.scale.setScalar(nextScale);

    if (haloRef.current) {
      haloRef.current.visible = !draggingRef.current;
      const pulse = 1 + Math.sin(t * 3.0 + piece.startPosition[0]) * 0.07;
      haloRef.current.scale.set(pulse, pulse, 1);
    }

    // Animate curved guide beads from dragged piece -> target SnapZone
    if (guideGroupRef.current && targetWorldPos) {
      guideGroupRef.current.visible = draggingRef.current;
      if (draggingRef.current) {
        const children = guideGroupRef.current.children;
        for (let i = 0; i < guideBeads.length; i++) {
          const bead = children[i] as THREE.Mesh;
          const u = (guideBeads[i] + (t * 0.55) % 0.18) % 1;
          const bx = THREE.MathUtils.lerp(
            currentPosRef.current[0],
            targetWorldPos[0],
            u,
          );
          const bz = THREE.MathUtils.lerp(
            currentPosRef.current[2],
            targetWorldPos[2],
            u,
          );
          const by =
            THREE.MathUtils.lerp(
              currentPosRef.current[1] + 0.35,
              targetWorldPos[1],
              u,
            ) +
            Math.sin(u * Math.PI) * 0.65;
          bead.position.set(bx, by, bz);
        }
      }
    }
  });

  if (snappedZone) return null;

  const handlePointerDown = (e: {
    stopPropagation: () => void;
    clientX?: number;
    clientY?: number;
    nativeEvent?: PointerEvent;
  }) => {
    if (!enabled || snappedZone) return;
    e.stopPropagation();

    const clientX = e.nativeEvent?.clientX ?? e.clientX ?? 0;
    const clientY = e.nativeEvent?.clientY ?? e.clientY ?? 0;
    const world = projectToDragPlane(clientX, clientY);
    if (world) {
      grabOffsetRef.current = [
        world[0] - currentPosRef.current[0],
        world[2] - currentPosRef.current[2],
      ];
    } else {
      grabOffsetRef.current = [0, 0];
    }

    draggingRef.current = true;
    setDragging(true);
    targetPosRef.current = [
      currentPosRef.current[0],
      dragPlaneY,
      currentPosRef.current[2],
    ];
    onDragStart(piece);
  };

  return (
    <>
      <group
        ref={groupRef}
        position={piece.startPosition}
        rotation={piece.startRotation}
        scale={scaleFactor}
      >
        {/* Soft subtle ground highlight under movable toys */}
        <group ref={haloRef} position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh>
            <circleGeometry args={[0.48, 24]} />
            <meshBasicMaterial
              color="#fffbeb"
              transparent
              opacity={0.18}
              depthWrite={false}
            />
          </mesh>
        </group>

        <GameObject
          assetKey={piece.assetKey}
          colliderSize={piece.colliderSize}
          onPointerDown={handlePointerDown}
          fallback={<RaftPieceMesh kind={piece.kind} />}
        />
      </group>

      {/* Curved 3D guide beads pointing straight to the matching SnapZone while dragging */}
      <group ref={guideGroupRef} visible={false}>
        {guideBeads.map((_, idx) => (
          <mesh key={`bead-${idx}`}>
            <sphereGeometry args={[0.09, 10, 10]} />
            <meshBasicMaterial color={piece.tintColor} transparent opacity={0.9} />
          </mesh>
        ))}
      </group>
    </>
  );
}
