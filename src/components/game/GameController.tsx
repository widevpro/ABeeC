import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  WorldDirector,
  type ActiveBotMission,
  type BotDialogResponse,
  type BotId,
  type DynamicCollectible,
  type RegionId,
  type WorldRegionChunk,
} from '../../game/WorldDirector';
import { LevelManager, RAFT_SCALE } from '../../game/LevelManager';
import { PhysicsController } from '../../game/PhysicsController';
import { toyAudio } from '../../game/audio';
import { getHexRingCenters } from '../../game/hexGrid';
import type {
  BotMood,
  CharacterMood,
  GamePhase,
  LetterZoneConfig,
  ObstacleConfig,
  RaftPieceConfig,
  SnapZoneConfig,
  StageId,
  Vec3Tuple,
  ZoneBConfig,
  ZoneDConfig,
} from '../../game/types';
import { BotCharacter } from './BotCharacter';
import { Character } from './Character';
import { DebugOverlay, type DebugMetrics } from './DebugOverlay';
import { DraggableObject } from './DraggableObject';
import { SparkleBurst, WaterWake } from './Effects';
import { FreeRoamCollectibles } from './FreeRoamCollectibles';
import { GameCamera } from './GameCamera';
import { GameObject } from './GameObject';
import {
  AllieHelper,
  BrokenBridgeQuest,
  CocoHelper,
  LighthouseQuestProp,
  LittleBirdProp,
} from './HelperCharacters';
import { DottyHelper, MagnetQuestArena } from './MagnetQuest';
import { SnapZone } from './SnapZone';
import {
  EnvironmentWorld,
  FogOfWarClouds,
  GearArchBase,
  HexGridBoard,
  LetterBTemplateBase,
  LetterCTemplateBase,
  LetterDTemplateBase,
  LetterTemplateBase,
  ObstacleMesh,
  RaftBaseMesh,
  RaftPieceMesh,
  type HelperRingMarker,
} from './ToyMeshes';

const _waterRaycaster = new THREE.Raycaster();
const _waterNdc = new THREE.Vector2();
const _waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.14);
const _waterHit = new THREE.Vector3();
const _projVec = new THREE.Vector3();

