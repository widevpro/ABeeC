import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { RAFT_SCALE, LevelManager } from '../../game/LevelManager';
import type {
  GameLevelConfig,
  GamePhase,
  RaftPieceConfig,
  SnapZoneConfig,
  Vec3Tuple,
} from '../../game/types';

export interface DebugMetrics {
  viewport: string;
  worldFrustum: string;
  pxPerUnit: number;
  pieceHitboxPx: string;
  minPieceGapUnits: number;
  minPondLaneUnits: number;
  overlapCount: number;
}

interface DebugOverlayProps {
  enabled: boolean;
  phase: GamePhase;
  level: GameLevelConfig;
  levelManager: LevelManager;
  snappedPieces: Record<string, SnapZoneConfig>;
  zoneASnapped: Record<string, SnapZoneConfig>;
  zoneBSnapped: Record<string, SnapZoneConfig>;
  gearSnapped: Record<string, SnapZoneConfig>;
  zoneCSnapped: Record<string, SnapZoneConfig>;
  zoneDSnapped: Record<string, SnapZoneConfig>;
  draggingPiece: RaftPieceConfig | null;
  raftPos2DRef: React.MutableRefObject<[number, number]>;
  dragTargetRef: React.MutableRefObject<[number, number] | null>;
  onMetricsUpdate: (metrics: DebugMetrics) => void;
}

function makeCirclePoints(
  cx: number,
  y: number,
  cz: number,
  radius: number,
  segments = 32,
): Vec3Tuple[] {
  const pts: Vec3Tuple[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius]);
  }
  return pts;
}

function makeArcPoints(start: Vec3Tuple, end: Vec3Tuple, lift = 0.9): Vec3Tuple[] {
  const pts: Vec3Tuple[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([
      THREE.MathUtils.lerp(start[0], end[0], t),
      THREE.MathUtils.lerp(start[1], end[1], t) + Math.sin(t * Math.PI) * lift,
      THREE.MathUtils.lerp(start[2], end[2], t),
    ]);
  }
  return pts;
}

function computeGapStats(pieces: RaftPieceConfig[], scaleFactor: number) {
  let minGap = Infinity;
  let overlaps = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i];
      const b = pieces[j];
      const dx = Math.abs(a.startPosition[0] - b.startPosition[0]);
      const dz = Math.abs(a.startPosition[2] - b.startPosition[2]);
      const halfSumX = ((a.colliderSize[0] + b.colliderSize[0]) * scaleFactor) / 2;
      const halfSumZ = ((a.colliderSize[2] + b.colliderSize[2]) * scaleFactor) / 2;
      const gapX = dx - halfSumX;
      const gapZ = dz - halfSumZ;
      const gap = Math.max(gapX, gapZ);
      if (gapX < 0 && gapZ < 0) overlaps++;
      minGap = Math.min(minGap, Math.max(0, gap));
    }
  }
  return {
    minGap: Number.isFinite(minGap) ? minGap : 0,
    overlaps,
  };
}

function buildArcs(
  pieces: RaftPieceConfig[],
  zones: SnapZoneConfig[],
  anchor: Vec3Tuple,
  scaleFactor: number,
  levelManager: LevelManager,
) {
  return pieces.map((piece) => {
    const zone = zones.find((z) => z.acceptsKind === piece.kind);
    if (!zone) return null;
    const zoneWorld = levelManager.getZoneWorldPosition(zone, anchor, scaleFactor);
    return {
      piece,
      zone,
      zoneWorld,
      points: makeArcPoints(
        [
          piece.startPosition[0],
          piece.startPosition[1] + 0.25,
          piece.startPosition[2],
        ],
        [zoneWorld[0], zoneWorld[1] + 0.3, zoneWorld[2]],
      ),
    };
  });
}

/**
 * 3D Development Debug Visualizer.
 * Renders object footprint circles, touch hitboxes, overlap alerts, play bounds,
 * and projected movement paths across Prologue + Alphabet Zones A, B, and C.
 */
