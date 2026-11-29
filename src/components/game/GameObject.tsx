import { useEffect, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { AssetLoader, type LoadedModelInstance } from '../../game/AssetLoader';
import type { Vec3Tuple } from '../../game/types';

export interface GameObjectProps {
  assetKey: string;
  position?: Vec3Tuple;
  rotation?: Vec3Tuple;
  scale?: Vec3Tuple | number;
  colliderSize?: Vec3Tuple;
  onPointerDown?: (e: THREE.Event & { stopPropagation: () => void; clientX?: number; clientY?: number; nativeEvent?: PointerEvent }) => void;
  fallback: ReactNode;
  children?: ReactNode;
}

/**
 * Reusable 3D GameObject wrapper.
 * - Loads an external GLB via AssetLoader when configured in `assetConfig.ts`.
 * - Falls back seamlessly to the procedural Three.js toy mesh.
 * - Keeps visual meshes strictly separated from optional simplified interaction colliders.
 */
export function GameObject({
  assetKey,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  colliderSize,
  onPointerDown,
  fallback,
  children,
}: GameObjectProps) {
  const [loadedModel, setLoadedModel] = useState<LoadedModelInstance | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    AssetLoader.loadGLTF(assetKey).then((instance) => {
      if (active && instance) {
        setLoadedModel(instance);
      }
    });
    return () => {
      active = false;
    };
  }, [assetKey]);

  const scaleTuple: Vec3Tuple =
    typeof scale === 'number' ? [scale, scale, scale] : scale;

  return (
    <group position={position} rotation={rotation} scale={scaleTuple}>
      {/* Visual mesh layer */}
      <group>
        {loadedModel ? <primitive object={loadedModel.scene} /> : fallback}
      </group>

      {/* Simplified invisible collider proxy (separate from visual geometry) */}
      {colliderSize && (
        <mesh
          position={[0, colliderSize[1] * 0.45, 0]}
          onPointerDown={onPointerDown as never}
        >
          <boxGeometry args={colliderSize} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}

      {children}
    </group>
  );
}
