import { LEVELS } from './levels/levelConfig';
import type {
  GameLevelConfig,
  GamePhase,
  LetterZoneConfig,
  Vec3Tuple,
  ZoneBConfig,
  ZoneDConfig,
} from './types';

export type RegionId = 'prologue' | 'zoneA' | 'zoneB' | 'zoneC' | 'zoneD';

export type BotId = 'allie' | 'beeper' | 'coco' | 'dotty';

export type DynamicCollectibleKind = 'star' | 'gem' | 'acorn';

export interface DynamicCollectible {
  id: string;
  regionId: Exclude<RegionId, 'prologue'>;
  kind: DynamicCollectibleKind;
  position: Vec3Tuple;
  color: string;
  missionId?: string;
  botId?: BotId;
}

export interface BotMissionOffer {
  missionId: string;
  regionId: Exclude<RegionId, 'prologue'>;
  kind: 'zone_start' | 'story_quest' | 'treasure_hunt';
  icon: 'puzzle' | 'hammer' | 'cog' | 'waves' | 'magnet' | 'star' | 'gem' | 'gift';
  rewardCount: number;
}

export interface ActiveBotMission {
  missionId: string;
  botId: BotId;
  botName: string;
  letter: 'A' | 'B' | 'C' | 'D';
  accentColor: string;
  regionId: Exclude<RegionId, 'prologue'>;
  icon: 'star' | 'gem' | 'gift';
  collected: number;
  total: number;
}

export interface BotDialogResponse {
  botId: BotId;
  botName: string;
  regionId: Exclude<RegionId, 'prologue'>;
  letter: 'A' | 'B' | 'C' | 'D';
  accentColor: string;
  hasMission: boolean;
  missionOffer?: BotMissionOffer;
}

export interface WorldRegionChunk {
  regionId: RegionId;
  unlockedAt: number;
  missionId: string;
  helperId?: string;
  letterConfig?: LetterZoneConfig | ZoneBConfig | ZoneDConfig;
  initialCollectibles: DynamicCollectible[];
}

export interface WorldBootManifest {
  worldId: string;
  version: number;
  initialPhase: 'building';
  bootstrapRegions: RegionId[];
  levelConfig: Pick<GameLevelConfig, 'id' | 'title' | 'level1' | 'level2'>;
  lockedRegions: Array<{
    regionId: Exclude<RegionId, 'prologue'>;
    fogPosition: Vec3Tuple;
    fogWidth: number;
  }>;
}

export interface BotDialogContext {
  phase: GamePhase;
  freeRoam: boolean;
  completedMissionIds: string[];
  activeMissionIds: string[];
  activeBotId?: BotId | null;
  restingBotId?: BotId | null;
  botMissionCounts?: Partial<Record<BotId, number>>;
  unlockedRegionCount?: number;
  completedRegions?: Array<Exclude<RegionId, 'prologue'>>;
}

/**
 * Server-ready gateway contract.
 * Currently backed by LocalWorldGateway so the app runs standalone without a backend,
 * while isolating all dynamic region unlocking, assistant dialog/mission offers, and
 * free-roam event generation behind a clean serializable API boundary.
 */
export interface WorldContentGateway {
  fetchBootManifest(): WorldBootManifest;
  requestRegionUnlock(regionId: Exclude<RegionId, 'prologue'>): WorldRegionChunk;
  queryBotDialog(botId: BotId, context: BotDialogContext): BotDialogResponse;
  queryZoneStartDialog(
    regionId: Exclude<RegionId, 'prologue'>,
  ): BotDialogResponse;
  spawnMissionCluster(
    regionId: Exclude<RegionId, 'prologue'>,
    opts?: {
      missionId?: string;
      botId?: BotId;
      icon?: 'star' | 'gem' | 'gift';
      rotationSeed?: number;
    },
  ): DynamicCollectible[];
  spawnFreeRoamCollectible(
    unlockedRegions: Array<Exclude<RegionId, 'prologue'>>,
    excludeIds: string[],
  ): DynamicCollectible | null;
}

const REGION_COLLECTIBLE_SPOTS: Record<
  Exclude<RegionId, 'prologue'>,
  Array<{ position: Vec3Tuple; kind: DynamicCollectibleKind; color: string }>
