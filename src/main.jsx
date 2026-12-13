import { render } from 'preact';
import '@fontsource/andika/latin-400.css';
import '@fontsource/fredoka/latin-600.css';
import './styles/app.css';
import { App } from './App.jsx';
import { initServiceWorker } from './lib/swUpdate.js';

render(<App />, document.getElementById('app'));

// Service worker (vite-plugin-pwa, generateSW). Production only. Update flow: lib/swUpdate.js.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  initServiceWorker(import.meta.env.BASE_URL + 'sw.js', import.meta.env.BASE_URL);
}
