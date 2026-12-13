// Undo/redo for the closet: an immutable {past, present, future} stack of looks. A change that equals the present
// look is not a step (tapping the selected tile twice leaves nothing to undo). Unbounded on purpose: a closet visit
// is a few dozen taps.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const startHistory = (present) => ({ past: [], present, future: [] });

export function change(h, next) {
  if (same(h.present, next)) return h;
  return { past: [...h.past, h.present], present: next, future: [] };
}

export function undo(h) {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h) {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

export const canUndo = (h) => h.past.length > 0;
export const canRedo = (h) => h.future.length > 0;
