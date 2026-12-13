// Start screen. The first tap unlocks audio (browsers allow sound only after a gesture) and asks for landscape;
// then the parent sets a PIN on first launch, otherwise straight to Profiles.
import { APP_NAME } from '../config.js';
import { useNav } from '../lib/nav.js';
import { unlockAudio, beep } from '../lib/audio.js';
import { hasPin } from '../lib/pin.js';

export const meta = { id: 'title', safeForUpdate: true };

async function start() {
  await unlockAudio();
  beep();
  // Landscape lock only works in fullscreen / installed mode; ignore failures elsewhere.
  try {
    await screen.orientation.lock('landscape');
  } catch {
    /* not allowed here */
  }
}

export default function Title() {
  const nav = useNav();
  return (
    <main class="screen">
      <h1 class="title">{APP_NAME}</h1>
      <p class="reading">The cat sat on a big pink hat.</p>
      <button
        class="big-btn"
        type="button"
        onClick={async () => {
          await start();
          nav.reset(hasPin() ? 'profiles' : 'parent-gate', hasPin() ? undefined : { next: 'profiles' });
        }}
      >
        Tap to start
      </button>
    </main>
  );
}
