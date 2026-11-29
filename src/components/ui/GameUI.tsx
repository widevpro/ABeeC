import { useCallback, useEffect, useRef, type CSSProperties } from 'react';
import {
  ArrowRight,
  Bird,
  Bug,
  Check,
  Cog,
  Compass,
  Gem,
  Gift,
  Hammer,
  Heart,
  Magnet,
  Play,
  Puzzle,
  RotateCcw,
  Sailboat,
  Smile,
  Sparkles,
  Star,
  Sun,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import type { ActiveBotMission, BotDialogResponse } from '../../game/WorldDirector';
import type { GamePhase, StageId } from '../../game/types';
import type { DebugMetrics } from '../game/DebugOverlay';
import type {
  DemoScreenCoords,
  MissionCelebration,
  ScreenPoint,
  StartBeaconPoint,
} from '../game/GameController';

interface GameUIProps {
  phase: GamePhase;
  freeRoam: boolean;
  freeRoamStars: number;
  joyInputRef: React.MutableRefObject<{ x: number; y: number }>;
  activeBotDialog: BotDialogResponse | null;
  activeBotMission: ActiveBotMission | null;
  missionCelebration: MissionCelebration | null;
  completedStage: StageId | null;
  completedStages: Record<StageId, boolean>;
  startBeaconCoords: StartBeaconPoint | null;
  muted: boolean;
  debugEnabled: boolean;
  debugMetrics: DebugMetrics | null;
  showDemo: boolean;
  demoCoords: DemoScreenCoords | null;
  helperBubbleCoords: ScreenPoint | null;
  showGoButton: boolean;
  showReplayButton: boolean;
  unlockedZones: {
    zoneA: boolean;
    zoneB: boolean;
    zoneC: boolean;
    zoneD: boolean;
  };
  zoneARepairedPlanks: boolean[];
  zoneCPoppedBubbles: boolean[];
  zoneDDockedCount: number;
  onAcceptBotDialog: (dialog: BotDialogResponse) => void;
  onDismissBotDialog: (dialog: BotDialogResponse) => void;
  onCancelBotMission: () => void;
  onExitMainMission: () => void;
  onContinueStage: (mode: 'explore' | 'next') => void;
  onVisitZone: (zoneId: number) => void;
  onRepairPlank: (index: number) => void;
  onPopRescueBubble: (index: number) => void;
  onToggleMute: () => void;
  onToggleDebug: () => void;
  onLaunchRaft: () => void;
  onReplay: () => void;
}

function TouchJoystick({
  joyInputRef,
}: {
  joyInputRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const maxDist = 34;

  const updateStick = useCallback(
    (clientX: number, clientY: number) => {
      if (!padRef.current || !knobRef.current) return;
      const rect = padRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
      }
      knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      joyInputRef.current.x = dx / maxDist;
      joyInputRef.current.y = dy / maxDist;
    },
    [joyInputRef],
  );

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    joyInputRef.current.x = 0;
    joyInputRef.current.y = 0;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  }, [joyInputRef]);

  useEffect(() => {
    return () => {
      joyInputRef.current.x = 0;
      joyInputRef.current.y = 0;
    };
  }, [joyInputRef]);

  return (
    <div
      ref={padRef}
      role="slider"
      aria-label="Move character"
      aria-valuetext="Free roam joystick"
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateStick(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        updateStick(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        resetStick();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        resetStick();
      }}
      className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border-4 border-white/85 bg-white/45 shadow-xl select-none"
    >
      <div className="pointer-events-none h-10 w-10 rounded-full border-2 border-dashed border-emerald-600/35" />
      <div
        ref={knobRef}
        className="pointer-events-none absolute flex h-12 w-12 items-center justify-center rounded-full border-4 border-white bg-emerald-500 text-white shadow-lg"
      >
        <Compass className="h-5 w-5" />
      </div>
    </div>
  );
}