> = {
  zoneA: [
    { position: [-2.65, 0.55, -7.35], kind: 'star', color: '#fbbf24' },
    { position: [2.55, 0.55, -7.45], kind: 'gem', color: '#38bdf8' },
    { position: [-2.85, 0.55, -10.8], kind: 'acorn', color: '#f59e0b' },
    { position: [2.75, 0.55, -10.75], kind: 'gem', color: '#34d399' },
    { position: [2.75, 0.55, -14.2], kind: 'star', color: '#facc15' },
    { position: [0.35, 0.55, -14.6], kind: 'acorn', color: '#fb923c' },
  ],
  zoneB: [
    { position: [-2.85, 0.55, -18.2], kind: 'star', color: '#facc15' },
    { position: [2.75, 0.55, -18.1], kind: 'gem', color: '#fb7185' },
    { position: [-2.95, 0.55, -20.6], kind: 'acorn', color: '#f59e0b' },
    { position: [2.85, 0.55, -20.5], kind: 'star', color: '#38bdf8' },
    { position: [2.75, 0.55, -22.6], kind: 'gem', color: '#a855f7' },
    { position: [-1.05, 0.55, -23.1], kind: 'star', color: '#fbbf24' },
  ],
  zoneC: [
    { position: [-2.85, 0.55, -27.1], kind: 'gem', color: '#a855f7' },
    { position: [2.75, 0.55, -27.2], kind: 'star', color: '#fbbf24' },
    { position: [-2.95, 0.55, -28.8], kind: 'acorn', color: '#10b981' },
    { position: [2.85, 0.55, -28.6], kind: 'gem', color: '#38bdf8' },
    { position: [-0.25, 0.55, -31.0], kind: 'star', color: '#fb7185' },
    { position: [1.45, 0.55, -31.1], kind: 'acorn', color: '#f59e0b' },
  ],
  zoneD: [
    { position: [-2.85, 0.55, -35.3], kind: 'gem', color: '#38bdf8' },
    { position: [2.8, 0.55, -35.4], kind: 'star', color: '#fbbf24' },
    { position: [-2.95, 0.55, -37.5], kind: 'acorn', color: '#f59e0b' },
    { position: [2.85, 0.55, -37.4], kind: 'gem', color: '#fb7185' },
    { position: [2.55, 0.55, -40.75], kind: 'star', color: '#a855f7' },
    { position: [-1.95, 0.55, -41.0], kind: 'gem', color: '#34d399' },
  ],
};

class LocalWorldGateway implements WorldContentGateway {
  private spawnSeq = 0;

  public fetchBootManifest(): WorldBootManifest {
    const base = LEVELS[0];
    return {
      worldId: 'alphabet-valley-v1',
      version: 1,
      initialPhase: 'building',
      bootstrapRegions: ['prologue'],
      levelConfig: {
        id: base.id,
        title: base.title,
        level1: base.level1,
        level2: base.level2,
      },
      lockedRegions: [
        { regionId: 'zoneA', fogPosition: [0, 0.95, -12.6], fogWidth: 11.8 },
        { regionId: 'zoneB', fogPosition: [0, 0.95, -20.4], fogWidth: 12.0 },
        { regionId: 'zoneC', fogPosition: [0, 0.95, -28.8], fogWidth: 12.2 },
        { regionId: 'zoneD', fogPosition: [0, 0.95, -37.8], fogWidth: 12.4 },
      ],
    };
  }

  public requestRegionUnlock(
    regionId: Exclude<RegionId, 'prologue'>,
  ): WorldRegionChunk {
    const full = LEVELS[0];
    const letterConfig =
      regionId === 'zoneA'
        ? full.zoneA
        : regionId === 'zoneB'
          ? full.zoneB
          : regionId === 'zoneC'
            ? full.zoneC
            : full.zoneD;

    const spots = REGION_COLLECTIBLE_SPOTS[regionId];
    const firstSpot = spots[0];

    return {
      regionId,
      unlockedAt: Date.now(),
      missionId: `mission-${regionId}`,
      helperId: letterConfig.helperName.toLowerCase(),
      letterConfig,
      initialCollectibles: firstSpot
        ? [
            {
              id: `dyn-${regionId}-${++this.spawnSeq}`,
              regionId,
              kind: firstSpot.kind,
              position: [...firstSpot.position],
              color: firstSpot.color,
            },
          ]
        : [],
    };
  }

