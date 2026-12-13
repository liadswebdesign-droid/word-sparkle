import { useState } from 'preact/hooks';
import { APP_NAME } from './config.js';
import { unlockAudio, beep } from './lib/audio.js';

async function start() {
  await unlockAudio();
  beep();
  // Landscape lock only works in fullscreen / installed mode; ignore failures elsewhere.
  try { await screen.orientation.lock('landscape'); } catch { /* not allowed here */ }
}

export function App() {
  const [screen, setScreen] = useState('title');
  if (screen === 'hub') {
    return (
      <main class="screen">
        <h1 class="title">Hub coming soon</h1>
      </main>
    );
  }
  return (
    <main class="screen">
      <h1 class="title">{APP_NAME}</h1>
      <p class="reading">The cat sat on a big pink hat.</p>
      <button class="big-btn" type="button" onClick={async () => { await start(); setScreen('hub'); }}>
        Tap to start
      </button>
    </main>
  );
}
