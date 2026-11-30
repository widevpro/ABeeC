import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import {
  HEX_DIRECTIONS,
  NPC_INFO,
  OBJECT_INFO,
  TERRAIN_INFO,
  WORLD_LIMITS,
  hexDistance,
  hexesInRadius,
  tileKey,
  type AxialCoord,
  type WorldMap,
  type WorldTile,
} from '../world/worldTypes';

/** Pixels from a hex centre to a corner at zoom 1. */
const BASE_PX = 22;
const SQRT3 = Math.sqrt(3);
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

export type MapSelection =
  | { kind: 'marker'; id: string }
  | { kind: 'object'; id: string }
  | null;

export interface MapCanvasHandle {
  centerOn(c: AxialCoord): void;
}

interface MapCanvasProps {
  world: WorldMap;
  selection: MapSelection;
  showRegions: boolean;
  /** Brush radius in tiles (0 = one tile) for the hover outline; -1 hides it. */
  brushRadius: number;
  onToolDown(hex: AxialCoord): void;
  onToolMove(hex: AxialCoord): void;
  onToolUp(): void;
}

interface Camera {
  x: number; // map units (hex size 1), centre of the screen
  y: number;
  zoom: number;
}

function hexCenter(q: number, r: number): { x: number; y: number } {
  return { x: SQRT3 * (q + r / 2), y: 1.5 * r };
}

function pixelToHex(x: number, y: number): AxialCoord {
  const fq = (SQRT3 / 3) * x - (1 / 3) * y;
  const fr = (2 / 3) * y;
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 };
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/**
 * Top-down hex map for the admin editor: Canvas 2D, pan (right/middle drag, Space+drag,
 * two fingers), zoom (wheel, pinch). Left button / one finger uses the current tool.
 */