  public queryBotDialog(
    botId: BotId,
    context: BotDialogContext,
  ): BotDialogResponse {
    const meta: Record<
      BotId,
      {
        botName: string;
        regionId: Exclude<RegionId, 'prologue'>;
        letter: 'A' | 'B' | 'C' | 'D';
        accentColor: string;
        storyPhase: GamePhase;
        storyIcon: 'hammer' | 'cog' | 'waves' | 'magnet';
        missionDeck: Array<'star' | 'gem' | 'gift'>;
      }
    > = {
      allie: {
        botName: 'Allie',
        regionId: 'zoneA',
        letter: 'A',
        accentColor: '#10b981',
        storyPhase: 'zoneA_helper',
        storyIcon: 'hammer',
        missionDeck: ['star', 'gift', 'gem'],
      },
      beeper: {
        botName: 'Beeper',
        regionId: 'zoneB',
        letter: 'B',
        accentColor: '#f59e0b',
        storyPhase: 'zoneB_helper',
        storyIcon: 'cog',
        missionDeck: ['gem', 'star', 'gift'],
      },
      coco: {
        botName: 'Coco',
        regionId: 'zoneC',
        letter: 'C',
        accentColor: '#f43f5e',
        storyPhase: 'zoneC_helper',
        storyIcon: 'waves',
        missionDeck: ['gift', 'gem', 'star'],
      },
      dotty: {
        botName: 'Dotty',
        regionId: 'zoneD',
        letter: 'D',
        accentColor: '#6366f1',
        storyPhase: 'zoneD_helper',
        storyIcon: 'magnet',
        missionDeck: ['star', 'gem', 'gift'],
      },
    };

    const info = meta[botId];

    // Story phase: offer the bot's signature zone quest
    if (context.phase === info.storyPhase) {
      return {
        botId,
        botName: info.botName,
        regionId: info.regionId,
        letter: info.letter,
        accentColor: info.accentColor,
        hasMission: true,
        missionOffer: {
          missionId: `story-${botId}`,
          regionId: info.regionId,
          kind: 'story_quest',
          icon: info.storyIcon,
          rewardCount: 3,
        },
      };
    }

    // If this zone's main quest is not yet completed, the avatar introduces the main task
    const regionCompleted = context.completedRegions?.includes(info.regionId) ?? true;
    if (context.freeRoam && !regionCompleted) {
      return {
        botId,
        botName: info.botName,
        regionId: info.regionId,
        letter: info.letter,
        accentColor: info.accentColor,
        hasMission: true,
        missionOffer: {
          missionId: `start-${info.regionId}`,
          regionId: info.regionId,
          kind: 'zone_start',
          icon: 'puzzle',
          rewardCount: 3,
        },
      };
    }

    // Free Roam & Post-Game GTA Mode: every bot on a repaired zone rotates optional side quests
    // (a bot rests briefly after just finishing a mission when other bots are available)
    const isBusyWithSelf = context.activeBotId === botId;
    const isResting =
      context.restingBotId === botId && (context.unlockedRegionCount ?? 1) > 1;

    if (context.freeRoam && !isBusyWithSelf && !isResting) {
      const missionCount = context.botMissionCounts?.[botId] ?? 0;
      const deckIcon = info.missionDeck[missionCount % info.missionDeck.length];
      return {
        botId,
        botName: info.botName,
        regionId: info.regionId,
        letter: info.letter,
        accentColor: info.accentColor,
        hasMission: true,
        missionOffer: {
          missionId: `roam-${botId}-${missionCount + 1}`,
          regionId: info.regionId,
          kind: 'treasure_hunt',
          icon: deckIcon,
          rewardCount: 3,
        },
      };
    }

    return {
      botId,
      botName: info.botName,
      regionId: info.regionId,
      letter: info.letter,
      accentColor: info.accentColor,
      hasMission: false,
    };
  }

  public queryZoneStartDialog(
    regionId: Exclude<RegionId, 'prologue'>,
  ): BotDialogResponse {
    const map: Record<
      Exclude<RegionId, 'prologue'>,
      { botId: BotId; botName: string; letter: 'A' | 'B' | 'C' | 'D'; accentColor: string }
    > = {
      zoneA: { botId: 'allie', botName: 'Allie', letter: 'A', accentColor: '#10b981' },
      zoneB: { botId: 'beeper', botName: 'Beeper', letter: 'B', accentColor: '#f59e0b' },
      zoneC: { botId: 'coco', botName: 'Coco', letter: 'C', accentColor: '#f43f5e' },
      zoneD: { botId: 'dotty', botName: 'Dotty', letter: 'D', accentColor: '#6366f1' },
    };
    const info = map[regionId];
    return {
      botId: info.botId,
      botName: info.botName,
      regionId,
      letter: info.letter,
      accentColor: info.accentColor,
      hasMission: true,
      missionOffer: {
        missionId: `start-${regionId}`,
        regionId,
        kind: 'zone_start',
        icon: 'puzzle',
        rewardCount: 3,
      },
    };
  }

