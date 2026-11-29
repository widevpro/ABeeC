# 3D Asset Directory Structure

Drop production `.glb` or `.gltf` models into the folders below and configure their paths in `src/game/assetConfig.ts`.

- `characters/` — Playable character GLBs with optional `Idle`, `Jump`, `Cheer`, and `Balance` animation clips.
- `environment/` — Islands, trees, shoreline props, and water decor GLBs.
- `objects/` — Raft planks, logs, sail masts, and floating pond obstacles.

When no external GLB path is configured (or if loading fails), `AssetLoader` automatically uses the built-in procedural wooden-toy 3D models.
