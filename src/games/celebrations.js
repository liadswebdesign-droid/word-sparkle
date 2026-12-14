// The six success celebrations and the sound that goes with each. Kept apart from GameFrame.jsx so it can be tested.
export const CELEBRATIONS = ['burst', 'confetti', 'wave', 'hop', 'dash', 'pop'];
/** celebration kind -> sfx.js sound name (one matching sound each) */
export const CELEBRATION_SOUND = { burst: 'burst', confetti: 'confetti', wave: 'wave', hop: 'hop', dash: 'dash', pop: 'pop' };

let last = null;
/** A celebration, never the one shown last time. */
export function pickCelebration(random = Math.random) {
  const options = CELEBRATIONS.filter((c) => c !== last);
  last = options[Math.floor(random() * options.length)];
  return last;
}
export const resetCelebrations = () => { last = null; };
