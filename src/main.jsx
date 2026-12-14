import { render } from 'preact';
import '@fontsource/andika/latin-400.css';
import '@fontsource/fredoka/latin-600.css';
import './styles/app.css';
import { App } from './App.jsx';
import { initServiceWorker } from './lib/swUpdate.js';
import { migrate, requestPersist } from './lib/store.js';
import { startLiveSync } from './lib/live-local.js';
import { initMusic } from './lib/music.js';

migrate();
requestPersist();
initMusic(); // waits for the first tap, then plays the quiet background music (lib/music.js)

const mount = (initial) => render(<App initial={initial} />, document.getElementById('app'));

// Dev only: ?seed=... prepares state and opens a screen directly (QA screenshots); see lib/devSeed.js.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('seed')) {
  import('./lib/devSeed.js').then((m) => m.devStart(new URLSearchParams(location.search))).then(mount);
} else {
  mount();
}

// Live play (PLAN T5.1): only on a device that joined a family; loads the Firebase chunk after the first screen.
startLiveSync();

// Service worker (vite-plugin-pwa, generateSW). Production only. Update flow: lib/swUpdate.js.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  initServiceWorker(import.meta.env.BASE_URL + 'sw.js', import.meta.env.BASE_URL);
}
