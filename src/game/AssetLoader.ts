import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getAssetDescriptor } from './assetConfig';
import type { AssetDescriptor } from './types';

export interface LoadedModelInstance {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer | null;
  descriptor: AssetDescriptor;
}

class GameAssetLoader {
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<GLTF | null>>();

  public async loadGLTF(assetKey: string): Promise<LoadedModelInstance | null> {
    const descriptor = getAssetDescriptor(assetKey);
    if (!descriptor || !descriptor.glbUrl) {
      return null;
    }

    const url = descriptor.glbUrl;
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

    const clonedScene = gltf.scene.clone(true) as THREE.Group;
    clonedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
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
