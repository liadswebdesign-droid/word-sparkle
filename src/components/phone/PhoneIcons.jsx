// The six home-screen app icons (STYLE.md 5.4): chunky, plum-lined, drawn on a 64 grid. Decorative; the tile carries
// the label (also spoken on tap) so a child who cannot read it yet is not stuck.
const S = { stroke: 'var(--c-line)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };

const ICONS = {
  messages: (
    <>
      <path d="M10 14a8 8 0 0 1 8-8h28a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H30l-12 10v-10h0a8 8 0 0 1-8-8z" fill="var(--c-cloud)" {...S} />
      <circle cx="22" cy="24" r="3.2" fill="var(--c-wand)" />
      <circle cx="32" cy="24" r="3.2" fill="var(--c-wand)" />
      <circle cx="42" cy="24" r="3.2" fill="var(--c-wand)" />
    </>
  ),
  quests: (
    <>
      <path d="M32 6 39 22l17 2-13 11 4 17-15-9-15 9 4-17L8 24l17-2z" fill="var(--c-gold)" {...S} />
      <path d="M32 18v10" stroke="var(--c-cloud)" stroke-width="4" stroke-linecap="round" />
    </>
  ),
  map: (
    <>
      <path d="M6 14l16-6 20 6 16-6v36l-16 6-20-6-16 6z" fill="var(--c-cloud)" {...S} />
      <path d="M22 8v36M42 14v36" {...S} stroke-width="3" />
      <path d="M32 22c-5 0-8 3.6-8 8 0 5 8 13 8 13s8-8 8-13c0-4.4-3-8-8-8z" fill="var(--c-berry)" {...S} stroke-width="3.5" />
      <circle cx="32" cy="30" r="2.8" fill="var(--c-cloud)" />
    </>
  ),
  closet: (
    <>
      <path d="M26 14a6 6 0 1 1 6 6v5" fill="none" {...S} />
      <path d="M32 25 8 42c-2 1.5-1 5 2 5h44c3 0 4-3.5 2-5z" fill="var(--c-cloud)" {...S} />
      <path d="M18 40l14-9 14 9" fill="none" stroke="var(--c-wand)" stroke-width="3.5" stroke-linecap="round" />
    </>
  ),
  // two letter tiles and a flower: the word games
  games: (
    <>
      <rect x="6" y="26" width="25" height="27" rx="7" fill="var(--c-cloud)" {...S} />
      <rect x="33" y="26" width="25" height="27" rx="7" fill="var(--c-petal-200)" {...S} />
      <path d="M23 35v11M23 40.500a4.600 4.600 0 1 0 0 .100" fill="none" stroke="var(--c-wand-deep)" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M41 33v13M41 41.500a4.400 4.400 0 1 1 0 .100" fill="none" stroke="var(--c-wand-deep)" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round" />
      <g fill="var(--c-lilac-300)" {...S} stroke-width="3">
        <circle cx="32" cy="7.500" r="4.600" /><circle cx="38.500" cy="12.200" r="4.600" /><circle cx="36" cy="19.600" r="4.600" /><circle cx="28" cy="19.600" r="4.600" /><circle cx="25.500" cy="12.200" r="4.600" />
      </g>
      <circle cx="32" cy="13.800" r="3.800" fill="var(--c-cloud)" {...S} stroke-width="3" />
    </>
  ),
  friends: (
    <>
      <circle cx="22" cy="26" r="11" fill="var(--c-peach-100)" {...S} />
      <circle cx="42" cy="26" r="11" fill="var(--c-cloud)" {...S} />
      <circle cx="18.5" cy="25" r="1.8" fill="var(--c-line)" />
      <circle cx="26" cy="25" r="1.8" fill="var(--c-line)" />
      <circle cx="38" cy="25" r="1.8" fill="var(--c-line)" />
      <circle cx="45.5" cy="25" r="1.8" fill="var(--c-line)" />
      <path d="M19 31q3 3 6 0M39 31q3 3 6 0" fill="none" {...S} stroke-width="3" />
      <path d="M32 58c-9-6-13-11-13-15a6.5 6.5 0 0 1 13-1 6.5 6.5 0 0 1 13 1c0 4-4 9-13 15z" fill="var(--c-berry)" {...S} stroke-width="3.5" />
    </>
  ),
};

export function AppIcon({ name, size = 88 }) {
  return (
    <svg class="app-icon" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}

/** A speaker for tap-to-hear (drawn, never an emoji). */
export function Speaker({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3.5"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path d="M5 12h5l7-6v20l-7-6H5z" fill="currentColor" />
      <path d="M22 11c2.5 2.7 2.5 7.3 0 10M26 7c4.6 5.3 4.6 12.7 0 18" />
    </svg>
  );
}

/** The "hmm?" bubble face: three thinking dots. */
export function Thinking({ size = 44 }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 44 22" aria-hidden="true" focusable="false">
      <circle cx="8" cy="11" r="5" fill="var(--c-wand)" />
      <circle cx="22" cy="11" r="5" fill="var(--c-wand)" />
      <circle cx="36" cy="11" r="5" fill="var(--c-wand)" />
    </svg>
  );
}
