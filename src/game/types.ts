export type StageId = 'prologue' | 'zoneA' | 'zoneB' | 'zoneC' | 'zoneD';

export type GamePhase =
  | 'building'
  | 'raftReady'
  | 'launching'
  | 'crossing'
  | 'roaming'
  | 'stageComplete'
  | 'zoneA_letter'
  | 'zoneA_helper'
  | 'zoneA_quest'
  | 'zoneB_letter'
  | 'zoneB_helper'
  | 'zoneB_quest'
  | 'zoneC_letter'
  | 'zoneC_helper'
  | 'zoneC_quest'
  | 'zoneD_letter'
  | 'zoneD_helper'
  | 'zoneD_quest'
  | 'celebrating';

export type CharacterMood =
  | 'idle'
  | 'walking'
  | 'excited'
  | 'hopping'
  | 'sailing'
  | 'bumping'
  | 'dancing';

export type BotMood = 'waiting' | 'talking' | 'cheering';

export type Vec3Tuple = [number, number, number];

export type RaftPieceKind =
  | 'leftLog'
  | 'rightLog'
  | 'centerPlank'
  | 'sailMast'
  | 'stickLeft'
  | 'stickRight'
  | 'stickCross'
  | 'bSpine'
  | 'bTopLoop'
  | 'bBotLoop'
  | 'cTopArc'
  | 'cMidArc'
  | 'cBotArc'
  | 'dSpine'
  | 'dTopCurve'
  | 'dBotCurve'
  | 'gearCoral'
  | 'gearGold'
  | 'gearSky';

export interface SnapZoneConfig {
  id: string;
  acceptsKind: RaftPieceKind;
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  snapRadius: number;
  highlightColor: string;
}

export interface RaftPieceConfig {
  id: string;
  kind: RaftPieceKind;
  assetKey: string;
  startPosition: Vec3Tuple;
  startRotation: Vec3Tuple;
  colliderSize: Vec3Tuple;
  tintColor: string;
}

export type ObstacleKind = 'duck' | 'lilypad' | 'buoy' | 'floatingLog' | 'rock';

export interface ObstacleConfig {
  id: string;
  kind: ObstacleKind;
  assetKey: string;
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  scale: number;
  radius: number;
  bobSpeed: number;
  bobOffset: number;
  driftAmplitude?: [number, number];
  driftSpeed?: number;
}

export interface Level1Config {
  raftPosition: Vec3Tuple;
  characterStartPosition: Vec3Tuple;
  characterBoardOffset: Vec3Tuple;
  snapZones: SnapZoneConfig[];
  pieces: RaftPieceConfig[];
}

export interface Level2Config {
  startRaftPosition: Vec3Tuple;
  goalPosition: Vec3Tuple;
  goalRadius: number;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  raftRadius: number;
  obstacles: ObstacleConfig[];
}

export interface LetterZoneConfig {
  letter: 'A' | 'B' | 'C' | 'D';
  helperName: string;
  templatePosition: Vec3Tuple;
  helperPosition: Vec3Tuple;
  characterPosition: Vec3Tuple;
  snapZones: SnapZoneConfig[];
  pieces: RaftPieceConfig[];
}

export interface ZoneBConfig extends LetterZoneConfig {
  archPosition: Vec3Tuple;
  gearSnapZones: SnapZoneConfig[];
  gearPieces: RaftPieceConfig[];
}

export interface ZoneDConfig extends LetterZoneConfig {
  magnetStartPosition: Vec3Tuple;
  dockPosition: Vec3Tuple;
}

export interface GameLevelConfig {
  id: number;
  title: string;
  level1: Level1Config;
  level2: Level2Config;
  zoneA: LetterZoneConfig;
  zoneB: ZoneBConfig;
  zoneC: LetterZoneConfig;
  zoneD: ZoneDConfig;
}

export interface AssetDescriptor {
  key: string;
  category: 'characters' | 'environment' | 'objects';
  glbUrl: string | null;
  positionOffset: Vec3Tuple;
  rotationOffset: Vec3Tuple;
  scale: Vec3Tuple;
  animations?: {
    idle?: string;
    jump?: string;
    dance?: string;
    balance?: string;
  };
}
