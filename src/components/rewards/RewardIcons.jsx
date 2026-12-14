// Icons for the reward buttons, drawn like components/Icon.jsx (32 px grid, 4 px rounded strokes, currentColor).
// Decorative: the button around them carries the label.
const PATHS = {
  // A folded town map with a route and a pin.
  map: (
    <>
      <path d="M4 8.5 11 6l10 3 7-2.5v17L21 26l-10-3-7 2.5z" />
      <path d="M11 6v17M21 9v17" />
    </>
  ),
  // A flower: four round petals around a middle, a stem and a leaf.
  flower: (
    <g stroke-width="3">
      <circle cx="16" cy="11" r="2.6" />
      <circle cx="16" cy="5.2" r="3.6" />
      <circle cx="21.8" cy="11" r="3.6" />
      <circle cx="16" cy="16.8" r="3.6" />
      <circle cx="10.2" cy="11" r="3.6" />
      <path d="M16 20.5V29M16 26c3.2 0 5.4-1.2 6.6-3.6" />
    </g>
  ),
  // An open spell book with a small twinkle above it.
  book: (
    <g stroke-width="3">
      <path d="M3.5 13c4.2-1.8 8.4-1.4 12.5 1.6 4.100-3 8.300-3.400 12.500-1.600v13.500c-4.200-1.800-8.400-1.400-12.500 1.600-4.100-3-8.300-3.400-12.500-1.600z" />
      <path d="M16 14.600v13" />
      <path d="M16 1.500c.4 2.300 1.400 3.300 3.700 3.700-2.300.4-3.300 1.400-3.700 3.700-.4-2.300-1.400-3.300-3.700-3.700 2.300-.4 3.300-1.400 3.700-3.700z" />
    </g>
  ),
  // A wall with a window: the room backdrop tab.
  wall: (
    <>
      <rect x="4.5" y="5" width="23" height="17" rx="3" />
      <rect x="10" y="9.5" width="7" height="7" rx="1.5" />
      <path d="M4.5 22v4.5h23V22M21 12h3.5" />
    </>
  ),
};

export function RewardIcon({ name, size = 32 }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor"
      stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