export interface DemoScreenCoords {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface StageVisitRequest {
  zoneId: number;
  nonce: number;
}

export interface StageContinueRequest {
  mode: 'explore' | 'next';
  nonce: number;
}

export interface StartBeaconPoint {
  x: number;
  y: number;
  letter: 'A' | 'B' | 'C' | 'D';
}

export interface BotDialogDecision {
  dialog: BotDialogResponse;
  accepted: boolean;
  nonce: number;
}

export interface MissionCelebration {
  botId: BotId;
  letter: 'A' | 'B' | 'C' | 'D';
  accentColor: string;
  nonce: number;
}

interface GameControllerProps {
  phase: GamePhase;
  freeRoam: boolean;
  joyInputRef: React.MutableRefObject<{ x: number; y: number }>;
  resetCounter: number;
  debugEnabled: boolean;
  zoneARepairedCount: number;
  zoneCRescuedCount: number;
  stageVisitRequest: StageVisitRequest | null;
  stageContinueRequest: StageContinueRequest | null;
  cancelMissionRequest: { nonce: number } | null;
  exitMissionRequest: { nonce: number } | null;
  completedStage: StageId | null;
  completedStages: Record<StageId, boolean>;
  activeBotDialogOpen: boolean;
  botDialogDecision: BotDialogDecision | null;
  onUnlockedZonesChange: (unlocked: {
    zoneA: boolean;
    zoneB: boolean;
    zoneC: boolean;
    zoneD: boolean;
  }) => void;
  onZoneDDockedCountChange: (count: number) => void;
  onFreeRoamStarsChange: (count: number) => void;
  onActiveMissionChange: (mission: ActiveBotMission | null) => void;
  onMissionCelebration: (celebration: MissionCelebration | null) => void;
  onBotDialogChange: (dialog: BotDialogResponse | null) => void;
  onCompletedStageChange: (stage: StageId | null) => void;
  onStageDone: (stage: StageId) => void;
  onStartBeaconCoordsChange: (coords: StartBeaconPoint | null) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onSnappedCountChange: (count: number, total: number) => void;
  onBoardedChange: (boarded: boolean) => void;
  onDemoCoordsChange: (coords: DemoScreenCoords | null) => void;
  onHelperBubbleCoordsChange: (coords: ScreenPoint | null) => void;
  onDebugMetricsChange: (metrics: DebugMetrics) => void;
  onUserInteraction: () => void;
}

const ZONE_A_DRAG_BOUNDS = {
  minX: -2.8,
  maxX: 2.8,
  minZ: -14.8,
  maxZ: -9.3,
};

const ZONE_B_DRAG_BOUNDS = {
  minX: -2.8,
  maxX: 2.8,
  minZ: -23.5,
  maxZ: -16.8,
};

const ZONE_C_DRAG_BOUNDS = {
  minX: -2.8,
  maxX: 2.8,
  minZ: -31.2,
  maxZ: -25.2,
};

const ZONE_D_DRAG_BOUNDS = {
  minX: -2.8,
  maxX: 2.8,
  minZ: -39.0,
  maxZ: -33.6,
};

// Creeks between the zones; Pip can only cross them on the bridge near x = 0.
const CREEK_ZS = [-9.05, -16.15, -24.85, -33.2];
const BRIDGE_HALF_WIDTH = 0.72;
// Pip walks tap-to-move routes at the same pace as the joystick (world units / second).
const PIP_WALK_SPEED = 4.2;

/**
 * Pip walks a route when it stays on land (or goes over a bridge) and jumps when it
 * would cross water: the main pond (between the first meadow and Sunny Landing) or
 * a creek away from its bridge.
 */
function routeCrossesWater(from: Vec3Tuple, to: Vec3Tuple): boolean {
  if (from[2] > -6 !== to[2] > -6) return true;
  for (const creekZ of CREEK_ZS) {
    if ((from[2] - creekZ) * (to[2] - creekZ) < 0) {
      const t = (creekZ - from[2]) / (to[2] - from[2]);
      const x = THREE.MathUtils.lerp(from[0], to[0], t);
      if (Math.abs(x) > BRIDGE_HALF_WIDTH) return true;
    }
  }
  return false;
}

const BOT_BEACONS: Record<BotId, { pos: Vec3Tuple; cellId: string }> = {
  allie: { pos: [-1.08, 0.36, -14.2], cellId: 'hex-za-helper' },
  beeper: { pos: [-1.28, 0.36, -22.2], cellId: 'hex-zb-helper' },
  coco: { pos: [-1.08, 0.36, -30.35], cellId: 'hex-zc-helper' },
  dotty: { pos: [-1.18, 0.36, -39.65], cellId: 'hex-zd-helper' },
};

function getNearestYellowHexPos(
  helperPos: Vec3Tuple,
  fromPos: Vec3Tuple,
): Vec3Tuple {
  const ring = getHexRingCenters(helperPos, 0.62);
  const creekZs = [-9.05, -16.15, -24.85, -33.2];
  let best = ring[0];
  let bestDist = Infinity;
  for (const p of ring) {
    if (Math.abs(p[0]) > 4.35) continue;
    const nearCreek = creekZs.some((cz) => Math.abs(p[2] - cz) < 0.48 && Math.abs(p[0]) > 0.72);
    if (nearCreek) continue;
    const d = Math.hypot(p[0] - fromPos[0], p[2] - fromPos[2]);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return [best[0], 0.36, best[2]];
}

const ZONE_START_BEACONS: Record<
  Exclude<RegionId, 'prologue'>,
  {
    pos: Vec3Tuple;
    cellId: string;
    letter: 'A' | 'B' | 'C' | 'D';
    entryPos: Vec3Tuple;
    entryCellId: string;
  }
> = {
  zoneA: {
    pos: [1.95, 0.36, -11.85],
    cellId: 'hex-za-start',
    letter: 'A',
    entryPos: [-2.05, 0.36, -11.35],
    entryCellId: 'hex-za-west',
  },
  zoneB: {
    pos: [1.95, 0.36, -18.85],
    cellId: 'hex-zb-start',
    letter: 'B',
    entryPos: [-2.05, 0.36, -18.15],
    entryCellId: 'hex-zb-west',
  },
  zoneC: {
    pos: [1.95, 0.36, -28.05],
    cellId: 'hex-zc-start',
    letter: 'C',
    entryPos: [-2.05, 0.36, -27.2],
    entryCellId: 'hex-zc-west',
  },
  zoneD: {
    pos: [1.95, 0.36, -36.05],
    cellId: 'hex-zd-start',
    letter: 'D',
    entryPos: [-2.05, 0.36, -35.2],
    entryCellId: 'hex-zd-west',
  },
};

export function GameController({
  phase,
  freeRoam,
  joyInputRef,
  resetCounter,
  debugEnabled,
  zoneARepairedCount,
  zoneCRescuedCount,
  stageVisitRequest,
  stageContinueRequest,
  cancelMissionRequest,
  exitMissionRequest,
  completedStage,
  completedStages,
  activeBotDialogOpen,
  botDialogDecision,
  onUnlockedZonesChange,
  onZoneDDockedCountChange,
  onFreeRoamStarsChange,
  onActiveMissionChange,
  onMissionCelebration,
  onBotDialogChange,
  onCompletedStageChange,
  onStageDone,
  onStartBeaconCoordsChange,
  onPhaseChange,
  onSnappedCountChange,
  onBoardedChange,
  onDemoCoordsChange,
  onHelperBubbleCoordsChange,
  onDebugMetricsChange,
  onUserInteraction,
}: GameControllerProps) {
  const { camera, gl, size } = useThree();

  const worldDirector = useMemo(() => new WorldDirector(), []);
  const bootManifest = useMemo(
    () => worldDirector.getBootManifest(),
    [worldDirector],
  );
  const levelManager = useMemo(() => new LevelManager(), []);
  const level = levelManager.getCurrentLevel();
  const physics = useMemo(
    () =>
      new PhysicsController(
        bootManifest.levelConfig.level2.startRaftPosition[0],
        bootManifest.levelConfig.level2.startRaftPosition[2],
      ),
    [bootManifest],
  );

  // Server-ready progressive region chunks (locked regions remain unmounted until unlocked)
  const [regionChunks, setRegionChunks] = useState<
    Partial<Record<Exclude<RegionId, 'prologue'>, WorldRegionChunk>>
  >({});
  const [dynamicCollectibles, setDynamicCollectibles] = useState<
    DynamicCollectible[]
  >([]);
  const freeRoamStarsRef = useRef(0);

  const zoneAUnlocked = Boolean(regionChunks.zoneA);
  const zoneBUnlocked = Boolean(regionChunks.zoneB);
  const zoneCUnlocked = Boolean(regionChunks.zoneC);
  const zoneDUnlocked = Boolean(regionChunks.zoneD);

  const zoneAConfig = regionChunks.zoneA?.letterConfig as
    | LetterZoneConfig
    | undefined;
  const zoneBConfig = regionChunks.zoneB?.letterConfig as
    | ZoneBConfig
    | undefined;
  const zoneCConfig = regionChunks.zoneC?.letterConfig as
    | LetterZoneConfig
    | undefined;
  const zoneDConfig = regionChunks.zoneD?.letterConfig as
    | ZoneDConfig
    | undefined;

  // Assembly states per puzzle stage
  const [snappedPieces, setSnappedPieces] = useState<
    Record<string, SnapZoneConfig>
  >({});
  const [zoneASnapped, setZoneASnapped] = useState<
    Record<string, SnapZoneConfig>
  >({});
  const [zoneBSnapped, setZoneBSnapped] = useState<
    Record<string, SnapZoneConfig>
  >({});
  const [gearSnapped, setGearSnapped] = useState<
    Record<string, SnapZoneConfig>
  >({});
  const [zoneCSnapped, setZoneCSnapped] = useState<
    Record<string, SnapZoneConfig>
  >({});
  const [zoneDSnapped, setZoneDSnapped] = useState<
    Record<string, SnapZoneConfig>
  >({});

  const [draggingPiece, setDraggingPiece] = useState<RaftPieceConfig | null>(
    null,
  );
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);

  // Character & Helper moods
  const [charMood, setCharMood] = useState<CharacterMood>('idle');
  const [allieMood, setAllieMood] = useState<BotMood>('waiting');
  const [beeperMood, setBeeperMood] = useState<BotMood>('waiting');
  const [cocoMood, setCocoMood] = useState<BotMood>('waiting');
  const [dottyMood, setDottyMood] = useState<BotMood>('waiting');

  const hopProgressRef = useRef(0);
  const [hopRoute, setHopRoute] = useState<{
    from: Vec3Tuple;
    to: Vec3Tuple;
    /** 'walk' = steps along the ground; 'hop' (default) = jump in an arc. */
    style?: 'walk' | 'hop';
  } | null>(null);
  const [characterWorldPos, setCharacterWorldPos] = useState<Vec3Tuple>(
    level.level1.characterStartPosition,
  );
  const charMoodRef = useRef<CharacterMood>(charMood);
  const hopRouteRef = useRef(hopRoute);
  const characterWorldPosRef = useRef(characterWorldPos);
  charMoodRef.current = charMood;
  hopRouteRef.current = hopRoute;
  characterWorldPosRef.current = characterWorldPos;
  const [currentHexCellId, setCurrentHexCellId] = useState<string | null>(
    'hex-a1-shore-l',
  );
  const currentHexCellIdRef = useRef<string | null>(currentHexCellId);
  currentHexCellIdRef.current = currentHexCellId;
  const [characterAttachedToRaft, setCharacterAttachedToRaft] = useState(false);

  // Smooth camera exploration focus (null = auto-frame current puzzle phase)
  const cameraFocusRef = useRef<{ x: number; z: number } | null>(null);

  // Effects & bump state
  const [sparkleOrigin, setSparkleOrigin] = useState<Vec3Tuple>([0.32, 0.5, 2.5]);
  const [sparkleTrigger, setSparkleTrigger] = useState(0);
  const [bumpTimes, setBumpTimes] = useState<Record<string, number>>({});
  const lastBumpAudioRef = useRef(0);

  // Raft transform refs for zero-GC per-frame updates
  const raftGroupRef = useRef<THREE.Group>(null);
  const raftZRef = useRef(level.level1.raftPosition[2]);
  const raftPos2DRef = useRef<[number, number]>([
    level.level1.raftPosition[0],
    level.level1.raftPosition[2],
  ]);
  const raftSpeedRef = useRef(0);
  const launchProgressRef = useRef(0);

  // Level 2 drag steering state
  const [steeringRaft, setSteeringRaft] = useState(false);
  const steeringRef = useRef(false);
  const dragTargetRef = useRef<[number, number] | null>(null);
  const goalRingRef = useRef<THREE.Mesh>(null);

  // Live continuous Free Roam character transform, directional grid state & keyboard state
  const liveCharPosRef = useRef<Vec3Tuple | null>(null);
  const livePipQueryPosRef = useRef<Vec3Tuple>(level.level1.characterStartPosition);
  const moveDirRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const liveCharRotRef = useRef(0.22);
  const keysPressedRef = useRef<Record<string, boolean>>({});
  const freeRoamPrevRef = useRef(false);
  const lastHelperGreetRef = useRef<Record<string, number>>({});
  const pendingBeaconBotRef = useRef<BotId | null>(null);
  const pendingStartZoneRef = useRef<Exclude<RegionId, 'prologue'> | null>(null);
  const beaconCooldownRef = useRef<Record<string, number>>({});
  const lastStageVisitNonceRef = useRef(-1);
  const lastStageContinueNonceRef = useRef(-1);
  const lastCancelMissionNonceRef = useRef(-1);
  const lastExitMissionNonceRef = useRef(-1);
  const lastBotDecisionNonceRef = useRef(-1);
  const questStartedZonesRef = useRef<Record<Exclude<RegionId, 'prologue'>, boolean>>({
    zoneA: false,
    zoneB: false,
    zoneC: false,
    zoneD: false,
  });
  const [completedMissionIds, setCompletedMissionIds] = useState<string[]>([]);
  const [activeMissionIds, setActiveMissionIds] = useState<string[]>([]);
  const [activeBotMission, setActiveBotMission] =
    useState<ActiveBotMission | null>(null);
  const activeBotMissionRef = useRef<ActiveBotMission | null>(null);
  const [restingBotId, setRestingBotId] = useState<BotId | null>(null);
  const [botMissionCounts, setBotMissionCounts] = useState<
    Record<BotId, number>
  >({
    allie: 0,
    beeper: 0,
    coco: 0,
    dotty: 0,
  });
  const botMissionCountsRef = useRef(botMissionCounts);
  botMissionCountsRef.current = botMissionCounts;
  const collectedIdsRef = useRef<Set<string>>(new Set());
  const goalReachedRef = useRef(false);

  useEffect(() => {
    activeBotMissionRef.current = activeBotMission;
  }, [activeBotMission]);

  const lastBubbleRef = useRef<ScreenPoint | null>(null);
  const lastStartBadgeRef = useRef<StartBeaconPoint | null>(null);

  const nextZoneToStart: Exclude<RegionId, 'prologue'> | null =
    !completedStages.zoneA && zoneAUnlocked
      ? 'zoneA'
      : !completedStages.zoneB && zoneBUnlocked
        ? 'zoneB'
        : !completedStages.zoneC && zoneCUnlocked
          ? 'zoneC'
          : !completedStages.zoneD && zoneDUnlocked
            ? 'zoneD'
            : null;

  const unlockedRegionCount =
    (zoneAUnlocked ? 1 : 0) +
    (zoneBUnlocked ? 1 : 0) +
    (zoneCUnlocked ? 1 : 0) +
    (zoneDUnlocked ? 1 : 0);

  const completedRegionIds = useMemo(() => {
    const ids: Array<Exclude<RegionId, 'prologue'>> = [];
    if (completedStages.zoneA) ids.push('zoneA');
    if (completedStages.zoneB) ids.push('zoneB');
    if (completedStages.zoneC) ids.push('zoneC');
    if (completedStages.zoneD) ids.push('zoneD');
    return ids;
  }, [completedStages]);

  const triggerSparkle = useCallback((origin: Vec3Tuple) => {
    setSparkleOrigin(origin);
    setSparkleTrigger((v) => v + 1);
  }, []);

  const unlockWorldRegion = useCallback(
    (regionId: Exclude<RegionId, 'prologue'>) => {
      const chunk = worldDirector.unlockRegion(regionId);
      setRegionChunks((prev) =>
        prev[regionId] ? prev : { ...prev, [regionId]: chunk },
      );
      setDynamicCollectibles((prev) => {
        const existingIds = new Set(prev.map((c) => c.id));
        const additions = chunk.initialCollectibles.filter(
          (c) => !existingIds.has(c.id),
        );
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
    },
    [worldDirector],
  );

  const handleCollectDynamicItem = useCallback(
    (item: DynamicCollectible) => {
      if (collectedIdsRef.current.has(item.id)) return;
      collectedIdsRef.current.add(item.id);
      toyAudio.unlock();
      onUserInteraction();
      freeRoamStarsRef.current += 1;
      triggerSparkle([
        item.position[0],
        item.position[1] + 0.25,
        item.position[2],
      ]);

      const curMission = activeBotMissionRef.current;
      if (item.missionId && curMission && item.missionId === curMission.missionId) {
        const nextCollected = curMission.collected + 1;
        if (nextCollected >= curMission.total) {
          freeRoamStarsRef.current += 3;
          onFreeRoamStarsChange(freeRoamStarsRef.current);
          toyAudio.playRaftComplete();
          setCompletedMissionIds((prev) =>
            prev.includes(curMission.missionId)
              ? prev
              : [...prev, curMission.missionId],
          );
          setActiveMissionIds((prev) =>
            prev.filter((id) => id !== curMission.missionId),
          );
          setBotMissionCounts((prev) => ({
            ...prev,
            [curMission.botId]: (prev[curMission.botId] ?? 0) + 1,
          }));
          setRestingBotId(curMission.botId);
          setActiveBotMission(null);
          activeBotMissionRef.current = null;
          onActiveMissionChange(null);
          onMissionCelebration({
            botId: curMission.botId,
            letter: curMission.letter,
            accentColor: curMission.accentColor,
            nonce: Date.now(),
          });
          if (curMission.botId === 'allie') setAllieMood('cheering');
          else if (curMission.botId === 'beeper') setBeeperMood('cheering');
          else if (curMission.botId === 'coco') setCocoMood('cheering');
          else setDottyMood('cheering');
        } else {
          onFreeRoamStarsChange(freeRoamStarsRef.current);
          toyAudio.playSnap((nextCollected - 1) % 4);
          const updated: ActiveBotMission = {
            ...curMission,
            collected: nextCollected,
          };
          setActiveBotMission(updated);
          activeBotMissionRef.current = updated;
          onActiveMissionChange(updated);
        }

        setDynamicCollectibles((prev) => prev.filter((c) => c.id !== item.id));
        return;
      }

      onFreeRoamStarsChange(freeRoamStarsRef.current);
      toyAudio.playSnap((freeRoamStarsRef.current - 1) % 4);
      setDynamicCollectibles((prev) => {
        const remaining = prev.filter((c) => c.id !== item.id);
        const next = worldDirector.spawnNextCollectible(
          remaining.map((c) => c.id),
        );
        return next ? [...remaining, next] : remaining;
      });
    },
    [
      onUserInteraction,
      onFreeRoamStarsChange,
      onActiveMissionChange,
      onMissionCelebration,
      triggerSparkle,
      worldDirector,
    ],
  );

  // Get Pip's live 3D position even mid-hop so chained taps never stutter (stable callback)
  const getCurrentPipPos = useCallback((): Vec3Tuple => {
    const activeHop = hopRouteRef.current;
    if (charMoodRef.current === 'hopping' && activeHop) {
      const p = THREE.MathUtils.clamp(hopProgressRef.current, 0, 1);
      return [
        THREE.MathUtils.lerp(activeHop.from[0], activeHop.to[0], p),
        THREE.MathUtils.lerp(activeHop.from[1], activeHop.to[1], p),
        THREE.MathUtils.lerp(activeHop.from[2], activeHop.to[2], p),
      ];
    }
    return characterWorldPosRef.current;
  }, []);

  const movePipTo = useCallback(
    (
      to: Vec3Tuple,
      opts?: { cellId?: string | null; followCamera?: boolean },
    ) => {
      const from = getCurrentPipPos();
      hopProgressRef.current = 0;
      const style: 'walk' | 'hop' = routeCrossesWater(from, to) ? 'hop' : 'walk';
      const nextRoute = { from, to, style };
      hopRouteRef.current = nextRoute;
      charMoodRef.current = 'hopping';
      setHopRoute(nextRoute);
      setCharMood('hopping');
      if (opts?.cellId !== undefined) {
        currentHexCellIdRef.current = opts.cellId;
        setCurrentHexCellId(opts.cellId);
      } else {
        currentHexCellIdRef.current = null;
        setCurrentHexCellId(null);
      }
      if (opts?.followCamera) {
        cameraFocusRef.current = { x: to[0], z: to[2] };
      }
    },
    [getCurrentPipPos],
  );

  // Notify App.tsx when zones unlock
  useEffect(() => {
    onUnlockedZonesChange({
      zoneA: zoneAUnlocked,
      zoneB: zoneBUnlocked,
      zoneC: zoneCUnlocked,
      zoneD: zoneDUnlocked,
    });
  }, [zoneAUnlocked, zoneBUnlocked, zoneCUnlocked, zoneDUnlocked, onUnlockedZonesChange]);

  // Reset camera exploration focus onto the active puzzle when entering puzzle/sailing phases (keep stageComplete focus intact)
  useEffect(() => {
    if (!freeRoam && phase !== 'stageComplete') {
      cameraFocusRef.current = null;
    }
  }, [phase, freeRoam]);

  // Keyboard WASD / Arrow steering support for Free Roam
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = false;
    };
    const onBlur = () => {
      keysPressedRef.current = {};
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Sync live Free Roam buffer cleanly on mode enter/exit
  useEffect(() => {
    if (freeRoam && !freeRoamPrevRef.current) {
      const hasPendingHop =
        charMoodRef.current === 'hopping' && hopRouteRef.current !== null;
      if (!hasPendingHop) {
        const pos = getCurrentPipPos();
        liveCharPosRef.current = [...pos];
        liveCharRotRef.current = 0.25;
        cameraFocusRef.current = { x: pos[0], z: pos[2] };
        const nextMood = phase === 'celebrating' ? 'dancing' : 'idle';
        hopRouteRef.current = null;
        charMoodRef.current = nextMood;
        setHopRoute(null);
        setCharMood(nextMood);
      } else {
        const hopTo = hopRouteRef.current!.to;
        cameraFocusRef.current = { x: hopTo[0], z: hopTo[2] };
      }
    } else if (!freeRoam && freeRoamPrevRef.current) {
      if (liveCharPosRef.current) {
        const snapPos: Vec3Tuple = [...liveCharPosRef.current];
        characterWorldPosRef.current = snapPos;
        setCharacterWorldPos(snapPos);
        liveCharPosRef.current = null;
      }
      if (phase !== 'stageComplete') {
        cameraFocusRef.current = null;
      }
      const nextMood = phase === 'celebrating' ? 'dancing' : 'idle';
      charMoodRef.current = nextMood;
      setCharMood(nextMood);
    }
    freeRoamPrevRef.current = freeRoam;
  }, [freeRoam, getCurrentPipPos, phase]);

  // Handle top-bar stage badge quick-visit requests so kids can revisit passed zones anytime
  useEffect(() => {
    if (!stageVisitRequest || characterAttachedToRaft) return;
    if (lastStageVisitNonceRef.current === stageVisitRequest.nonce) return;
    lastStageVisitNonceRef.current = stageVisitRequest.nonce;

    liveCharPosRef.current = null;
    pendingBeaconBotRef.current = null;
    pendingStartZoneRef.current = null;
    if (phase === 'stageComplete') {
      onCompletedStageChange(null);
      onPhaseChange('roaming');
    }
    const { zoneId } = stageVisitRequest;
    toyAudio.unlock();
    toyAudio.playPickup();
    if (zoneId === 1 && zoneAUnlocked) {
      movePipTo([0, 0.36, -6.75], { cellId: 'hex-sunny-w', followCamera: true });
      cameraFocusRef.current = { x: 0, z: -5.85 };
    } else if (zoneId === 2 && zoneAUnlocked) {
      movePipTo(level.zoneA.characterPosition, {
        cellId: 'hex-za-west',
        followCamera: true,
      });
      cameraFocusRef.current = { x: 0, z: -12.4 };
    } else if (zoneId === 3 && zoneBUnlocked) {
      movePipTo(level.zoneB.characterPosition, {
        cellId: 'hex-zb-west',
        followCamera: true,
      });
      cameraFocusRef.current = { x: 0, z: -20.2 };
    } else if (zoneId === 4 && zoneCUnlocked) {
      movePipTo(level.zoneC.characterPosition, {
        cellId: 'hex-zc-west',
        followCamera: true,
      });
      cameraFocusRef.current = { x: 0, z: -28.6 };
    } else if (zoneId === 5 && zoneDUnlocked) {
      movePipTo(level.zoneD.characterPosition, {
        cellId: 'hex-zd-west',
        followCamera: true,
      });
      cameraFocusRef.current = { x: 0, z: -37.8 };
    }
  }, [
    stageVisitRequest,
    characterAttachedToRaft,
    zoneAUnlocked,
    zoneBUnlocked,
    zoneCUnlocked,
    zoneDUnlocked,
    phase,
    level,
    movePipTo,
    onCompletedStageChange,
    onPhaseChange,
  ]);

  // Handle Stage Complete Continue choices ('explore' vs 'next')
  useEffect(() => {
    if (!stageContinueRequest) return;
    if (lastStageContinueNonceRef.current === stageContinueRequest.nonce) return;
    lastStageContinueNonceRef.current = stageContinueRequest.nonce;

    toyAudio.unlock();
    toyAudio.playPickup();
    const finished = completedStage;
    onCompletedStageChange(null);
    onPhaseChange('roaming');

    if (stageContinueRequest.mode === 'explore') {
      const pos = getCurrentPipPos();
      liveCharPosRef.current = [...pos];
      cameraFocusRef.current = { x: pos[0], z: pos[2] };
      charMoodRef.current = 'idle';
      setCharMood('idle');
    } else {
      const targetZone: Exclude<RegionId, 'prologue'> =
        finished === 'prologue'
          ? 'zoneA'
          : finished === 'zoneA'
            ? 'zoneB'
            : finished === 'zoneB'
              ? 'zoneC'
              : finished === 'zoneC'
                ? 'zoneD'
                : nextZoneToStart ?? 'zoneA';
      const targetBeacon = ZONE_START_BEACONS[targetZone];
      liveCharPosRef.current = null;
      movePipTo(targetBeacon.entryPos, {
        cellId: targetBeacon.entryCellId,
        followCamera: true,
      });
    }
  }, [
    stageContinueRequest,
    completedStage,
    nextZoneToStart,
    onCompletedStageChange,
    onPhaseChange,
    getCurrentPipPos,
    movePipTo,
  ]);

  // Compute screen-projected coordinates for opening hand drag/tap demos
  useEffect(() => {
    const demoPhases: GamePhase[] = [
      'building',
      'crossing',
      'roaming',
      'zoneA_letter',
      'zoneA_helper',
      'zoneB_letter',
      'zoneB_helper',
      'zoneB_quest',
      'zoneC_letter',
      'zoneC_helper',
      'zoneD_letter',
      'zoneD_helper',
      'zoneD_quest',
    ];
    if (!demoPhases.includes(phase)) {
      onDemoCoordsChange(null);
      return;
    }

    const updateCoords = () => {
      camera.updateMatrixWorld();
      const projectPoint = (wx: number, wy: number, wz: number) => {
        _projVec.set(wx, wy, wz).project(camera);
        return {
          x: ((_projVec.x + 1) / 2) * size.width,
          y: ((-_projVec.y + 1) / 2) * size.height,
        };
      };

      if (phase === 'building') {
        const firstPiece = level.level1.pieces[0];
        const firstZone = level.level1.snapZones[0];
        const zoneWorld = levelManager.getZoneWorldPosition(firstZone);
        const from = projectPoint(
          firstPiece.startPosition[0],
          firstPiece.startPosition[1] + 0.2,
          firstPiece.startPosition[2],
        );
        const to = projectPoint(zoneWorld[0], zoneWorld[1] + 0.25, zoneWorld[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'crossing') {
        const from = projectPoint(
          level.level2.startRaftPosition[0],
          0.4,
          level.level2.startRaftPosition[2],
        );
        const to = projectPoint(
          level.level2.goalPosition[0],
          0.3,
          level.level2.goalPosition[2] + 0.9,
        );
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'roaming' && nextZoneToStart) {
        const sp = level[nextZoneToStart].templatePosition;
        const from = projectPoint(sp[0], sp[1] + 1.05, sp[2]);
        const to = projectPoint(sp[0], sp[1] + 0.35, sp[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneA_letter') {
        const firstPiece = level.zoneA.pieces[0];
        const firstZone = level.zoneA.snapZones[0];
        const zoneWorld = levelManager.getZoneWorldPosition(
          firstZone,
          level.zoneA.templatePosition,
          1.0,
        );
        const from = projectPoint(
          firstPiece.startPosition[0],
          firstPiece.startPosition[1] + 0.2,
          firstPiece.startPosition[2],
        );
        const to = projectPoint(zoneWorld[0], zoneWorld[1] + 0.2, zoneWorld[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneA_helper') {
        const bp = BOT_BEACONS.allie.pos;
        const from = projectPoint(bp[0], bp[1] + 1.0, bp[2]);
        const to = projectPoint(bp[0], bp[1] + 0.5, bp[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneB_letter') {
        const firstPiece = level.zoneB.pieces[0];
        const firstZone = level.zoneB.snapZones[0];
        const zoneWorld = levelManager.getZoneWorldPosition(
          firstZone,
          level.zoneB.templatePosition,
          1.0,
        );
        const from = projectPoint(
          firstPiece.startPosition[0],
          firstPiece.startPosition[1] + 0.2,
          firstPiece.startPosition[2],
        );
        const to = projectPoint(zoneWorld[0], zoneWorld[1] + 0.2, zoneWorld[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneB_helper') {
        const bp = BOT_BEACONS.beeper.pos;
        const from = projectPoint(bp[0], bp[1] + 1.0, bp[2]);
        const to = projectPoint(bp[0], bp[1] + 0.5, bp[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneB_quest') {
        const firstGear = level.zoneB.gearPieces[0];
        const firstZone = level.zoneB.gearSnapZones[0];
        const zoneWorld = levelManager.getZoneWorldPosition(
          firstZone,
          level.zoneB.archPosition,
          1.0,
        );
        const from = projectPoint(
          firstGear.startPosition[0],
          firstGear.startPosition[1] + 0.2,
          firstGear.startPosition[2],
        );
        const to = projectPoint(zoneWorld[0], zoneWorld[1] + 0.2, zoneWorld[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneC_letter') {
        const firstPiece = level.zoneC.pieces[0];
        const firstZone = level.zoneC.snapZones[0];
        const zoneWorld = levelManager.getZoneWorldPosition(
          firstZone,
          level.zoneC.templatePosition,
          1.0,
        );
        const from = projectPoint(
          firstPiece.startPosition[0],
          firstPiece.startPosition[1] + 0.2,
          firstPiece.startPosition[2],
        );
        const to = projectPoint(zoneWorld[0], zoneWorld[1] + 0.2, zoneWorld[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneC_helper') {
        const bp = BOT_BEACONS.coco.pos;
        const from = projectPoint(bp[0], bp[1] + 1.0, bp[2]);
        const to = projectPoint(bp[0], bp[1] + 0.5, bp[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneD_letter') {
        const firstPiece = level.zoneD.pieces[0];
        const firstZone = level.zoneD.snapZones[0];
        const zoneWorld = levelManager.getZoneWorldPosition(
          firstZone,
          level.zoneD.templatePosition,
          1.0,
        );
        const from = projectPoint(
          firstPiece.startPosition[0],
          firstPiece.startPosition[1] + 0.2,
          firstPiece.startPosition[2],
        );
        const to = projectPoint(zoneWorld[0], zoneWorld[1] + 0.2, zoneWorld[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneD_helper') {
        const bp = BOT_BEACONS.dotty.pos;
        const from = projectPoint(bp[0], bp[1] + 1.0, bp[2]);
        const to = projectPoint(bp[0], bp[1] + 0.5, bp[2]);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      } else if (phase === 'zoneD_quest') {
        const mp = level.zoneD.magnetStartPosition;
        const from = projectPoint(mp[0], mp[1] + 0.15, mp[2]);
        const to = projectPoint(-1.62, 0.4, -38.1);
        onDemoCoordsChange({ fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
      }
    };

    const timer = window.setTimeout(updateCoords, 680);
    return () => window.clearTimeout(timer);
  }, [phase, nextZoneToStart, size.width, size.height, camera, level, levelManager, onDemoCoordsChange]);

  // Clear helper speech bubble & start beacon badge coords when inactive
  useEffect(() => {
    const showBubble =
      phase === 'zoneA_helper' ||
      phase === 'zoneA_quest' ||
      phase === 'zoneB_helper' ||
      phase === 'zoneB_quest' ||
      phase === 'zoneC_helper' ||
      phase === 'zoneC_quest' ||
      phase === 'zoneD_helper' ||
      phase === 'zoneD_quest' ||
      phase === 'celebrating';
    if (!showBubble) {
      lastBubbleRef.current = null;
      onHelperBubbleCoordsChange(null);
    }
    if (phase !== 'roaming' || !nextZoneToStart) {
      lastStartBadgeRef.current = null;
      onStartBeaconCoordsChange(null);
    }
  }, [phase, nextZoneToStart, onHelperBubbleCoordsChange, onStartBeaconCoordsChange]);

  // Reset everything cleanly when Replay is pressed
  useEffect(() => {
    worldDirector.reset();
    levelManager.reset();
    physics.reset(
      bootManifest.levelConfig.level2.startRaftPosition[0],
      bootManifest.levelConfig.level2.startRaftPosition[2],
    );
    cameraFocusRef.current = null;
    liveCharPosRef.current = null;
    pendingBeaconBotRef.current = null;
    pendingStartZoneRef.current = null;
    beaconCooldownRef.current = {};
    lastStageVisitNonceRef.current = -1;
    lastStageContinueNonceRef.current = -1;
    lastCancelMissionNonceRef.current = -1;
    lastExitMissionNonceRef.current = -1;
    lastBotDecisionNonceRef.current = -1;
    questStartedZonesRef.current = {
      zoneA: false,
      zoneB: false,
      zoneC: false,
      zoneD: false,
    };
    moveDirRef.current = { x: 0, z: 0 };
    collectedIdsRef.current.clear();
    goalReachedRef.current = false;
    freeRoamStarsRef.current = 0;
    onFreeRoamStarsChange(0);
    onActiveMissionChange(null);
    onMissionCelebration(null);
    onBotDialogChange(null);
    onCompletedStageChange(null);
    onStartBeaconCoordsChange(null);
    setCompletedMissionIds([]);
    setActiveMissionIds([]);
    setActiveBotMission(null);
    activeBotMissionRef.current = null;
    setRestingBotId(null);
    const emptyCounts = { allie: 0, beeper: 0, coco: 0, dotty: 0 };
    botMissionCountsRef.current = emptyCounts;
    setBotMissionCounts(emptyCounts);
    setRegionChunks({});
    setDynamicCollectibles([]);
    setSnappedPieces({});
    setZoneASnapped({});
    setZoneBSnapped({});
    setGearSnapped({});
    setZoneCSnapped({});
    setZoneDSnapped({});
    setDraggingPiece(null);
    setHoveredZoneId(null);
    charMoodRef.current = 'idle';
    setCharMood('idle');
    setAllieMood('waiting');
    setBeeperMood('waiting');
    setCocoMood('waiting');
    setDottyMood('waiting');
    hopProgressRef.current = 0;
    hopRouteRef.current = null;
    setHopRoute(null);
    const startPos = bootManifest.levelConfig.level1.characterStartPosition;
    characterWorldPosRef.current = startPos;
    setCharacterWorldPos(startPos);
    currentHexCellIdRef.current = 'hex-a1-shore-l';
    setCurrentHexCellId('hex-a1-shore-l');
    setCharacterAttachedToRaft(false);
    onBoardedChange(false);
    setSteeringRaft(false);
    steeringRef.current = false;
    dragTargetRef.current = null;
    launchProgressRef.current = 0;
    raftZRef.current = bootManifest.levelConfig.level1.raftPosition[2];
    raftPos2DRef.current = [
      bootManifest.levelConfig.level1.raftPosition[0],
      bootManifest.levelConfig.level1.raftPosition[2],
    ];
    if (raftGroupRef.current) {
      raftGroupRef.current.position.set(
        ...bootManifest.levelConfig.level1.raftPosition,
      );
      raftGroupRef.current.rotation.set(0, 0, 0);
    }
    onSnappedCountChange(0, bootManifest.levelConfig.level1.pieces.length);
  }, [
    resetCounter,
    bootManifest,
    worldDirector,
    levelManager,
    physics,
    onBotDialogChange,
    onActiveMissionChange,
    onMissionCelebration,
    onCompletedStageChange,
    onStartBeaconCoordsChange,
    onFreeRoamStarsChange,
    onSnappedCountChange,
    onBoardedChange,
  ]);

  // Allow dismissing an active Free Roam mission from the HUD
  useEffect(() => {
    if (!cancelMissionRequest) return;
    if (lastCancelMissionNonceRef.current === cancelMissionRequest.nonce) return;
    lastCancelMissionNonceRef.current = cancelMissionRequest.nonce;

    toyAudio.unlock();
    toyAudio.playReturn();
    setActiveBotMission(null);
    activeBotMissionRef.current = null;
    onActiveMissionChange(null);
    setActiveMissionIds([]);
    setDynamicCollectibles((prev) => prev.filter((c) => !c.missionId));
  }, [cancelMissionRequest, onActiveMissionChange]);

  // Allow exiting a locked Main Quest back to Free Roam anytime
  useEffect(() => {
    if (!exitMissionRequest) return;
    if (lastExitMissionNonceRef.current === exitMissionRequest.nonce) return;
    lastExitMissionNonceRef.current = exitMissionRequest.nonce;

    const currentZone: Exclude<RegionId, 'prologue'> | null =
      phase.startsWith('zoneA_')
        ? 'zoneA'
        : phase.startsWith('zoneB_')
          ? 'zoneB'
          : phase.startsWith('zoneC_')
            ? 'zoneC'
            : phase.startsWith('zoneD_')
              ? 'zoneD'
              : null;
    if (!currentZone) return;

    beaconCooldownRef.current['quest-exit'] = performance.now();
    liveCharPosRef.current = null;
    pendingBeaconBotRef.current = null;
    pendingStartZoneRef.current = null;
    setDraggingPiece(null);
    setHoveredZoneId(null);
    onBotDialogChange(null);
    const exitTarget = ZONE_START_BEACONS[currentZone];
    movePipTo(exitTarget.entryPos, {
      cellId: exitTarget.entryCellId,
      followCamera: true,
    });
    onPhaseChange('roaming');
  }, [exitMissionRequest, phase, movePipTo, onBotDialogChange, onPhaseChange]);

  // Kick off launch animation when phase enters 'launching'
  useEffect(() => {
    if (phase === 'launching') {
      goalReachedRef.current = false;
      launchProgressRef.current = 0;
      setCharacterAttachedToRaft(true);
      charMoodRef.current = 'sailing';
      setCharMood('sailing');
    }
  }, [phase]);

  // Zone A Mini-Quest Completion (Allie's Bridge Repair) -> Clear Stage Complete Celebration
  useEffect(() => {
    if (phase !== 'zoneA_quest' || zoneARepairedCount < 3) return;
    setAllieMood('cheering');
    triggerSparkle([0, 0.7, -16.15]);
    const timer = window.setTimeout(() => {
      toyAudio.playAreaUnlock();
      unlockWorldRegion('zoneB');
      setHoveredZoneId(null);
      setCharMood('dancing');
      cameraFocusRef.current = { x: -0.5, z: -15.0 };
      onStageDone('zoneA');
      onCompletedStageChange('zoneA');
      onPhaseChange('stageComplete');
    }, 850);
    return () => window.clearTimeout(timer);
  }, [
    phase,
    zoneARepairedCount,
    onPhaseChange,
    onStageDone,
    onCompletedStageChange,
    triggerSparkle,
    unlockWorldRegion,
  ]);

  // Zone C Mini-Quest Completion (Coco's Bubble Rescue & Lighthouse) -> Clear Stage Complete Celebration
  useEffect(() => {
    if (phase !== 'zoneC_quest' || zoneCRescuedCount < 3) return;
    setCocoMood('cheering');
    triggerSparkle([2.1, 1.45, -30.1]);
    const timer = window.setTimeout(() => {
      toyAudio.playAreaUnlock();
      unlockWorldRegion('zoneD');
      setHoveredZoneId(null);
      setCharMood('dancing');
      cameraFocusRef.current = { x: 0.0, z: -30.0 };
      onStageDone('zoneC');
      onCompletedStageChange('zoneC');
      onPhaseChange('stageComplete');
    }, 850);
    return () => window.clearTimeout(timer);
  }, [
    phase,
    zoneCRescuedCount,
    onPhaseChange,
    onStageDone,
    onCompletedStageChange,
    triggerSparkle,
    unlockWorldRegion,
  ]);

  // --- INTERACTIVE WORLD PROPS (FISH LAKES, BERRY BUSHES, SOLVED LETTERS) ---
  const handleTapLake = useCallback(
    (worldPos: Vec3Tuple) => {
      toyAudio.unlock();
      onUserInteraction();
      toyAudio.playFishSplash();
      triggerSparkle(worldPos);
    },
    [onUserInteraction, triggerSparkle],
  );

  const handleTapProp = useCallback(
    (worldPos: Vec3Tuple) => {
      toyAudio.unlock();
      onUserInteraction();
      toyAudio.playPropBounce();
      triggerSparkle(worldPos);
    },
    [onUserInteraction, triggerSparkle],
  );

  // --- PROLOGUE RAFT PIECE HANDLERS ---
  const handlePieceDragStart = useCallback(
    (piece: RaftPieceConfig) => {
      toyAudio.unlock();
      toyAudio.playPickup();
      onUserInteraction();
      cameraFocusRef.current = null;
      setDraggingPiece(piece);
    },
    [onUserInteraction],
  );

  const handlePieceDragMove = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      const match = levelManager.findMatchingSnapZone(piece, worldPos);
      setHoveredZoneId(match ? match.id : null);
    },
    [levelManager],
  );

  const handlePieceDragEnd = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      setDraggingPiece(null);
      setHoveredZoneId(null);

      const match = levelManager.findMatchingSnapZone(piece, worldPos);
      if (!match) {
        toyAudio.playReturn();
        return;
      }

      levelManager.commitSnap(match.id, piece.id);
      const count = levelManager.getSnappedCount();
      const total = levelManager.getTotalPieceCount();
      onSnappedCountChange(count, total);

      setSnappedPieces((prev) => ({
        ...prev,
        [piece.id]: match,
      }));

      const zoneWorld = levelManager.getZoneWorldPosition(match);
      triggerSparkle([zoneWorld[0], zoneWorld[1] + 0.45, zoneWorld[2]]);
      toyAudio.playSnap(count - 1);

      if (levelManager.isRaftComplete()) {
        toyAudio.playRaftComplete();
        movePipTo([
          level.level1.raftPosition[0] +
            level.level1.characterBoardOffset[0] * RAFT_SCALE,
          level.level1.raftPosition[1] +
            level.level1.characterBoardOffset[1] * RAFT_SCALE,
          level.level1.raftPosition[2] +
            level.level1.characterBoardOffset[2] * RAFT_SCALE,
        ]);
        onPhaseChange('raftReady');
      } else {
        setCharMood('excited');
        window.setTimeout(() => {
          setCharMood((curr) => (curr === 'excited' ? 'idle' : curr));
        }, 700);
      }
    },
    [level, levelManager, onPhaseChange, onSnappedCountChange, triggerSparkle, movePipTo],
  );

  // --- ZONE A: LETTER "A" HANDLERS ---
  const handleZoneADragMove = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneA.snapZones,
        level.zoneA.templatePosition,
        1.0,
        zoneASnapped,
      );
      setHoveredZoneId(match ? match.id : null);
    },
    [level, levelManager, zoneASnapped],
  );

  const handleZoneADragEnd = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      setDraggingPiece(null);
      setHoveredZoneId(null);

      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneA.snapZones,
        level.zoneA.templatePosition,
        1.0,
        zoneASnapped,
      );
      if (!match) {
        toyAudio.playReturn();
        return;
      }

      const nextSnapped = { ...zoneASnapped, [piece.id]: match };
      setZoneASnapped(nextSnapped);

      const zoneWorld = levelManager.getZoneWorldPosition(
        match,
        level.zoneA.templatePosition,
        1.0,
      );
      triggerSparkle([zoneWorld[0], zoneWorld[1] + 0.4, zoneWorld[2]]);
      const snappedCount = Object.keys(nextSnapped).length;
      toyAudio.playSnap(snappedCount - 1);

      if (snappedCount >= level.zoneA.snapZones.length) {
        // Letter "A" complete -> Unlock Allie & auto-hop Pip beside Allie's beacon!
        toyAudio.playAreaUnlock();
        setAllieMood('waiting');
        movePipTo(BOT_BEACONS.allie.pos, {
          cellId: BOT_BEACONS.allie.cellId,
          followCamera: true,
        });
        triggerSparkle([
          level.zoneA.helperPosition[0],
          level.zoneA.helperPosition[1] + 0.9,
          level.zoneA.helperPosition[2],
        ]);
        onPhaseChange('zoneA_helper');
      } else {
        setCharMood('excited');
        window.setTimeout(() => {
          setCharMood((curr) => (curr === 'excited' ? 'idle' : curr));
        }, 700);
      }
    },
    [level, levelManager, zoneASnapped, onPhaseChange, triggerSparkle, movePipTo],
  );

  // --- ZONE B: LETTER "B" HANDLERS ---
  const handleZoneBDragMove = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneB.snapZones,
        level.zoneB.templatePosition,
        1.0,
        zoneBSnapped,
      );
      setHoveredZoneId(match ? match.id : null);
    },
    [level, levelManager, zoneBSnapped],
  );

  const handleZoneBDragEnd = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      setDraggingPiece(null);
      setHoveredZoneId(null);

      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneB.snapZones,
        level.zoneB.templatePosition,
        1.0,
        zoneBSnapped,
      );
      if (!match) {
        toyAudio.playReturn();
        return;
      }

      const nextSnapped = { ...zoneBSnapped, [piece.id]: match };
      setZoneBSnapped(nextSnapped);

      const zoneWorld = levelManager.getZoneWorldPosition(
        match,
        level.zoneB.templatePosition,
        1.0,
      );
      triggerSparkle([zoneWorld[0], zoneWorld[1] + 0.4, zoneWorld[2]]);
      const snappedCount = Object.keys(nextSnapped).length;
      toyAudio.playSnap(snappedCount - 1);

      if (snappedCount >= level.zoneB.snapZones.length) {
        // Letter "B" complete -> Unlock Beeper & auto-hop Pip beside Beeper's beacon!
        toyAudio.playAreaUnlock();
        setBeeperMood('waiting');
        movePipTo(BOT_BEACONS.beeper.pos, {
          cellId: BOT_BEACONS.beeper.cellId,
          followCamera: true,
        });
        triggerSparkle([
          level.zoneB.helperPosition[0],
          level.zoneB.helperPosition[1] + 0.95,
          level.zoneB.helperPosition[2],
        ]);
        onPhaseChange('zoneB_helper');
      } else {
        setCharMood('excited');
        window.setTimeout(() => {
          setCharMood((curr) => (curr === 'excited' ? 'idle' : curr));
        }, 700);
      }
    },
    [level, levelManager, zoneBSnapped, onPhaseChange, triggerSparkle, movePipTo],
  );

  // --- ZONE B QUEST: 3 RAINBOW GEARS HANDLERS ---
  const handleGearDragMove = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneB.gearSnapZones,
        level.zoneB.archPosition,
        1.0,
        gearSnapped,
      );
      setHoveredZoneId(match ? match.id : null);
    },
    [level, levelManager, gearSnapped],
  );

  const handleGearDragEnd = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      setDraggingPiece(null);
      setHoveredZoneId(null);

      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneB.gearSnapZones,
        level.zoneB.archPosition,
        1.0,
        gearSnapped,
      );
      if (!match) {
        toyAudio.playReturn();
        return;
      }

      const nextSnapped = { ...gearSnapped, [piece.id]: match };
      setGearSnapped(nextSnapped);

      const zoneWorld = levelManager.getZoneWorldPosition(
        match,
        level.zoneB.archPosition,
        1.0,
      );
      triggerSparkle([zoneWorld[0], zoneWorld[1] + 0.45, zoneWorld[2]]);
      const snappedCount = Object.keys(nextSnapped).length;
      toyAudio.playSnap(snappedCount - 1);

      if (snappedCount >= level.zoneB.gearSnapZones.length) {
        // Rainbow Gears complete -> Free Little Bluebird, stream Zone C & show Stage Complete!
        setBeeperMood('cheering');
        unlockWorldRegion('zoneC');
        triggerSparkle([0.25, 2.35, -23.13]);
        window.setTimeout(() => {
          toyAudio.playAreaUnlock();
          setHoveredZoneId(null);
          setCharMood('dancing');
          cameraFocusRef.current = { x: -0.4, z: -22.2 };
          onStageDone('zoneB');
          onCompletedStageChange('zoneB');
          onPhaseChange('stageComplete');
        }, 850);
      } else {
        setCharMood('excited');
        window.setTimeout(() => {
          setCharMood((curr) => (curr === 'excited' ? 'idle' : curr));
        }, 700);
      }
    },
    [
      level,
      levelManager,
      gearSnapped,
      onPhaseChange,
      onStageDone,
      onCompletedStageChange,
      triggerSparkle,
      unlockWorldRegion,
    ],
  );

  // --- ZONE C: LETTER "C" HANDLERS ---
  const handleZoneCDragMove = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneC.snapZones,
        level.zoneC.templatePosition,
        1.0,
        zoneCSnapped,
      );
      setHoveredZoneId(match ? match.id : null);
    },
    [level, levelManager, zoneCSnapped],
  );

