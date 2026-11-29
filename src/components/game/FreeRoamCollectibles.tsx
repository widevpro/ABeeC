import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { DynamicCollectible } from '../../game/WorldDirector';

function CollectibleMesh({ item, onCollect }: { item: DynamicCollectible; onCollect: (item: DynamicCollectible) => void }) {
  const ref = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.rotation.y = t * 1.8 + item.position[0];
    ref.current.position.y = item.position[1] + Math.sin(t * 3.2 + item.position[2]) * 0.08;
  });

  return (
    <group
      ref={ref}
      position={item.position}
      onPointerDown={(e) => {
        e.stopPropagation();
        onCollect(item);
      }}
    >
      <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[item.missionId ? 0.34 : 0.28, item.missionId ? 0.48 : 0.38, 22]} />
        <meshBasicMaterial
          color={item.missionId ? '#fde047' : item.color}
          transparent
          opacity={item.missionId ? 0.92 : 0.55}
          depthWrite={false}
        />
      </mesh>
      {item.kind === 'star' ? (
        <group>
          <mesh rotation={[0.25, 0.4, 0]} castShadow>
            <octahedronGeometry args={[0.25, 0]} />
            <meshStandardMaterial
              color={item.color}
              emissive={item.color}
              emissiveIntensity={0.35}
              roughness={0.22}
              metalness={0.5}
            />
          </mesh>
          <mesh rotation={[0.25, 1.18, 0]} castShadow>
            <octahedronGeometry args={[0.22, 0]} />
            <meshStandardMaterial color="#fef08a" roughness={0.25} metalness={0.45} />
          </mesh>
        </group>
      ) : item.kind === 'gem' ? (
        <mesh castShadow>
          <dodecahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color={item.color}
            emissive={item.color}
            emissiveIntensity={0.3}
            roughness={0.18}
            metalness={0.4}
          />
        </mesh>
      ) : (
        <group>
          <mesh castShadow>
            <sphereGeometry args={[0.19, 12, 10]} />
            <meshStandardMaterial color={item.color} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.14, 0]} castShadow>
            <sphereGeometry args={[0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color="#78350f" roughness={0.75} />
          </mesh>
        </group>
      )}
      <mesh>
        <sphereGeometry args={[0.55, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Renders dynamic Free Roam collectibles streamed in by WorldDirector.
 */
export function FreeRoamCollectibles({
  items,
  onCollect,
}: {
  items: DynamicCollectible[];
  onCollect: (item: DynamicCollectible) => void;
}) {
  return (
    <group>
      {items.map((item) => (
        <CollectibleMesh key={item.id} item={item} onCollect={onCollect} />
      ))}
    </group>
  );
}
