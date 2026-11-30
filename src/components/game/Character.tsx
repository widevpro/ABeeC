import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AssetLoader, type LoadedModelInstance } from '../../game/AssetLoader';
import { PipRig } from '../../game/pipRig';
import type { CharacterMood, Vec3Tuple } from '../../game/types';

interface CharacterProps {
  position: Vec3Tuple;
  livePosRef?: React.MutableRefObject<Vec3Tuple | null>;
  liveRotYRef?: React.MutableRefObject<number>;
  rotationY?: number;
  mood: CharacterMood;
  hopProgressRef?: React.MutableRefObject<number>;
  hopFrom?: Vec3Tuple;
  hopTo?: Vec3Tuple;
  /** How Pip travels a hopFrom -> hopTo route: steps on the ground or a jump. */
  hopStyle?: 'walk' | 'hop';
}

/** Turns `current` toward `target` (radians) along the shortest way, frame-rate independent. */
function dampAngle(current: number, target: number, sharpness: number, delta: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * (1 - Math.exp(-sharpness * delta));
}

/**
 * Cute expressive wooden/felt toy explorer character ("Pip").
 * Supports optional external GLB + AnimationMixer clips with seamless procedural toy fallback.
 */
export function Character({
  position,
  livePosRef,
  liveRotYRef,
  rotationY = 0,
  mood,
  hopProgressRef,
  hopFrom,
  hopTo,
  hopStyle = 'hop',
}: CharacterProps) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Group>(null);
  // Body of the GLB model (Pip): it has no animation clips, so it bobs, sways and leans
  // in code, mirroring the procedural toy's moods below.
  const glbBodyRef = useRef<THREE.Group>(null);
  // Rigged Pip: bones posed in code every frame (walk steps, jump, dance...).
  const rigRef = useRef<PipRig | null>(null);
  const lastPosRef = useRef<THREE.Vector3 | null>(null);
  const speedRef = useRef(0);

  const [glbInstance, setGlbInstance] = useState<LoadedModelInstance | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    AssetLoader.loadGLTF('character_explorer').then((inst) => {
      if (active && inst) setGlbInstance(inst);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    rigRef.current = glbInstance ? PipRig.create(glbInstance.scene) : null;
  }, [glbInstance]);

  useEffect(() => {
    if (!glbInstance) return;
    const anims = glbInstance.descriptor.animations;
    if (mood === 'hopping' || mood === 'excited') {
      AssetLoader.playClipByName(glbInstance, anims?.jump, THREE.LoopOnce);
    } else if (mood === 'dancing') {
      AssetLoader.playClipByName(glbInstance, anims?.dance, THREE.LoopRepeat);
    } else if (mood === 'sailing') {
      AssetLoader.playClipByName(glbInstance, anims?.balance, THREE.LoopRepeat);
    } else {
      AssetLoader.playClipByName(glbInstance, anims?.idle, THREE.LoopRepeat);
    }
  }, [glbInstance, mood]);

  useFrame(({ clock }, delta) => {
    if (glbInstance?.mixer) {
      glbInstance.mixer.update(delta);
    }

    const t = clock.getElapsedTime();
    if (!rootRef.current) return;

    // Position interpolation during hop transitions or live free-roam movement
    if (mood === 'hopping' && hopFrom && hopTo) {
      const p = THREE.MathUtils.clamp(hopProgressRef?.current ?? 0, 0, 1);
      const x = THREE.MathUtils.lerp(hopFrom[0], hopTo[0], p);
      const z = THREE.MathUtils.lerp(hopFrom[2], hopTo[2], p);
      const baseY = THREE.MathUtils.lerp(hopFrom[1], hopTo[1], p);
      const dist = Math.hypot(hopTo[0] - hopFrom[0], hopTo[2] - hopFrom[2]);
      const arcHeight =
        hopStyle === 'walk' ? 0 : Math.min(1.2, 0.32 + dist * 0.16);
      const arcY = Math.sin(p * Math.PI) * arcHeight;
      rootRef.current.position.set(x, baseY + arcY, z);
      if (dist > 0.05) {
        const heading = Math.atan2(hopTo[0] - hopFrom[0], hopTo[2] - hopFrom[2]);
        rootRef.current.rotation.y = dampAngle(
          rootRef.current.rotation.y,
          heading,
          14,
          delta,
        );
      }
    } else if (livePosRef?.current) {
      rootRef.current.position.set(
        livePosRef.current[0],
        livePosRef.current[1],
        livePosRef.current[2],
      );
      const targetRot = liveRotYRef?.current ?? rotationY;
      const curY = rootRef.current.rotation.y;
      const diff = Math.atan2(
        Math.sin(targetRot - curY),
        Math.cos(targetRot - curY),
      );
      rootRef.current.rotation.y = curY + diff * (1 - Math.exp(-12 * delta));
    } else {
      rootRef.current.position.set(position[0], position[1], position[2]);
      rootRef.current.rotation.y = THREE.MathUtils.damp(
        rootRef.current.rotation.y,
        rotationY,
        8,
        delta,
      );
    }

    // Ground speed from how far the root actually moved this frame (drives the steps).
    const pos = rootRef.current.position;
    if (lastPosRef.current && delta > 0) {
      const moved = Math.hypot(
        pos.x - lastPosRef.current.x,
        pos.z - lastPosRef.current.z,
      );
      const instant = moved > 2 ? 0 : moved / delta; // ignore teleports
      speedRef.current = THREE.MathUtils.damp(speedRef.current, instant, 12, delta);
      lastPosRef.current.copy(pos);
    } else {
      lastPosRef.current = pos.clone();
    }

    const glbBody = glbBodyRef.current;
    const rig = rigRef.current;
    if (glbBody && rig) {
      const jumping = mood === 'hopping' && hopStyle === 'hop' && !!hopFrom && !!hopTo;
      rig.update({
        mood,
        time: t,
        delta: Math.min(delta, 0.05),
        speed: speedRef.current,
        walking:
          mood === 'walking' || (mood === 'hopping' && hopStyle === 'walk'),
        hopProgress: jumping
          ? THREE.MathUtils.clamp(hopProgressRef?.current ?? 0, 0, 1)
          : null,
      });
      glbBody.rotation.set(0, 0, 0);
      glbBody.position.y = rig.bodyOffsetY;
      return;
    }
    if (glbBody) {
      let y = Math.sin(t * 2.6) * 0.03;
      let rotY = Math.sin(t * 1.2) * 0.12;
      let rotZ = 0;
      let rotX = 0;
      if (mood === 'dancing') {
        y = Math.abs(Math.sin(t * 7.5)) * 0.28;
        rotY = Math.sin(t * 3.8) * 0.55;
        rotZ = Math.sin(t * 7.5) * 0.12;
      } else if (mood === 'walking') {
        y = Math.abs(Math.sin(t * 12)) * 0.1;
        rotY = Math.sin(t * 12) * 0.08;
        rotZ = Math.sin(t * 12) * 0.07;
        rotX = 0.08;
      } else if (mood === 'excited') {
        y = Math.abs(Math.sin(t * 9)) * 0.2;
        rotY = 0;
        rotZ = Math.sin(t * 9) * 0.08;
      } else if (mood === 'bumping') {
        y = Math.abs(Math.sin(t * 11)) * 0.15;
        rotY = 0;
        rotZ = Math.sin(t * 14) * 0.2;
      } else if (mood === 'sailing') {
        y = Math.sin(t * 3.2) * 0.04;
        rotY = 0;
        rotZ = Math.sin(t * 2.2) * 0.06;
      } else if (mood === 'hopping') {
        y = 0;
        rotY = 0;
        rotX = 0.12;
      }
      glbBody.position.y = y;
      glbBody.rotation.set(rotX, rotY, rotZ);
      return;
    }

    if (!bodyRef.current || !leftArmRef.current || !rightArmRef.current || !headRef.current) {
      return;
    }

    if (mood === 'dancing') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 7.5)) * 0.28;
      bodyRef.current.rotation.y = Math.sin(t * 3.8) * 0.55;
      bodyRef.current.rotation.z = Math.sin(t * 7.5) * 0.12;
      leftArmRef.current.rotation.z = 2.1 + Math.sin(t * 10) * 0.45;
      rightArmRef.current.rotation.z = -2.1 - Math.sin(t * 10) * 0.45;
      headRef.current.rotation.z = Math.sin(t * 5) * 0.12;
    } else if (mood === 'walking') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 12)) * 0.12;
      bodyRef.current.rotation.y = Math.sin(t * 12) * 0.08;
      bodyRef.current.rotation.z = Math.sin(t * 12) * 0.06;
      leftArmRef.current.rotation.z = 0.8 + Math.sin(t * 12) * 0.5;
      rightArmRef.current.rotation.z = -0.8 + Math.sin(t * 12) * 0.5;
      headRef.current.rotation.z = Math.sin(t * 6) * 0.04;
    } else if (mood === 'excited') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 9)) * 0.2;
      bodyRef.current.rotation.y = 0;
      bodyRef.current.rotation.z = Math.sin(t * 9) * 0.08;
      leftArmRef.current.rotation.z = 1.8 + Math.sin(t * 12) * 0.3;
      rightArmRef.current.rotation.z = -1.8 - Math.sin(t * 12) * 0.3;
      headRef.current.rotation.z = 0;
    } else if (mood === 'bumping') {
      bodyRef.current.position.y = Math.abs(Math.sin(t * 11)) * 0.15;
      bodyRef.current.rotation.z = Math.sin(t * 14) * 0.2;
      leftArmRef.current.rotation.z = 1.4;
      rightArmRef.current.rotation.z = -1.4;
    } else if (mood === 'sailing') {
      bodyRef.current.position.y = Math.sin(t * 3.2) * 0.04;
      bodyRef.current.rotation.y = 0;
      bodyRef.current.rotation.z = Math.sin(t * 2.2) * 0.06;
      leftArmRef.current.rotation.z = 0.85 + Math.sin(t * 3) * 0.15;
      rightArmRef.current.rotation.z = -0.85 - Math.sin(t * 3) * 0.15;
      headRef.current.rotation.z = Math.sin(t * 1.8) * 0.06;
    } else if (mood === 'hopping') {
      bodyRef.current.position.y = 0;
      bodyRef.current.rotation.z = 0;
      leftArmRef.current.rotation.z = 2.0;
      rightArmRef.current.rotation.z = -2.0;
    } else {
      // Friendly idle breathing & wave
      bodyRef.current.position.y = Math.sin(t * 2.6) * 0.03;
      bodyRef.current.rotation.y = Math.sin(t * 1.2) * 0.12;
      bodyRef.current.rotation.z = 0;
      leftArmRef.current.rotation.z = 0.45 + Math.sin(t * 2.6) * 0.1;
      rightArmRef.current.rotation.z = -0.45 - Math.sin(t * 3.2) * 0.2;
      headRef.current.rotation.z = Math.sin(t * 1.5) * 0.05;
    }
  });

  if (glbInstance) {
    return (
      <group ref={rootRef}>
        {/* Grounded contact shadow beneath Pip */}
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.42, 18]} />
          <meshBasicMaterial
            color="#0c1a28"
            transparent
            opacity={0.32}
            depthWrite={false}
          />
        </mesh>
        <group ref={glbBodyRef}>
          <primitive object={glbInstance.scene} />
        </group>
      </group>
    );
  }

  return (
    <group ref={rootRef} scale={1.25}>
      {/* Grounded contact shadow beneath Pip */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 18]} />
        <meshBasicMaterial
          color="#0c1a28"
          transparent
          opacity={0.32}
          depthWrite={false}
        />
      </mesh>
      <group ref={bodyRef}>
        {/* Sturdy rounded wooden boots (bottom-center grounded) */}
        {[-0.14, 0.14].map((x, idx) => (
          <mesh key={`boot-${idx}`} position={[x, 0.09, 0.03]} castShadow>
            <capsuleGeometry args={[0.09, 0.06, 6, 12]} />
            <meshStandardMaterial color="#6e380f" roughness={0.62} />
          </mesh>
        ))}

        {/* Rich cobalt-blue overalls torso */}
        <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[0.26, 0.22, 8, 16]} />
          <meshStandardMaterial color="#0369a1" roughness={0.68} metalness={0.04} />
        </mesh>

        {/* Bold berry-coral neck scarf */}
        <mesh position={[0, 0.56, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.22, 0.07, 8, 18]} />
          <meshStandardMaterial color="#e11d48" roughness={0.75} />
        </mesh>
        {/* Scarf tail */}
        <mesh position={[0.15, 0.46, -0.18]} rotation={[0.45, 0.2, -0.3]} castShadow>
          <boxGeometry args={[0.11, 0.23, 0.055]} />
          <meshStandardMaterial color="#e11d48" roughness={0.75} />
        </mesh>

        {/* Waving arms */}
        <mesh
          ref={leftArmRef}
          position={[-0.32, 0.44, 0]}
          rotation={[0, 0, 0.45]}
          castShadow
        >
          <capsuleGeometry args={[0.08, 0.18, 6, 10]} />
          <meshStandardMaterial color="#fcd34d" roughness={0.5} />
        </mesh>
        <mesh
          ref={rightArmRef}
          position={[0.32, 0.44, 0]}
          rotation={[0, 0, -0.45]}
          castShadow
        >
          <capsuleGeometry args={[0.08, 0.18, 6, 10]} />
          <meshStandardMaterial color="#fcd34d" roughness={0.5} />
        </mesh>

        {/* Expressive Head */}
        <group ref={headRef} position={[0, 0.79, 0]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.285, 18, 16]} />
            <meshStandardMaterial color="#ffe4c4" roughness={0.46} />
          </mesh>

          {/* Large glossy dark button eyes + bright white highlights */}
          {[-0.1, 0.1].map((x, idx) => (
            <group key={`eye-${idx}`} position={[x, 0.03, 0.245]}>
              <mesh>
                <sphereGeometry args={[0.046, 10, 10]} />
                <meshStandardMaterial color="#0f172a" roughness={0.1} />
              </mesh>
              <mesh position={[0.014, 0.016, 0.032]}>
                <sphereGeometry args={[0.016, 6, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}

          {/* Rosy cheeks */}
          {[-0.17, 0.17].map((x, idx) => (
            <mesh key={`cheek-${idx}`} position={[x, -0.045, 0.22]} scale={[1.25, 0.85, 0.5]}>
              <sphereGeometry args={[0.05, 8, 8]} />
              <meshStandardMaterial color="#fb7185" roughness={0.72} />
            </mesh>
          ))}

          {/* Bright sunny explorer cap */}
          <mesh position={[0, 0.16, -0.02]} rotation={[-0.18, 0, 0]} castShadow>
            <sphereGeometry args={[0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color="#ea580c" roughness={0.72} />
          </mesh>
          {/* Cap visor brim */}
          <mesh position={[0, 0.14, 0.21]} rotation={[0.18, 0, 0]} scale={[1.18, 0.24, 0.88]} castShadow>
            <cylinderGeometry args={[0.23, 0.23, 0.12, 14]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.62} />
          </mesh>
          {/* Pom-pom button */}
          <mesh position={[0, 0.46, -0.04]} castShadow>
            <sphereGeometry args={[0.085, 10, 10]} />
            <meshStandardMaterial color="#fef08a" roughness={0.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
