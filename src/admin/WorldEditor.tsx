import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapCanvas, type MapCanvasHandle, type MapSelection } from './MapCanvas';
import { AdminApiError, adminApi } from './adminApi';
import {
  LETTERS,
  MAX_TILE_HEIGHT,
  MISSION_INFO,
  MISSION_TYPES,
  NPC_IDS,
  NPC_INFO,
  OBJECT_INFO,
  OBJECT_KINDS,
  TERRAIN_INFO,
  TERRAIN_TYPES,
  WORLD_LIMITS,
  checkWorld,
  hexDistance,
  hexesInRadius,
  tileKey,
  type AxialCoord,
  type MarkerType,
  type MissionLetter,
  type MissionType,
  type NpcId,
  type ObjectKind,
  type TerrainType,
  type WorldIssue,
  type WorldMap,
  type WorldMarker,
  type WorldObject,
  type WorldRegion,
  type WorldTile,
} from '../world/worldTypes';

type Tool = 'select' | 'terrain' | 'height' | 'region' | 'object' | 'marker' | 'start' | 'erase';

const TOOLS: Array<{ id: Tool; label: string; icon: string; key: string; hint: string }> = [
  { id: 'select', label: 'Select', icon: '👆', key: 'V', hint: 'Click a marker or object to edit it; drag to move it.' },
  { id: 'terrain', label: 'Terrain', icon: '🖌️', key: 'B', hint: 'Paint land and water. Drag to paint many tiles.' },
  { id: 'height', label: 'Height', icon: '⛰️', key: 'H', hint: 'Raise or lower painted tiles.' },
  { id: 'region', label: 'Region', icon: '🗺️', key: 'G', hint: 'Paint which region (fog area) tiles belong to.' },
  { id: 'object', label: 'Object', icon: '🌳', key: 'O', hint: 'Place trees, rocks, houses… One per tile.' },
  { id: 'marker', label: 'Marker', icon: '⭐', key: 'M', hint: 'Place a mission marker, then set it up on the right.' },
  { id: 'start', label: 'Pip start', icon: '🧒', key: 'P', hint: "Click the tile where Pip starts." },
  { id: 'erase', label: 'Erase', icon: '🧽', key: 'E', hint: 'Remove tiles, objects and markers.' },
];

const REGION_COLORS = ['#84cc16', '#f59e0b', '#38bdf8', '#f472b6', '#a78bfa', '#f97316', '#14b8a6', '#ef4444'];
const UNDO_LIMIT = 80;
const AUTOSAVE_KEY = 'abc_admin_autosave';