export function DebugOverlay({
  enabled,
  phase,
  level,
  levelManager,
  snappedPieces,
  zoneASnapped,
  zoneBSnapped,
  gearSnapped,
  zoneCSnapped,
  zoneDSnapped,
  draggingPiece,
  raftPos2DRef,
  dragTargetRef,
  onMetricsUpdate,
}: DebugOverlayProps) {
  const { camera, size } = useThree();
  const raftCircleRef = useRef<THREE.Group>(null);
  const activeVectorRef = useRef<THREE.Mesh>(null);
  const lastMetricsEmitRef = useRef(0);

  const diagnostics = useMemo(() => {
    const l1 = computeGapStats(level.level1.pieces, RAFT_SCALE);
    const za = computeGapStats(level.zoneA.pieces, 1.0);
    const zb = computeGapStats(level.zoneB.pieces, 1.0);
    const zg = computeGapStats(level.zoneB.gearPieces, 1.0);
    const zc = computeGapStats(level.zoneC.pieces, 1.0);
    const zd = computeGapStats(level.zoneD.pieces, 1.0);

    let minPondLane = Infinity;
    let pondOverlaps = 0;
    const { minX, maxX } = level.level2.bounds;
    const obsList = level.level2.obstacles;
    for (let i = 0; i < obsList.length; i++) {
      const obs = obsList[i];
      const leftLane = obs.position[0] - obs.radius - minX;
      const rightLane = maxX - (obs.position[0] + obs.radius);
      const bestLane = Math.max(leftLane, rightLane);
      minPondLane = Math.min(minPondLane, bestLane);
      if (bestLane < level.level2.raftRadius * 2) {
        pondOverlaps++;
      }
      for (let j = i + 1; j < obsList.length; j++) {
        const other = obsList[j];
        const dist = Math.hypot(
          obs.position[0] - other.position[0],
          obs.position[2] - other.position[2],
        );
        const laneBetween = dist - (obs.radius + other.radius);
        const minSideClearance = Math.max(bestLane, laneBetween);
        if (laneBetween < level.level2.raftRadius * 2 && bestLane < level.level2.raftRadius * 2) {
          pondOverlaps++;
        }
        minPondLane = Math.min(minPondLane, minSideClearance);
      }
    }

    return {
      l1Gap: l1.minGap,
      zaGap: za.minGap,
      zbGap: zb.minGap,
      zgGap: zg.minGap,
      zcGap: zc.minGap,
      zdGap: zd.minGap,
      minPondLane: Number.isFinite(minPondLane) ? minPondLane : 0,
      overlapCount:
        l1.overlaps +
        za.overlaps +
        zb.overlaps +
        zg.overlaps +
        zc.overlaps +
        zd.overlaps +
        pondOverlaps,
    };
  }, [level]);

  const level1Arcs = useMemo(
    () =>
      buildArcs(
        level.level1.pieces,
        level.level1.snapZones,
        level.level1.raftPosition,
        RAFT_SCALE,
        levelManager,
      ),
    [level, levelManager],
  );
  const zoneAArcs = useMemo(
    () =>
      buildArcs(
        level.zoneA.pieces,
        level.zoneA.snapZones,
        level.zoneA.templatePosition,
        1.0,
        levelManager,
      ),
    [level, levelManager],
  );
  const zoneBArcs = useMemo(
    () =>
      buildArcs(
        level.zoneB.pieces,
        level.zoneB.snapZones,
        level.zoneB.templatePosition,
        1.0,
        levelManager,
      ),
    [level, levelManager],
  );
  const gearArcs = useMemo(
    () =>
      buildArcs(
        level.zoneB.gearPieces,
        level.zoneB.gearSnapZones,
        level.zoneB.archPosition,
        1.0,
        levelManager,
      ),
    [level, levelManager],
  );
  const zoneCArcs = useMemo(
    () =>
      buildArcs(
        level.zoneC.pieces,
        level.zoneC.snapZones,
        level.zoneC.templatePosition,
        1.0,
        levelManager,
      ),
    [level, levelManager],
  );
  const zoneDArcs = useMemo(
    () =>
      buildArcs(
        level.zoneD.pieces,
        level.zoneD.snapZones,
        level.zoneD.templatePosition,
        1.0,
        levelManager,
      ),
    [level, levelManager],
  );

  const level2SlalomPath = useMemo<Vec3Tuple[]>(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(
        level.level2.startRaftPosition[0],
        0.25,
        level.level2.startRaftPosition[2],
      ),
      new THREE.Vector3(0.05, 0.25, -1.25),
      new THREE.Vector3(-0.05, 0.25, -2.35),
      new THREE.Vector3(-1.35, 0.25, -4.15),
      new THREE.Vector3(
        level.level2.goalPosition[0],
        0.25,
        level.level2.goalPosition[2],
      ),
    ]);
    return curve.getPoints(32).map((p) => [p.x, p.y, p.z] as Vec3Tuple);
  }, [level]);

  const pondBoundsPts = useMemo<Vec3Tuple[]>(() => {
    const { minX, maxX, minZ, maxZ } = level.level2.bounds;
    return [
      [minX, 0.16, minZ],
      [maxX, 0.16, minZ],
      [maxX, 0.16, maxZ],
      [minX, 0.16, maxZ],
      [minX, 0.16, minZ],
    ];
  }, [level]);

  useFrame(({ clock }) => {
    if (!enabled) return;

    const t = clock.getElapsedTime();
    if (t - lastMetricsEmitRef.current > 0.25) {
      lastMetricsEmitRef.current = t;
      const ortho = camera as THREE.OrthographicCamera;
      const visW = ortho.right - ortho.left;
      const visH = ortho.top - ortho.bottom;
      const pxPerUnit = size.width / Math.max(0.01, visW);

      let activePiece = level.level1.pieces[0];
      let activeScale = RAFT_SCALE;
      let activeGap = diagnostics.l1Gap;
      if (phase === 'zoneA_letter' || phase === 'zoneA_helper' || phase === 'zoneA_quest') {
        activePiece = level.zoneA.pieces[0];
        activeScale = 1.0;
        activeGap = diagnostics.zaGap;
      } else if (phase === 'zoneB_letter' || phase === 'zoneB_helper') {
        activePiece = level.zoneB.pieces[0];
        activeScale = 1.0;
        activeGap = diagnostics.zbGap;
      } else if (phase === 'zoneB_quest') {
        activePiece = level.zoneB.gearPieces[0];
        activeScale = 1.0;
        activeGap = diagnostics.zgGap;
      } else if (
        phase === 'zoneC_letter' ||
        phase === 'zoneC_helper' ||
        phase === 'zoneC_quest'
      ) {
        activePiece = level.zoneC.pieces[0];
        activeScale = 1.0;
        activeGap = diagnostics.zcGap;
      } else if (
        phase === 'zoneD_letter' ||
        phase === 'zoneD_helper' ||
        phase === 'zoneD_quest' ||
        phase === 'celebrating'
      ) {
        activePiece = level.zoneD.pieces[0];
        activeScale = 1.0;
        activeGap = diagnostics.zdGap;
      }

      const hitW = Math.round(activePiece.colliderSize[0] * activeScale * pxPerUnit);
      const hitH = Math.round(activePiece.colliderSize[2] * activeScale * pxPerUnit);

      onMetricsUpdate({
        viewport: `${Math.round(size.width)}×${Math.round(size.height)}`,
        worldFrustum: `${visW.toFixed(1)}×${visH.toFixed(1)}u`,
        pxPerUnit: Math.round(pxPerUnit),
        pieceHitboxPx: `${hitW}×${hitH}px`,
        minPieceGapUnits: Number(activeGap.toFixed(2)),
        minPondLaneUnits: Number(diagnostics.minPondLane.toFixed(2)),
        overlapCount: diagnostics.overlapCount,
      });
    }

    if (raftCircleRef.current) {
      raftCircleRef.current.position.set(
        raftPos2DRef.current[0],
        0.18,
        raftPos2DRef.current[1],
      );
    }

    if (activeVectorRef.current) {
      if (dragTargetRef.current && phase === 'crossing') {
        const rx = raftPos2DRef.current[0];
        const rz = raftPos2DRef.current[1];
        const tx = dragTargetRef.current[0];
        const tz = dragTargetRef.current[1];
        const dx = tx - rx;
        const dz = tz - rz;
        const len = Math.sqrt(dx * dx + dz * dz);
        activeVectorRef.current.visible = len > 0.1;
        activeVectorRef.current.position.set((rx + tx) / 2, 0.24, (rz + tz) / 2);
        activeVectorRef.current.scale.set(0.08, 0.08, Math.max(0.05, len));
        activeVectorRef.current.rotation.y = Math.atan2(dx, dz);
      } else {
        activeVectorRef.current.visible = false;
      }
    }
  });

  if (!enabled) return null;

  const renderPuzzleArcs = (
    arcs: ReturnType<typeof buildArcs>,
    snappedMap: Record<string, SnapZoneConfig>,
    scaleFactor: number,
    prefix: string,
  ) =>
    arcs.map((item) => {
      if (!item) return null;
      const isSnapped = Boolean(snappedMap[item.piece.id]);
      const isActive = draggingPiece?.id === item.piece.id;
      return (
        <group key={`${prefix}-${item.piece.id}`}>
          {!isSnapped && (
            <mesh
              position={[
                item.piece.startPosition[0],
                item.piece.startPosition[1] +
                  item.piece.colliderSize[1] * scaleFactor * 0.45,
                item.piece.startPosition[2],
              ]}
            >
              <boxGeometry
                args={[
                  item.piece.colliderSize[0] * scaleFactor,
                  item.piece.colliderSize[1] * scaleFactor,
                  item.piece.colliderSize[2] * scaleFactor,
                ]}
              />
              <meshBasicMaterial
                color={isActive ? '#fde047' : '#22c55e'}
                wireframe
              />
            </mesh>
          )}
          <Line
            points={makeCirclePoints(
              item.zoneWorld[0],
              0.4,
              item.zoneWorld[2],
              item.zone.snapRadius,
            )}
            color={isSnapped ? '#10b981' : item.zone.highlightColor}
            lineWidth={1.5}
            dashed
            dashSize={0.2}
            gapSize={0.12}
          />
          {!isSnapped && (
            <Line
              points={item.points}
              color={isActive ? '#fde047' : '#ffffff'}
              lineWidth={isActive ? 3 : 1.75}
              dashed
              dashSize={0.22}
              gapSize={0.14}
            />
          )}
        </group>
      );
    });

  return (
    <group>
      {(phase === 'building' || phase === 'raftReady') && (
        <>
          <Line
            points={makeCirclePoints(
              level.level1.characterStartPosition[0],
              0.38,
              level.level1.characterStartPosition[2],
              0.46,
            )}
            color="#f59e0b"
            lineWidth={2}
          />
          {renderPuzzleArcs(level1Arcs, snappedPieces, RAFT_SCALE, 'dbg-l1')}
        </>
      )}

      {(phase === 'launching' || phase === 'crossing') && (
        <>
          <Line points={pondBoundsPts} color="#38bdf8" lineWidth={2} />
          <Line
            points={makeCirclePoints(
              level.level2.goalPosition[0],
              0.2,
              level.level2.goalPosition[2],
              level.level2.goalRadius,
            )}
            color="#fbbf24"
            lineWidth={2.5}
          />
          {level.level2.obstacles.map((obs) => (
            <Line
              key={`dbg-obs-${obs.id}`}
              points={makeCirclePoints(
                obs.position[0],
                0.2,
                obs.position[2],
                obs.radius,
              )}
              color="#fb7185"
              lineWidth={2}
            />
          ))}
          <Line
            points={level2SlalomPath}
            color="#a7f3d0"
            lineWidth={2.2}
            dashed
            dashSize={0.25}
            gapSize={0.15}
          />
        </>
      )}

      {(phase === 'zoneA_letter' || phase === 'zoneA_helper' || phase === 'zoneA_quest') && (
        <>
          <Line
            points={makeCirclePoints(
              level.zoneA.helperPosition[0],
              0.42,
              level.zoneA.helperPosition[2],
              1.05,
            )}
            color="#fde047"
            lineWidth={2}
          />
          {phase === 'zoneA_letter' &&
            renderPuzzleArcs(zoneAArcs, zoneASnapped, 1.0, 'dbg-za')}
        </>
      )}

      {(phase === 'zoneB_letter' || phase === 'zoneB_helper' || phase === 'zoneB_quest') && (
        <>
          <Line
            points={makeCirclePoints(
              level.zoneB.helperPosition[0],
              0.42,
              level.zoneB.helperPosition[2],
              1.1,
            )}
            color="#fde047"
            lineWidth={2}
          />
          {phase === 'zoneB_letter' &&
            renderPuzzleArcs(zoneBArcs, zoneBSnapped, 1.0, 'dbg-zb')}
          {phase === 'zoneB_quest' &&
            renderPuzzleArcs(gearArcs, gearSnapped, 1.0, 'dbg-zg')}
        </>
      )}

      {(phase === 'zoneC_letter' ||
        phase === 'zoneC_helper' ||
        phase === 'zoneC_quest') && (
        <>
          <Line
            points={makeCirclePoints(
              level.zoneC.helperPosition[0],
              0.42,
              level.zoneC.helperPosition[2],
              1.05,
            )}
            color="#fde047"
            lineWidth={2}
          />
          {phase === 'zoneC_letter' &&
            renderPuzzleArcs(zoneCArcs, zoneCSnapped, 1.0, 'dbg-zc')}
        </>
      )}

      {(phase === 'zoneD_letter' ||
        phase === 'zoneD_helper' ||
        phase === 'zoneD_quest' ||
        phase === 'celebrating') && (
        <>
          <Line
            points={makeCirclePoints(
              level.zoneD.helperPosition[0],
              0.42,
              level.zoneD.helperPosition[2],
              1.05,
            )}
            color="#fde047"
            lineWidth={2}
          />
          {phase === 'zoneD_letter' &&
            renderPuzzleArcs(zoneDArcs, zoneDSnapped, 1.0, 'dbg-zd')}
        </>
      )}

      <group ref={raftCircleRef}>
        <Line
          points={makeCirclePoints(0, 0, 0, level.level2.raftRadius)}
          color="#22d3ee"
          lineWidth={2.5}
        />
      </group>

      <mesh ref={activeVectorRef} visible={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#fde047" />
      </mesh>
    </group>
  );
}
