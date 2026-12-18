// The adventure's door: the chapter (adventure/Chapter.jsx with its world, spell book and styles) is its own chunk, so the
// app does not carry it before she opens it. It is precached like everything else and works offline.
import { useEffect, useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';

export const meta = { id: 'adventure', needsProfile: true, timed: true, safeForUpdate: false };

const load = () => import('../adventure/Chapter.jsx').then((m) => m.default);
const AGAIN_MS = 1200;

export default function Adventure(props) {
  const nav = useNav();
  const [Chapter, setChapter] = useState(null);
  useEffect(() => {
    let live = true;
    load()
      .catch(() => new Promise((r) => setTimeout(r, AGAIN_MS)).then(load)) // once more, then back to where she was
      .then((C) => live && setChapter(() => C), () => live && nav.back());
    return () => { live = false; };
  }, []);
  return Chapter ? <Chapter {...props} /> : <main class="screen-fill" style={{ background: 'radial-gradient(#fff, #F6EDFF)' }} aria-busy="true" />;
}
