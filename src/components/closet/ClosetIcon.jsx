// Closet icons on the 32 x 32 grid of components/Icon.jsx: rounded strokes in currentColor, with small pastel fills
// so an early reader can tell the categories apart by picture alone. Decorative: the button carries the label.
const LINE = { stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

const DRAW = {
  skin: (
    <>
      <circle cx="11" cy="12" r="6" fill="var(--skin-pearl)" {...LINE} />
      <circle cx="21" cy="12" r="6" fill="var(--skin-caramel)" {...LINE} />
      <circle cx="16" cy="21.5" r="6" fill="var(--skin-espresso)" {...LINE} />
    </>
  ),
  hair: (
    <>
      <path d="M6.5 27c-2.2-6-2.4-11.5-.2-15.6a10.2 10.2 0 0 1 19.4 0c2.2 4.1 2 9.6-.2 15.6" fill="var(--c-lilac-200)" {...LINE} />
      <circle cx="16" cy="18" r="6.6" fill="var(--c-cloud)" {...LINE} />
      <path d="M9.6 14.6c4.6.4 8.6-1.2 10.8-4.8 1 2.2 2.2 3.6 3.2 4.6" fill="none" {...LINE} />
    </>
  ),
  hairColor: (
    <>
      <defs>
        <linearGradient id="closet-swirl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.25" style={{ stopColor: 'var(--hair-bubblegum)' }} />
          <stop offset="0.85" style={{ stopColor: 'var(--hair-sky)' }} />
        </linearGradient>
      </defs>
      <path d="M16 3.5c-4.4 6.4-9.2 10.8-9.2 16.4a9.2 9.2 0 0 0 18.4 0C25.2 14.3 20.4 9.9 16 3.5z" fill="url(#closet-swirl)" {...LINE} />
      <path d="M11.8 19.6a4.4 4.4 0 0 0 2.6 4.4" fill="none" {...LINE} stroke="var(--c-cloud)" />
    </>
  ),
  outfit: (
    <>
      <path d="M12.2 4.5 13.6 9h4.8l1.4-4.5M13.6 9l-1.2 4.4L6 27.5h20l-6.4-14.1L18.4 9" fill="var(--c-petal-200)" {...LINE} />
      <path d="M12.4 13.4h7.2" fill="none" {...LINE} />
    </>
  ),
  face: (
    <>
      <circle cx="16" cy="16" r="12" fill="var(--c-lemon-100)" {...LINE} />
      <circle cx="11.8" cy="13.6" r="1.9" fill="currentColor" />
      <circle cx="20.2" cy="13.6" r="1.9" fill="currentColor" />
      <path d="M10.8 19c2.9 3.4 7.5 3.4 10.4 0" fill="none" {...LINE} />
    </>
  ),
  undo: <path d="M11 6.5 4.8 12.7l6.2 6.2M4.8 12.7h14a7 7 0 0 1 0 14h-4" fill="none" {...LINE} stroke-width="4" />,
  redo: <path d="M21 6.5l6.2 6.2-6.2 6.2M27.2 12.7h-14a7 7 0 0 0 0 14h4" fill="none" {...LINE} stroke-width="4" />,
};

export function ClosetIcon({ name, size = 40 }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {DRAW[name]}
    </svg>
  );
}