  public spawnMissionCluster(
    regionId: Exclude<RegionId, 'prologue'>,
    opts?: {
      missionId?: string;
      botId?: BotId;
      icon?: 'star' | 'gem' | 'gift';
      rotationSeed?: number;
    },
  ): DynamicCollectible[] {
    const spots = REGION_COLLECTIBLE_SPOTS[regionId] ?? [];
    if (spots.length === 0) return [];
    const offset = ((opts?.rotationSeed ?? 0) * 2) % spots.length;
    const chosen: Array<{
      position: Vec3Tuple;
      kind: DynamicCollectibleKind;
      color: string;
    }> = [];
    for (let i = 0; i < Math.min(3, spots.length); i++) {
      chosen.push(spots[(offset + i * 2) % spots.length]);
    }
    const kindOverride: DynamicCollectibleKind | undefined =
      opts?.icon === 'star'
        ? 'star'
        : opts?.icon === 'gem'
          ? 'gem'
          : opts?.icon === 'gift'
            ? 'acorn'
            : undefined;
    const colorPool: Record<DynamicCollectibleKind, string[]> = {
      star: ['#fbbf24', '#facc15', '#fde047'],
      gem: ['#38bdf8', '#fb7185', '#a855f7'],
      acorn: ['#f59e0b', '#10b981', '#fb923c'],
    };
    return chosen.map((spot, idx) => {
      const kind = kindOverride ?? spot.kind;
      return {
        id: `dyn-${regionId}-${++this.spawnSeq}`,
        regionId,
        kind,
        position: [...spot.position],
        color: kindOverride ? colorPool[kind][idx % 3] : spot.color,
        missionId: opts?.missionId,
        botId: opts?.botId,
      };
    });
  }

  public spawnFreeRoamCollectible(
    unlockedRegions: Array<Exclude<RegionId, 'prologue'>>,
    excludeIds: string[],
  ): DynamicCollectible | null {
    if (unlockedRegions.length === 0) return null;
    const regionId =
      unlockedRegions[Math.floor(Math.random() * unlockedRegions.length)];
    const spots = REGION_COLLECTIBLE_SPOTS[regionId];
    if (!spots || spots.length === 0) return null;
    const pick = spots[Math.floor(Math.random() * spots.length)];
    const id = `dyn-${regionId}-${++this.spawnSeq}`;
    if (excludeIds.includes(id)) return null;
    return {
      id,
      regionId,
      kind: pick.kind,
      position: [...pick.position],
      color: pick.color,
    };
  }
}

/**
 * Coordinates the progressive open-world state:
 * - Starts with minimal bootstrap missions (Near Shore + Pond).
 * - Streams in region missions, assistants, and collectibles on unlock.
 * - Dynamically resolves bot dialogs (offering or declining new missions) and Free Roam events.
 */
export class WorldDirector {
  private gateway: WorldContentGateway;
  private bootManifest: WorldBootManifest;
  private loadedChunks = new Map<Exclude<RegionId, 'prologue'>, WorldRegionChunk>();

  constructor(gateway: WorldContentGateway = new LocalWorldGateway()) {
    this.gateway = gateway;
    this.bootManifest = this.gateway.fetchBootManifest();
  }

  public getBootManifest(): WorldBootManifest {
    return this.bootManifest;
  }

  public reset(): void {
    this.loadedChunks.clear();
  }

  public unlockRegion(regionId: Exclude<RegionId, 'prologue'>): WorldRegionChunk {
    const existing = this.loadedChunks.get(regionId);
    if (existing) return existing;
    const chunk = this.gateway.requestRegionUnlock(regionId);
    this.loadedChunks.set(regionId, chunk);
    return chunk;
  }

  public getRegionChunk(
    regionId: Exclude<RegionId, 'prologue'>,
  ): WorldRegionChunk | undefined {
    return this.loadedChunks.get(regionId);
  }

  public getUnlockedRegionIds(): Array<Exclude<RegionId, 'prologue'>> {
    return Array.from(this.loadedChunks.keys());
  }

  public queryBotDialog(
    botId: BotId,
    context: BotDialogContext,
  ): BotDialogResponse {
    return this.gateway.queryBotDialog(botId, context);
  }

  public queryZoneStartDialog(
    regionId: Exclude<RegionId, 'prologue'>,
  ): BotDialogResponse {
    return this.gateway.queryZoneStartDialog(regionId);
  }

  public spawnMissionCluster(
    regionId: Exclude<RegionId, 'prologue'>,
    opts?: {
      missionId?: string;
      botId?: BotId;
      icon?: 'star' | 'gem' | 'gift';
      rotationSeed?: number;
    },
  ): DynamicCollectible[] {
    return this.gateway.spawnMissionCluster(regionId, opts);
  }

  public spawnNextCollectible(activeIds: string[]): DynamicCollectible | null {
    return this.gateway.spawnFreeRoamCollectible(
      this.getUnlockedRegionIds(),
      activeIds,
    );
  }
}
