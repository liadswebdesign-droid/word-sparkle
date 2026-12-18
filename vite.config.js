import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_NAME, APP_SHORT_NAME, THEME_COLOR, BACKGROUND_COLOR } from './src/config.js';

// GitHub Pages serves the repo at /word-sparkle/. Dev runs at /.
const PAGES_BASE = '/word-sparkle/';

// index.html carries the placeholder __APP_NAME__ so the name is written in src/config.js only.
function appName() {
  return { name: 'app-name', transformIndexHtml: (html) => html.replaceAll('__APP_NAME__', APP_NAME) };
}

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [
    preact(),
    appName(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registered in src/main.jsx
      includeAssets: ['icons/*.png', 'robots.txt'],
      manifest: {
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        lang: 'en',
        dir: 'ltr',
        start_url: '.',
        scope: '.',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        background_color: BACKGROUND_COLOR,
        theme_color: THEME_COLOR,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,webp,json,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // A new deploy takes over at once; src/lib/swUpdate.js reloads the page onto it.
        skipWaiting: true,
        clientsClaim: true,
        // Background music (public/music/*.ogg|mp3) is NOT precached (the install stays small); it is cached the
        // first time it plays. CacheFirst: the files are versioned by name, so rename a track to change it.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/music\/[^/]+\.(ogg|mp3)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'music-v1',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 8 },
            },
          },
          // The recorded voice (public/voice/<hash>.mp3, lib/voice.js): thousands of small clips, cached as they first
          // play. CacheFirst is safe: the name is a hash of speaker + model + voice + text, so a changed line is a new file.
          {
            urlPattern: ({ url }) => /\/voice\/[0-9a-f]{16}\.mp3$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'voice-v1',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 6000 },
            },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2020' },
  server: { host: true },
  // GitHub's machines are about three times slower than a laptop, and the content tests check every item.
  test: { include: ['src/**/*.test.js'], testTimeout: process.env.CI ? 60000 : 5000 },
}));