  const handleZoneCDragEnd = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      setDraggingPiece(null);
      setHoveredZoneId(null);

      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneC.snapZones,
        level.zoneC.templatePosition,
        1.0,
        zoneCSnapped,
      );
      if (!match) {
        toyAudio.playReturn();
        return;
      }

      const nextSnapped = { ...zoneCSnapped, [piece.id]: match };
      setZoneCSnapped(nextSnapped);

      const zoneWorld = levelManager.getZoneWorldPosition(
        match,
        level.zoneC.templatePosition,
        1.0,
      );
      triggerSparkle([zoneWorld[0], zoneWorld[1] + 0.4, zoneWorld[2]]);
      const snappedCount = Object.keys(nextSnapped).length;
      toyAudio.playSnap(snappedCount - 1);

      if (snappedCount >= level.zoneC.snapZones.length) {
        // Letter "C" complete -> Unlock Coco & auto-hop Pip beside Coco's beacon!
        toyAudio.playAreaUnlock();
        setCocoMood('waiting');
        movePipTo(BOT_BEACONS.coco.pos, {
          cellId: BOT_BEACONS.coco.cellId,
          followCamera: true,
        });
        triggerSparkle([
          level.zoneC.helperPosition[0],
          level.zoneC.helperPosition[1] + 0.9,
          level.zoneC.helperPosition[2],
        ]);
        onPhaseChange('zoneC_helper');
      } else {
        setCharMood('excited');
        window.setTimeout(() => {
          setCharMood((curr) => (curr === 'excited' ? 'idle' : curr));
        }, 700);
      }
    },
    [level, levelManager, zoneCSnapped, onPhaseChange, triggerSparkle, movePipTo],
  );

  // --- ZONE D: LETTER "D" (MAGNETIC SNAPPING) HANDLERS ---
  const handleZoneDDragMove = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneD.snapZones,
        level.zoneD.templatePosition,
        1.0,
        zoneDSnapped,
      );
      setHoveredZoneId(match ? match.id : null);
    },
    [level, levelManager, zoneDSnapped],
  );

  const handleZoneDDragEnd = useCallback(
    (piece: RaftPieceConfig, worldPos: Vec3Tuple) => {
      setDraggingPiece(null);
      setHoveredZoneId(null);

      const match = levelManager.findMatchingSnapZone(
        piece,
        worldPos,
        level.zoneD.snapZones,
        level.zoneD.templatePosition,
        1.0,
        zoneDSnapped,
      );
      if (!match) {
        toyAudio.playReturn();
        return;
      }

      const nextSnapped = { ...zoneDSnapped, [piece.id]: match };
      setZoneDSnapped(nextSnapped);

      const zoneWorld = levelManager.getZoneWorldPosition(
        match,
        level.zoneD.templatePosition,
        1.0,
      );
      triggerSparkle([zoneWorld[0], zoneWorld[1] + 0.4, zoneWorld[2]]);
      const snappedCount = Object.keys(nextSnapped).length;
      toyAudio.playMagnetClink(snappedCount - 1);

      if (snappedCount >= level.zoneD.snapZones.length) {
        // Letter "D" complete -> Unlock Dotty & auto-hop Pip beside Dotty's beacon!
        toyAudio.playAreaUnlock();
        setDottyMood('waiting');
        movePipTo(BOT_BEACONS.dotty.pos, {
          cellId: BOT_BEACONS.dotty.cellId,
          followCamera: true,
        });
        triggerSparkle([
          level.zoneD.helperPosition[0],
          level.zoneD.helperPosition[1] + 0.9,
          level.zoneD.helperPosition[2],
        ]);
        onPhaseChange('zoneD_helper');
      } else {
        setCharMood('excited');
        window.setTimeout(() => {
          setCharMood((curr) => (curr === 'excited' ? 'idle' : curr));
        }, 700);
      }
    },
    [level, levelManager, zoneDSnapped, onPhaseChange, triggerSparkle, movePipTo],
  );

  // --- GTA-STYLE HEX BEACON ENTRY & BOT DIALOG WORKFLOW ---
  const openBotDialog = useCallback(
    (botId: BotId) => {
      toyAudio.unlock();
      toyAudio.playBotTalk();
      if (botId === 'allie') {
        setAllieMood('talking');
        triggerSparkle([
          level.zoneA.helperPosition[0],
          level.zoneA.helperPosition[1] + 1.0,
          level.zoneA.helperPosition[2],
        ]);
      } else if (botId === 'beeper') {
        setBeeperMood('talking');
        triggerSparkle([
          level.zoneB.helperPosition[0],
          level.zoneB.helperPosition[1] + 1.1,
          level.zoneB.helperPosition[2],
        ]);
      } else if (botId === 'coco') {
        setCocoMood('talking');
        triggerSparkle([
          level.zoneC.helperPosition[0],
          level.zoneC.helperPosition[1] + 1.0,
          level.zoneC.helperPosition[2],
        ]);
      } else {
        setDottyMood('talking');
        triggerSparkle([
          level.zoneD.helperPosition[0],
          level.zoneD.helperPosition[1] + 1.0,
          level.zoneD.helperPosition[2],
        ]);
      }
      const dialog = worldDirector.queryBotDialog(botId, {
        phase,
        freeRoam: phase === 'roaming' || phase === 'celebrating',
        completedMissionIds,
        activeMissionIds,
        activeBotId: activeBotMission?.botId ?? null,
        restingBotId,
        botMissionCounts,
        unlockedRegionCount,
        completedRegions: completedRegionIds,
      });
      onBotDialogChange(dialog);
    },
    [
      level,
      phase,
      completedMissionIds,
      activeMissionIds,
      activeBotMission,
      restingBotId,
      botMissionCounts,
      unlockedRegionCount,
      completedRegionIds,
      worldDirector,
      onBotDialogChange,
      triggerSparkle,
    ],
  );

  const enterZoneMainMission = useCallback(
    (regionId: Exclude<RegionId, 'prologue'>) => {
      if (
        characterAttachedToRaft ||
        phase === 'launching' ||
        phase === 'crossing'
      ) {
        return;
      }
      toyAudio.unlock();
      toyAudio.playPickup();
      onUserInteraction();
      onBotDialogChange(null);
      liveCharPosRef.current = null;
      cameraFocusRef.current = null;
      pendingBeaconBotRef.current = null;
      pendingStartZoneRef.current = null;

      const templatePos = level[regionId].templatePosition;
      triggerSparkle([templatePos[0], templatePos[1] + 0.65, templatePos[2]]);

      const target = ZONE_START_BEACONS[regionId];
      if (regionId === 'zoneA') {
        const letterDone =
          Object.keys(zoneASnapped).length >= level.zoneA.snapZones.length;
        if (letterDone && questStartedZonesRef.current.zoneA) {
          movePipTo([-0.95, 0.36, -15.35]);
          onPhaseChange('zoneA_quest');
        } else if (letterDone) {
          movePipTo(getNearestYellowHexPos(level.zoneA.helperPosition, getCurrentPipPos()));
          onPhaseChange('zoneA_helper');
        } else {
          movePipTo(target.entryPos, { cellId: target.entryCellId });
          onPhaseChange('zoneA_letter');
        }
      } else if (regionId === 'zoneB') {
        const letterDone =
          Object.keys(zoneBSnapped).length >= level.zoneB.snapZones.length;
        if (letterDone && questStartedZonesRef.current.zoneB) {
          movePipTo([-2.05, 0.36, -22.2]);
          onPhaseChange('zoneB_quest');
        } else if (letterDone) {
          movePipTo(getNearestYellowHexPos(level.zoneB.helperPosition, getCurrentPipPos()));
          onPhaseChange('zoneB_helper');
        } else {
          movePipTo(target.entryPos, { cellId: target.entryCellId });
          onPhaseChange('zoneB_letter');
        }
      } else if (regionId === 'zoneC') {
        const letterDone =
          Object.keys(zoneCSnapped).length >= level.zoneC.snapZones.length;
        if (letterDone && questStartedZonesRef.current.zoneC) {
          movePipTo([0.65, 0.36, -30.15]);
          onPhaseChange('zoneC_quest');
        } else if (letterDone) {
          movePipTo(getNearestYellowHexPos(level.zoneC.helperPosition, getCurrentPipPos()));
          onPhaseChange('zoneC_helper');
        } else {
          movePipTo(target.entryPos, { cellId: target.entryCellId });
          onPhaseChange('zoneC_letter');
        }
      } else {
        const letterDone =
          Object.keys(zoneDSnapped).length >= level.zoneD.snapZones.length;
        if (letterDone && questStartedZonesRef.current.zoneD) {
          movePipTo(BOT_BEACONS.dotty.pos, { cellId: BOT_BEACONS.dotty.cellId });
          onPhaseChange('zoneD_quest');
        } else if (letterDone) {
          movePipTo(getNearestYellowHexPos(level.zoneD.helperPosition, getCurrentPipPos()));
          onPhaseChange('zoneD_helper');
        } else {
          movePipTo(target.entryPos, { cellId: target.entryCellId });
          onPhaseChange('zoneD_letter');
        }
      }
    },
    [
      characterAttachedToRaft,
      phase,
      level,
      zoneASnapped,
      zoneBSnapped,
      zoneCSnapped,
      zoneDSnapped,
      onUserInteraction,
      onBotDialogChange,
      onPhaseChange,
      triggerSparkle,
      getCurrentPipPos,
      movePipTo,
    ],
  );

  const handleEnterZoneStartBeacon = useCallback(
    (regionId: Exclude<RegionId, 'prologue'>) => {
      if (
        characterAttachedToRaft ||
        phase === 'launching' ||
        phase === 'crossing'
      ) {
        return;
      }
      beaconCooldownRef.current['quest-exit'] = performance.now();
      enterZoneMainMission(regionId);
    },
    [characterAttachedToRaft, phase, enterZoneMainMission],
  );

  const handleEnterBotBeacon = useCallback(
    (botId: BotId) => {
      if (characterAttachedToRaft || phase === 'launching' || phase === 'crossing') {
        return;
      }
      toyAudio.unlock();
      toyAudio.playPickup();
      onUserInteraction();
      beaconCooldownRef.current[botId] = performance.now();
      const helperPos =
        botId === 'allie'
          ? level.zoneA.helperPosition
          : botId === 'beeper'
            ? level.zoneB.helperPosition
            : botId === 'coco'
              ? level.zoneC.helperPosition
              : level.zoneD.helperPosition;
      const curPos = liveCharPosRef.current ?? getCurrentPipPos();
      const distToHelper = Math.hypot(
        curPos[0] - helperPos[0],
        curPos[2] - helperPos[2],
      );

      if (distToHelper < 1.52) {
        pendingBeaconBotRef.current = null;
        openBotDialog(botId);
      } else {
        const landingPos = getNearestYellowHexPos(helperPos, curPos);
        liveCharPosRef.current = null;
        pendingBeaconBotRef.current = botId;
        movePipTo(landingPos, {
          cellId: BOT_BEACONS[botId].cellId,
          followCamera: true,
        });
      }
    },
    [
      characterAttachedToRaft,
      phase,
      level,
      onUserInteraction,
      getCurrentPipPos,
      openBotDialog,
      movePipTo,
    ],
  );

  // Process player acceptance or dismissal of bot dialog offers (strictly once per decision nonce)
  useEffect(() => {
    if (!botDialogDecision) return;
    if (lastBotDecisionNonceRef.current === botDialogDecision.nonce) return;
    lastBotDecisionNonceRef.current = botDialogDecision.nonce;

    const { dialog, accepted } = botDialogDecision;
    beaconCooldownRef.current[dialog.botId] = performance.now();
    beaconCooldownRef.current[`start-${dialog.regionId}`] = performance.now();

    if (!accepted || !dialog.missionOffer) {
      if (dialog.hasMission && dialog.missionOffer?.kind === 'treasure_hunt') {
        setRestingBotId(dialog.botId);
      }
      return;
    }

    const offer = dialog.missionOffer;
    if (offer.kind === 'zone_start') {
      beaconCooldownRef.current['quest-exit'] = performance.now();
      enterZoneMainMission(offer.regionId);
    } else if (offer.kind === 'story_quest') {
      liveCharPosRef.current = null;
      cameraFocusRef.current = null;
      questStartedZonesRef.current[dialog.regionId] = true;
      if (dialog.botId === 'allie' && phase === 'zoneA_helper') {
        movePipTo([-0.95, 0.36, -15.35]);
        onPhaseChange('zoneA_quest');
      } else if (dialog.botId === 'beeper' && phase === 'zoneB_helper') {
        movePipTo([-2.05, 0.36, -22.2]);
        onPhaseChange('zoneB_quest');
      } else if (dialog.botId === 'coco' && phase === 'zoneC_helper') {
        movePipTo([0.65, 0.36, -30.15]);
        onPhaseChange('zoneC_quest');
      } else if (dialog.botId === 'dotty' && phase === 'zoneD_helper') {
        movePipTo(BOT_BEACONS.dotty.pos, { cellId: BOT_BEACONS.dotty.cellId });
        onPhaseChange('zoneD_quest');
      }
    } else if (offer.kind === 'treasure_hunt') {
      const iconKind: 'star' | 'gem' | 'gift' =
        offer.icon === 'gem' || offer.icon === 'gift' ? offer.icon : 'star';
      const cluster = worldDirector.spawnMissionCluster(offer.regionId, {
        missionId: offer.missionId,
        botId: dialog.botId,
        icon: iconKind,
        rotationSeed: botMissionCountsRef.current[dialog.botId] ?? 0,
      });
      toyAudio.unlock();
      toyAudio.playAreaUnlock();
      setRestingBotId((curr) => (curr === dialog.botId ? null : curr));
      setActiveMissionIds([offer.missionId]);
      const nextMission: ActiveBotMission = {
        missionId: offer.missionId,
        botId: dialog.botId,
        botName: dialog.botName,
        letter: dialog.letter,
        accentColor: dialog.accentColor,
        regionId: offer.regionId,
        icon: iconKind,
        collected: 0,
        total: cluster.length,
      };
      setActiveBotMission(nextMission);
      activeBotMissionRef.current = nextMission;
      onActiveMissionChange(nextMission);
      setDynamicCollectibles((prev) => [
        ...prev.filter((c) => !c.missionId),
        ...cluster,
      ]);
      if (dialog.botId === 'allie') setAllieMood('cheering');
      else if (dialog.botId === 'beeper') setBeeperMood('cheering');
      else if (dialog.botId === 'coco') setCocoMood('cheering');
      else setDottyMood('cheering');
      if (cluster[0]) {
        triggerSparkle([
          cluster[0].position[0],
          cluster[0].position[1] + 0.5,
          cluster[0].position[2],
        ]);
      }
    }
  }, [
    botDialogDecision,
    phase,
    worldDirector,
    enterZoneMainMission,
    movePipTo,
    onPhaseChange,
    onActiveMissionChange,
    triggerSparkle,
  ]);

  // --- HELPER TAP HANDLERS (route through the same GTA hex-tube + dialog flow!) ---
  const handleAllieTap = useCallback(
    () => handleEnterBotBeacon('allie'),
    [handleEnterBotBeacon],
  );
  const handleBeeperTap = useCallback(
    () => handleEnterBotBeacon('beeper'),
    [handleEnterBotBeacon],
  );
  const handleCocoTap = useCallback(
    () => handleEnterBotBeacon('coco'),
    [handleEnterBotBeacon],
  );
  const handleDottyTap = useCallback(
    () => handleEnterBotBeacon('dotty'),
    [handleEnterBotBeacon],
  );

  const handleZoneDDockedCountChange = useCallback(
    (count: number) => {
      onZoneDDockedCountChange(count);
      if (count >= 3 && phase === 'zoneD_quest') {
        setDottyMood('cheering');
        triggerSparkle([
          level.zoneD.dockPosition[0],
          level.zoneD.dockPosition[1] + 0.9,
          level.zoneD.dockPosition[2],
        ]);
        window.setTimeout(() => {
          toyAudio.playVictory();
          onStageDone('zoneD');
          onCompletedStageChange(null);
          charMoodRef.current = 'dancing';
          hopRouteRef.current = null;
          const celebPos: Vec3Tuple = [-0.55, 0.36, -39.5];
          characterWorldPosRef.current = celebPos;
          setCharMood('dancing');
          setHopRoute(null);
          setCharacterWorldPos(celebPos);
          cameraFocusRef.current = { x: 0, z: -39.2 };
          onPhaseChange('celebrating');
          triggerSparkle([0, 1.5, -39.5]);
        }, 700);
      }
    },
    [
      level,
      phase,
      onPhaseChange,
      onStageDone,
      onCompletedStageChange,
      onZoneDDockedCountChange,
      triggerSparkle,
    ],
  );

  // --- FREE GROUND MOVEMENT ACROSS ALL UNLOCKED AREAS ---

  const handleTapUnlockedGround = useCallback(
    (wx: number, wz: number) => {
      if (
        characterAttachedToRaft ||
        draggingPiece !== null ||
        phase === 'launching' ||
        phase === 'crossing'
      ) {
        return;
      }

      let targetX = wx;
      let targetZ = wz;
      let targetY = 0.36;

      if (phase === 'building' || phase === 'raftReady') {
        targetX = THREE.MathUtils.clamp(wx, -2.6, 2.6);
        targetZ = THREE.MathUtils.clamp(wz, 0.35, 4.4);
        targetY = 0.34;
      } else {
        if (!zoneAUnlocked) return;
        const minZ = zoneDUnlocked
          ? -41.6
          : zoneCUnlocked
            ? -31.4
            : zoneBUnlocked
              ? -23.5
              : -15.2;
        const maxZ = -6.7;
        if (wz > maxZ + 0.6 || wz < minZ - 0.6) return;
        targetZ = THREE.MathUtils.clamp(wz, minZ, maxZ);
        targetX = THREE.MathUtils.clamp(wx, -4.45, 4.45);

        // Route onto wooden stepping bridge if tapping across any creek
        if (
          Math.abs(targetZ - -9.05) < 0.72 ||
          Math.abs(targetZ - -16.15) < 0.72 ||
          Math.abs(targetZ - -24.85) < 0.72 ||
          Math.abs(targetZ - -33.2) < 0.72
        ) {
          targetX = THREE.MathUtils.clamp(targetX, -0.55, 0.55);
        }
      }

      toyAudio.unlock();
      toyAudio.playPickup();
      onUserInteraction();
      if (freeRoam) {
        liveCharPosRef.current = null;
      }
      movePipTo([targetX, targetY, targetZ], {
        followCamera: freeRoam || (phase !== 'building' && phase !== 'raftReady'),
      });
      triggerSparkle([targetX, targetY + 0.32, targetZ]);
    },
    [
      characterAttachedToRaft,
      draggingPiece,
      phase,
      freeRoam,
      zoneAUnlocked,
      zoneBUnlocked,
      zoneCUnlocked,
      zoneDUnlocked,
      onUserInteraction,
      movePipTo,
      triggerSparkle,
    ],
  );

  // Project screen pointer onto pond water plane for Level 2 steering
  const projectToWaterPlane = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const rect = gl.domElement.getBoundingClientRect();
      _waterNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _waterNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _waterRaycaster.setFromCamera(_waterNdc, camera);
      if (_waterRaycaster.ray.intersectPlane(_waterPlane, _waterHit)) {
        return [_waterHit.x, _waterHit.z];
      }
      return null;
    },
    [camera, gl],
  );

  const raftGrabOffsetRef = useRef<[number, number]>([0, 0]);
  const pointerDownInfoRef = useRef<{ x: number; y: number; time: number } | null>(
    null,
  );

  useEffect(() => {
    if (!steeringRaft || phase !== 'crossing') return;

    const onMove = (ev: PointerEvent) => {
      if (!steeringRef.current) return;
      const pt = projectToWaterPlane(ev.clientX, ev.clientY);
      if (pt) {
        dragTargetRef.current = [
          THREE.MathUtils.clamp(
            pt[0] - raftGrabOffsetRef.current[0],
            level.level2.bounds.minX,
            level.level2.bounds.maxX,
          ),
          THREE.MathUtils.clamp(
            pt[1] - raftGrabOffsetRef.current[1],
            level.level2.bounds.minZ,
            level.level2.bounds.maxZ,
          ),
        ];
      }
    };

    const onUp = (ev: PointerEvent) => {
      const downInfo = pointerDownInfoRef.current;
      const isQuickTap =
        downInfo !== null &&
        performance.now() - downInfo.time < 280 &&
        Math.hypot(ev.clientX - downInfo.x, ev.clientY - downInfo.y) < 18;

      steeringRef.current = false;
      setSteeringRaft(false);
      pointerDownInfoRef.current = null;
      raftGrabOffsetRef.current = [0, 0];

      if (!isQuickTap) {
        dragTargetRef.current = null;
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [steeringRaft, phase, projectToWaterPlane, level]);

  const startSteeringFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      if (phase !== 'crossing') return;
      toyAudio.unlock();
      onUserInteraction();
      pointerDownInfoRef.current = {
        x: clientX,
        y: clientY,
        time: performance.now(),
      };
      const pt = projectToWaterPlane(clientX, clientY);
      if (pt) {
        const dx = pt[0] - physics.state.x;
        const dz = pt[1] - physics.state.z;
        if (dx * dx + dz * dz < 1.35 * 1.35) {
          raftGrabOffsetRef.current = [dx, dz];
        } else {
          raftGrabOffsetRef.current = [0, 0];
        }
        dragTargetRef.current = [
          THREE.MathUtils.clamp(
            pt[0] - raftGrabOffsetRef.current[0],
            level.level2.bounds.minX,
            level.level2.bounds.maxX,
          ),
          THREE.MathUtils.clamp(
            pt[1] - raftGrabOffsetRef.current[1],
            level.level2.bounds.minZ,
            level.level2.bounds.maxZ,
          ),
        ];
      }
      steeringRef.current = true;
      setSteeringRaft(true);
    },
    [phase, projectToWaterPlane, physics, level, onUserInteraction],
  );

  // Main per-frame simulation loop
  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    if (goalRingRef.current) {
      const pulse = 1 + Math.sin(t * 3.5) * 0.08;
      goalRingRef.current.scale.set(pulse, pulse, 1);
    }

    // Track active Helper's 3D head into screen space for zero-text comic speech bubble
    let activeHelperHead: Vec3Tuple | null = null;
    if (phase === 'zoneA_helper' || phase === 'zoneA_quest') {
      const hp = level.zoneA.helperPosition;
      activeHelperHead = [hp[0], hp[1] + 1.65, hp[2]];
    } else if (phase === 'zoneB_helper' || phase === 'zoneB_quest') {
      const hp = level.zoneB.helperPosition;
      activeHelperHead = [hp[0], hp[1] + 1.95, hp[2]];
    } else if (phase === 'zoneC_helper' || phase === 'zoneC_quest') {
      const hp = level.zoneC.helperPosition;
      activeHelperHead = [hp[0], hp[1] + 1.65, hp[2]];
    } else if (
      phase === 'zoneD_helper' ||
      phase === 'zoneD_quest' ||
      phase === 'celebrating'
    ) {
      const hp = level.zoneD.helperPosition;
      activeHelperHead = [hp[0], hp[1] + 1.65, hp[2]];
    }

    if (activeHelperHead) {
      camera.updateMatrixWorld();
      _projVec.set(...activeHelperHead).project(camera);
      const nextX = ((_projVec.x + 1) / 2) * size.width;
      const nextY = ((-_projVec.y + 1) / 2) * size.height;
      const prev = lastBubbleRef.current;
      if (
        !prev ||
        Math.abs(prev.x - nextX) > 1.5 ||
        Math.abs(prev.y - nextY) > 1.5
      ) {
        const pt = { x: nextX, y: nextY };
        lastBubbleRef.current = pt;
        onHelperBubbleCoordsChange(pt);
      }
    }

    // Project active Main Quest Area badge into screen space during Free Roam
    if (phase === 'roaming' && nextZoneToStart) {
      const sp = level[nextZoneToStart].templatePosition;
      camera.updateMatrixWorld();
      _projVec.set(sp[0], sp[1] + 1.25, sp[2]).project(camera);
      const nextX = ((_projVec.x + 1) / 2) * size.width;
      const nextY = ((-_projVec.y + 1) / 2) * size.height;
      const letter = ZONE_START_BEACONS[nextZoneToStart].letter;
      const prev = lastStartBadgeRef.current;
      if (
        !prev ||
        prev.letter !== letter ||
        Math.abs(prev.x - nextX) > 1.5 ||
        Math.abs(prev.y - nextY) > 1.5
      ) {
        const pt: StartBeaconPoint = { x: nextX, y: nextY, letter };
        lastStartBadgeRef.current = pt;
        onStartBeaconCoordsChange(pt);
      }
    }

    // Character hopping onto the completed raft in 'raftReady'
    if (phase === 'raftReady' && !characterAttachedToRaft) {
      hopProgressRef.current = Math.min(1, hopProgressRef.current + delta * 1.55);
      if (hopProgressRef.current >= 1) {
        setCharacterAttachedToRaft(true);
        setCharMood('excited');
        onBoardedChange(true);
      }
    }

    // Character hopping freely across the continuous world or auto-moving into quests/beacons
    const activeHop = hopRouteRef.current;
    if (
      !characterAttachedToRaft &&
      phase !== 'raftReady' &&
      charMoodRef.current === 'hopping' &&
      activeHop
    ) {
      let rate = 1.85;
      if (activeHop.style === 'walk') {
        const dist = Math.hypot(
          activeHop.to[0] - activeHop.from[0],
          activeHop.to[2] - activeHop.from[2],
        );
        // Constant walking pace; very long walks are capped at 3 s.
        rate = Math.max(1 / 3, PIP_WALK_SPEED / Math.max(dist, 0.05));
      }
      hopProgressRef.current = Math.min(1, hopProgressRef.current + delta * rate);
      if (hopProgressRef.current >= 1) {
        const nextMood: CharacterMood =
          phase === 'zoneA_quest' || phase === 'zoneC_quest'
            ? 'excited'
            : phase === 'celebrating' || phase === 'stageComplete'
              ? 'dancing'
              : 'idle';
        characterWorldPosRef.current = activeHop.to;
        hopRouteRef.current = null;
        charMoodRef.current = nextMood;
        setCharacterWorldPos(activeHop.to);
        if (freeRoam) {
          liveCharPosRef.current = [...activeHop.to];
        }
        setCharMood(nextMood);
        setHopRoute(null);
        const arrivedBot = pendingBeaconBotRef.current;
        if (arrivedBot) {
          pendingBeaconBotRef.current = null;
          openBotDialog(arrivedBot);
        }
        const arrivedStartZone = pendingStartZoneRef.current;
        if (arrivedStartZone) {
          pendingStartZoneRef.current = null;
          enterZoneMainMission(arrivedStartZone);
        }
      }
    }

    // Track Pip's live position & movement direction for directional hex grid lighting
    livePipQueryPosRef.current = liveCharPosRef.current ?? getCurrentPipPos();
    if (
      !freeRoam ||
      characterAttachedToRaft ||
      phase === 'raftReady' ||
      phase === 'launching' ||
      phase === 'crossing'
    ) {
      moveDirRef.current = { x: 0, z: 0 };
    } else if (charMoodRef.current === 'hopping' && hopRouteRef.current) {
      moveDirRef.current = {
        x: hopRouteRef.current.to[0] - hopRouteRef.current.from[0],
        z: hopRouteRef.current.to[2] - hopRouteRef.current.from[2],
      };
    }

    // Continuous 60fps GTA-style Free Roam steering (virtual joystick + WASD/Arrows)
    if (
      freeRoam &&
      !characterAttachedToRaft &&
      phase !== 'raftReady' &&
      phase !== 'launching' &&
      phase !== 'crossing'
    ) {
      const keys = keysPressedRef.current;
      const kbX =
        (keys.KeyD || keys.ArrowRight ? 1 : 0) -
        (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      const kbY =
        (keys.KeyS || keys.ArrowDown ? 1 : 0) -
        (keys.KeyW || keys.ArrowUp ? 1 : 0);
      let vx = joyInputRef.current.x + kbX;
      let vz = joyInputRef.current.y + kbY;
      const mag = Math.hypot(vx, vz);

      if (mag > 0.08) {
        if (mag > 1) {
          vx /= mag;
          vz /= mag;
        }
        if (hopRouteRef.current) {
          hopRouteRef.current = null;
          setHopRoute(null);
        }
        const cur = liveCharPosRef.current ?? getCurrentPipPos();
        const speed = 4.6;
        let nextX = cur[0] + vx * speed * delta;
        let nextZ = cur[2] + vz * speed * delta;
        let nextY = cur[1];

        if (phase === 'building') {
          nextX = THREE.MathUtils.clamp(nextX, -2.6, 2.6);
          nextZ = THREE.MathUtils.clamp(nextZ, 0.35, 4.4);
          nextY = 0.34;
        } else if (zoneAUnlocked) {
          const minZ = zoneDUnlocked
            ? -41.6
            : zoneCUnlocked
              ? -31.4
              : zoneBUnlocked
                ? -23.5
                : -15.2;
          nextX = THREE.MathUtils.clamp(nextX, -4.45, 4.45);
          nextZ = THREE.MathUtils.clamp(nextZ, minZ, -6.7);
          nextY = 0.36;

          for (const creekZ of CREEK_ZS) {
            if (Math.abs(nextZ - creekZ) < 0.52 && Math.abs(nextX) > BRIDGE_HALF_WIDTH) {
              if (Math.abs(cur[2] - creekZ) >= 0.52) {
                nextZ = cur[2] > creekZ ? creekZ + 0.52 : creekZ - 0.52;
              } else {
                nextX = THREE.MathUtils.clamp(nextX, -BRIDGE_HALF_WIDTH, BRIDGE_HALF_WIDTH);
              }
            }
          }
        }

        liveCharPosRef.current = [nextX, nextY, nextZ];
        livePipQueryPosRef.current = [nextX, nextY, nextZ];
        moveDirRef.current = { x: vx, z: vz };
        liveCharRotRef.current = Math.atan2(vx, vz);
        cameraFocusRef.current = { x: nextX, z: nextZ };
        if (currentHexCellIdRef.current !== null) {
          currentHexCellIdRef.current = null;
          setCurrentHexCellId(null);
        }
        if (charMoodRef.current !== 'walking') {
          charMoodRef.current = 'walking';
          setCharMood('walking');
        }
      } else {
        if (charMoodRef.current !== 'hopping') {
          moveDirRef.current = { x: 0, z: 0 };
        }
        if (charMoodRef.current === 'walking') {
          const nextMood: CharacterMood =
            phase === 'celebrating' ? 'dancing' : 'idle';
          charMoodRef.current = nextMood;
          setCharMood(nextMood);
        }
        if (liveCharPosRef.current) {
          cameraFocusRef.current = {
            x: liveCharPosRef.current[0],
            z: liveCharPosRef.current[2],
          };
        }
      }

      // Proximity auto-pickup of dynamically spawned collectibles & helper greetings
      const pipPos = liveCharPosRef.current ?? characterWorldPos;
      for (const item of dynamicCollectibles) {
        if (
          Math.hypot(pipPos[0] - item.position[0], pipPos[2] - item.position[2]) <
          0.95
        ) {
          handleCollectDynamicItem(item);
          break;
        }
      }

      const helperChecks: Array<{
        id: string;
        unlocked: boolean;
        pos: Vec3Tuple;
        setMood: (m: BotMood) => void;
      }> = [
        {
          id: 'allie',
          unlocked: zoneAUnlocked,
          pos: level.zoneA.helperPosition,
          setMood: setAllieMood,
        },
        {
          id: 'beeper',
          unlocked: zoneBUnlocked,
          pos: level.zoneB.helperPosition,
          setMood: setBeeperMood,
        },
        {
          id: 'coco',
          unlocked: zoneCUnlocked,
          pos: level.zoneC.helperPosition,
          setMood: setCocoMood,
        },
        {
          id: 'dotty',
          unlocked: zoneDUnlocked,
          pos: level.zoneD.helperPosition,
          setMood: setDottyMood,
        },
      ];
      for (const h of helperChecks) {
        if (!h.unlocked) continue;
        const d = Math.hypot(pipPos[0] - h.pos[0], pipPos[2] - h.pos[2]);
        const lastT = lastHelperGreetRef.current[h.id] ?? -99;
        if (d < 1.55 && t - lastT > 4.0) {
          lastHelperGreetRef.current[h.id] = t;
          toyAudio.unlock();
          toyAudio.playBotTalk();
          h.setMood('talking');
          triggerSparkle([h.pos[0], h.pos[1] + 0.9, h.pos[2]]);
        }
      }

      // Walk-in triggers:
      // 1) Getting close to the Teal Main Quest Area starts that zone's Main Mission
      // 2) Stepping onto any of an Avatar's 6 yellow hex cells triggers helper dialog / quests
      if (
        !activeBotDialogOpen &&
        !pendingBeaconBotRef.current &&
        !pendingStartZoneRef.current
      ) {
        const now = performance.now();
        let enteredMainQuest = false;
        if (phase === 'roaming' && nextZoneToStart) {
          const qPos = level[nextZoneToStart].templatePosition;
          const distToQuest = Math.hypot(
            pipPos[0] - qPos[0],
            pipPos[2] - qPos[2],
          );
          const lastExited = beaconCooldownRef.current['quest-exit'] ?? 0;
          if (distToQuest < 1.8 && now - lastExited > 2800) {
            beaconCooldownRef.current['quest-exit'] = now;
            enterZoneMainMission(nextZoneToStart);
            enteredMainQuest = true;
          }
        }

        const beaconList: Array<{ botId: BotId; unlocked: boolean; helperPos: Vec3Tuple }> = [
          { botId: 'allie', unlocked: zoneAUnlocked, helperPos: level.zoneA.helperPosition },
          { botId: 'beeper', unlocked: zoneBUnlocked, helperPos: level.zoneB.helperPosition },
          { botId: 'coco', unlocked: zoneCUnlocked, helperPos: level.zoneC.helperPosition },
          { botId: 'dotty', unlocked: zoneDUnlocked, helperPos: level.zoneD.helperPosition },
        ];
        if (!enteredMainQuest) {
          for (const item of beaconList) {
            if (!item.unlocked) continue;
            const distToRing = Math.hypot(
              pipPos[0] - item.helperPos[0],
              pipPos[2] - item.helperPos[2],
            );
            const lastOpened = beaconCooldownRef.current[item.botId] ?? 0;
            if (distToRing < 1.52 && now - lastOpened > 4500) {
              beaconCooldownRef.current[item.botId] = now;
              openBotDialog(item.botId);
              break;
            }
          }
        }
      }
    }

    // Launching raft off the shore slipway into the pond
    if (phase === 'launching' && raftGroupRef.current) {
      launchProgressRef.current = Math.min(
        1,
        launchProgressRef.current + delta * 1.15,
      );
      const p = launchProgressRef.current;
      const ease = 1 - Math.pow(1 - p, 3);
      const x = THREE.MathUtils.lerp(
        level.level1.raftPosition[0],
        level.level2.startRaftPosition[0],
        ease,
      );
      const y =
        THREE.MathUtils.lerp(
          level.level1.raftPosition[1],
          level.level2.startRaftPosition[1],
          ease,
        ) + Math.sin(p * Math.PI) * 0.14;
      const z = THREE.MathUtils.lerp(
        level.level1.raftPosition[2],
        level.level2.startRaftPosition[2],
        ease,
      );

      raftGroupRef.current.position.set(x, y, z);
      raftGroupRef.current.rotation.x = Math.sin(p * Math.PI) * 0.09;
      raftZRef.current = z;
      raftPos2DRef.current = [x, z];

      if (p >= 1) {
        physics.reset(
          level.level2.startRaftPosition[0],
          level.level2.startRaftPosition[2],
        );
        onPhaseChange('crossing');
      }
      return;
    }

    // Level 2 pond crossing physics
    if (phase === 'crossing' && raftGroupRef.current) {
      const res = physics.step(
        delta,
        t,
        dragTargetRef.current,
        level.level2.bounds,
        level.level2.raftRadius,
        level.level2.obstacles,
        [level.level2.goalPosition[0], level.level2.goalPosition[2]],
        level.level2.goalRadius,
      );

      const bobY = Math.sin(t * 2.6) * 0.045;
      raftGroupRef.current.position.set(
        physics.state.x,
        level.level2.startRaftPosition[1] + bobY,
        physics.state.z,
      );
      raftGroupRef.current.rotation.set(
        physics.state.pitch,
        physics.state.yaw,
        physics.state.roll,
      );

      raftZRef.current = physics.state.z;
      raftPos2DRef.current = [physics.state.x, physics.state.z];
      raftSpeedRef.current = res.speed;

      if (res.bouncedObstacleId) {
        const obsId = res.bouncedObstacleId;
        if (t - lastBumpAudioRef.current > 0.28) {
          lastBumpAudioRef.current = t;
          toyAudio.playObstacleBump();
          setBumpTimes((prev) => ({ ...prev, [obsId]: t }));
          setCharMood('bumping');
          window.setTimeout(() => {
            setCharMood((curr) => (curr === 'bumping' ? 'sailing' : curr));
          }, 450);
        }
      }

      if (res.reachedGoal && !goalReachedRef.current) {
        goalReachedRef.current = true;
        steeringRef.current = false;
        setSteeringRaft(false);
        dragTargetRef.current = null;
        toyAudio.playAreaUnlock();
        unlockWorldRegion('zoneA');
        currentHexCellIdRef.current = 'hex-sunny-w';
        setCurrentHexCellId('hex-sunny-w');
        setCharacterAttachedToRaft(false);
        hopProgressRef.current = 0;
        const fromPos: Vec3Tuple = [
          physics.state.x + level.level1.characterBoardOffset[0] * RAFT_SCALE,
          level.level2.startRaftPosition[1] +
            level.level1.characterBoardOffset[1] * RAFT_SCALE,
          physics.state.z + level.level1.characterBoardOffset[2] * RAFT_SCALE,
        ];
        const nextRoute = {
          from: fromPos,
          to: [-1.65, 0.36, -7.25] as Vec3Tuple,
        };
        hopRouteRef.current = nextRoute;
        charMoodRef.current = 'hopping';
        setHopRoute(nextRoute);
        setCharMood('hopping');
        cameraFocusRef.current = { x: -0.4, z: -7.2 };
        onStageDone('prologue');
        onCompletedStageChange('prologue');
        onPhaseChange('stageComplete');
      }
    }

    // Gently moor the raft at the Sunny Landing pier once past the pond
    const pastPond =
      phase !== 'building' &&
      phase !== 'raftReady' &&
      phase !== 'launching' &&
      phase !== 'crossing';
    if (pastPond && raftGroupRef.current) {
      raftGroupRef.current.position.x = THREE.MathUtils.damp(
        raftGroupRef.current.position.x,
        level.level2.goalPosition[0],
        5,
        delta,
      );
      raftGroupRef.current.position.z = THREE.MathUtils.damp(
        raftGroupRef.current.position.z,
        level.level2.goalPosition[2],
        5,
        delta,
      );
      raftGroupRef.current.position.y =
        level.level2.startRaftPosition[1] + Math.sin(t * 2.4) * 0.035;
      raftGroupRef.current.rotation.x = THREE.MathUtils.damp(
        raftGroupRef.current.rotation.x,
        0,
        6,
        delta,
      );
      raftGroupRef.current.rotation.y = THREE.MathUtils.damp(
        raftGroupRef.current.rotation.y,
        0,
        6,
        delta,
      );
      raftGroupRef.current.rotation.z = THREE.MathUtils.damp(
        raftGroupRef.current.rotation.z,
        0,
        6,
        delta,
      );
    }
  });

  const charRotY = phase === 'celebrating' ? 0.25 : 0.22;
  const showZoneBGears =
    phase === 'zoneB_quest' ||
    completedStages.zoneB ||
    zoneCUnlocked ||
    phase === 'celebrating';

  const allieUnlocked = zoneAUnlocked;
  const beeperUnlocked = zoneBUnlocked;
  const cocoUnlocked = zoneCUnlocked;
  const dottyUnlocked = zoneDUnlocked;

  const activeHelperMarkers = useMemo<HelperRingMarker[]>(() => {
    const list: HelperRingMarker[] = [];
    const buildDialogCtx = () => ({
      phase,
      freeRoam: phase === 'roaming' || phase === 'celebrating',
      completedMissionIds,
      activeMissionIds,
      activeBotId: activeBotMission?.botId ?? null,
      restingBotId,
      botMissionCounts,
      unlockedRegionCount,
      completedRegions: completedRegionIds,
    });
    if (allieUnlocked) {
      list.push({
        id: 'allie',
        pos: level.zoneA.helperPosition,
        hasMission: worldDirector.queryBotDialog('allie', buildDialogCtx()).hasMission,
        onEnter: () => handleEnterBotBeacon('allie'),
      });
    }
    if (beeperUnlocked) {
      list.push({
        id: 'beeper',
        pos: level.zoneB.helperPosition,
        hasMission: worldDirector.queryBotDialog('beeper', buildDialogCtx()).hasMission,
        onEnter: () => handleEnterBotBeacon('beeper'),
      });
    }
    if (cocoUnlocked) {
      list.push({
        id: 'coco',
        pos: level.zoneC.helperPosition,
        hasMission: worldDirector.queryBotDialog('coco', buildDialogCtx()).hasMission,
        onEnter: () => handleEnterBotBeacon('coco'),
      });
    }
    if (dottyUnlocked) {
      list.push({
        id: 'dotty',
        pos: level.zoneD.helperPosition,
        hasMission: worldDirector.queryBotDialog('dotty', buildDialogCtx()).hasMission,
        onEnter: () => handleEnterBotBeacon('dotty'),
      });
    }
    return list;
  }, [
    allieUnlocked,
    beeperUnlocked,
    cocoUnlocked,
    dottyUnlocked,
    level,
    phase,
    completedMissionIds,
    activeMissionIds,
    activeBotMission,
    restingBotId,
    botMissionCounts,
    unlockedRegionCount,
    completedRegionIds,
    worldDirector,
    handleEnterBotBeacon,
  ]);

  const activeQuestMarker = useMemo(() => {
    if (phase !== 'roaming' || !nextZoneToStart) return null;
    return {
      pos: level[nextZoneToStart].templatePosition,
      onEnter: () => handleEnterZoneStartBeacon(nextZoneToStart),
    };
  }, [phase, nextZoneToStart, level, handleEnterZoneStartBeacon]);

  const repairedZonePositions = useMemo(() => {
    const posList: Vec3Tuple[] = [];
    if (completedStages.zoneA) posList.push(level.zoneA.templatePosition);
    if (completedStages.zoneB) posList.push(level.zoneB.templatePosition);
    if (completedStages.zoneC) posList.push(level.zoneC.templatePosition);
    if (completedStages.zoneD) posList.push(level.zoneD.templatePosition);
    return posList;
  }, [completedStages, level]);

  return (
    <>
      <GameCamera
        phase={phase}
        freeRoam={freeRoam}
        raftZRef={raftZRef}
        cameraFocusRef={cameraFocusRef}
        pipPosRef={livePipQueryPosRef}
      />

      <EnvironmentWorld
        celebrating={phase === 'celebrating'}
        onTapLake={handleTapLake}
        onTapProp={handleTapProp}
      />

      {/* Transparent ground click plane so children can tap ANYWHERE in Free Roam without competing with mission drags */}
      {freeRoam &&
        !characterAttachedToRaft &&
        phase !== 'launching' &&
        phase !== 'crossing' && (
          <mesh
            position={[0, 0.31, -20]}
            rotation={[-Math.PI / 2, 0, 0]}
            onPointerDown={(e) => {
              if (draggingPiece) return;
              handleTapUnlockedGround(e.point.x, e.point.z);
            }}
          >
            <planeGeometry args={[12, 56]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}

      <HexGridBoard
        showEditGrid={debugEnabled}
        enabled={
          freeRoam &&
          !characterAttachedToRaft &&
          phase !== 'launching' &&
          phase !== 'crossing'
        }
        pipPosRef={livePipQueryPosRef}
        moveDirRef={moveDirRef}
        activeHelpers={activeHelperMarkers}
        activeQuestArea={activeQuestMarker}
        repairedZones={repairedZonePositions}
      />

      {/* Full pond & shore touch plane in Level 2 */}
      {phase === 'crossing' && (
        <mesh
          position={[0, 0.35, -4]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerDown={(e) => {
            e.stopPropagation();
            startSteeringFromPointer(e.nativeEvent.clientX, e.nativeEvent.clientY);
          }}
        >
          <planeGeometry args={[24, 24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}

      {/* --- PROLOGUE: RAFT ASSEMBLY & SAILING --- */}
      <group
        ref={raftGroupRef}
        position={level.level1.raftPosition}
        scale={RAFT_SCALE}
      >
        <GameObject assetKey="raft_base" fallback={<RaftBaseMesh />} />

        {phase === 'building' &&
          level.level1.snapZones.map((zone) => (
            <SnapZone
              key={zone.id}
              zone={zone}
              occupied={Boolean(
                Object.values(snappedPieces).find((z) => z.id === zone.id),
              )}
              activeDraggingKind={draggingPiece?.kind ?? null}
              isHovered={hoveredZoneId === zone.id}
            />
          ))}

        {level.level1.pieces.map((piece) => {
          const snappedZone = snappedPieces[piece.id];
          if (!snappedZone) return null;
          return (
            <group
              key={`snapped-${piece.id}`}
              position={snappedZone.position}
              rotation={snappedZone.rotation}
            >
              <GameObject
                assetKey={piece.assetKey}
                fallback={<RaftPieceMesh kind={piece.kind} />}
              />
            </group>
          );
        })}

        {characterAttachedToRaft && (
          <group scale={1 / RAFT_SCALE}>
            <Character
              position={[
                level.level1.characterBoardOffset[0] * RAFT_SCALE,
                level.level1.characterBoardOffset[1] * RAFT_SCALE,
                level.level1.characterBoardOffset[2] * RAFT_SCALE,
              ]}
              rotationY={Math.PI}
              mood={charMood}
            />
          </group>
        )}

        {phase === 'crossing' && (
          <mesh
            position={[0, 0.65, 0]}
            onPointerDown={(e) => {
              e.stopPropagation();
              startSteeringFromPointer(
                e.nativeEvent.clientX,
                e.nativeEvent.clientY,
              );
            }}
          >
            <boxGeometry args={[3.4, 2.0, 3.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}
      </group>

      {level.level1.pieces.map((piece) => {
        const targetZone =
          level.level1.snapZones.find((z) => z.acceptsKind === piece.kind) ?? null;
        return (
          <DraggableObject
            key={piece.id}
            piece={piece}
            targetZone={targetZone}
            snappedZone={snappedPieces[piece.id] ?? null}
            anchorPosition={level.level1.raftPosition}
            enabled={!freeRoam && phase === 'building'}
            onDragStart={handlePieceDragStart}
            onDragMove={handlePieceDragMove}
            onDragEnd={handlePieceDragEnd}
          />
        );
      })}

      {/* --- ZONE A: DYNAMICALLY STREAMED REGION CHUNK --- */}
      {zoneAConfig && (
        <group>
          <LetterTemplateBase
            position={zoneAConfig.templatePosition}
            onTap={
              phase === 'roaming' && nextZoneToStart === 'zoneA'
                ? () => handleEnterZoneStartBeacon('zoneA')
                : undefined
            }
          />

          <group position={zoneAConfig.templatePosition}>
            {!freeRoam &&
              phase === 'zoneA_letter' &&
              zoneAConfig.snapZones.map((zone) => (
                <SnapZone
                  key={zone.id}
                  zone={zone}
                  occupied={Boolean(
                    Object.values(zoneASnapped).find((z) => z.id === zone.id),
                  )}
                  activeDraggingKind={draggingPiece?.kind ?? null}
                  isHovered={hoveredZoneId === zone.id}
                />
              ))}

            {zoneAConfig.pieces.map((piece) => {
              const snappedZone = zoneASnapped[piece.id];
              if (!snappedZone) return null;
              return (
                <group
                  key={`snapped-za-${piece.id}`}
                  position={snappedZone.position}
                  rotation={snappedZone.rotation}
                  onPointerDown={(e) => {
                    if (phase === 'zoneA_letter' && !freeRoam) return;
                    e.stopPropagation();
                    toyAudio.unlock();
                    toyAudio.playSnap(0);
                    triggerSparkle([
                      zoneAConfig.templatePosition[0],
                      zoneAConfig.templatePosition[1] + 0.5,
                      zoneAConfig.templatePosition[2],
                    ]);
                  }}
                >
                  <GameObject
                    assetKey={piece.assetKey}
                    fallback={<RaftPieceMesh kind={piece.kind} />}
                  />
                </group>
              );
            })}
          </group>

          {zoneAConfig.pieces.map((piece) => {
            const snapped = zoneASnapped[piece.id] ?? null;
            if (phase !== 'zoneA_letter' && !snapped) return null;
            const targetZone =
              zoneAConfig.snapZones.find((z) => z.acceptsKind === piece.kind) ??
              null;
            return (
              <DraggableObject
                key={piece.id}
                piece={piece}
                targetZone={targetZone}
                snappedZone={snapped}
                anchorPosition={zoneAConfig.templatePosition}
                scaleFactor={1.0}
                dragBounds={ZONE_A_DRAG_BOUNDS}
                dragPlaneY={0.82}
                enabled={!freeRoam && phase === 'zoneA_letter'}
                onDragStart={handlePieceDragStart}
                onDragMove={handleZoneADragMove}
                onDragEnd={handleZoneADragEnd}
              />
            );
          })}

          <AllieHelper
            position={zoneAConfig.helperPosition}
            visible={allieUnlocked}
            mood={phase === 'celebrating' ? 'cheering' : allieMood}
            tapEnabled={phase === 'zoneA_helper' || freeRoam}
            onTap={handleAllieTap}
          />

          <BrokenBridgeQuest
            position={[0, 0.3, -16.15]}
            repairedCount={zoneARepairedCount}
          />
        </group>
      )}

      {/* --- ZONE B: DYNAMICALLY STREAMED REGION CHUNK --- */}
      {zoneBConfig && (
        <group>
          <LetterBTemplateBase
            position={zoneBConfig.templatePosition}
            onTap={
              phase === 'roaming' && nextZoneToStart === 'zoneB'
                ? () => handleEnterZoneStartBeacon('zoneB')
                : undefined
            }
          />

          <group position={zoneBConfig.templatePosition}>
            {!freeRoam &&
              phase === 'zoneB_letter' &&
              zoneBConfig.snapZones.map((zone) => (
                <SnapZone
                  key={zone.id}
                  zone={zone}
                  occupied={Boolean(
                    Object.values(zoneBSnapped).find((z) => z.id === zone.id),
                  )}
                  activeDraggingKind={draggingPiece?.kind ?? null}
                  isHovered={hoveredZoneId === zone.id}
                />
              ))}

            {zoneBConfig.pieces.map((piece) => {
              const snappedZone = zoneBSnapped[piece.id];
              if (!snappedZone) return null;
              return (
                <group
                  key={`snapped-zb-${piece.id}`}
                  position={snappedZone.position}
                  rotation={snappedZone.rotation}
                  onPointerDown={(e) => {
                    if (phase === 'zoneB_letter' && !freeRoam) return;
                    e.stopPropagation();
                    toyAudio.unlock();
                    toyAudio.playSnap(1);
                    triggerSparkle([
                      zoneBConfig.templatePosition[0],
                      zoneBConfig.templatePosition[1] + 0.5,
                      zoneBConfig.templatePosition[2],
                    ]);
                  }}
                >
                  <GameObject
                    assetKey={piece.assetKey}
                    fallback={<RaftPieceMesh kind={piece.kind} />}
                  />
                </group>
              );
            })}
          </group>

          {zoneBConfig.pieces.map((piece) => {
            const snapped = zoneBSnapped[piece.id] ?? null;
            if (phase !== 'zoneB_letter' && !snapped) return null;
            const targetZone =
              zoneBConfig.snapZones.find((z) => z.acceptsKind === piece.kind) ??
              null;
            return (
              <DraggableObject
                key={piece.id}
                piece={piece}
                targetZone={targetZone}
                snappedZone={snapped}
                anchorPosition={zoneBConfig.templatePosition}
                scaleFactor={1.0}
                dragBounds={ZONE_B_DRAG_BOUNDS}
                dragPlaneY={0.82}
                enabled={!freeRoam && phase === 'zoneB_letter'}
                onDragStart={handlePieceDragStart}
                onDragMove={handleZoneBDragMove}
                onDragEnd={handleZoneBDragEnd}
              />
            );
          })}

          {beeperUnlocked && (
            <BotCharacter
              position={zoneBConfig.helperPosition}
              mood={phase === 'celebrating' ? 'cheering' : beeperMood}
              tapEnabled={phase === 'zoneB_helper' || freeRoam}
              onTap={handleBeeperTap}
            />
          )}

          {showZoneBGears && (
            <>
              <GearArchBase
                position={zoneBConfig.archPosition}
                complete={zoneCUnlocked}
              />
              <LittleBirdProp
                position={[
                  zoneBConfig.archPosition[0],
                  2.38,
                  zoneBConfig.archPosition[2] - 0.58,
                ]}
                freed={zoneCUnlocked}
              />

              <group position={zoneBConfig.archPosition}>
                {!freeRoam &&
                  phase === 'zoneB_quest' &&
                  zoneBConfig.gearSnapZones.map((zone) => (
                    <SnapZone
                      key={zone.id}
                      zone={zone}
                      occupied={Boolean(
                        Object.values(gearSnapped).find((z) => z.id === zone.id),
                      )}
                      activeDraggingKind={draggingPiece?.kind ?? null}
                      isHovered={hoveredZoneId === zone.id}
                    />
                  ))}

                {zoneBConfig.gearPieces.map((piece) => {
                  const snappedZone = gearSnapped[piece.id];
                  if (!snappedZone) return null;
                  return (
                    <group
                      key={`snapped-gear-${piece.id}`}
                      position={snappedZone.position}
                      rotation={snappedZone.rotation}
                    >
                      <GameObject
                        assetKey={piece.assetKey}
                        fallback={<RaftPieceMesh kind={piece.kind} />}
                      />
                    </group>
                  );
                })}
              </group>

              {zoneBConfig.gearPieces.map((piece) => {
                const snapped = gearSnapped[piece.id] ?? null;
                if (phase !== 'zoneB_quest' && !snapped) return null;
                const targetZone =
                  zoneBConfig.gearSnapZones.find(
                    (z) => z.acceptsKind === piece.kind,
                  ) ?? null;
                return (
                  <DraggableObject
                    key={piece.id}
                    piece={piece}
                    targetZone={targetZone}
                    snappedZone={snapped}
                    anchorPosition={zoneBConfig.archPosition}
                    scaleFactor={1.0}
                    dragBounds={ZONE_B_DRAG_BOUNDS}
                    dragPlaneY={0.82}
                    enabled={!freeRoam && phase === 'zoneB_quest'}
                    onDragStart={handlePieceDragStart}
                    onDragMove={handleGearDragMove}
                    onDragEnd={handleGearDragEnd}
                  />
                );
              })}
            </>
          )}
        </group>
      )}

      {/* --- ZONE C: DYNAMICALLY STREAMED REGION CHUNK --- */}
      {zoneCConfig && (
        <group>
          <LetterCTemplateBase
            position={zoneCConfig.templatePosition}
            onTap={
              phase === 'roaming' && nextZoneToStart === 'zoneC'
                ? () => handleEnterZoneStartBeacon('zoneC')
                : undefined
            }
          />

          <group position={zoneCConfig.templatePosition}>
            {!freeRoam &&
              phase === 'zoneC_letter' &&
              zoneCConfig.snapZones.map((zone) => (
                <SnapZone
                  key={zone.id}
                  zone={zone}
                  occupied={Boolean(
                    Object.values(zoneCSnapped).find((z) => z.id === zone.id),
                  )}
                  activeDraggingKind={draggingPiece?.kind ?? null}
                  isHovered={hoveredZoneId === zone.id}
                />
              ))}

            {zoneCConfig.pieces.map((piece) => {
              const snappedZone = zoneCSnapped[piece.id];
              if (!snappedZone) return null;
              return (
                <group
                  key={`snapped-zc-${piece.id}`}
                  position={snappedZone.position}
                  rotation={snappedZone.rotation}
                  onPointerDown={(e) => {
                    if (phase === 'zoneC_letter' && !freeRoam) return;
                    e.stopPropagation();
                    toyAudio.unlock();
                    toyAudio.playSnap(2);
                    triggerSparkle([
                      zoneCConfig.templatePosition[0],
                      zoneCConfig.templatePosition[1] + 0.5,
                      zoneCConfig.templatePosition[2],
                    ]);
                  }}
                >
                  <GameObject
                    assetKey={piece.assetKey}
                    fallback={<RaftPieceMesh kind={piece.kind} />}
                  />
                </group>
              );
            })}
          </group>

          {zoneCConfig.pieces.map((piece) => {
            const snapped = zoneCSnapped[piece.id] ?? null;
            if (phase !== 'zoneC_letter' && !snapped) return null;
            const targetZone =
              zoneCConfig.snapZones.find((z) => z.acceptsKind === piece.kind) ??
              null;
            return (
              <DraggableObject
                key={piece.id}
                piece={piece}
                targetZone={targetZone}
                snappedZone={snapped}
                anchorPosition={zoneCConfig.templatePosition}
                scaleFactor={1.0}
                dragBounds={ZONE_C_DRAG_BOUNDS}
                dragPlaneY={0.82}
                enabled={!freeRoam && phase === 'zoneC_letter'}
                onDragStart={handlePieceDragStart}
                onDragMove={handleZoneCDragMove}
                onDragEnd={handleZoneCDragEnd}
              />
            );
          })}

          <CocoHelper
            position={zoneCConfig.helperPosition}
            visible={cocoUnlocked}
            mood={phase === 'celebrating' ? 'cheering' : cocoMood}
            tapEnabled={phase === 'zoneC_helper' || freeRoam}
            onTap={handleCocoTap}
          />

          <LighthouseQuestProp
            position={[2.1, 0.36, -30.1]}
            rescuedCount={zoneCRescuedCount}
          />
        </group>
      )}

      {/* --- ZONE D: DYNAMICALLY STREAMED REGION CHUNK --- */}
      {zoneDConfig && (
        <group>
          <LetterDTemplateBase
            position={zoneDConfig.templatePosition}
            onTap={
              phase === 'roaming' && nextZoneToStart === 'zoneD'
                ? () => handleEnterZoneStartBeacon('zoneD')
                : undefined
            }
          />

          <group position={zoneDConfig.templatePosition}>
            {!freeRoam &&
              phase === 'zoneD_letter' &&
              zoneDConfig.snapZones.map((zone) => (
                <SnapZone
                  key={zone.id}
                  zone={zone}
                  occupied={Boolean(
                    Object.values(zoneDSnapped).find((z) => z.id === zone.id),
                  )}
                  activeDraggingKind={draggingPiece?.kind ?? null}
                  isHovered={hoveredZoneId === zone.id}
                />
              ))}

            {zoneDConfig.pieces.map((piece) => {
              const snappedZone = zoneDSnapped[piece.id];
              if (!snappedZone) return null;
              return (
                <group
                  key={`snapped-zd-${piece.id}`}
                  position={snappedZone.position}
                  rotation={snappedZone.rotation}
                  onPointerDown={(e) => {
                    if (phase === 'zoneD_letter' && !freeRoam) return;
                    e.stopPropagation();
                    toyAudio.unlock();
                    toyAudio.playMagnetClink(0);
                    triggerSparkle([
                      zoneDConfig.templatePosition[0],
                      zoneDConfig.templatePosition[1] + 0.5,
                      zoneDConfig.templatePosition[2],
                    ]);
                  }}
                >
                  <GameObject
                    assetKey={piece.assetKey}
                    fallback={<RaftPieceMesh kind={piece.kind} />}
                  />
                </group>
              );
            })}
          </group>

          {zoneDConfig.pieces.map((piece) => {
            const snapped = zoneDSnapped[piece.id] ?? null;
            if (phase !== 'zoneD_letter' && !snapped) return null;
            const targetZone =
              zoneDConfig.snapZones.find((z) => z.acceptsKind === piece.kind) ??
              null;
            return (
              <DraggableObject
                key={piece.id}
                piece={piece}
                targetZone={targetZone}
                snappedZone={snapped}
                anchorPosition={zoneDConfig.templatePosition}
                scaleFactor={1.0}
                dragBounds={ZONE_D_DRAG_BOUNDS}
                dragPlaneY={0.82}
                enabled={!freeRoam && phase === 'zoneD_letter'}
                onDragStart={handlePieceDragStart}
                onDragMove={handleZoneDDragMove}
                onDragEnd={handleZoneDDragEnd}
              />
            );
          })}

          <DottyHelper
            position={zoneDConfig.helperPosition}
            visible={dottyUnlocked}
            mood={phase === 'celebrating' ? 'cheering' : dottyMood}
            tapEnabled={phase === 'zoneD_helper' || freeRoam}
            onTap={handleDottyTap}
          />

          {(phase === 'zoneD_quest' ||
            phase === 'celebrating' ||
            completedStages.zoneD) && (
            <MagnetQuestArena
              active={!freeRoam && phase === 'zoneD_quest'}
              completed={phase === 'celebrating' || completedStages.zoneD}
              resetCounter={resetCounter}
              magnetStartPosition={zoneDConfig.magnetStartPosition}
              dockPosition={zoneDConfig.dockPosition}
              onInteract={onUserInteraction}
              onDockedCountChange={handleZoneDDockedCountChange}
              onSparkle={triggerSparkle}
            />
          )}
        </group>
      )}

      {/* --- DYNAMIC FREE ROAM COLLECTIBLES STREAMED BY WORLDDIRECTOR --- */}
      {freeRoam && (
        <FreeRoamCollectibles
          items={dynamicCollectibles}
          onCollect={handleCollectDynamicItem}
        />
      )}

      {/* --- CIVILIZATION IV-STYLE FOG OF WAR CLOUDS VEILING LOCKED TERRITORY --- */}
      {bootManifest.lockedRegions.map((reg) => (
        <FogOfWarClouds
          key={`fog-${reg.regionId}`}
          unlocked={Boolean(regionChunks[reg.regionId])}
          position={reg.fogPosition}
          width={reg.fogWidth}
        />
      ))}

      {/* --- CHARACTER PIP ON SHORE / HOPPING / FREE ROAM --- */}
      {!characterAttachedToRaft && (
        <Character
          position={characterWorldPos}
          livePosRef={liveCharPosRef}
          liveRotYRef={liveCharRotRef}
          rotationY={charRotY}
          mood={charMood}
          hopProgressRef={hopProgressRef}
          hopFrom={hopRoute?.from}
          hopTo={hopRoute?.to}
          hopStyle={hopRoute?.style ?? 'hop'}
        />
      )}

      {/* --- LEVEL 2 POND OBSTACLES & GOAL BEACON --- */}
      {level.level2.obstacles.map((obs) => (
        <PondObstacle
          key={obs.id}
          obstacle={obs}
          bumpTime={bumpTimes[obs.id] ?? 0}
        />
      ))}

      {(phase === 'launching' || phase === 'crossing') && (
        <mesh
          ref={goalRingRef}
          position={[
            level.level2.goalPosition[0],
            0.05,
            level.level2.goalPosition[2],
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[1.0, 1.32, 32]} />
          <meshBasicMaterial
            color="#fde047"
            transparent
            opacity={0.85}
            depthWrite={false}
          />
        </mesh>
      )}

      <WaterWake
        raftPosRef={raftPos2DRef}
        raftSpeedRef={raftSpeedRef}
        active={phase === 'launching' || phase === 'crossing'}
      />
      <SparkleBurst origin={sparkleOrigin} triggerId={sparkleTrigger} />

      <DebugOverlay
        enabled={debugEnabled}
        phase={phase}
        level={level}
        levelManager={levelManager}
        snappedPieces={snappedPieces}
        zoneASnapped={zoneASnapped}
        zoneBSnapped={zoneBSnapped}
        gearSnapped={gearSnapped}
        zoneCSnapped={zoneCSnapped}
        zoneDSnapped={zoneDSnapped}
        draggingPiece={draggingPiece}
        raftPos2DRef={raftPos2DRef}
        dragTargetRef={dragTargetRef}
        onMetricsUpdate={onDebugMetricsChange}
      />
    </>
  );
}

function PondObstacle({
  obstacle,
  bumpTime,
}: {
  obstacle: ObstacleConfig;
  bumpTime: number;
}) {
  const ref = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    const dx = obstacle.driftAmplitude
      ? Math.sin(t * (obstacle.driftSpeed ?? 1) + obstacle.bobOffset) *
        obstacle.driftAmplitude[0]
      : 0;
    const dz = obstacle.driftAmplitude
      ? Math.cos(t * (obstacle.driftSpeed ?? 1) + obstacle.bobOffset) *
        obstacle.driftAmplitude[1]
      : 0;
    ref.current.position.set(
      obstacle.position[0] + dx,
      obstacle.position[1],
      obstacle.position[2] + dz,
    );
  });

  return (
    <group
      ref={ref}
      position={obstacle.position}
      rotation={obstacle.rotation}
      scale={obstacle.scale}
    >
      <GameObject
        assetKey={obstacle.assetKey}
        fallback={
          <ObstacleMesh
            kind={obstacle.kind}
            bobSpeed={obstacle.bobSpeed}
            bobOffset={obstacle.bobOffset}
            bumpTime={bumpTime}
          />
        }
      />
    </group>
  );
}
