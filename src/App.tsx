import { useCallback, useEffect, useRef, useState } from 'react';
import type { DebugMetrics } from './components/game/DebugOverlay';
import type {
  BotDialogDecision,
  DemoScreenCoords,
  MissionCelebration,
  ScreenPoint,
  StageContinueRequest,
  StageVisitRequest,
  StartBeaconPoint,
} from './components/game/GameController';
import { GameScene } from './components/game/GameScene';
import { GameUI } from './components/ui/GameUI';
import type { ActiveBotMission, BotDialogResponse } from './game/WorldDirector';
import { toyAudio } from './game/audio';
import type { GamePhase, StageId } from './game/types';
import { setTelegramCloseGuard } from './game/telegram';

const INITIAL_COMPLETED_STAGES: Record<StageId, boolean> = {
  prologue: false,
  zoneA: false,
  zoneB: false,
  zoneC: false,
  zoneD: false,
};

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('building');
  const freeRoam = phase === 'roaming' || phase === 'celebrating';
  const [freeRoamStars, setFreeRoamStars] = useState(0);
  const joyInputRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [muted, setMuted] = useState(false);
  const [boarded, setBoarded] = useState(false);
  const [resetCounter, setResetCounter] = useState(0);

  const [unlockedZones, setUnlockedZones] = useState({
    zoneA: false,
    zoneB: false,
    zoneC: false,
    zoneD: false,
  });
  const [completedStage, setCompletedStage] = useState<StageId | null>(null);
  const [completedStages, setCompletedStages] = useState<Record<StageId, boolean>>(
    INITIAL_COMPLETED_STAGES,
  );
  const [stageContinueRequest, setStageContinueRequest] =
    useState<StageContinueRequest | null>(null);
  const [startBeaconCoords, setStartBeaconCoords] =
    useState<StartBeaconPoint | null>(null);
  const [zoneDDockedCount, setZoneDDockedCount] = useState(0);
  const [stageVisitRequest, setStageVisitRequest] =
    useState<StageVisitRequest | null>(null);
  const [activeBotMission, setActiveBotMission] =
    useState<ActiveBotMission | null>(null);
  const [missionCelebration, setMissionCelebration] =
    useState<MissionCelebration | null>(null);
  const [cancelMissionRequest, setCancelMissionRequest] = useState<{
    nonce: number;
  } | null>(null);
  const [exitMissionRequest, setExitMissionRequest] = useState<{
    nonce: number;
  } | null>(null);
  const [activeBotDialog, setActiveBotDialog] =
    useState<BotDialogResponse | null>(null);
  const [botDialogDecision, setBotDialogDecision] =
    useState<BotDialogDecision | null>(null);

  // Mini-game states for Zone A (Allie's Bridge) & Zone C (Coco's Bubble Rescue)
  const [zoneARepairedPlanks, setZoneARepairedPlanks] = useState<boolean[]>([
    false,
    false,
    false,
  ]);
  const [zoneCPoppedBubbles, setZoneCPoppedBubbles] = useState<boolean[]>([
    false,
    false,
    false,
  ]);

  // Development debug visualizer (enabled via ?debug=1 or top-right Bug toggle)
  const [debugEnabled, setDebugEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('debug') === '1';
  });
  const [debugMetrics, setDebugMetrics] = useState<DebugMetrics | null>(null);

  // Track which stages have shown the opening hand demonstration
  const [interactedPhases, setInteractedPhases] = useState<
    Partial<Record<GamePhase, boolean>>
  >({});
  const [demoVisible, setDemoVisible] = useState(false);
  const [demoCoords, setDemoCoords] = useState<DemoScreenCoords | null>(null);
  const [helperBubbleCoords, setHelperBubbleCoords] =
    useState<ScreenPoint | null>(null);
  const [showReplayButton, setShowReplayButton] = useState(false);

  const zoneARepairedCount = zoneARepairedPlanks.filter(Boolean).length;
  const zoneCRescuedCount = zoneCPoppedBubbles.filter(Boolean).length;

  useEffect(() => {
    setDemoVisible(false);
    const demoEligible: GamePhase[] = [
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
    if (!demoEligible.includes(phase) || interactedPhases[phase]) {
      return undefined;
    }

    const startTimer = window.setTimeout(() => setDemoVisible(true), 780);
    const endTimer = window.setTimeout(() => setDemoVisible(false), 5400);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(endTimer);
    };
  }, [phase, interactedPhases]);

  useEffect(() => {
    if (phase !== 'celebrating') {
      setShowReplayButton(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setShowReplayButton(true);
    }, 1350);

    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (!missionCelebration) return;
    const timer = window.setTimeout(() => {
      setMissionCelebration(null);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [missionCelebration]);

  // Telegram: ask "close the game?" only while a game is in progress
  // (the player has started playing and hasn't reached the final celebration).
  const gameInProgress =
    phase !== 'celebrating' &&
    (phase !== 'building' || Object.keys(interactedPhases).length > 0);
  useEffect(() => {
    setTelegramCloseGuard(gameInProgress);
  }, [gameInProgress]);

  const handleUserInteraction = useCallback(() => {
    setDemoVisible(false);
    setInteractedPhases((prev) =>
      prev[phase] ? prev : { ...prev, [phase]: true },
    );
  }, [phase]);

  const handleSnappedCountChange = useCallback(() => {
    // Visual progress is shown directly on the 3D toys and top icon bar
  }, []);

  const handleStageDone = useCallback((stage: StageId) => {
    setCompletedStages((prev) => (prev[stage] ? prev : { ...prev, [stage]: true }));
  }, []);

  const handleContinueStage = useCallback((mode: 'explore' | 'next') => {
    setStageContinueRequest((prev) => ({
      mode,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handleCancelBotMission = useCallback(() => {
    setCancelMissionRequest((prev) => ({ nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleExitMainMission = useCallback(() => {
    toyAudio.unlock();
    toyAudio.playReturn();
    setExitMissionRequest((prev) => ({ nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleVisitZone = useCallback((zoneId: number) => {
    setStageVisitRequest((prev) => ({
      zoneId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handleRepairPlank = useCallback((index: number) => {
    toyAudio.unlock();
    setZoneARepairedPlanks((prev) => {
      if (prev[index]) return prev;
      const next = [...prev];
      next[index] = true;
      const count = next.filter(Boolean).length;
      toyAudio.playSnap(count - 1);
      return next;
    });
  }, []);

  const handlePopRescueBubble = useCallback((index: number) => {
    toyAudio.unlock();
    setZoneCPoppedBubbles((prev) => {
      if (prev[index]) return prev;
      const next = [...prev];
      next[index] = true;
      const count = next.filter(Boolean).length;
      toyAudio.playSnap(count - 1);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      toyAudio.setMuted(next);
      if (!next) {
        toyAudio.unlock();
        toyAudio.playPickup();
      }
      return next;
    });
  }, []);

  const handleToggleDebug = useCallback(() => {
    setDebugEnabled((prev) => !prev);
  }, []);

  const handleLaunchRaft = useCallback(() => {
    toyAudio.unlock();
    toyAudio.playLaunchSplash();
    setInteractedPhases((prev) => ({ ...prev, crossing: false }));
    setPhase('launching');
  }, []);

  const handleAcceptBotDialog = useCallback((dialog: BotDialogResponse) => {
    toyAudio.unlock();
    toyAudio.playPickup();
    setActiveBotDialog(null);
    setBotDialogDecision((prev) => ({
      dialog,
      accepted: true,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handleDismissBotDialog = useCallback((dialog: BotDialogResponse) => {
    toyAudio.unlock();
    toyAudio.playReturn();
    setActiveBotDialog(null);
    setBotDialogDecision((prev) => ({
      dialog,
      accepted: false,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handleReplay = useCallback(() => {
    toyAudio.unlock();
    toyAudio.playPickup();
    setFreeRoamStars(0);
    setActiveBotMission(null);
    setMissionCelebration(null);
    setCancelMissionRequest(null);
    setExitMissionRequest(null);
    setActiveBotDialog(null);
    setBotDialogDecision(null);
    setCompletedStage(null);
    setCompletedStages(INITIAL_COMPLETED_STAGES);
    setStageContinueRequest(null);
    setStartBeaconCoords(null);
    joyInputRef.current = { x: 0, y: 0 };
    setBoarded(false);
    setUnlockedZones({ zoneA: false, zoneB: false, zoneC: false, zoneD: false });
    setZoneDDockedCount(0);
    setStageVisitRequest(null);
    setZoneARepairedPlanks([false, false, false]);
    setZoneCPoppedBubbles([false, false, false]);
    setInteractedPhases({});
    setHelperBubbleCoords(null);
    setPhase('building');
    setResetCounter((v) => v + 1);
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#5ebcf9]">
      <GameScene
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
        activeBotDialogOpen={Boolean(activeBotDialog)}
        botDialogDecision={botDialogDecision}
        onBotDialogChange={setActiveBotDialog}
        onActiveMissionChange={setActiveBotMission}
        onMissionCelebration={setMissionCelebration}
        onCompletedStageChange={setCompletedStage}
        onStageDone={handleStageDone}
        onStartBeaconCoordsChange={setStartBeaconCoords}
        onUnlockedZonesChange={setUnlockedZones}
        onZoneDDockedCountChange={setZoneDDockedCount}
        onFreeRoamStarsChange={setFreeRoamStars}
        onPhaseChange={setPhase}
        onSnappedCountChange={handleSnappedCountChange}
        onBoardedChange={setBoarded}
        onDemoCoordsChange={setDemoCoords}
        onHelperBubbleCoordsChange={setHelperBubbleCoords}
        onDebugMetricsChange={setDebugMetrics}
        onUserInteraction={handleUserInteraction}
      />

      <GameUI
        phase={phase}
        freeRoam={freeRoam}
        freeRoamStars={freeRoamStars}
        joyInputRef={joyInputRef}
        muted={muted}
        debugEnabled={debugEnabled}
        debugMetrics={debugMetrics}
        showDemo={demoVisible}
        demoCoords={demoCoords}
        helperBubbleCoords={helperBubbleCoords}
        activeBotDialog={activeBotDialog}
        activeBotMission={activeBotMission}
        missionCelebration={missionCelebration}
        completedStage={completedStage}
        completedStages={completedStages}
        startBeaconCoords={startBeaconCoords}
        onAcceptBotDialog={handleAcceptBotDialog}
        onDismissBotDialog={handleDismissBotDialog}
        onCancelBotMission={handleCancelBotMission}
        onExitMainMission={handleExitMainMission}
        onContinueStage={handleContinueStage}
        showGoButton={phase === 'raftReady' && boarded}
        showReplayButton={showReplayButton}
        unlockedZones={unlockedZones}
        zoneARepairedPlanks={zoneARepairedPlanks}
        zoneCPoppedBubbles={zoneCPoppedBubbles}
        zoneDDockedCount={zoneDDockedCount}
        onVisitZone={handleVisitZone}
        onRepairPlank={handleRepairPlank}
        onPopRescueBubble={handlePopRescueBubble}
        onToggleMute={handleToggleMute}
        onToggleDebug={handleToggleDebug}
        onLaunchRaft={handleLaunchRaft}
        onReplay={handleReplay}
      />
    </main>
  );
}