/**
 * Minimal, reading-free, safe-area-aware interface for 3-5 year old smartphone players.
 * Features sequential island stages, GTA-style Free Roam compass + virtual joystick,
 * helper comic speech bubbles, and zero-text pop-up mini-games.
 */
export function GameUI({
  phase,
  freeRoam,
  freeRoamStars,
  joyInputRef,
  activeBotDialog,
  activeBotMission,
  missionCelebration,
  completedStage,
  completedStages,
  startBeaconCoords,
  muted,
  debugEnabled,
  debugMetrics,
  showDemo,
  demoCoords,
  helperBubbleCoords,
  showGoButton,
  showReplayButton,
  unlockedZones,
  zoneARepairedPlanks,
  zoneCPoppedBubbles,
  zoneDDockedCount,
  onAcceptBotDialog,
  onDismissBotDialog,
  onCancelBotMission,
  onExitMainMission,
  onContinueStage,
  onVisitZone,
  onRepairPlank,
  onPopRescueBubble,
  onToggleMute,
  onToggleDebug,
  onLaunchRaft,
  onReplay,
}: GameUIProps) {
  const stageIndex =
    phase === 'building' ||
    phase === 'raftReady' ||
    phase === 'launching' ||
    phase === 'crossing'
      ? 1
      : phase === 'zoneA_letter' || phase === 'zoneA_helper' || phase === 'zoneA_quest'
        ? 2
        : phase === 'zoneB_letter' || phase === 'zoneB_helper' || phase === 'zoneB_quest'
          ? 3
          : phase === 'zoneC_letter' || phase === 'zoneC_helper' || phase === 'zoneC_quest'
            ? 4
            : phase === 'zoneD_letter' ||
                phase === 'zoneD_helper' ||
                phase === 'zoneD_quest' ||
                phase === 'celebrating'
              ? 5
              : !completedStages.prologue
                ? 1
                : !completedStages.zoneA
                  ? 2
                  : !completedStages.zoneB
                    ? 3
                    : !completedStages.zoneC
                      ? 4
                      : 5;

  const demoStyle: CSSProperties | undefined = demoCoords
    ? ({
        left: `${demoCoords.fromX}px`,
        top: `${demoCoords.fromY}px`,
        '--demo-dx': `${demoCoords.toX - demoCoords.fromX}px`,
        '--demo-dy': `${demoCoords.toY - demoCoords.fromY}px`,
      } as CSSProperties)
    : undefined;

  const bubbleStyle: CSSProperties | undefined = helperBubbleCoords
    ? {
        left: `${Math.min(Math.max(helperBubbleCoords.x, 76), window.innerWidth - 76)}px`,
        top: `${Math.max(88, helperBubbleCoords.y)}px`,
      }
    : undefined;

  const startBeaconStyle: CSSProperties | undefined = startBeaconCoords
    ? {
        left: `${Math.min(Math.max(startBeaconCoords.x, 72), window.innerWidth - 72)}px`,
        top: `${Math.max(92, startBeaconCoords.y)}px`,
      }
    : undefined;

  const isInMainMission =
    phase === 'zoneA_letter' ||
    phase === 'zoneA_helper' ||
    phase === 'zoneA_quest' ||
    phase === 'zoneB_letter' ||
    phase === 'zoneB_helper' ||
    phase === 'zoneB_quest' ||
    phase === 'zoneC_letter' ||
    phase === 'zoneC_helper' ||
    phase === 'zoneC_quest' ||
    phase === 'zoneD_letter' ||
    phase === 'zoneD_helper' ||
    phase === 'zoneD_quest';

  const showBubble =
    !freeRoam &&
    helperBubbleCoords &&
    (phase === 'zoneA_helper' ||
      phase === 'zoneB_helper' ||
      phase === 'zoneB_quest' ||
      phase === 'zoneC_helper' ||
      phase === 'zoneD_helper' ||
      phase === 'zoneD_quest' ||
      phase === 'celebrating');

  const stages: Array<{
    id: number;
    stageKey: StageId;
    label: string;
    letter?: 'A' | 'B' | 'C' | 'D';
    activeBg: string;
    canVisit: boolean;
  }> = [
    { id: 1, stageKey: 'prologue', label: 'Raft & Pond', activeBg: 'bg-sky-500', canVisit: unlockedZones.zoneA },
    { id: 2, stageKey: 'zoneA', label: 'Zone A', letter: 'A', activeBg: 'bg-emerald-500', canVisit: unlockedZones.zoneA },
    { id: 3, stageKey: 'zoneB', label: 'Zone B', letter: 'B', activeBg: 'bg-amber-500', canVisit: unlockedZones.zoneB },
    { id: 4, stageKey: 'zoneC', label: 'Zone C', letter: 'C', activeBg: 'bg-rose-500', canVisit: unlockedZones.zoneC },
    { id: 5, stageKey: 'zoneD', label: 'Zone D', letter: 'D', activeBg: 'bg-indigo-500', canVisit: unlockedZones.zoneD },
  ];

  const completedBadgeInfo =
    completedStage === 'prologue'
      ? { color: 'bg-sky-500', letter: null as string | null, nextLetter: 'A', nextColor: 'bg-emerald-500' }
      : completedStage === 'zoneA'
        ? { color: 'bg-emerald-500', letter: 'A', nextLetter: 'B', nextColor: 'bg-amber-500' }
        : completedStage === 'zoneB'
          ? { color: 'bg-amber-500', letter: 'B', nextLetter: 'C', nextColor: 'bg-rose-500' }
          : { color: 'bg-rose-500', letter: 'C', nextLetter: 'D', nextColor: 'bg-indigo-500' };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between px-4 pt-safe pb-safe">
      {/* Top Bar: 5-Zone Alphabet Progress + Debug & Audio Toggles */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div
            className="flex items-center gap-1 rounded-full bg-white/95 px-2 py-1.5 shadow-sm"
            aria-label={`Zone ${stageIndex} of 5`}
          >
            {stages.map((st, idx) => {
              const isDone = Boolean(completedStages[st.stageKey]);
              const isCurrent = stageIndex === st.id && !isDone;
              return (
                <div key={st.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!st.canVisit}
                    onClick={() => onVisitZone(st.id)}
                    aria-label={st.label}
                    className={`pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-black transition-all sm:h-8 sm:w-8 sm:text-sm ${
                      st.canVisit ? 'active:scale-90 cursor-pointer' : 'cursor-default'
                    } ${
                      isDone
                        ? 'bg-emerald-500 text-white'
                        : isCurrent
                          ? `${st.activeBg} text-white shadow-sm ring-2 ring-amber-300 scale-110`
                          : 'bg-slate-200 text-slate-400'
                    }`}
                  >
                    {st.letter ? (
                      <span>{st.letter}</span>
                    ) : (
                      <Sailboat className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    )}
                  </button>
                  {idx < stages.length - 1 && (
                    <div
                      className={`h-1 w-1.5 rounded-full ${
                        isDone ? 'bg-emerald-400' : 'bg-slate-300'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDebug}
              aria-label="Toggle spatial debug view"
              className={`pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                debugEnabled
                  ? 'bg-slate-900 text-amber-300'
                  : 'bg-white/90 text-slate-500'
              }`}
            >
              <Bug className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            >
              {muted ? (
                <VolumeX className="h-5 w-5 text-slate-400" />
              ) : (
                <Volume2 className="h-5 w-5 text-sky-600" />
              )}
            </button>
          </div>
        </div>

        {(freeRoam || freeRoamStars > 0 || activeBotMission || missionCelebration) && (
          <div className="flex items-center justify-between gap-2">
            {activeBotMission ? (
              <div
                style={{ borderColor: activeBotMission.accentColor }}
                className="pointer-events-auto flex items-center gap-2 rounded-full border-2 bg-white/95 px-2.5 py-1 shadow-sm"
              >
                <span
                  style={{ backgroundColor: activeBotMission.accentColor }}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-black text-white"
                >
                  {activeBotMission.letter}
                </span>
                {activeBotMission.icon === 'star' && (
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                )}
                {activeBotMission.icon === 'gem' && (
                  <Gem className="h-4 w-4 text-sky-500" />
                )}
                {activeBotMission.icon === 'gift' && (
                  <Gift className="h-4 w-4 text-amber-600" />
                )}
                <div className="flex items-center gap-1">
                  {Array.from({ length: activeBotMission.total }).map((_, i) => (
                    <span
                      key={`am-dot-${i}`}
                      className={`h-2.5 w-2.5 rounded-full transition-transform ${
                        activeBotMission.collected > i
                          ? 'scale-110 bg-emerald-500'
                          : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onCancelBotMission}
                  aria-label="Cancel active mission"
                  className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-500 active:scale-90"
                >
                  <X className="h-3 w-3 stroke-[2.75]" />
                </button>
              </div>
            ) : missionCelebration ? (
              <div
                style={{ borderColor: missionCelebration.accentColor }}
                className="animate-gentle-bob flex items-center gap-1.5 rounded-full border-2 bg-white/95 px-3 py-1 shadow-md"
              >
                <span
                  style={{ backgroundColor: missionCelebration.accentColor }}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-black text-white"
                >
                  {missionCelebration.letter}
                </span>
                <Check className="h-4 w-4 stroke-[3] text-emerald-500" />
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                <span className="text-xs font-black text-emerald-600">+3</span>
              </div>
            ) : (
              <div />
            )}

            {(freeRoam || freeRoamStars > 0) && (
              <div className="flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-sm font-black text-amber-600 shadow-sm">
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                <span className="tabular-nums">{freeRoamStars}</span>
              </div>
            )}
          </div>
        )}

        {/* Toggleable Development Spatial Diagnostics */}
        {debugEnabled && debugMetrics && (
          <div className="w-fit max-w-full rounded-xl bg-slate-950/90 px-3 py-2 font-mono text-[11px] leading-tight text-slate-100 shadow-lg">
            <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              <span>VP: {debugMetrics.viewport}</span>
              <span>World: {debugMetrics.worldFrustum}</span>
              <span>Scale: {debugMetrics.pxPerUnit}px/u</span>
              <span>Hitbox: {debugMetrics.pieceHitboxPx}</span>
              <span>PieceGap: {debugMetrics.minPieceGapUnits}u</span>
              <span>PondLane: {debugMetrics.minPondLaneUnits}u</span>
              <span
                className={
                  debugMetrics.overlapCount > 0
                    ? 'font-bold text-rose-400'
                    : 'font-bold text-emerald-400'
                }
              >
                Overlaps: {debugMetrics.overlapCount}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Zero-Text Comic Speech Bubble above Active Helper (Allie, Beeper, or Coco) */}
      {showBubble && (
        <div
          style={bubbleStyle}
          className="pointer-events-none fixed -translate-x-1/2 -translate-y-full"
        >
          <div className="animate-gentle-bob relative flex items-center gap-2 rounded-3xl border-4 border-amber-400 bg-white px-4 py-2 shadow-xl">
            {phase === 'zoneA_helper' && (
              <>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-base font-black text-white">
                  A
                </span>
                <Hammer className="h-6 w-6 text-amber-500" />
              </>
            )}
            {phase === 'zoneB_helper' && (
              <>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-base font-black text-white">
                  B
                </span>
                <Cog className="h-6 w-6 animate-spin text-teal-500" />
                <Bird className="h-6 w-6 text-sky-500" />
              </>
            )}
            {phase === 'zoneB_quest' && (
              <div className="flex items-center gap-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow-xs">
                  <Cog className="h-4 w-4" />
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-white shadow-xs">
                  <Cog className="h-4 w-4" />
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-500 text-white shadow-xs">
                  <Cog className="h-4 w-4" />
                </span>
              </div>
            )}
            {phase === 'zoneC_helper' && (
              <>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-base font-black text-white">
                  C
                </span>
                <Sun className="h-6 w-6 text-amber-500" />
                <Waves className="h-6 w-6 text-sky-500" />
              </>
            )}
            {phase === 'zoneD_helper' && (
              <>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500 text-base font-black text-white">
                  D
                </span>
                <Magnet className="h-6 w-6 text-rose-500" />
                <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
              </>
            )}
            {phase === 'zoneD_quest' && (
              <div className="flex items-center gap-1.5">
                <Magnet className="h-5 w-5 text-rose-500" />
                {[0, 1, 2].map((idx) => (
                  <Star
                    key={`mag-prog-${idx}`}
                    className={`h-5 w-5 transition-transform ${
                      zoneDDockedCount > idx
                        ? 'scale-110 fill-amber-400 text-amber-500'
                        : 'text-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}
            {phase === 'celebrating' && (
              <div className="flex items-center gap-1.5">
                <Heart className="h-6 w-6 fill-rose-500 text-rose-500" />
                <Sparkles className="h-6 w-6 text-amber-500" />
              </div>
            )}
            <div className="absolute -bottom-2.5 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-r-4 border-b-4 border-amber-400 bg-white" />
          </div>
        </div>
      )}

      {/* ZONE A POP-UP MINI-GAME: Allie's Bridge Repair (Zero Text) */}
      {!freeRoam && phase === 'zoneA_quest' && (
        <div className="pointer-events-auto fixed inset-x-4 bottom-24 mx-auto max-w-sm rounded-3xl border-4 border-emerald-400 bg-white/95 p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-xl font-black text-white shadow-sm">
              A
            </span>
            <div className="flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5">
              <Hammer className="h-6 w-6 text-amber-600" />
              <Sparkles className="h-5 w-5 text-amber-500" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {zoneARepairedPlanks.map((fixed, idx) => (
              <button
                key={`plank-btn-${idx}`}
                type="button"
                disabled={fixed}
                onClick={() => onRepairPlank(idx)}
                aria-label={`Repair bridge plank ${idx + 1}`}
                className={`flex h-20 flex-col items-center justify-center rounded-2xl border-4 transition-all active:scale-90 ${
                  fixed
                    ? 'rotate-0 border-emerald-400 bg-emerald-50 text-emerald-600 shadow-inner'
                    : `${
                        idx % 2 === 0 ? '-rotate-6' : 'rotate-6'
                      } animate-gentle-bob border-amber-400 bg-amber-100 text-amber-700 shadow-md`
                }`}
              >
                <div
                  className={`mb-1.5 h-3.5 w-14 rounded-full ${
                    fixed ? 'bg-amber-600' : 'bg-stone-400'
                  }`}
                />
                {fixed ? (
                  <Check className="h-7 w-7 stroke-[3] text-emerald-500" />
                ) : (
                  <Hammer className="h-7 w-7 text-amber-600" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ZONE C POP-UP MINI-GAME: Coco's Bubble Rescue & Lighthouse (Zero Text) */}
      {!freeRoam && phase === 'zoneC_quest' && (
        <div className="pointer-events-auto fixed inset-x-4 bottom-24 mx-auto max-w-sm rounded-3xl border-4 border-rose-400 bg-white/95 p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500 text-xl font-black text-white shadow-sm">
              C
            </span>
            <div className="flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1.5">
              <Waves className="h-6 w-6 text-sky-600" />
              <Sun className="h-6 w-6 text-amber-500" />
            </div>
          </div>

          <div className="flex items-center justify-around gap-2 py-1">
            {zoneCPoppedBubbles.map((popped, idx) => (
              <button
                key={`bubble-btn-${idx}`}
                type="button"
                disabled={popped}
                onClick={() => onPopRescueBubble(idx)}
                aria-label={`Pop rescue bubble ${idx + 1}`}
                className={`flex h-20 w-20 items-center justify-center rounded-full border-4 transition-all active:scale-90 ${
                  popped
                    ? 'scale-95 border-amber-300 bg-amber-50 text-amber-500'
                    : 'animate-gentle-bob border-sky-300 bg-sky-200 text-sky-700 shadow-lg ring-4 ring-sky-100'
                }`}
              >
                {popped ? (
                  <Star className="h-9 w-9 fill-amber-400 text-amber-500" />
                ) : (
                  <Sparkles className="h-9 w-9 text-white" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Floating Zero-Text Zone Start Beacon Badge during Free Roam */}
      {phase === 'roaming' && !activeBotDialog && startBeaconCoords && startBeaconStyle && (
        <div
          style={startBeaconStyle}
          className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-full"
        >
          <div className="animate-gentle-bob relative flex items-center gap-1.5 rounded-full border-4 border-amber-400 bg-white px-3 py-1.5 shadow-xl">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-base font-black text-white">
              {startBeaconCoords.letter}
            </span>
            <Puzzle className="h-5 w-5 text-amber-600" />
            <Play className="h-4 w-4 fill-emerald-500 text-emerald-500" />
            <div className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r-4 border-b-4 border-amber-400 bg-white" />
          </div>
        </div>
      )}

      {/* Short Animated Hand Demo */}
      {(phase === 'roaming' || !freeRoam) && showDemo && demoCoords && (
        <div
          style={demoStyle}
          className="animate-demo-drag pointer-events-none fixed -translate-x-1/2 -translate-y-1/2"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 shadow-lg ring-4 ring-amber-400/90">
            <svg
              viewBox="0 0 24 24"
              className="h-8 w-8 text-amber-600"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M9 11.24V7.5a2.5 2.5 0 0 1 5 0v3.74c1.21-.81 2-2.18 2-3.74C16 5.01 13.99 3 11.5 3S7 5.01 7 7.5c0 1.56.79 2.93 2 3.74zm9.84 4.63l-4.54-2.26c-.17-.07-.35-.11-.54-.11H13v-6c0-.83-.67-1.5-1.5-1.5S10 6.67 10 7.5v10.74l-3.43-.72c-.08-.01-.15-.03-.24-.03-.31 0-.59.13-.79.33l-.79.8 4.94 4.94c.27.27.65.44 1.06.44h6.79c.75 0 1.33-.55 1.44-1.28l.75-5.27c.01-.07.02-.14.02-.21 0-.62-.38-1.16-.91-1.38z" />
            </svg>
          </div>
        </div>
      )}

      {/* CLEAR STAGE COMPLETE CELEBRATION OVERLAY (Explore vs Next Mission — Zero Text) */}
      {phase === 'stageComplete' && completedStage && (
        <div
          role="dialog"
          aria-label="Level complete"
          className="pointer-events-auto fixed inset-x-4 bottom-24 z-20 mx-auto max-w-xs rounded-3xl border-4 border-emerald-400 bg-white/95 p-5 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-center gap-2.5">
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-full ${completedBadgeInfo.color} text-2xl font-black text-white shadow-md`}
            >
              {completedBadgeInfo.letter ? (
                completedBadgeInfo.letter
              ) : (
                <Sailboat className="h-6 w-6" />
              )}
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
              <Check className="h-6 w-6 stroke-[3]" />
            </span>
            <ArrowRight className="h-5 w-5 text-slate-400" />
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-full ${completedBadgeInfo.nextColor} text-xl font-black text-white shadow-md ring-4 ring-amber-300`}
            >
              {completedBadgeInfo.nextLetter}
            </span>
          </div>

          <div className="mb-4 flex items-center justify-center gap-2 rounded-2xl bg-amber-50 py-2.5">
            <Star className="h-8 w-8 fill-amber-400 text-amber-500 animate-gentle-bob" />
            <Star className="h-10 w-10 fill-amber-400 text-amber-500 animate-gentle-bob" />
            <Star className="h-8 w-8 fill-amber-400 text-amber-500 animate-gentle-bob" />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onContinueStage('explore')}
              aria-label="Explore open world"
              className="flex h-14 w-20 items-center justify-center rounded-2xl bg-sky-500 text-white shadow-md transition-transform active:scale-90"
            >
              <Compass className="h-7 w-7" />
            </button>
            <button
              type="button"
              onClick={() => onContinueStage('next')}
              aria-label="Go to next mission"
              className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-white shadow-md transition-transform active:scale-95"
            >
              <Play className="h-7 w-7 fill-white text-white" />
              <ArrowRight className="h-7 w-7 stroke-[2.75]" />
            </button>
          </div>
        </div>
      )}

      {/* GTA-STYLE HELPER BOT / START BEACON DIALOG (Zero Text) */}
      {activeBotDialog && (
        <div
          role="dialog"
          aria-label={`${activeBotDialog.botName} dialog`}
          style={{ borderColor: activeBotDialog.accentColor }}
          className="pointer-events-auto fixed inset-x-4 bottom-32 z-20 mx-auto max-w-xs rounded-3xl border-4 bg-white/95 p-4 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                style={{ backgroundColor: activeBotDialog.accentColor }}
                className="flex h-10 w-10 items-center justify-center rounded-full text-xl font-black text-white shadow-sm"
              >
                {activeBotDialog.letter}
              </span>
              {activeBotDialog.missionOffer?.kind === 'zone_start' ? (
                <Puzzle className="h-7 w-7 text-amber-500" />
              ) : (
                <Smile className="h-7 w-7 text-amber-500" />
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismissBotDialog(activeBotDialog)}
              aria-label="Close dialog"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500 active:scale-90"
            >
              <X className="h-5 w-5 stroke-[2.75]" />
            </button>
          </div>

          {activeBotDialog.hasMission && activeBotDialog.missionOffer ? (
            <>
              <div className="mb-4 flex items-center justify-center gap-3 rounded-2xl bg-amber-50 py-3">
                {activeBotDialog.missionOffer.icon === 'puzzle' && (
                  <div className="flex items-center gap-2">
                    <Puzzle className="h-9 w-9 text-amber-600 animate-gentle-bob" />
                    <span
                      style={{ backgroundColor: activeBotDialog.accentColor }}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-xl font-black text-white shadow-xs"
                    >
                      {activeBotDialog.letter}
                    </span>
                  </div>
                )}
                {activeBotDialog.missionOffer.icon === 'hammer' && (
                  <Hammer className="h-9 w-9 text-amber-600 animate-gentle-bob" />
                )}
                {activeBotDialog.missionOffer.icon === 'cog' && (
                  <Cog className="h-9 w-9 text-teal-600 animate-spin" />
                )}
                {activeBotDialog.missionOffer.icon === 'waves' && (
                  <Waves className="h-9 w-9 text-sky-600 animate-gentle-bob" />
                )}
                {activeBotDialog.missionOffer.icon === 'magnet' && (
                  <Magnet className="h-9 w-9 text-rose-600 animate-gentle-bob" />
                )}
                {activeBotDialog.missionOffer.icon === 'star' && (
                  <div className="flex items-center gap-1.5">
                    <Star className="h-8 w-8 fill-amber-400 text-amber-500 animate-gentle-bob" />
                    <Star className="h-8 w-8 fill-amber-400 text-amber-500 animate-gentle-bob" />
                    <Star className="h-8 w-8 fill-amber-400 text-amber-500 animate-gentle-bob" />
                  </div>
                )}
                {activeBotDialog.missionOffer.icon === 'gem' && (
                  <div className="flex items-center gap-1.5">
                    <Gem className="h-8 w-8 text-sky-500 animate-gentle-bob" />
                    <Gem className="h-8 w-8 text-rose-500 animate-gentle-bob" />
                    <Gem className="h-8 w-8 text-amber-500 animate-gentle-bob" />
                  </div>
                )}
                {activeBotDialog.missionOffer.icon === 'gift' && (
                  <div className="flex items-center gap-1.5">
                    <Gift className="h-8 w-8 text-amber-500 animate-gentle-bob" />
                    <Gift className="h-8 w-8 text-emerald-500 animate-gentle-bob" />
                    <Gift className="h-8 w-8 text-orange-500 animate-gentle-bob" />
                  </div>
                )}
                <Sparkles className="h-6 w-6 text-amber-500" />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onDismissBotDialog(activeBotDialog)}
                  aria-label="Decline mission"
                  className="flex h-14 w-16 items-center justify-center rounded-2xl bg-slate-200 text-slate-600 shadow-sm transition-transform active:scale-90"
                >
                  <X className="h-7 w-7 stroke-[2.75]" />
                </button>
                <button
                  type="button"
                  onClick={() => onAcceptBotDialog(activeBotDialog)}
                  aria-label="Accept mission"
                  className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-white shadow-md transition-transform active:scale-95"
                >
                  <Play className="h-7 w-7 fill-white text-white" />
                  <Check className="h-7 w-7 stroke-[3]" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mb-4 flex items-center justify-center gap-3 rounded-2xl bg-sky-50 py-3">
                <Heart className="h-8 w-8 fill-rose-400 text-rose-500 animate-gentle-bob" />
                <Sparkles className="h-7 w-7 text-amber-500" />
              </div>
              <button
                type="button"
                onClick={() => onDismissBotDialog(activeBotDialog)}
                aria-label="Wave goodbye"
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 text-white shadow-md transition-transform active:scale-95"
              >
                <Check className="h-8 w-8 stroke-[3]" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Bottom Action Zone: Free Roam Touch Joystick / Exit Mission Button + Primary GO / Replay */}
      <div className="relative flex min-h-[112px] items-end justify-center">
        {freeRoam && (
          <div className="absolute bottom-0 left-0">
            <TouchJoystick joyInputRef={joyInputRef} />
          </div>
        )}

        {isInMainMission && (
          <button
            type="button"
            onClick={onExitMainMission}
            aria-label="Exit mission to free roam"
            className="pointer-events-auto absolute bottom-2 left-0 flex h-14 items-center justify-center gap-1.5 rounded-full border-4 border-white bg-sky-500 px-3.5 text-white shadow-xl transition-transform hover:scale-105 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <Compass className="h-6 w-6" />
            <X className="h-5 w-5 stroke-[2.75]" />
          </button>
        )}

        {showGoButton && (
          <button
            type="button"
            onClick={onLaunchRaft}
            aria-label="Go"
            className="pointer-events-auto animate-gentle-bob flex h-20 min-w-[176px] items-center justify-center gap-3 rounded-full border-4 border-white bg-gradient-to-b from-amber-400 to-orange-500 px-10 text-3xl font-bold tracking-wider text-white shadow-xl transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500"
          >
            <Play className="h-9 w-9 fill-white text-white" />
            <span>GO</span>
          </button>
        )}

        {phase === 'celebrating' && showReplayButton && (
          <button
            type="button"
            onClick={onReplay}
            aria-label="Play again"
            className="pointer-events-auto absolute right-0 bottom-2 flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-gradient-to-b from-emerald-400 to-teal-600 text-white shadow-xl transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-500"
          >
            <RotateCcw className="h-7 w-7 stroke-[2.75]" />
          </button>
        )}
      </div>
    </div>
  );
}
