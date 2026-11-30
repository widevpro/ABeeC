import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getAssetDescriptor } from './assetConfig';
import type { AssetDescriptor } from './types';

export interface LoadedModelInstance {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer | null;
  descriptor: AssetDescriptor;
}

/**
 * Turns a registry path ('assets/characters/pip.glb') into a URL that works under the
 * game's sub-path in production (play.widev.pro/abc/) and at '/' locally.
 */
function resolveAssetUrl(glbUrl: string): string {
  if (/^(https?:|blob:|data:)/.test(glbUrl)) return glbUrl;
  return `${import.meta.env.BASE_URL}${glbUrl.replace(/^\/+/, '')}`;
}

class GameAssetLoader {
  // Optimized models use meshopt geometry compression (decoder ships with three.js).
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private cache = new Map<string, Promise<GLTF | null>>();

  public async loadGLTF(assetKey: string): Promise<LoadedModelInstance | null> {
    const descriptor = getAssetDescriptor(assetKey);
    if (!descriptor || !descriptor.glbUrl) {
      return null;
    }

    const url = resolveAssetUrl(descriptor.glbUrl);
    if (!this.cache.has(url)) {
      const promise = new Promise<GLTF | null>((resolve) => {
        this.loader.load(
          url,
          (gltf) => resolve(gltf),
          undefined,
          () => resolve(null),
        );
      });
      this.cache.set(url, promise);
    }

    const gltf = await this.cache.get(url);
    if (!gltf) return null;

    // SkeletonUtils.clone gives each copy its own skeleton (a plain clone would leave
    // rigged models like Pip sharing one set of bones).
    const clonedScene = cloneSkinned(gltf.scene) as THREE.Group;
    clonedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
      // Posed skinned parts can move outside their rest-pose bounds; never cull them.
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        child.frustumCulled = false;
      }
    });

    clonedScene.position.set(...descriptor.positionOffset);
    clonedScene.rotation.set(...descriptor.rotationOffset);
    clonedScene.scale.set(...descriptor.scale);

    const mixer =
      gltf.animations.length > 0
        ? new THREE.AnimationMixer(clonedScene)
        : null;

    return {
      scene: clonedScene,
      animations: gltf.animations,
      mixer,
      descriptor,
    };
  }

  public playClipByName(
    instance: LoadedModelInstance,
    clipName: string | undefined,
    loopMode: THREE.AnimationActionLoopStyles = THREE.LoopRepeat,
  ): void {
    if (!instance.mixer || !clipName) return;
    const clip = THREE.AnimationClip.findByName(instance.animations, clipName);
    if (!clip) return;

    instance.mixer.stopAllAction();
    const action = instance.mixer.clipAction(clip);
    action.setLoop(loopMode, loopMode === THREE.LoopOnce ? 1 : Infinity);
    action.clampWhenFinished = loopMode === THREE.LoopOnce;
    action.reset().fadeIn(0.2).play();
  }

  public clearCache(): void {
    this.cache.clear();
  }
}

export const AssetLoader = new GameAssetLoader();
