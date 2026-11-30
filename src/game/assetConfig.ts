import type { AssetDescriptor } from './types';

/**
 * Configurable 3D Asset Registry.
 *
 * Production `.glb` files placed under `/public/assets/characters/`,
 * `/public/assets/environment/`, or `/public/assets/objects/` can be enabled
 * by setting `glbUrl` (e.g. `'/assets/characters/explorer.glb'`).
 *
 * When `glbUrl` is `null` (or fails to load), AssetLoader renders the
 * built-in procedural wooden-toy 3D model so there are zero missing-asset 404s.
 */
export const ASSET_REGISTRY: Record<string, AssetDescriptor> = {
  character_explorer: {
    key: 'character_explorer',
    category: 'characters',
    // Pip, rigged. Source: assets-src/characters/pip-rigged.glb (Tripo auto-rig, Mixamo
    // skeleton, 2.7 MB). Each part re-attached to one bone by
    // assets-src/characters/reweight-pip.mjs, then optimized to ~410 KB with gltf-transform
    // (meshopt geometry, 512px WebP textures). 1 unit tall, feet at y=0, faces +Z.
    // No clips: src/game/pipRig.ts poses the bones in code (walk, jump, dance...).
    glbUrl: 'assets/characters/pip.glb',
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1.5, 1.5, 1.5],
    animations: {
      idle: 'Idle',
      jump: 'Jump',
      dance: 'Cheer',
      balance: 'Balance',
    },
  },
  raft_base: {
    key: 'raft_base',
    category: 'objects',
    glbUrl: null, // Drop-in path: '/assets/objects/raft_base.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  raft_left_log: {
    key: 'raft_left_log',
    category: 'objects',
    glbUrl: null, // Drop-in path: '/assets/objects/raft_left_log.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  raft_right_log: {
    key: 'raft_right_log',
    category: 'objects',
    glbUrl: null, // Drop-in path: '/assets/objects/raft_right_log.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  raft_center_plank: {
    key: 'raft_center_plank',
    category: 'objects',
    glbUrl: null, // Drop-in path: '/assets/objects/raft_center_plank.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  raft_sail_mast: {
    key: 'raft_sail_mast',
    category: 'objects',
    glbUrl: null, // Drop-in path: '/assets/objects/raft_sail_mast.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  obstacle_duck: {
    key: 'obstacle_duck',
    category: 'objects',
    glbUrl: null, // Drop-in path: '/assets/objects/toy_duck.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  obstacle_lilypad: {
    key: 'obstacle_lilypad',
    category: 'environment',
    glbUrl: null, // Drop-in path: '/assets/environment/lilypad.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  obstacle_buoy: {
    key: 'obstacle_buoy',
    category: 'objects',
    glbUrl: null, // Drop-in path: '/assets/objects/toy_buoy.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
  obstacle_floating_log: {
    key: 'obstacle_floating_log',
    category: 'environment',
    glbUrl: null, // Drop-in path: '/assets/environment/floating_log.glb'
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: [1, 1, 1],
  },
};

export function getAssetDescriptor(key: string): AssetDescriptor | undefined {
  return ASSET_REGISTRY[key];
}
