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
  hat: (
    <>
      <path d="M8 21.5c0-8 3.4-14 8-14s8 6 8 14" fill="var(--c-petal-200)" {...LINE} />
      <path d="M3.5 22.5c4.2 2.4 20.8 2.4 25 0-4.2-2.6-20.8-2.6-25 0z" fill="var(--c-petal-200)" {...LINE} />
      <path d="M9.4 17.6c4.4 1.4 8.8 1.4 13.2 0" fill="none" {...LINE} stroke="var(--c-wand)" />
    </>
  ),
  glasses: (
    <>
      <circle cx="9.5" cy="17" r="5.6" fill="var(--c-sky-100)" {...LINE} />
      <circle cx="22.5" cy="17" r="5.6" fill="var(--c-sky-100)" {...LINE} />
      <path d="M15.1 16.2c.6-.8 1.2-.8 1.8 0M3.9 15.5 2.5 12.5M28.1 15.5l1.4-3" fill="none" {...LINE} />
    </>
  ),
  vest: (
    <>
      <path d="M11.5 4.5 7 9v18.5h7.5L16 14l1.5 13.5H25V9l-4.5-4.5c-.6 3.6-2.2 5.6-4.5 5.6s-3.9-2-4.5-5.6z" fill="var(--c-mint-100)" {...LINE} />
      <circle cx="19.4" cy="19" r="1.3" fill="currentColor" />
      <circle cx="19.4" cy="23.4" r="1.3" fill="currentColor" />
    </>
  ),
  top: (
    <>
      <path d="M11 5 3.5 9.5l2.7 6.3 3.3-1.4V27.5h13V14.4l3.3 1.4 2.7-6.3L21 5c-.8 2-2.6 3-5 3s-4.2-1-5-3z" fill="var(--c-sky-100)" {...LINE} />
      <path d="M9.8 18h12.4M9.8 22.6h12.4" fill="none" {...LINE} />
    </>
  ),
  pants: (
    <>
      <path d="M8.5 4.5h15l2 23h-6.4L16 13l-3.1 14.5H6.5z" fill="var(--c-sky-300)" {...LINE} />
      <path d="M8.5 9h15" fill="none" {...LINE} />
    </>
  ),
  shoes: (
    <>
      <path d="M4.5 13.5v9.5h23c0-3.6-2.6-5.4-6.4-6.2-3.2-.7-5.4-2-6.6-4.8-2.6 1.6-6.4 2-10 1.5z" fill="var(--c-petal-200)" {...LINE} />
      <path d="M4.5 23h23v2.5h-23z" fill="var(--c-cloud)" {...LINE} />
      <path d="M12 16.4l2-1.6M15 18.4l2-1.6" fill="none" {...LINE} />
    </>
  ),
  necklace: (
    <>
      <path d="M6 5.5c0 8 4.4 13.5 10 13.5S26 13.5 26 5.5" fill="none" {...LINE} />
      <path d="M16 19.5c-2.6-2.6-6.2-.4-4.6 2.8 1 2 4.6 4.6 4.6 4.6s3.6-2.6 4.6-4.6c1.6-3.2-2-5.4-4.6-2.8z" fill="var(--c-petal-200)" {...LINE} />
    </>
  ),
  bracelets: (
    <>
      <ellipse cx="16" cy="16" rx="11" ry="6.5" fill="none" {...LINE} stroke-width="4.4" stroke="var(--c-lilac-300)" />
      <ellipse cx="16" cy="16" rx="11" ry="6.5" fill="none" {...LINE} />
      <circle cx="16" cy="22.5" r="2.6" fill="var(--c-petal-200)" {...LINE} />
    </>
  ),
  none: (
    <>
      <circle cx="16" cy="16" r="11.5" fill="var(--c-cloud)" {...LINE} />
      <path d="M8 24 24 8" fill="none" {...LINE} />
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
