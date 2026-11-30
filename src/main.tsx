import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {toyAudio} from './game/audio';
import {initTelegramApp} from './game/telegram';
import './index.css';

initTelegramApp();

// Phones only allow sound after a tap: wake the audio engine on the first one.
const unlockAudio = (): void => {
  toyAudio.unlock();
};
window.addEventListener('pointerdown', unlockAudio, {once: true, capture: true});

// The admin world editor lives at ?admin and is downloaded only when opened there.
const params = new URLSearchParams(window.location.search);
const isAdmin = params.has('admin');
// The world built from the editor's map (phase 2): ?world=map (published) or ?world=draft.
const worldMode = params.get('world');
const root = createRoot(document.getElementById('root')!);
if (isAdmin) {
  void import('./admin/AdminApp').then(({default: AdminApp}) => root.render(<AdminApp />));
} else if (worldMode === 'map' || worldMode === 'draft') {
  void import('./mapworld/MapWorldApp').then(({default: MapWorldApp}) =>
    root.render(<MapWorldApp mode={worldMode === 'draft' ? 'draft' : 'live'} />),
  );
} else {
  root.render(<App />);
}

// Offline play: keep a copy of the game on the phone (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, {scope: import.meta.env.BASE_URL})
      .catch(() => {
        // Not available (e.g. some in-app browsers): the game still works online.
      });
  });
}
