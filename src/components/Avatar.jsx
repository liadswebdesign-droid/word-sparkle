// <Avatar recipe={...} expr="happy" size={px} />: one inline SVG, 13 layers in STYLE.md §3.3 order, recoloured
// through the --av-* variables. `size` is the drawn height in px. Unknown part ids fall back to the defaults.
import { useId } from 'preact/hooks';
import '../avatar/avatar.css';
import { Body } from '../avatar/parts/body.js';
import { Face } from '../avatar/parts/expressions.js';
import { HAIRS, TWO_TONE } from '../avatar/parts/hair.js';
import { BOTTOMS, SHOES, TOPS } from '../avatar/parts/outfits.js';
import { normalizeRecipe, splitEyes } from '../avatar/recipe.js';

const W = 512, H = 768;
// The image avatar the app draws is components/AvatarImg.jsx (it takes `blink`); the event -> expression table is shared.
export { EXPRESSIONS, exprFor } from '../avatar/expr.js';

function colourVars(r, size) {
  const [hair, hair2] = TWO_TONE[r.hairColor] || [r.hairColor];
  const vars = {
    '--av-skin': `var(--skin-${r.skin})`,
    '--av-hair': `var(--hair-${hair})`,
    '--av-eyes': `var(--eye-${splitEyes(r.eyes).color})`,
    '--av-top': TOPS[r.top].color,
    '--av-bottom': BOTTOMS[r.bottom].color,
    '--av-shoes': SHOES[r.shoes].color,
  };
  if (hair2) vars['--av-hair-2'] = `var(--hair-${hair2})`;
  if (size && size < 200) vars['--av-line-w'] = '12';
  return vars;
}

export function Avatar({ recipe, expr = 'happy', size = 600, class: cls = '', title }) {
  const r = normalizeRecipe(recipe);
  const uid = 'av' + useId().replace(/[^a-zA-Z0-9]/g, '_');
  const ctx = { id: (key) => `${uid}-${key}` };
  const hair = HAIRS[r.hair];
  const top = TOPS[r.top];
  const layer = (name, content) => <g data-layer={name}>{content}</g>;
  return (
    <svg
      class={`avatar ${cls}`}
      viewBox={`0 0 ${W} ${H}`}
      width={Math.round((size * W) / H)}
      height={size}
      style={colourVars(r, size)}
      role="img"
      aria-label={title || 'avatar'}
    >
      {layer('ground', <ellipse cx="256" cy="740" rx="120" ry="14" style="fill:var(--sh-contact)" />)}
      {layer('acc-back', null)}
      {layer('hair-back', hair.back(ctx))}
      {layer('body', Body(ctx))}
      {layer('bottom', top.dress ? null : BOTTOMS[r.bottom].draw(ctx))}
      {layer('top', top.draw(ctx))}
      {layer('acc-neck', null)}
      {layer('shoes', SHOES[r.shoes].draw(ctx))}
      {layer('face', Face(ctx, splitEyes(r.eyes).style, expr))}
      {layer('acc-face', null)}
      {layer('hair-front', hair.front(ctx))}
      {layer('hat', null)}
      {layer('acc-held', null)}
    </svg>
  );
}
