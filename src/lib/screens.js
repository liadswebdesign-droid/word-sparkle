// The screen registry: every src/screens/*.jsx, found at build time. Imported by App.jsx only (see lib/nav.js).
import { buildRegistry } from './nav.js';

export const SCREENS = buildRegistry(import.meta.glob('../screens/*.jsx', { eager: true }));
export const hasScreen = (id) => Object.hasOwn(SCREENS, id);
