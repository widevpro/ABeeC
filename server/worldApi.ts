import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { checkWorld } from '../src/world/worldTypes';

/**
 * World map storage for the admin editor (docs/WORLD_EDITOR_PLAN.md).
 *
 * Files live in DATA_DIR, outside the app folder, so deploys (rsync --delete) never touch them:
 *   world.live.json    the published map players get
 *   world.draft.json   the admin's working copy
 *   history/           a copy of every published map (newest 50 kept)
 *   admin-token        the admin password (one line); admin routes are off without it
 */
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const LIVE_FILE = path.join(DATA_DIR, 'world.live.json');
const DRAFT_FILE = path.join(DATA_DIR, 'world.draft.json');
const HISTORY_DIR = path.join(DATA_DIR, 'history');
const TOKEN_FILE = path.join(DATA_DIR, 'admin-token');
const HISTORY_KEEP = 50;

function readJson(file: string): unknown | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Write via a temp file + rename so a crash never leaves half a map. */
function writeJsonAtomic(file: string, data: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

function adminToken(): string | null {
  const fromEnv = process.env.ADMIN_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  try {
    const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    return t.length >= 8 ? t : null;
  } catch {
    return null;
  }
}

function sameSecret(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const requireAdmin: express.RequestHandler = (req, res, next) => {
  const token = adminToken();
  if (!token) {
    res.status(503).json({ error: 'Admin is not set up on this server (no admin-token).' });
    return;
  }
  const header = req.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!given || !sameSecret(given, token)) {
    // Slow down password guessing a little.
    setTimeout(() => res.status(401).json({ error: 'Wrong admin password.' }), 600);
    return;
  }
  next();
};

function historyList(): Array<{ file: string; publishedAt: number; name: string }> {
  try {
    return fs
      .readdirSync(HISTORY_DIR)
      .filter((f) => /^world-\d+\.json$/.test(f))
      .sort()
      .reverse()
      .map((file) => {
        const data = readJson(path.join(HISTORY_DIR, file)) as { name?: string } | null;
        return { file, publishedAt: Number(file.slice(6, -5)), name: data?.name ?? '' };
      });
  } catch {
    return [];
  }
}

export function registerWorldApi(app: express.Express): void {
  const json = express.json({ limit: '2mb' });
  const noStore = (res: express.Response) =>
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  // Public: the published map (404 until the first publish; the game then uses its built-in map).
  app.get('/api/world', (_req, res) => {
    noStore(res);
    const live = readJson(LIVE_FILE);
    if (!live) {
      res.status(404).json({ error: 'No map published yet.' });
      return;
    }
    res.json(live);
  });

  // Admin: the working copy (falls back to the live map, then to nothing).
  app.get('/api/world/draft', requireAdmin, (_req, res) => {
    noStore(res);
    const draft = readJson(DRAFT_FILE);
    if (draft) {
      res.json({ source: 'draft', world: draft });
      return;
    }
    const live = readJson(LIVE_FILE);
    res.json(live ? { source: 'live', world: live } : { source: 'none', world: null });
  });

  app.put('/api/world/draft', requireAdmin, json, (req, res) => {
    noStore(res);
    const errors = checkWorld(req.body).filter((i) => i.level === 'error');
    if (errors.length) {
      res.status(400).json({ error: 'The map has errors.', issues: errors });
      return;
    }
    writeJsonAtomic(DRAFT_FILE, req.body);
    res.json({ ok: true, savedAt: Date.now() });
  });

  // Admin: make the saved draft the map players get, keeping a copy in history.
  app.post('/api/world/publish', requireAdmin, (_req, res) => {
    noStore(res);
    const draft = readJson(DRAFT_FILE);
    if (!draft) {
      res.status(400).json({ error: 'Save a draft first.' });
      return;
    }
    const errors = checkWorld(draft).filter((i) => i.level === 'error');
    if (errors.length) {
      res.status(400).json({ error: 'The draft has errors.', issues: errors });
      return;
    }
    const publishedAt = Date.now();
    writeJsonAtomic(path.join(HISTORY_DIR, `world-${publishedAt}.json`), draft);
    writeJsonAtomic(LIVE_FILE, draft);
    for (const old of historyList().slice(HISTORY_KEEP)) {
      fs.rmSync(path.join(HISTORY_DIR, old.file), { force: true });
    }
    res.json({ ok: true, publishedAt });
  });

  app.get('/api/world/history', requireAdmin, (_req, res) => {
    noStore(res);
    res.json({ items: historyList() });
  });

  // Admin: load an older published map into the draft (it still needs Publish to go live).
  app.post('/api/world/restore', requireAdmin, json, (req, res) => {
    noStore(res);
    const file = String((req.body as { file?: unknown })?.file ?? '');
    if (!/^world-\d+\.json$/.test(file)) {
      res.status(400).json({ error: 'Bad history file.' });
      return;
    }
    const data = readJson(path.join(HISTORY_DIR, file));
    if (!data) {
      res.status(404).json({ error: 'History file not found.' });
      return;
    }
    writeJsonAtomic(DRAFT_FILE, data);
    res.json({ ok: true, world: data });
  });
}
