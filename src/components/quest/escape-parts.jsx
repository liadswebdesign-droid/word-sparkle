// Pieces the escape-room steps share (docs/escape-quests.md): the clue note she reads (with the 3-step hint ladder
// visuals), and a finger-friendly drag that also works as tap-then-tap.
import { useMemo, useRef, useState } from 'preact/hooks';
import { useHintSteps, readAlong } from '../../games/parts.jsx';
import { ReadingText } from '../reading/ReadingText.jsx';
import { wordInfos, focusWord } from '../reading/graphemes.js';
import { soundOut } from '../reading/sounds.js';

/**
 * The hint-ladder visuals for a text she reads (a clue, a direction, a code note): step 1 glows the tricky grapheme of
 * the focus word, step 2 sounds that word out, step 3 the companion reads the whole text along, then says "Tap it!"
 * (the step itself makes the answer pulse). focus: the content's `focus` word, else the hardest word.
 */
export function useClue(item, f, { focus, onModel } = {}) {
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const [lit, setLit] = useState(null);
  const [gold, setGold] = useState([]);
  const given = focus ? infos.findIndex((w) => w.text.toLowerCase() === String(focus).toLowerCase()) : -1;
  const at = given >= 0 ? given : focusWord(infos, f.glowG);
  const fw = infos[at];
  const glowG = fw && f.glowG && fw.spans.some((s) => s.g === f.glowG) ? f.glowG : fw?.tricky;
  useHintSteps(f, {
    clear: () => { setLit(null); setGold([]); },
    sound: (alive) => soundOut(fw.text, fw.spans, { alive, onLight: (k) => setLit(k === null ? null : { word: at, span: k }) }),
    model: async (alive) => {
      await readAlong(infos.map((w) => w.text), setGold, alive);
      if (alive()) {
        onModel?.();
        f.speak('Tap it!');
      }
    },
  });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  return {
    infos,
    word: fw?.text,
    lit,
    glow: f.step === 1 && glowG ? [{ word: at, g: glowG }] : [],
    gold: done ? infos.map((_, k) => k) : gold,
  };
}

/** A note pinned in the room: what she reads to know where to go. */
export function ClueNote({ item, f, clue, isKnown, class: cls = '' }) {
  return (
    <div class={`quest-clue ${cls}`}>
      <span class="quest-clue-pin" aria-hidden="true" />
      <ReadingText text={item.text} words={item.words} stage={item.stage} size="xl" glow={clue.glow} lit={clue.lit} gold={clue.gold}
        onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'} />
    </div>
  );
}

/**
 * Drag a thing out of her bag onto something in the room; a tap without moving "picks it up" instead (tap a thing,
 * then tap where it goes). onDrop(thingId, hotspotId) fires on a drop over a hotspot ([data-hotspot]).
 * Returns { held, ghost, start(e, thingId), dropOn(hotspotId) -> bool }.
 */
export function useDragThing({ onDrop, onPick, disabled }) {
  const [held, setHeld] = useState(null);
  const [ghost, setGhost] = useState(null); // { id, x, y }
  const g = useRef(null);

  function start(e, id) {
    if (disabled) return;
    e.preventDefault();
    const el = e.currentTarget;
    try { el.setPointerCapture?.(e.pointerId); } catch { /* a synthetic pointer: moves still reach el */ }
    g.current = { id, x0: e.clientX, y0: e.clientY, moved: false };
    const move = (ev) => {
      const s = g.current;
      if (!s) return;
      if (!s.moved && Math.hypot(ev.clientX - s.x0, ev.clientY - s.y0) < 10) return;
      s.moved = true;
      setGhost({ id, x: ev.clientX, y: ev.clientY });
    };
    const up = (ev) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      const s = g.current;
      g.current = null;
      setGhost(null);
      if (!s) return;
      if (!s.moved) { // a tap: pick it up (or put it back)
        setHeld((h) => (h === id ? null : id));
        onPick?.(id);
        return;
      }
      const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-hotspot]');
      if (hit) {
        setHeld(null);
        onDrop(id, hit.dataset.hotspot, hit);
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  /** A tap on a hotspot while holding a thing drops it there. */
  function dropOn(hotspotId, el) {
    if (!held) return false;
    const id = held;
    setHeld(null);
    onDrop(id, hotspotId, el);
    return true;
  }

  return { held, ghost, start, dropOn, clear: () => setHeld(null) };
}