let idCounter = 0;
function newId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}${idCounter.toString(36)}`;
}

function inMapArea(c: AxialCoord): boolean {
  return hexDistance(c, { q: 0, r: 0 }) <= WORLD_LIMITS.radius;
}

function withTiles(w: WorldMap, fn: (tiles: Map<string, WorldTile>) => boolean): WorldMap {
  const tiles = new Map(w.tiles.map((t) => [tileKey(t.q, t.r), t]));
  return fn(tiles) ? { ...w, tiles: [...tiles.values()] } : w;
}

const sameHex = (a: AxialCoord, b: AxialCoord) => a.q === b.q && a.r === b.r;

interface WorldEditorProps {
  token: string;
  initialWorld: WorldMap;
  initialSource: 'draft' | 'live' | 'none';
  onLogout(): void;
}

export function WorldEditor({ token, initialWorld, initialSource, onLogout }: WorldEditorProps) {
  const [world, setWorldState] = useState<WorldMap>(initialWorld);
  const worldRef = useRef(world);
  worldRef.current = world;
  const undoRef = useRef<WorldMap[]>([]);
  const redoRef = useRef<WorldMap[]>([]);
  const [, setHistoryTick] = useState(0);
  const savedRef = useRef<WorldMap>(initialWorld);

  const [tool, setTool] = useState<Tool>('terrain');
  const [terrain, setTerrain] = useState<TerrainType>('grass');
  const [brush, setBrush] = useState(0);
  const [height, setHeight] = useState(1);
  const [activeRegion, setActiveRegion] = useState<string | null>(initialWorld.regions[0]?.id ?? null);
  const [objectKind, setObjectKind] = useState<ObjectKind>('tree');
  const [markerType, setMarkerType] = useState<MarkerType>('main');
  const [selection, setSelection] = useState<MapSelection>(null);
  const [showRegions, setShowRegions] = useState(true);
  const [status, setStatus] = useState(
    initialSource === 'draft' ? 'Draft loaded' : initialSource === 'live' ? 'Started from the published map' : 'New map',
  );
  const [busy, setBusy] = useState(false);
  const [serverIssues, setServerIssues] = useState<WorldIssue[]>([]);
  const [historyItems, setHistoryItems] = useState<Array<{ file: string; publishedAt: number; name: string }> | null>(null);
  const [autosaveFound, setAutosaveFound] = useState<{ savedAt: number; world: WorldMap } | null>(null);
  const [panels, setPanels] = useState<'none' | 'left' | 'right'>('none');
  const canvasRef = useRef<MapCanvasHandle>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const unsaved = world !== savedRef.current;
  const issues = useMemo(() => checkWorld(world), [world]);
  const errorCount = issues.filter((i) => i.level === 'error').length;

  // --- history ---------------------------------------------------------------

  const setWorld = useCallback((next: WorldMap) => {
    worldRef.current = next;
    setWorldState(next);
  }, []);

  const pushUndo = useCallback(() => {
    undoRef.current.push(worldRef.current);
    if (undoRef.current.length > UNDO_LIMIT) undoRef.current.shift();
    redoRef.current = [];
    setHistoryTick((n) => n + 1);
  }, []);

  const undo = useCallback(() => {
    const prev = undoRef.current.pop();
    if (!prev) return;
    redoRef.current.push(worldRef.current);
    setWorld(prev);
    setHistoryTick((n) => n + 1);
  }, [setWorld]);

  const redo = useCallback(() => {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(worldRef.current);
    setWorld(next);
    setHistoryTick((n) => n + 1);
  }, [setWorld]);

  /** One undo step for a whole edit (coalesces quick edits of the same field). */
  const lastEditRef = useRef({ key: '', at: 0 });
  const edit = useCallback(
    (fn: (w: WorldMap) => WorldMap, coalesceKey?: string) => {
      const now = Date.now();
      const last = lastEditRef.current;
      if (!coalesceKey || last.key !== coalesceKey || now - last.at > 1200) pushUndo();
      lastEditRef.current = { key: coalesceKey ?? '', at: now };
      setWorld(fn(worldRef.current));
    },
    [pushUndo, setWorld],
  );

  // --- autosave on this device ------------------------------------------------

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { savedAt: number; world: WorldMap };
      if (saved?.world && JSON.stringify(saved.world) !== JSON.stringify(initialWorld)) setAutosaveFound(saved);
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!unsaved) return;
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ savedAt: Date.now(), world }));
      } catch {
        // storage full or blocked: the server draft is still the safe copy
      }
    }, 800);
    return () => window.clearTimeout(id);
  }, [world, unsaved]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (worldRef.current !== savedRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // --- map tools --------------------------------------------------------------

  const dragRef = useRef<{ kind: 'marker' | 'object' | 'start'; id: string } | null>(null);
  const strokeStartRef = useRef<WorldMap | null>(null);

  const markerAt = (w: WorldMap, c: AxialCoord) => w.markers.find((m) => sameHex(m, c));
  const objectAt = (w: WorldMap, c: AxialCoord) => w.objects.find((o) => sameHex(o, c));

  const paint = useCallback(
    (hex: AxialCoord, first: boolean) => {
      const w = worldRef.current;
      const cells = hexesInRadius(hex, brush).filter(inMapArea);
      let next = w;
      switch (tool) {
        case 'terrain':
          next = withTiles(w, (tiles) => {
            let changed = false;
            for (const c of cells) {
              const key = tileKey(c.q, c.r);
              const old = tiles.get(key);
              if (old?.t === terrain) continue;
              const tile: WorldTile = old ? { ...old, t: terrain } : { q: c.q, r: c.r, t: terrain };
              if (!old && activeRegion) tile.reg = activeRegion;
              tiles.set(key, tile);
              changed = true;
            }
            return changed;
          });
          break;
        case 'height':
          next = withTiles(w, (tiles) => {
            let changed = false;
            for (const c of cells) {
              const key = tileKey(c.q, c.r);
              const old = tiles.get(key);
              if (!old || (old.h ?? 0) === height) continue;
              const tile = { ...old };
              if (height > 0) tile.h = height;
              else delete tile.h;
              tiles.set(key, tile);
              changed = true;
            }
            return changed;
          });
          break;
        case 'region':
          next = withTiles(w, (tiles) => {
            let changed = false;
            for (const c of cells) {
              const key = tileKey(c.q, c.r);
              const old = tiles.get(key);
              if (!old || (old.reg ?? null) === activeRegion) continue;
              const tile = { ...old };
              if (activeRegion) tile.reg = activeRegion;
              else delete tile.reg;
              tiles.set(key, tile);
              changed = true;
            }
            return changed;
          });
          break;
        case 'erase': {
          const hit = (c: AxialCoord) => cells.some((x) => sameHex(x, c));
          const markers = w.markers.filter((m) => !hit(m));
          const objects = w.objects.filter((o) => !hit(o));
          next = withTiles(
            { ...w, markers: markers.length !== w.markers.length ? markers : w.markers, objects: objects.length !== w.objects.length ? objects : w.objects },
            (tiles) => cells.map((c) => tiles.delete(tileKey(c.q, c.r))).some(Boolean),
          );
          if (next.markers === w.markers && next.objects === w.objects && next.tiles === w.tiles) next = w;
          break;
        }
        case 'object':
          if (!first || !inMapArea(hex)) return;
          {
            const obj: WorldObject = { id: newId('o'), kind: objectKind, q: hex.q, r: hex.r };
            next = { ...w, objects: [...w.objects.filter((o) => !sameHex(o, hex)), obj] };
            setSelection({ kind: 'object', id: obj.id });
          }
          break;
        case 'marker':
          if (!first || !inMapArea(hex)) return;
          {
            const existing = markerAt(w, hex);
            if (existing) {
              setSelection({ kind: 'marker', id: existing.id });
              return;
            }
            const mission: MissionType = markerType === 'main' ? 'letter-build' : 'treasure-hunt';
            const marker: WorldMarker = {
              id: newId('m'),
              type: markerType,
              mission,
              q: hex.q,
              r: hex.r,
              title: MISSION_INFO[mission].label,
              ...(markerType === 'main' ? { params: { letter: 'A' as MissionLetter }, unlocks: [] } : { npc: 'allie' as NpcId }),
            };
            next = { ...w, markers: [...w.markers, marker] };
            setSelection({ kind: 'marker', id: marker.id });
            setPanels((p) => (p === 'left' ? 'right' : p));
          }
          break;
        case 'start':
          if (!inMapArea(hex) || sameHex(w.start, hex)) return;
          next = { ...w, start: { q: hex.q, r: hex.r } };
          break;
        case 'select': {
          if (first) {
            const m = markerAt(w, hex);
            const o = m ? undefined : objectAt(w, hex);
            if (m) {
              setSelection({ kind: 'marker', id: m.id });
              dragRef.current = { kind: 'marker', id: m.id };
            } else if (o) {
              setSelection({ kind: 'object', id: o.id });
              dragRef.current = { kind: 'object', id: o.id };
            } else if (sameHex(w.start, hex)) {
              setSelection(null);
              dragRef.current = { kind: 'start', id: '' };
            } else {
              setSelection(null);
              dragRef.current = null;
            }
            return;
          }
          const drag = dragRef.current;
          if (!drag || !inMapArea(hex)) return;
          if (drag.kind === 'marker') {
            if (w.markers.some((m) => m.id !== drag.id && sameHex(m, hex))) return;
            next = { ...w, markers: w.markers.map((m) => (m.id === drag.id ? { ...m, q: hex.q, r: hex.r } : m)) };
          } else if (drag.kind === 'object') {
            if (w.objects.some((o) => o.id !== drag.id && sameHex(o, hex))) return;
            next = { ...w, objects: w.objects.map((o) => (o.id === drag.id ? { ...o, q: hex.q, r: hex.r } : o)) };
          } else {
            next = { ...w, start: { q: hex.q, r: hex.r } };
          }
          break;
        }
      }
      if (next !== w) setWorld(next);
    },
    [tool, terrain, brush, height, activeRegion, objectKind, markerType, setWorld],
  );

  const onToolDown = useCallback(
    (hex: AxialCoord) => {
      strokeStartRef.current = worldRef.current;
      paint(hex, true);
    },
    [paint],
  );
  const onToolMove = useCallback((hex: AxialCoord) => paint(hex, false), [paint]);
  const onToolUp = useCallback(() => {
    const before = strokeStartRef.current;
    strokeStartRef.current = null;
    dragRef.current = null;
    if (before && before !== worldRef.current) {
      undoRef.current.push(before);
      if (undoRef.current.length > UNDO_LIMIT) undoRef.current.shift();
      redoRef.current = [];
      lastEditRef.current = { key: '', at: 0 };
      setHistoryTick((n) => n + 1);
    }
  }, []);

  // --- selection helpers --------------------------------------------------------

  const selectedMarker = selection?.kind === 'marker' ? world.markers.find((m) => m.id === selection.id) : undefined;
  const selectedObject = selection?.kind === 'object' ? world.objects.find((o) => o.id === selection.id) : undefined;

  const updateMarker = (id: string, patch: Partial<WorldMarker>, coalesce?: string) =>
    edit((w) => ({ ...w, markers: w.markers.map((m) => (m.id === id ? { ...m, ...patch } : m)) }), coalesce && `${id}:${coalesce}`);
  const updateObject = (id: string, patch: Partial<WorldObject>, coalesce?: string) =>
    edit((w) => ({ ...w, objects: w.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)) }), coalesce && `${id}:${coalesce}`);
  const deleteSelection = useCallback(() => {
    if (!selection) return;
    edit((w) =>
      selection.kind === 'marker'
        ? { ...w, markers: w.markers.filter((m) => m.id !== selection.id) }
        : { ...w, objects: w.objects.filter((o) => o.id !== selection.id) },
    );
    setSelection(null);
  }, [selection, edit]);

  // --- regions -------------------------------------------------------------------

  const addRegion = () => {
    const n = world.regions.length + 1;
    const used = new Set(world.regions.map((r) => r.id));
    let i = n;
    while (used.has(`region-${i}`)) i++;
    const reg: WorldRegion = { id: `region-${i}`, name: `Region ${i}`, color: REGION_COLORS[(n - 1) % REGION_COLORS.length] };
    edit((w) => ({ ...w, regions: [...w.regions, reg] }));
    setActiveRegion(reg.id);
  };
  const updateRegion = (id: string, patch: Partial<WorldRegion>, coalesce?: string) =>
    edit((w) => ({ ...w, regions: w.regions.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), coalesce && `reg:${id}:${coalesce}`);
  const deleteRegion = (id: string) => {
    const name = world.regions.find((r) => r.id === id)?.name ?? id;
    if (!window.confirm(`Delete region "${name}"? Its tiles stay but belong to no region.`)) return;
    edit((w) => ({
      ...w,
      regions: w.regions.filter((r) => r.id !== id),
      tiles: w.tiles.map((t) => (t.reg === id ? (({ reg: _drop, ...rest }) => rest)(t) : t)),
      markers: w.markers.map((m) => (m.unlocks?.includes(id) ? { ...m, unlocks: m.unlocks.filter((u) => u !== id) } : m)),
    }));
    if (activeRegion === id) setActiveRegion(null);
  };
  const regionTileCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of world.tiles) if (t.reg) counts.set(t.reg, (counts.get(t.reg) ?? 0) + 1);
    return counts;
  }, [world.tiles]);

  // --- server -------------------------------------------------------------------

  const showError = (e: unknown, what: string) => {
    const err = e as AdminApiError;
    if (err.status === 401) {
      window.alert('The admin password is no longer valid. Please sign in again.');
      onLogout();
      return;
    }
    setServerIssues(err.issues ?? []);
    setStatus(`${what} failed: ${err.message}`);
  };

  const save = useCallback(async (): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setStatus('Saving…');
    const snapshot = worldRef.current;
    try {
      await adminApi.saveDraft(token, snapshot);
      savedRef.current = snapshot;
      setServerIssues([]);
      try {
        localStorage.removeItem(AUTOSAVE_KEY);
      } catch {
        // ignore
      }
      setStatus(`Draft saved ${new Date().toLocaleTimeString()}`);
      return true;
    } catch (e) {
      showError(e, 'Saving');
      return false;
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, token]);

  const publish = async () => {
    const warnings = issues.filter((i) => i.level === 'warning').length;
    const msg =
      `Publish "${world.name}" to all players now?` +
      (warnings ? `\n\nThere ${warnings === 1 ? 'is 1 warning' : `are ${warnings} warnings`} in the list on the right.` : '') +
      '\n\nThe previous published map is kept in History.';
    if (!window.confirm(msg)) return;
    if (worldRef.current !== savedRef.current && !(await save())) return;
    setBusy(true);
    setStatus('Publishing…');
    try {
      await adminApi.publish(token);
      setStatus(`Published ${new Date().toLocaleTimeString()}`);
    } catch (e) {
      showError(e, 'Publishing');
    } finally {
      setBusy(false);
    }
  };

  const openHistory = async () => {
    try {
      const res = await adminApi.history(token);
      setHistoryItems(res.items);
    } catch (e) {
      showError(e, 'Loading history');
    }
  };

  const restore = async (file: string) => {
    if (!window.confirm('Load this published version into the editor? Your current draft on the server is replaced (it is not published).')) return;
    try {
      const res = await adminApi.restore(token, file);
      pushUndo();
      setWorld(res.world);
      savedRef.current = res.world;
      setSelection(null);
      setHistoryItems(null);
      setStatus('Older version loaded into the draft');
    } catch (e) {
      showError(e, 'Restoring');
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(world, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `abeec-world-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as unknown;
      const errors = checkWorld(data).filter((i) => i.level === 'error');
      if (errors.length) {
        window.alert(`This file can't be used:\n\n${errors.slice(0, 8).map((e) => `• ${e.message}`).join('\n')}`);
        return;
      }
      pushUndo();
      setWorld(data as WorldMap);
      setSelection(null);
      setStatus(`Imported ${file.name} (not saved yet)`);
    } catch {
      window.alert('This file is not a valid map (JSON).');
    }
  };

  // --- keyboard -------------------------------------------------------------------

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelection();
        return;
      }
      if (e.key === '[') setBrush((b) => Math.max(0, b - 1));
      if (e.key === ']') setBrush((b) => Math.min(2, b + 1));
      const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (t) setTool(t.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, undo, redo, deleteSelection]);

  // --- UI ---------------------------------------------------------------------------

  const usesBrush = tool === 'terrain' || tool === 'height' || tool === 'region' || tool === 'erase';
  const btn = 'rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors disabled:opacity-40';
  const label = 'mb-1 mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-400';
  const field = 'w-full rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm outline-none focus:border-amber-400';

  const leftPanel = (
    <div className="p-3">
      <div className="grid grid-cols-4 gap-1.5">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            title={`${t.label} (${t.key})`}
            onClick={() => setTool(t.id)}
            className={`flex flex-col items-center rounded-lg py-2 text-[11px] ${tool === t.id ? 'bg-amber-400 text-slate-900' : 'bg-slate-700/60 hover:bg-slate-700'}`}
          >
            <span className="text-lg leading-none">{t.icon}</span>
            <span className="mt-1">{t.label}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-400">{TOOLS.find((t) => t.id === tool)?.hint}</p>

      {usesBrush && (
        <>
          <span className={label}>Brush</span>
          <div className="flex gap-1.5">
            {[0, 1, 2].map((b) => (
              <button key={b} onClick={() => setBrush(b)} className={`${btn} flex-1 ${brush === b ? 'bg-amber-400 text-slate-900' : 'bg-slate-700'}`}>
                {b === 0 ? '1 tile' : b === 1 ? '7 tiles' : '19 tiles'}
              </button>
            ))}
          </div>
        </>
      )}

      {tool === 'terrain' && (
        <>
          <span className={label}>Terrain</span>
          <div className="grid grid-cols-3 gap-1.5">
            {TERRAIN_TYPES.map((t) => (
              <button
                key={t}
                onClick={() => setTerrain(t)}
                className={`rounded-md border-2 px-1 py-1.5 text-[11px] font-medium ${terrain === t ? 'border-white' : 'border-transparent'}`}
                style={{ background: TERRAIN_INFO[t].color, color: t === 'deep' || t === 'forest' || t === 'mountain' ? '#fff' : '#1e293b' }}
              >
                {TERRAIN_INFO[t].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-400">New tiles join the active region ({world.regions.find((r) => r.id === activeRegion)?.name ?? 'none'}).</p>
        </>
      )}

      {tool === 'height' && (
        <>
          <span className={label}>Height</span>
          <div className="flex gap-1.5">
            {Array.from({ length: MAX_TILE_HEIGHT + 1 }, (_, h) => (
              <button key={h} onClick={() => setHeight(h)} className={`${btn} flex-1 ${height === h ? 'bg-amber-400 text-slate-900' : 'bg-slate-700'}`}>
                {h === 0 ? 'Flat' : `▲${h}`}
              </button>
            ))}
          </div>
        </>
      )}

      {tool === 'object' && (
        <>
          <span className={label}>Object</span>
          <div className="grid grid-cols-4 gap-1.5">
            {OBJECT_KINDS.map((k) => (
              <button
                key={k}
                title={OBJECT_INFO[k].label}
                onClick={() => setObjectKind(k)}
                className={`flex flex-col items-center rounded-md py-1.5 text-[10px] ${objectKind === k ? 'bg-amber-400 text-slate-900' : 'bg-slate-700/60 hover:bg-slate-700'}`}
              >
                <span className="text-xl leading-none">{OBJECT_INFO[k].icon}</span>
                <span className="mt-0.5">{OBJECT_INFO[k].label}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {tool === 'marker' && (
        <>
          <span className={label}>Marker type</span>
          <div className="flex gap-1.5">
            {(['main', 'side'] as const).map((t) => (
              <button key={t} onClick={() => setMarkerType(t)} className={`${btn} flex-1 ${markerType === t ? 'bg-amber-400 text-slate-900' : 'bg-slate-700'}`}>
                {t === 'main' ? '★ Main' : '🙂 Side (NPC)'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Main: the region's main mission; finishing it clears the fog over the regions it opens. Side: an extra
            mission given by an NPC.
          </p>
        </>
      )}

      <span className={label}>Regions (fog areas)</span>
      <div className="space-y-1.5">
        <button
          onClick={() => setActiveRegion(null)}
          className={`w-full rounded-md px-2 py-1.5 text-left text-xs ${activeRegion === null ? 'bg-slate-600' : 'bg-slate-800 hover:bg-slate-700'}`}
        >
          No region (always visible)
        </button>
        {world.regions.map((reg) => (
          <div key={reg.id} className={`rounded-md p-1.5 ${activeRegion === reg.id ? 'bg-slate-600' : 'bg-slate-800'}`}>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={reg.color}
                onChange={(e) => updateRegion(reg.id, { color: e.target.value }, 'color')}
                className="h-6 w-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <input
                value={reg.name}
                maxLength={WORLD_LIMITS.nameLength}
                onFocus={() => setActiveRegion(reg.id)}
                onChange={(e) => updateRegion(reg.id, { name: e.target.value }, 'name')}
                className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-xs outline-none focus:bg-slate-900"
              />
              <button onClick={() => setActiveRegion(reg.id)} className="text-[10px] text-slate-300 underline">
                use
              </button>
              <button onClick={() => deleteRegion(reg.id)} title="Delete region" className="px-1 text-slate-400 hover:text-rose-400">
                ✕
              </button>
            </div>
            <label className="mt-1 flex items-center gap-1.5 pl-1 text-[11px] text-slate-300">
              <input type="checkbox" checked={!!reg.open} onChange={(e) => updateRegion(reg.id, { open: e.target.checked || undefined })} />
              Open from the start · {regionTileCount.get(reg.id) ?? 0} tiles
            </label>
          </div>
        ))}
        <button onClick={addRegion} disabled={world.regions.length >= WORLD_LIMITS.regions} className={`${btn} w-full bg-slate-700 hover:bg-slate-600`}>
          + Add region
        </button>
      </div>

      <label className="mt-4 flex items-center gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={showRegions} onChange={(e) => setShowRegions(e.target.checked)} />
        Show region colours on the map
      </label>
    </div>
  );

  const rightPanel = (
    <div className="p-3">
      {selectedMarker ? (
        <MarkerInspector
          marker={selectedMarker}
          regions={world.regions}
          onChange={(patch, coalesce) => updateMarker(selectedMarker.id, patch, coalesce)}
          onDelete={deleteSelection}
          labelClass={label}
          fieldClass={field}
        />
      ) : selectedObject ? (
        <div>
          <h2 className="text-base font-semibold">
            {OBJECT_INFO[selectedObject.kind].icon} {OBJECT_INFO[selectedObject.kind].label}
          </h2>
          <p className="text-xs text-slate-400">
            Tile {selectedObject.q}, {selectedObject.r}
          </p>
          <span className={label}>Kind</span>
          <select value={selectedObject.kind} onChange={(e) => updateObject(selectedObject.id, { kind: e.target.value as ObjectKind })} className={field}>
            {OBJECT_KINDS.map((k) => (
              <option key={k} value={k}>
                {OBJECT_INFO[k].label}
              </option>
            ))}
          </select>
          <span className={label}>Turn</span>
          <div className="flex items-center gap-2">
            <button className={`${btn} bg-slate-700`} onClick={() => updateObject(selectedObject.id, { rot: (((selectedObject.rot ?? 0) + 5) % 6) })}>
              ⟲
            </button>
            <span className="text-sm">{(selectedObject.rot ?? 0) * 60}°</span>
            <button className={`${btn} bg-slate-700`} onClick={() => updateObject(selectedObject.id, { rot: (((selectedObject.rot ?? 0) + 1) % 6) })}>
              ⟳
            </button>
          </div>
          <span className={label}>Size {(selectedObject.s ?? 1).toFixed(1)}×</span>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={selectedObject.s ?? 1}
            onChange={(e) => updateObject(selectedObject.id, { s: Number(e.target.value) === 1 ? undefined : Number(e.target.value) }, 'size')}
            className="w-full"
          />
          <button onClick={deleteSelection} className={`${btn} mt-4 w-full bg-rose-600/80 hover:bg-rose-600`}>
            Delete object
          </button>
        </div>
      ) : (
        <div>
          <h2 className="text-base font-semibold">Map</h2>
          <span className={label}>Name</span>
          <input
            value={world.name}
            maxLength={WORLD_LIMITS.nameLength}
            onChange={(e) => edit((w) => ({ ...w, name: e.target.value }), 'map-name')}
            className={field}
          />
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            {[
              ['Tiles', world.tiles.length, WORLD_LIMITS.tiles],
              ['Objects', world.objects.length, WORLD_LIMITS.objects],
              ['Markers', world.markers.length, WORLD_LIMITS.markers],
            ].map(([name, n, max]) => (
              <div key={name as string} className="rounded-md bg-slate-800 p-2">
                <div className="text-base font-semibold">{n}</div>
                <div className="text-slate-400">
                  {name} / {max}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Pip starts at tile {world.start.q}, {world.start.r}. Click a marker or object with the Select tool to edit it.
          </p>
        </div>
      )}

      <span className={label}>
        Checks {issues.length ? `(${issues.length})` : ''}
      </span>
      {issues.length === 0 && serverIssues.length === 0 ? (
        <p className="text-xs text-emerald-400">No problems found.</p>
      ) : (
        <ul className="space-y-1">
          {[...serverIssues, ...issues].slice(0, 60).map((i, n) => (
            <li key={n}>
              <button
                disabled={!i.at}
                onClick={() => i.at && canvasRef.current?.centerOn(i.at)}
                className={`w-full rounded px-2 py-1 text-left text-xs ${i.level === 'error' ? 'bg-rose-900/60 text-rose-200' : 'bg-amber-900/40 text-amber-100'} ${i.at ? 'hover:brightness-125' : ''}`}
              >
                {i.level === 'error' ? '⛔' : '⚠️'} {i.message}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-900 text-slate-100" style={{ touchAction: 'none' }}>
      <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-slate-700 px-2">
        <button className={`${btn} bg-slate-700 lg:hidden`} onClick={() => setPanels((p) => (p === 'left' ? 'none' : 'left'))}>
          Tools
        </button>
        <div className="mr-2 hidden min-w-0 lg:block">
          <div className="truncate text-sm font-semibold">AbeeC World Editor</div>
          <div className="truncate text-[11px] text-slate-400">{world.name}</div>
        </div>
        <button className={`${btn} bg-slate-700`} onClick={undo} disabled={!undoRef.current.length} title="Undo (Cmd/Ctrl+Z)">
          ↶
        </button>
        <button className={`${btn} bg-slate-700`} onClick={redo} disabled={!redoRef.current.length} title="Redo (Shift+Cmd/Ctrl+Z)">
          ↷
        </button>
        <span className={`ml-1 hidden truncate text-xs sm:block ${unsaved ? 'text-amber-300' : 'text-slate-400'}`}>
          {unsaved ? '● Unsaved changes' : status}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button className={`${btn} hidden bg-slate-700 md:block`} onClick={() => importRef.current?.click()}>
            Import
          </button>
          <button className={`${btn} hidden bg-slate-700 md:block`} onClick={exportJson}>
            Export
          </button>
          <button className={`${btn} hidden bg-slate-700 md:block`} onClick={() => void openHistory()}>
            History
          </button>
          <button
            className={`${btn} bg-emerald-600 hover:bg-emerald-500`}
            disabled={busy || errorCount > 0}
            title="Save the draft and walk around it in 3D (opens a new tab)"
            onClick={async () => {
              // Open the tab right away (popup blockers), then point it at the saved draft.
              const tab = window.open('', '_blank');
              if (worldRef.current !== savedRef.current && !(await save())) {
                tab?.close();
                return;
              }
              const url = `${import.meta.env.BASE_URL}?world=draft`;
              if (tab) tab.location.href = url;
              else window.location.href = url;
            }}
          >
            Test
          </button>
          <button className={`${btn} bg-sky-600 hover:bg-sky-500`} onClick={() => void save()} disabled={busy || errorCount > 0} title="Save draft (Cmd/Ctrl+S)">
            Save
          </button>
          <button className={`${btn} bg-amber-400 text-slate-900 hover:bg-amber-300`} onClick={() => void publish()} disabled={busy || errorCount > 0}>
            Publish
          </button>
          <button className={`${btn} bg-slate-700 lg:hidden`} onClick={() => setPanels((p) => (p === 'right' ? 'none' : 'right'))}>
            Info
          </button>
          <button className={`${btn} hidden text-slate-400 hover:text-white lg:block`} onClick={onLogout} title="Sign out">
            ⎋
          </button>
        </div>
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importJson(f);
          }}
        />
      </header>

      {autosaveFound && (
        <div className="flex items-center gap-2 bg-amber-500/90 px-3 py-1.5 text-sm text-slate-900">
          <span className="flex-1">Unsaved edits from {new Date(autosaveFound.savedAt).toLocaleString()} were found on this device.</span>
          <button
            className="rounded bg-slate-900 px-2 py-1 text-xs text-white"
            onClick={() => {
              pushUndo();
              setWorld(autosaveFound.world);
              setAutosaveFound(null);
            }}
          >
            Restore
          </button>
          <button
            className="rounded px-2 py-1 text-xs underline"
            onClick={() => {
              try {
                localStorage.removeItem(AUTOSAVE_KEY);
              } catch {
                // ignore
              }
              setAutosaveFound(null);
            }}
          >
            Discard
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        <aside
          className={`${panels === 'left' ? 'absolute inset-y-0 left-0 z-20 block shadow-2xl' : 'hidden'} w-72 shrink-0 overflow-y-auto border-r border-slate-700 bg-slate-850 bg-slate-800/95 lg:static lg:block lg:w-64 lg:bg-slate-800/60`}
          style={{ touchAction: 'pan-y' }}
        >
          {leftPanel}
        </aside>
        <main className="relative min-w-0 flex-1">
          <MapCanvas
            ref={canvasRef}
            world={world}
            selection={selection}
            showRegions={showRegions}
            brushRadius={usesBrush ? brush : tool === 'select' ? -1 : 0}
            onToolDown={onToolDown}
            onToolMove={onToolMove}
            onToolUp={onToolUp}
          />
          <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-slate-900/70 px-2 py-1 text-[11px] text-slate-300">
            Wheel: zoom · Right-drag or Space+drag: move · Two fingers on a tablet · [ ] brush size
          </div>
        </main>
        <aside
          className={`${panels === 'right' ? 'absolute inset-y-0 right-0 z-20 block shadow-2xl' : 'hidden'} w-80 shrink-0 overflow-y-auto border-l border-slate-700 bg-slate-800/95 lg:static lg:block lg:w-72 lg:bg-slate-800/60`}
          style={{ touchAction: 'pan-y' }}
        >
          {rightPanel}
        </aside>
      </div>

      {historyItems && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4" onClick={() => setHistoryItems(null)}>
          <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-xl bg-slate-800 p-4" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-1 text-lg font-semibold">Published versions</h2>
            <p className="mb-3 text-xs text-slate-400">Load one into the editor to look at it or publish it again.</p>
            {historyItems.length === 0 ? (
              <p className="text-sm text-slate-400">Nothing published yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {historyItems.map((h, i) => (
                  <li key={h.file} className="flex items-center gap-2 rounded bg-slate-900/60 px-2 py-1.5 text-sm">
                    <span className="flex-1">
                      {new Date(h.publishedAt).toLocaleString()} · {h.name}
                      {i === 0 && <span className="ml-1 text-xs text-emerald-400">(live)</span>}
                    </span>
                    <button className="rounded bg-slate-700 px-2 py-1 text-xs" onClick={() => void restore(h.file)}>
                      Load
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button className="mt-4 w-full rounded bg-slate-700 py-2 text-sm" onClick={() => setHistoryItems(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MarkerInspector({
  marker,
  regions,
  onChange,
  onDelete,
  labelClass,
  fieldClass,
}: {
  marker: WorldMarker;
  regions: WorldRegion[];
  onChange(patch: Partial<WorldMarker>, coalesce?: string): void;
  onDelete(): void;
  labelClass: string;
  fieldClass: string;
}) {
  const info = MISSION_INFO[marker.mission];
  const setType = (type: MarkerType) => {
    if (type === marker.type) return;
    onChange(
      type === 'main'
        ? { type, npc: undefined, unlocks: marker.unlocks ?? [] }
        : { type, unlocks: undefined, npc: marker.npc ?? 'allie' },
    );
  };
  return (
    <div>
      <h2 className="text-base font-semibold">{marker.type === 'main' ? '★ Main mission' : '🙂 Side mission'}</h2>
      <p className="text-xs text-slate-400">
        Tile {marker.q}, {marker.r}
      </p>

      <span className={labelClass}>Type</span>
      <div className="flex gap-1.5">
        {(['main', 'side'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`flex-1 rounded-md px-2 py-1.5 text-sm ${marker.type === t ? 'bg-amber-400 text-slate-900' : 'bg-slate-700'}`}
          >
            {t === 'main' ? 'Main' : 'Side (NPC)'}
          </button>
        ))}
      </div>

      <span className={labelClass}>Mission</span>
      <select
        value={marker.mission}
        onChange={(e) => {
          const mission = e.target.value as MissionType;
          const patch: Partial<WorldMarker> = { mission };
          if (!marker.title || marker.title === info.label) patch.title = MISSION_INFO[mission].label;
          if (MISSION_INFO[mission].needsLetter && !marker.params?.letter) patch.params = { letter: 'A' };
          onChange(patch);
        }}
        className={fieldClass}
      >
        {MISSION_TYPES.map((m) => (
          <option key={m} value={m}>
            {MISSION_INFO[m].label}
            {MISSION_INFO[m].usualType !== marker.type ? ` (usually ${MISSION_INFO[m].usualType})` : ''}
          </option>
        ))}
      </select>
      <p className="mt-1 text-xs text-slate-400">{MISSION_INFO[marker.mission].description}</p>

      {MISSION_INFO[marker.mission].needsLetter && (
        <>
          <span className={labelClass}>Letter</span>
          <div className="flex gap-1.5">
            {LETTERS.map((l) => (
              <button
                key={l}
                onClick={() => onChange({ params: { ...marker.params, letter: l } })}
                className={`flex-1 rounded-md py-1.5 text-sm font-bold ${marker.params?.letter === l ? 'bg-amber-400 text-slate-900' : 'bg-slate-700'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </>
      )}

      <span className={labelClass}>Title (shown to players)</span>
      <input
        value={marker.title ?? ''}
        maxLength={WORLD_LIMITS.titleLength}
        onChange={(e) => onChange({ title: e.target.value || undefined }, 'title')}
        className={fieldClass}
      />

      {marker.type === 'side' && (
        <>
          <span className={labelClass}>NPC who gives it</span>
          <div className="grid grid-cols-2 gap-1.5">
            {NPC_IDS.map((n) => (
              <button
                key={n}
                onClick={() => onChange({ npc: n })}
                className={`rounded-md px-2 py-1.5 text-sm ${marker.npc === n ? 'ring-2 ring-white' : ''}`}
                style={{ background: NPC_INFO[n].color + (marker.npc === n ? '' : '66') }}
              >
                {NPC_INFO[n].icon} {NPC_INFO[n].name}
              </button>
            ))}
          </div>
        </>
      )}

      {marker.type === 'main' && (
        <>
          <span className={labelClass}>Opens these regions when done</span>
          {regions.length === 0 && <p className="text-xs text-slate-400">Add regions on the left first.</p>}
          <div className="space-y-1">
            {regions.map((r) => {
              const on = marker.unlocks?.includes(r.id) ?? false;
              return (
                <label key={r.id} className="flex items-center gap-2 rounded bg-slate-900/50 px-2 py-1 text-sm">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) =>
                      onChange({
                        unlocks: e.target.checked
                          ? [...(marker.unlocks ?? []), r.id]
                          : (marker.unlocks ?? []).filter((u) => u !== r.id),
                      })
                    }
                  />
                  <span className="h-3 w-3 rounded-sm" style={{ background: r.color }} />
                  {r.name}
                  {r.open && <span className="text-[10px] text-slate-400">(already open)</span>}
                </label>
              );
            })}
          </div>
        </>
      )}

      <button onClick={onDelete} className="mt-5 w-full rounded-md bg-rose-600/80 py-1.5 text-sm hover:bg-rose-600">
        Delete marker
      </button>
    </div>
  );
}
