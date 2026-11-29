/**
 * Telegram Mini App glue for AbeeC (adapted from BuffyFluffy).
 * Everything here is a no-op in a normal browser: the SDK script also loads there,
 * but initData is only filled inside Telegram.
 */

interface TelegramCloudStorage {
  getItem: (key: string, cb: (err: string | null, value?: string) => void) => void;
  setItem: (key: string, value: string, cb?: (err: string | null, ok?: boolean) => void) => void;
}

interface TelegramHapticFeedback {
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
  notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  selectionChanged: () => void;
}

interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: { id?: number; first_name?: string; username?: string };
    start_param?: string;
  };
  version?: string;
  isVersionAtLeast?: (version: string) => boolean;
  ready?: () => void;
  expand?: () => void;
  disableVerticalSwipes?: () => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  HapticFeedback?: TelegramHapticFeedback;
  CloudStorage?: TelegramCloudStorage;
  openTelegramLink?: (url: string) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

/**
 * Direct link to this game's Mini App inside @play_widev_bot (one bot, one Mini App
 * per game). Must match the BotFather short name. Override with VITE_TELEGRAM_APP_LINK.
 */
export const TELEGRAM_APP_LINK: string = (
  import.meta.env?.VITE_TELEGRAM_APP_LINK || 'https://t.me/play_widev_bot/abc'
).trim();

const GAME_TITLE = 'AbeeC';
const BG_COLOR = '#5ebcf9';

function getTg(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined;
  const tg = window.Telegram?.WebApp;
  return tg && tg.initData ? tg : undefined;
}

function atLeast(tg: TelegramWebApp, version: string): boolean {
  try {
    return Boolean(tg.isVersionAtLeast?.(version));
  } catch {
    return false;
  }
}

export function isTelegramEnv(): boolean {
  return getTg() !== undefined;
}

export function getTelegramPlayerName(): string | null {
  return getTg()?.initDataUnsafe?.user?.first_name ?? null;
}

/** Call once at startup. Safe to call before the deferred SDK script has run. */
export function initTelegramApp(): void {
  const apply = (): boolean => {
    const tg = getTg();
    if (!tg) return false;
    try {
      document.documentElement.classList.add('in-telegram');
      tg.ready?.();
      tg.expand?.();
      // Dragging toys downward must not swipe the whole app closed.
      if (atLeast(tg, '7.7')) tg.disableVerticalSwipes?.();
      if (atLeast(tg, '6.1')) {
        tg.setHeaderColor?.(BG_COLOR);
        tg.setBackgroundColor?.(BG_COLOR);
      }
      if (atLeast(tg, '7.10')) tg.setBottomBarColor?.(BG_COLOR);
    } catch {
      // Non-fatal in preview iframes
    }
    return true;
  };

  if (!apply()) {
    // The SDK is deferred: try again once the document has finished parsing.
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => apply(), { once: true });
    } else {
      window.addEventListener('load', () => apply(), { once: true });
    }
  }
}

/** Ask "close the game?" only while a game is in progress (Telegram only). */
export function setTelegramCloseGuard(on: boolean): void {
  const tg = getTg();
  if (!tg || !atLeast(tg, '6.2')) return;
  try {
    if (on) tg.enableClosingConfirmation?.();
    else tg.disableClosingConfirmation?.();
  } catch {
    // Ignore unsupported calls
  }
}

export function triggerHaptic(kind: 'tap' | 'snap' | 'success' | 'error'): void {
  const hf = getTg()?.HapticFeedback;
  if (!hf) return;
  try {
    if (kind === 'tap') hf.selectionChanged();
    else if (kind === 'snap') hf.impactOccurred('light');
    else hf.notificationOccurred(kind);
  } catch {
    // Ignore unsupported haptic calls
  }
}

/* ------------------------------------------------------------------ */
/* Saving: phone (localStorage) + Telegram CloudStorage, merged.        */
/* ------------------------------------------------------------------ */

const CLOUD_TIMEOUT_MS = 800;

function readLocal<T>(key: string): Partial<T> | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<T>) : null;
  } catch {
    return null;
  }
}

/**
 * Load a save. Reads the phone copy instantly and the Telegram cloud copy with a
 * short timeout (so the game still starts offline), then merges them with `merge`,
 * which should keep the best of each value.
 */
export async function loadSave<T>(
  key: string,
  defaults: T,
  merge: (local: Partial<T> | null, cloud: Partial<T> | null) => T,
): Promise<T> {
  const local = merge(readLocal<T>(key), null);
  const cloud = getTg()?.CloudStorage;
  if (!cloud) return local;

  return new Promise((resolve) => {
    let settled = false;
    const done = (value: T): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    const timer = window.setTimeout(() => done(local), CLOUD_TIMEOUT_MS);

    try {
      cloud.getItem(key, (err, value) => {
        if (err || !value) return done(local);
        try {
          const merged = merge(readLocal<T>(key), JSON.parse(value) as Partial<T>);
          try {
            window.localStorage.setItem(key, JSON.stringify(merged));
          } catch {
            // Ignore quota errors
          }
          done(merged);
        } catch {
          done(local);
        }
      });
    } catch {
      done(local ?? defaults);
    }
  });
}

/** Read only the phone copy (synchronous, for first render). */
export function loadLocalSave<T>(
  key: string,
  merge: (local: Partial<T> | null, cloud: Partial<T> | null) => T,
): T {
  return merge(readLocal<T>(key), null);
}

export function persistSave<T>(key: string, save: T): void {
  const json = JSON.stringify(save);
  try {
    window.localStorage.setItem(key, json);
  } catch {
    // Ignore quota errors
  }
  const cloud = getTg()?.CloudStorage;
  if (cloud) {
    try {
      cloud.setItem(key, json);
    } catch {
      // CloudStorage unavailable
    }
  }
}

/* ------------------------------------------------------------------ */
/* Sharing                                                              */
/* ------------------------------------------------------------------ */

/** Public web link to the game (works under a sub-path such as /abc/). */
export function webGameLink(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

/**
 * Share the game.
 * - Inside Telegram: Telegram's share sheet with the Mini App link.
 * - Elsewhere: the phone's share sheet, falling back to copying text + link.
 */
export async function shareGame(
  text = `Come play ${GAME_TITLE}!`,
): Promise<'telegram' | 'shared' | 'copied' | 'failed'> {
  const tg = getTg();
  if (tg?.openTelegramLink && TELEGRAM_APP_LINK) {
    tg.openTelegramLink(
      `https://t.me/share/url?url=${encodeURIComponent(TELEGRAM_APP_LINK)}&text=${encodeURIComponent(text)}`,
    );
    return 'telegram';
  }

  const url = webGameLink();
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: GAME_TITLE, text, url });
      return 'shared';
    } catch (err) {
      // User closed the sheet: don't fall through to copying.
      if (err instanceof DOMException && err.name === 'AbortError') return 'shared';
    }
  }

  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}
