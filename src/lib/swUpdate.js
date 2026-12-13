// Service-worker updates. The worker (vite-plugin-pwa generateSW, skipWaiting + clientsClaim) takes over as soon as a
// new deploy is installed; this page then reloads onto the new build. A fullscreen PWA stays open for days, so updates
// are checked whenever the app comes back into view and once an hour.
const CHECK_EVERY = 60 * 60 * 1000;
const GUARD_KEY = 'sw-reload';
const GUARD_MS = 60 * 1000;

export function initServiceWorker(url, scope) {
  const sw = navigator.serviceWorker;
  let controller = sw.controller;
  sw.addEventListener('controllerchange', () => {
    const had = controller;
    controller = sw.controller;
    if (!had) return; // first install: the worker just claimed a page that already runs the current build
    // Loop guard: at most one update reload a minute.
    try {
      if (Date.now() - (Number(sessionStorage.getItem(GUARD_KEY)) || 0) < GUARD_MS) return;
      sessionStorage.setItem(GUARD_KEY, String(Date.now()));
    } catch {
      /* no sessionStorage: reload once per takeover */
    }
    window.location.reload();
  });
  window.addEventListener('load', () => {
    sw.register(url, { scope })
      .then((reg) => {
        const check = () => reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
        setInterval(check, CHECK_EVERY);
      })
      .catch(() => {});
  });
}
