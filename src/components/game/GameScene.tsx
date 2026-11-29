import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ActiveBotMission, BotDialogResponse } from '../../game/WorldDirector';
import { detectWebGLCapabilities } from '../../game/webglSupport';
import type { GamePhase, StageId } from '../../game/types';
import type { DebugMetrics } from './DebugOverlay';
import {
  GameController,
  type BotDialogDecision,
  type DemoScreenCoords,
  type MissionCelebration,
  type ScreenPoint,
  type StageContinueRequest,
  type StageVisitRequest,
  type StartBeaconPoint,
} from './GameController';

interface GameSceneProps {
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

/**
 * Root Three.js / React Three Fiber 3D Canvas Scene.
 * Tuned for vibrant toy material contrast, crisp soft shadows, and zero white haze.
 */
export function GameScene({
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
}: GameSceneProps) {
  const capabilities = useMemo(() => detectWebGLCapabilities(), []);
  const [contextLost, setContextLost] = useState(false);
  const envTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);

  useEffect(() => {
    return () => {
      envTargetRef.current?.dispose();
    };
  }, []);

  if (!capabilities.supported || contextLost) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#7dd3fc] text-slate-900 p-8 text-center">
        <div className="w-24 h-24 rounded-full bg-amber-400 flex items-center justify-center shadow-lg mb-4">
          <span className="text-4xl" role="img" aria-label="Sailboat">
            ⛵
          </span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          Little Raft Adventures
        </h1>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative touch-none select-none">
      <Canvas
        orthographic
        camera={{
          position: [0.55, 10.45, 9.05],
          zoom: 1,
          near: 0.1,
          far: 85,
        }}
        dpr={capabilities.isSoftwareGl ? 1 : [1, 2]}
        shadows={!capabilities.isSoftwareGl}
        gl={{
          antialias: !capabilities.isSoftwareGl,
          powerPreference: 'high-performance',
          alpha: false,
        }}
        onCreated={({ gl, scene, camera, size }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.02;

          // Tight portrait-first fixed-zoom OrthographicCamera frustum on frame 0
          const ortho = camera as THREE.OrthographicCamera;
          if (ortho.isOrthographicCamera) {
            const aspect = Math.max(0.35, size.width / Math.max(1, size.height));
            const visW = Math.max(5.38, 9.6 * aspect);
            const visH = visW / aspect;
            ortho.left = -visW / 2;
            ortho.right = visW / 2;
            ortho.top = visH / 2;
            ortho.bottom = -visH / 2;
            ortho.zoom = 1;
            ortho.lookAt(0, 0.25, 1.45);
            ortho.updateProjectionMatrix();
          }

          const pmrem = new THREE.PMREMGenerator(gl);
          const envScene = new RoomEnvironment();
          const rt = pmrem.fromScene(envScene, 0.04);
          scene.environment = rt.texture;
          envTargetRef.current = rt;
          envScene.dispose();
          pmrem.dispose();

          if (!capabilities.isSoftwareGl) {
            gl.shadowMap.enabled = true;
            gl.shadowMap.type = THREE.PCFSoftShadowMap;
          }

          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
            setContextLost(true);
          });
          gl.domElement.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <color attach="background" args={['#5ebcf9']} />
        <fog attach="fog" args={['#5ebcf9', 56, 105]} />

        <hemisphereLight args={['#a5dcff', '#65a30d', 0.65]} />
        <directionalLight
          color="#fff6e0"
          intensity={1.45}
          position={[5, 14, 3]}
          castShadow={!capabilities.isSoftwareGl}
          shadow-mapSize-width={capabilities.isSoftwareGl ? 1024 : 2048}
          shadow-mapSize-height={capabilities.isSoftwareGl ? 1024 : 2048}
          shadow-camera-near={1}
          shadow-camera-far={75}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={12}
          shadow-camera-bottom={-54}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
        />
        <directionalLight
          color="#bae6fd"
          intensity={0.4}
          position={[-6, 5, -28]}
        />

        <GameController
          phase={phase}
          freeRoam={freeRoam}
          joyInputRef={joyInputRef}
          resetCounter={resetCounter}
          debugEnabled={debugEnabled}
          zoneARepairedCount={zoneARepairedCount}
          zoneCRescuedCount={zoneCRescuedCount}
          stageVisitRequest={stageVisitRequest}
          stageContinueRequest={stageContinueRequest}
          cancelMissionRequest={cancelMissionRequest}
          exitMissionRequest={exitMissionRequest}
          completedStage={completedStage}
          completedStages={completedStages}
          activeBotDialogOpen={activeBotDialogOpen}
          botDialogDecision={botDialogDecision}
          onUnlockedZonesChange={onUnlockedZonesChange}
          onZoneDDockedCountChange={onZoneDDockedCountChange}
          onFreeRoamStarsChange={onFreeRoamStarsChange}
          onActiveMissionChange={onActiveMissionChange}
          onMissionCelebration={onMissionCelebration}
          onBotDialogChange={onBotDialogChange}
          onCompletedStageChange={onCompletedStageChange}
          onStageDone={onStageDone}
          onStartBeaconCoordsChange={onStartBeaconCoordsChange}
          onPhaseChange={onPhaseChange}
          onSnappedCountChange={onSnappedCountChange}
          onBoardedChange={onBoardedChange}
          onDemoCoordsChange={onDemoCoordsChange}
          onHelperBubbleCoordsChange={onHelperBubbleCoordsChange}
          onDebugMetricsChange={onDebugMetricsChange}
          onUserInteraction={onUserInteraction}
        />
      </Canvas>
    </div>
  );
}