export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(
  { world, selection, showRegions, brushRadius, onToolDown, onToolMove, onToolUp },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef<Camera>({ x: 0, y: 0, zoom: 1.2 });
  const hoverRef = useRef<AxialCoord | null>(null);
  const dirtyRef = useRef(true);
  const propsRef = useRef({ world, selection, showRegions, brushRadius, onToolDown, onToolMove, onToolUp });
  propsRef.current = { world, selection, showRegions, brushRadius, onToolDown, onToolMove, onToolUp };

  const tileMap = useMemo(() => {
    const m = new Map<string, WorldTile>();
    for (const t of world.tiles) m.set(tileKey(t.q, t.r), t);
    return m;
  }, [world.tiles]);
  const tileMapRef = useRef(tileMap);
  tileMapRef.current = tileMap;

  useEffect(() => {
    dirtyRef.current = true;
  }, [world, selection, showRegions, brushRadius]);

  useImperativeHandle(ref, () => ({
    centerOn(c: AxialCoord) {
      const p = hexCenter(c.q, c.r);
      camRef.current.x = p.x;
      camRef.current.y = p.y;
      camRef.current.zoom = Math.max(camRef.current.zoom, 1.4);
      dirtyRef.current = true;
    },
  }));

  // Centre on Pip's start the first time.
  useEffect(() => {
    const p = hexCenter(world.start.q, world.start.r);
    camRef.current.x = p.x;
    camRef.current.y = p.y;
    dirtyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------------------
  // Drawing

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      dirtyRef.current = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const hexPath = (cx: number, cy: number, size: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        const px = cx + size * Math.cos(a);
        const py = cy + size * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!dirtyRef.current) return;
      dirtyRef.current = false;

      const { world: w, selection: sel, showRegions: showReg, brushRadius: brush } = propsRef.current;
      const tiles = tileMapRef.current;
      const cam = camRef.current;
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      const W = canvas.width;
      const H = canvas.height;
      const px = BASE_PX * cam.zoom * dpr; // pixels per map unit
      const toScreen = (q: number, r: number) => {
        const c = hexCenter(q, r);
        return { x: (c.x - cam.x) * px + W / 2, y: (c.y - cam.y) * px + H / 2 };
      };

      ctx.fillStyle = '#2b7fc4';
      ctx.fillRect(0, 0, W, H);

      // Visible hex range.
      const minY = cam.y - H / 2 / px - 2;
      const maxY = cam.y + H / 2 / px + 2;
      const minX = cam.x - W / 2 / px - 2;
      const maxX = cam.x + W / 2 / px + 2;
      const rMin = Math.floor(minY / 1.5);
      const rMax = Math.ceil(maxY / 1.5);
      const regionColor = new Map(w.regions.map((g) => [g.id, g.color]));

      for (let r = rMin; r <= rMax; r++) {
        const qMin = Math.floor(minX / SQRT3 - r / 2);
        const qMax = Math.ceil(maxX / SQRT3 - r / 2);
        for (let q = qMin; q <= qMax; q++) {
          const inside = hexDistance({ q, r }, { q: 0, r: 0 }) <= WORLD_LIMITS.radius;
          const tile = tiles.get(tileKey(q, r));
          const s = toScreen(q, r);
          if (!tile) {
            if (inside && cam.zoom >= 0.6) {
              hexPath(s.x, s.y, px * 0.98);
              ctx.strokeStyle = 'rgba(255,255,255,0.08)';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            continue;
          }
          const info = TERRAIN_INFO[tile.t];
          hexPath(s.x, s.y, px * 1.01);
          ctx.fillStyle = shade(info.color, (tile.h ?? 0) * 0.06);
          ctx.fill();
          if (showReg && tile.reg && regionColor.has(tile.reg)) {
            ctx.fillStyle = regionColor.get(tile.reg)! + '55';
            ctx.fill();
          }
          // Terrain hints.
          if (tile.t === 'mountain') {
            ctx.fillStyle = '#e7e2dc';
            ctx.beginPath();
            ctx.moveTo(s.x - px * 0.5, s.y + px * 0.35);
            ctx.lineTo(s.x, s.y - px * 0.5);
            ctx.lineTo(s.x + px * 0.5, s.y + px * 0.35);
            ctx.fill();
          } else if (tile.t === 'forest') {
            ctx.fillStyle = '#2f6e2c';
            for (const [dx, dy] of [[-0.3, 0.1], [0.3, 0.1], [0, -0.3]]) {
              ctx.beginPath();
              ctx.arc(s.x + dx * px, s.y + dy * px, px * 0.24, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (tile.t === 'hill') {
            ctx.strokeStyle = 'rgba(60,90,30,0.55)';
            ctx.lineWidth = Math.max(1, px * 0.08);
            ctx.beginPath();
            ctx.arc(s.x, s.y + px * 0.35, px * 0.5, Math.PI * 1.15, Math.PI * 1.85);
            ctx.stroke();
          } else if (tile.t === 'bridge') {
            ctx.strokeStyle = '#7c4a1e';
            ctx.lineWidth = Math.max(1, px * 0.07);
            for (const dy of [-0.3, 0, 0.3]) {
              ctx.beginPath();
              ctx.moveTo(s.x - px * 0.6, s.y + dy * px);
              ctx.lineTo(s.x + px * 0.6, s.y + dy * px);
              ctx.stroke();
            }
          }
          if ((tile.h ?? 0) > 0 && cam.zoom >= 0.8) {
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.font = `${Math.round(px * 0.42)}px system-ui, sans-serif`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom';
            ctx.fillText(`▲${tile.h}`, s.x + px * 0.75, s.y + px * 0.7);
          }
          if (cam.zoom >= 0.6) {
            hexPath(s.x, s.y, px);
            ctx.strokeStyle = 'rgba(0,0,0,0.10)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          // Region borders.
          if (showReg) {
            for (let i = 0; i < 6; i++) {
              const d = HEX_DIRECTIONS[i];
              const n = tiles.get(tileKey(q + d.q, r + d.r));
              if (n && n.reg === tile.reg) continue;
              // Neighbour direction i points at 60*i degrees (maths angle, y up); the edge
              // facing it runs between the corners at 60*i ± 30 degrees.
              const a1 = (Math.PI / 180) * (60 * i + 30);
              const a2 = (Math.PI / 180) * (60 * i - 30);
              ctx.beginPath();
              ctx.moveTo(s.x + px * Math.cos(a1), s.y - px * Math.sin(a1));
              ctx.lineTo(s.x + px * Math.cos(a2), s.y - px * Math.sin(a2));
              ctx.strokeStyle = tile.reg ? regionColor.get(tile.reg) ?? '#fff' : 'rgba(255,255,255,0.5)';
              ctx.lineWidth = Math.max(1.5, px * 0.12);
              ctx.stroke();
            }
          }
        }
      }

      const iconFont = (scale: number) => `${Math.round(px * scale)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Objects.
      for (const o of w.objects) {
        const s = toScreen(o.q, o.r);
        if (s.x < -px * 2 || s.y < -px * 2 || s.x > W + px * 2 || s.y > H + px * 2) continue;
        ctx.font = iconFont(0.95 * (o.s ?? 1));
        ctx.fillText(OBJECT_INFO[o.kind].icon, s.x, s.y);
        if (sel?.kind === 'object' && sel.id === o.id) {
          hexPath(s.x, s.y, px * 0.92);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(2, px * 0.12);
          ctx.stroke();
        }
      }

      // Pip's start.
      {
        const s = toScreen(w.start.q, w.start.r);
        ctx.beginPath();
        ctx.arc(s.x, s.y, px * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = '#2563eb';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, px * 0.08);
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.round(px * 0.6)}px system-ui, sans-serif`;
        ctx.fillText('P', s.x, s.y + px * 0.03);
      }

      // Markers.
      for (const m of w.markers) {
        const s = toScreen(m.q, m.r);
        const main = m.type === 'main';
        const color = main ? '#facc15' : m.npc ? NPC_INFO[m.npc].color : '#a78bfa';
        ctx.beginPath();
        ctx.arc(s.x, s.y, px * 0.68, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = Math.max(2, px * 0.1);
        ctx.strokeStyle = main ? '#a16207' : '#ffffff';
        ctx.stroke();
        if (main) {
          ctx.fillStyle = '#7c2d12';
          ctx.font = `bold ${Math.round(px * 0.8)}px system-ui, sans-serif`;
          ctx.fillText(m.params?.letter ?? '★', s.x, s.y + px * 0.04);
        } else {
          ctx.font = iconFont(0.75);
          ctx.fillText(m.npc ? NPC_INFO[m.npc].icon : '?', s.x, s.y + px * 0.04);
        }
        if (sel?.kind === 'marker' && sel.id === m.id) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, px * 0.9, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(2, px * 0.12);
          ctx.setLineDash([px * 0.25, px * 0.18]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (cam.zoom >= 1 && m.title) {
          ctx.font = `600 ${Math.round(Math.max(10 * dpr, px * 0.42))}px system-ui, sans-serif`;
          const tw = ctx.measureText(m.title).width;
          ctx.fillStyle = 'rgba(15,23,42,0.75)';
          ctx.fillRect(s.x - tw / 2 - 4 * dpr, s.y + px * 0.85, tw + 8 * dpr, px * 0.62);
          ctx.fillStyle = '#fff';
          ctx.fillText(m.title, s.x, s.y + px * 1.16);
        }
      }

      // Brush outline under the pointer.
      const hover = hoverRef.current;
      if (hover && brush >= 0) {
        for (const c of hexesInRadius(hover, brush)) {
          const s = toScreen(c.q, c.r);
          hexPath(s.x, s.y, px * 0.96);
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = Math.max(1.5, px * 0.08);
          ctx.stroke();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Input

  useEffect(() => {
    const canvas = canvasRef.current!;
    const pointers = new Map<number, { x: number; y: number }>();
    let mode: 'none' | 'tool' | 'pan' = 'none';
    let spaceDown = false;
    let pinchDist = 0;
    let lastHexKey = '';

    const hexAt = (clientX: number, clientY: number): AxialCoord => {
      const rect = canvas.getBoundingClientRect();
      const cam = camRef.current;
      const px = BASE_PX * cam.zoom;
      return pixelToHex(cam.x + (clientX - rect.left - rect.width / 2) / px, cam.y + (clientY - rect.top - rect.height / 2) / px);
    };
    const zoomAt = (clientX: number, clientY: number, factor: number) => {
      const rect = canvas.getBoundingClientRect();
      const cam = camRef.current;
      const ox = clientX - rect.left - rect.width / 2;
      const oy = clientY - rect.top - rect.height / 2;
      const before = BASE_PX * cam.zoom;
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.zoom * factor));
      const after = BASE_PX * zoom;
      cam.x += ox / before - ox / after;
      cam.y += oy / before - oy / after;
      cam.zoom = zoom;
      dirtyRef.current = true;
    };
    const endTool = () => {
      if (mode === 'tool') propsRef.current.onToolUp();
      mode = 'none';
      lastHexKey = '';
    };

    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        // Second finger: stop drawing, start pan/zoom.
        endTool();
        mode = 'pan';
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        return;
      }
      if (e.button === 1 || e.button === 2 || spaceDown) {
        mode = 'pan';
        return;
      }
      if (e.button === 0) {
        mode = 'tool';
        const hex = hexAt(e.clientX, e.clientY);
        lastHexKey = tileKey(hex.q, hex.r);
        propsRef.current.onToolDown(hex);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      const hex = hexAt(e.clientX, e.clientY);
      const h = hoverRef.current;
      if (!h || h.q !== hex.q || h.r !== hex.r) {
        hoverRef.current = hex;
        dirtyRef.current = true;
      }
      if (!prev) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (mode === 'pan') {
        const cam = camRef.current;
        if (pointers.size >= 2) {
          const [a, b] = [...pointers.values()];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, dist / pinchDist);
          pinchDist = dist;
          // Two-finger drag pans by half the movement of each finger.
          cam.x -= (e.clientX - prev.x) / (BASE_PX * cam.zoom) / 2;
          cam.y -= (e.clientY - prev.y) / (BASE_PX * cam.zoom) / 2;
        } else {
          cam.x -= (e.clientX - prev.x) / (BASE_PX * cam.zoom);
          cam.y -= (e.clientY - prev.y) / (BASE_PX * cam.zoom);
        }
        dirtyRef.current = true;
      } else if (mode === 'tool') {
        const key = tileKey(hex.q, hex.r);
        if (key !== lastHexKey) {
          lastHexKey = key;
          propsRef.current.onToolMove(hex);
        }
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        if (mode === 'tool') endTool();
        mode = 'none';
      } else if (pointers.size === 1) {
        pinchDist = 0;
      }
    };
    const onLeave = () => {
      hoverRef.current = null;
      dirtyRef.current = true;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
      } else {
        const cam = camRef.current;
        cam.x += e.deltaX / (BASE_PX * cam.zoom);
        dirtyRef.current = true;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        spaceDown = e.type === 'keydown';
        canvas.style.cursor = spaceDown ? 'grab' : 'crosshair';
        if (e.type === 'keydown') e.preventDefault();
      }
    };
    const noMenu = (e: Event) => e.preventDefault();

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', noMenu);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, []);

  return <canvas ref={canvasRef} className="block w-full h-full touch-none" style={{ cursor: 'crosshair' }} />;
});
