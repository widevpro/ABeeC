import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MapWorldScene } from './MapWorldScene';
import { loadWorld, type WorldSource } from '../world/loadWorld';
import { createTerrainModel } from '../world/terrain';
import { MISSION_INFO, NPC_INFO, type WorldMap, type WorldMarker } from '../world/worldTypes';
import { toyAudio } from '../game/audio';

/**
 * The world built from the editor's map (phase 2, docs/WORLD_EDITOR_PLAN.md).
 * Opened with ?world=map (published map) or ?world=draft (the editor's Test button).
 * Missions arrive in phase 3: for now a marker shows its card, and a main mission can be
 * marked done to test how the fog opens.
 */
export default function MapWorldApp({ mode }: { mode: 'live' | 'draft' }) {
  const [state, setState] = useState<{ world: WorldMap; source: WorldSource } | { error: string } | null>(null);
  const [openRegions, setOpenRegions] = useState<Set<string>>(new Set());
  const [doneMarkers, setDoneMarkers] = useState<Set<string>>(new Set());
  const [card, setCard] = useState<WorldMarker | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(0);

  useEffect(() => {
    document.title = mode === 'draft' ? 'AbeeC · map test' : 'AbeeC';
    loadWorld(mode)
      .then((res) => {
        setState(res);
        setOpenRegions(new Set(res.world.regions.filter((r) => r.open).map((r) => r.id)));
      })
      .catch((e: Error) => setState({ error: e.message }));
  }, [mode]);

  const world = state && 'world' in state ? state.world : null;
  const model = useMemo(() => (world ? createTerrainModel(world) : null), [world]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 1800);
  }, []);

  const onReachMarker = useCallback((m: WorldMarker) => {
    toyAudio.playPickup();
    setCard(m);
  }, []);

  const completeMain = (m: WorldMarker) => {
    setDoneMarkers((prev) => new Set(prev).add(m.id));
    if (m.unlocks?.length) {
      setOpenRegions((prev) => {
        const next = new Set(prev);
        m.unlocks!.forEach((u) => next.add(u));
        return next;
      });
      toyAudio.playAreaUnlock();
    }
    setCard(null);
  };

  if (!state) {
    return <div className="fixed inset-0 flex items-center justify-center bg-sky-400 font-semibold text-white">Loading the map…</div>;
  }
  if ('error' in state) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-sky-500 p-6 text-center text-white">
        <p className="text-lg font-semibold">The map could not be loaded.</p>
        <p className="text-sm opacity-90">{state.error}</p>
        <a className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-sky-700" href={`${import.meta.env.BASE_URL}?admin`}>
          Open the editor
        </a>
      </div>
    );
  }

  const info = card ? MISSION_INFO[card.mission] : null;
  const regionName = (id: string) => world!.regions.find((r) => r.id === id)?.name ?? id;

  return (
    <div className="fixed inset-0 select-none bg-sky-400" style={{ touchAction: 'none' }}>
      <Canvas
        orthographic
        shadows
        dpr={[1, 2]}
        camera={{ position: [0.6, 10.5, 8.2], zoom: 1, near: 0.1, far: 80 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl, scene }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.02;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          const pmrem = new THREE.PMREMGenerator(gl);
          const env = new RoomEnvironment();
          scene.environment = pmrem.fromScene(env, 0.04).texture;
          // Soft fill only: a strong room light washes out the flat ground colours.
          scene.environmentIntensity = 0.35;
          env.dispose();
          pmrem.dispose();
        }}
      >
        {model && (
          <MapWorldScene
            model={model}
            openRegions={openRegions}
            doneMarkers={doneMarkers}
            onReachMarker={onReachMarker}
            onUnreachable={() => showToast('Pip can’t get there yet')}
          />
        )}
      </Canvas>

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="pointer-events-auto rounded-full bg-white/85 px-3 py-1.5 text-sm font-semibold text-slate-800 shadow">
          {world!.name}
          {state.source === 'draft' && <span className="ml-2 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] text-slate-900">DRAFT TEST</span>}
        </div>
        {state.source === 'draft' && (
          <a href={`${import.meta.env.BASE_URL}?admin`} className="pointer-events-auto rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-white shadow">
            ← Editor
          </a>
        )}
      </div>

      {toast && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 flex justify-center">
          <div className="rounded-full bg-slate-900/80 px-4 py-2 text-sm font-semibold text-white">{toast}</div>
        </div>
      )}

      {/* Marker card */}
      {card && info && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center p-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <div className="w-full max-w-sm rounded-3xl bg-white p-4 text-slate-800 shadow-2xl">
            <div className="flex items-start gap-3">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl"
                style={{ background: card.type === 'main' ? '#fde68a' : card.npc ? NPC_INFO[card.npc].color + '55' : '#ede9fe' }}
              >
                {card.type === 'main' ? (card.params?.letter ?? '★') : card.npc ? NPC_INFO[card.npc].icon : '🙂'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  {card.type === 'main' ? 'Main mission' : `${card.npc ? NPC_INFO[card.npc].name : 'Helper'} asks for help`}
                </div>
                <div className="text-lg font-bold leading-tight">{card.title || info.label}</div>
                <p className="mt-1 text-sm text-slate-600">{info.description}</p>
                {card.type === 'main' && !!card.unlocks?.length && (
                  <p className="mt-1 text-xs text-slate-500">Opens: {card.unlocks.map(regionName).join(', ')}</p>
                )}
              </div>
            </div>
            <p className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-800">
              The mission itself arrives in the next step (phase 3).
            </p>
            <div className="mt-3 flex gap-2">
              <button className="flex-1 rounded-2xl bg-slate-100 py-3 text-sm font-semibold" onClick={() => setCard(null)}>
                Close
              </button>
              {card.type === 'main' && !doneMarkers.has(card.id) && (
                <button className="flex-1 rounded-2xl bg-amber-400 py-3 text-sm font-bold text-slate-900" onClick={() => completeMain(card)}>
                  Mark done (test)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
