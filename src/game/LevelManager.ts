import { LEVELS } from './levels/levelConfig';
import type {
  GameLevelConfig,
  RaftPieceConfig,
  SnapZoneConfig,
  Vec3Tuple,
} from './types';

export const RAFT_SCALE = 1.05;

export class LevelManager {
  private currentLevelIndex = 0;
  private snappedMap = new Map<string, string>(); // zoneId -> pieceId

  public getCurrentLevel(): GameLevelConfig {
    return LEVELS[this.currentLevelIndex] ?? LEVELS[0];
  }

  public setLevelIndex(index: number): void {
    this.currentLevelIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
    this.reset();
  }

  public reset(): void {
    this.snappedMap.clear();
  }

  public getSnappedCount(): number {
    return this.snappedMap.size;
  }

  public getTotalPieceCount(): number {
    return this.getCurrentLevel().level1.pieces.length;
  }

  public isZoneOccupied(zoneId: string): boolean {
    return this.snappedMap.has(zoneId);
  }

  public isPieceSnapped(pieceId: string): boolean {
    for (const pid of this.snappedMap.values()) {
      if (pid === pieceId) return true;
    }
    return false;
  }

  public isRaftComplete(): boolean {
    return this.snappedMap.size >= this.getCurrentLevel().level1.snapZones.length;
  }

  /**
   * Computes world-space snap center for a SnapZone relative to an anchor.
   */
  public getZoneWorldPosition(
    zone: SnapZoneConfig,
    anchor: Vec3Tuple = this.getCurrentLevel().level1.raftPosition,
    scale = RAFT_SCALE,
  ): Vec3Tuple {
    return [
      anchor[0] + zone.position[0] * scale,
      anchor[1] + zone.position[1] * scale,
      anchor[2] + zone.position[2] * scale,
    ];
  }

  /**
   * Evaluates whether a dragged piece is inside a valid, unoccupied SnapZone
   * for any puzzle stage (Level 1 raft, Area 3 letter sticks, Area 4 bot gears).
   */
  public findMatchingSnapZone(
    piece: RaftPieceConfig,
    worldPos: Vec3Tuple,
    zones: SnapZoneConfig[] = this.getCurrentLevel().level1.snapZones,
    anchor: Vec3Tuple = this.getCurrentLevel().level1.raftPosition,
    scale = RAFT_SCALE,
    occupiedMap: Record<string, SnapZoneConfig> = {},
  ): SnapZoneConfig | null {
    let bestZone: SnapZoneConfig | null = null;
    let bestDistSq = Infinity;

    const occupiedIds = new Set(Object.values(occupiedMap).map((z) => z.id));

    for (const zone of zones) {
      if (this.isZoneOccupied(zone.id) || occupiedIds.has(zone.id)) continue;
      if (zone.acceptsKind !== piece.kind) continue;

      const [zx, , zz] = this.getZoneWorldPosition(zone, anchor, scale);
      const dx = worldPos[0] - zx;
      const dz = worldPos[2] - zz;
      const distSq = dx * dx + dz * dz;

      if (distSq <= zone.snapRadius * zone.snapRadius && distSq < bestDistSq) {
        bestDistSq = distSq;
        bestZone = zone;
      }
    }

    return bestZone;
  }

  public commitSnap(zoneId: string, pieceId: string): void {
    this.snappedMap.set(zoneId, pieceId);
  }
}
