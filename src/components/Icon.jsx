// Chunky UI icons (STYLE.md 5.1): 32 px, rounded 4 px strokes in currentColor, drawn on a 32 x 32 grid.
// Decorative by default (aria-hidden); the button around an icon carries the label.
const PATHS = {
  back: <path d="M19 7 10 16l9 9M11 16h13" />,
  plus: <path d="M16 7v18M7 16h18" />,
  close: <path d="M9 9l14 14M23 9 9 23" />,
  check: <path d="M7 17l6 6L25 10" />,
  erase: (
    <>
      <path d="M11 8h15v16H11l-7-8z" />
      <path d="M15 12.5l7 7M22 12.5l-7 7" />
    </>
  ),
  hanger: (
    <>
      <path d="M13 9.5a3 3 0 1 1 3 3v3" />
      <path d="M16 15.5 4.5 23.5h23z" />
    </>
  ),
  // Grown-ups: a gear, read by adults as "settings"; children have no reason to tap it.
  gear: (
    <>
      <circle cx="16" cy="16" r="4.5" />
      <path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.5 7.5l2.8 2.8M21.7 21.7l2.8 2.8M7.5 24.5l2.8-2.8M21.7 10.3l2.8-2.8" />
    </>
  ),
  moon: <path d="M21 5a11 11 0 1 0 6 18A9 9 0 0 1 21 5z" />,
  // T5.2 live play: a door (visit, come in), a house (go home), a gift, a paper plane (send), an open hand (not now)
  door: (
    <>
      <rect x="8" y="4" width="16" height="24" rx="3" />
      <path d="M19.5 15.5v2" />
    </>
  ),
  house: (
    <>
      <path d="M4.5 15 16 5l11.5 10" />
      <path d="M8 12.5V27h16V12.5" />
      <path d="M13.5 27v-6.5h5V27" />
    </>
  ),
  gift: (
    <>
      <rect x="5.5" y="13" width="21" height="14" rx="3" />
      <path d="M4 13h24M16 13v14" />
      <path d="M16 12.5c-2.5-5.5-8.5-5.5-7.5-2 .8 2.6 4.5 2 7.5 2zM16 12.5c2.5-5.5 8.5-5.5 7.5-2-.8 2.6-4.5 2-7.5 2z" />
    </>
  ),
  send: (
    <>
      <path d="M4.5 15.5 27 6l-7 21-5-8.5z" />
      <path d="M15 18.5 27 6" />
    </>
  ),
  hand: <path d="M10 17V9.5a2 2 0 0 1 4 0V15m0-.5V7a2 2 0 0 1 4 0v7.5m0-.5V8.5a2 2 0 0 1 4 0V19c0 5.5-3.5 8.5-8 8.5-3.5 0-5.5-2-7.5-5.5l-2.5-4.5a2 2 0 0 1 3.4-2.1L10 17" />,
};

export function Icon({ name, size = 32, class: cls = '' }) {
  return (
    <svg class={`icon ${cls}`} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor"
      stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}

/** The gold four-point twinkle (the reading-magic signature), filled. */
export function Twinkle({ size = 32, class: cls = '' }) {
  return (
    <svg class={`twinkle ${cls}`} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M16 2c1.2 7.4 6.6 12.8 14 14-7.4 1.2-12.8 6.6-14 14-1.2-7.4-6.6-12.8-14-14C9.4 14.8 14.8 9.4 16 2z"
        fill="var(--c-gold)" stroke="var(--c-line)" stroke-width="2.5" stroke-linejoin="round" />
    </svg>
  );
}
