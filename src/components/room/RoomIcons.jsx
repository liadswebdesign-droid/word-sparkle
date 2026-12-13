// Icons for decorating, drawn like components/Icon.jsx (32 px grid, 4 px rounded strokes, currentColor) so the
// shared Icon.jsx stays untouched. Decorative: the button around carries the label.
const PATHS = {
  // A sofa: back, seat, two arms and feet.
  sofa: (
    <>
      <path d="M8 14v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2" />
      <path d="M5 14a2.5 2.5 0 0 1 2.5 2.5V19h17v-2.5A2.5 2.5 0 0 1 27 14v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
      <path d="M9 24v2M23 24v2" />
    </>
  ),
  // Two facing triangles with a mirror line: flip.
  flip: (
    <>
      <path d="M16 5v22" stroke-dasharray="2 4" />
      <path d="M12 10 4 22h8z" />
      <path d="M20 10l8 12h-8z" />
    </>
  ),
  // An open box with an arrow going in: back to the drawer.
  tray: (
    <>
      <path d="M5 17v8a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2v-8" />
      <path d="M16 4v14M10.5 12.5 16 18l5.5-5.5" />
    </>
  ),
  undo: <path d="M12 8 6 14l6 6M7 14h12a6 6 0 0 1 0 12h-4" />,
};

export function RoomIcon({ name, size = 32 }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor"
      stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
