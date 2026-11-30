import { useCallback, useEffect, useState } from 'react';
import { AdminApiError, adminApi, getStoredToken, storeToken } from './adminApi';
import { WorldEditor } from './WorldEditor';
import { createDefaultWorld } from '../world/defaultWorld';
import type { WorldMap } from '../world/worldTypes';

type Loaded = { token: string; world: WorldMap; source: 'draft' | 'live' | 'none' };

/** Admin entry (?admin): asks for the admin password once per device, then opens the editor. */
export default function AdminApp() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'AbeeC World Editor';
  }, []);

  const tryLogin = useCallback(async (token: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await adminApi.loadDraft(token);
      storeToken(token);
      setLoaded({ token, world: res.world ?? createDefaultWorld(), source: res.source });
    } catch (e) {
      const err = e as AdminApiError;
      if (err.status === 401) storeToken('');
      setError(
        err.status === 503
          ? 'The editor is not set up on this server yet (the admin password file is missing).'
          : err.message,
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const saved = getStoredToken();
    if (saved) void tryLogin(saved);
  }, [tryLogin]);

  if (loaded) {
    return (
      <WorldEditor
        token={loaded.token}
        initialWorld={loaded.world}
        initialSource={loaded.source}
        onLogout={() => {
          storeToken('');
          setLoaded(null);
          setPassword('');
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-slate-900 p-4 text-slate-100">
      <form
        className="w-full max-w-sm rounded-2xl bg-slate-800 p-6 shadow-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (password.trim()) void tryLogin(password.trim());
        }}
      >
        <h1 className="mb-1 text-2xl font-bold">AbeeC World Editor</h1>
        <p className="mb-5 text-sm text-slate-400">Admin only. Enter the admin password.</p>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mb-3 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2.5 text-base outline-none focus:border-amber-400"
          placeholder="Password"
        />
        {error && <p className="mb-3 text-sm text-rose-400">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password.trim()}
          className="w-full rounded-lg bg-amber-400 py-2.5 font-semibold text-slate-900 disabled:opacity-50"
        >
          {busy ? 'Checking…' : 'Open editor'}
        </button>
        <a href={import.meta.env.BASE_URL} className="mt-4 block text-center text-sm text-slate-400 underline">
          Back to the game
        </a>
      </form>
    </div>
  );
}
