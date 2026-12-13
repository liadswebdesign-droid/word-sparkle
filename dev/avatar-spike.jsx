// Dev-only avatar spike page (T1.2 route A). Not part of the production build: vite builds index.html only.
// Views: ?view=grid (1280x800), ?view=expr, ?view=hero, ?view=all (every skin x hair x outfit), default = all + swapper.
import { render } from 'preact';
import { useState } from 'preact/hooks';
import '@fontsource/fredoka/latin-600.css';
import '../src/styles/tokens.css';
import { Avatar } from '../src/components/Avatar.jsx';
import { EXPRESSIONS } from '../src/avatar/parts/expressions.js';
import { EYE_COLORS, EYE_STYLES } from '../src/avatar/parts/eyes.js';
import { HAIR_COLORS, HAIRS } from '../src/avatar/parts/hair.js';
import { OUTFITS } from '../src/avatar/parts/outfits.js';
import { defaultRecipe, SKINS } from '../src/avatar/recipe.js';

const SPIKE_SKINS = ['caramel', 'pearl', 'espresso'];
const make = (skin, hair, outfit, hairColor, eyes = 'round-brown') => ({ ...defaultRecipe, skin, hair, hairColor, eyes, ...pickOutfit(outfit) });
const pickOutfit = (id) => { const { top, bottom, shoes } = OUTFITS[id]; return { top, bottom, shoes }; };

// 14 mixed combos: every skin with every hairstyle and every outfit, hair colours incl. unicorn swirl.
const GRID = [
  make('caramel', 'wavy', 'popstar', 'unicorn', 'lashes-violet'),
  make('pearl', 'buns', 'cosy', 'ginger', 'round-green'),
  make('espresso', 'bob', 'unicorn', 'lilac', 'round-brown'),
  make('caramel', 'buns', 'unicorn', 'licorice', 'lashes-brown'),
  make('pearl', 'bob', 'popstar', 'butter', 'round-blue'),
  make('espresso', 'wavy', 'cosy', 'chocolate', 'lashes-hazel'),
  make('caramel', 'bob', 'cosy', 'mint', 'round-starlight'),
  make('pearl', 'wavy', 'unicorn', 'platinum', 'lashes-grey'),
  make('espresso', 'buns', 'popstar', 'bubblegum', 'round-violet'),
  make('caramel', 'wavy', 'unicorn', 'chestnut', 'round-hazel'),
  make('pearl', 'buns', 'popstar', 'sky', 'lashes-blue'),
  make('espresso', 'bob', 'cosy', 'sorbet', 'lashes-starlight'),
  make('espresso', 'wavy', 'popstar', 'unicorn', 'round-brown'),
  make('pearl', 'bob', 'unicorn', 'unicorn', 'lashes-violet'),
];
const HERO = make('caramel', 'wavy', 'popstar', 'unicorn', 'lashes-violet');
const EXPR_MODEL = make('espresso', 'buns', 'unicorn', 'bubblegum', 'round-brown');

const css = `
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--c-marshmallow); color: var(--c-ink); font-family: var(--font-ui); }
  .cap { font-size: 20px; font-weight: 600; color: var(--c-ink-soft); text-align: center; margin: 0; }
  .row { display: flex; justify-content: center; align-items: flex-end; }
  .cell { display: flex; flex-direction: column; align-items: center; }
  .pad { position: relative; display: flex; justify-content: center; }
  .pad::before { content: ''; position: absolute; bottom: 2%; width: 72%; height: 7%; border-radius: 50%; background: var(--c-lilac-200); }
  .pad .avatar { position: relative; }
  .face { overflow: hidden; display: flex; justify-content: center; }
  .chips { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
  .chip { min-height: 56px; min-width: 120px; padding: 0 20px; border: 0; border-radius: 999px; font: 600 22px var(--font-ui);
    background: var(--c-cloud); color: var(--c-ink); box-shadow: var(--sh-lip-lilac); cursor: pointer; }
  .chip:active { transform: translateY(3px); box-shadow: 0 2px 0 var(--c-lilac-300); }
  h2 { font-size: 32px; color: var(--c-wand-deep); margin: 32px 0 8px; text-align: center; }
`;

function Grid() {
  return (
    <div style="width:1280px;height:800px;padding:14px 10px;display:flex;flex-direction:column;justify-content:space-around;background:var(--c-petal-100)">
      {[GRID.slice(0, 7), GRID.slice(7)].map((row) => (
        <div class="row">
          {row.map((r) => (
            <div class="cell" style="width:180px"><div class="pad" style="width:180px"><Avatar recipe={r} size={372} /></div></div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Expressions() {
  return (
    <div style="width:1280px;height:800px;padding:22px 0;background:var(--c-lilac-100)">
      <div class="row">
        {EXPRESSIONS.map((e) => (
          <div class="cell" style="width:256px">
            <div class="face" style="width:256px;height:318px">
              <div style="margin-top:-4px"><Avatar recipe={EXPR_MODEL} expr={e} size={456} /></div>
            </div>
            <p class="cap">{e}</p>
          </div>
        ))}
      </div>
      <div class="row" style="margin-top:22px">
        {EXPRESSIONS.map((e) => (
          <div class="cell" style="width:256px">
            <div class="face" style="width:256px;height:318px">
              <div style="margin-top:-4px"><Avatar recipe={GRID[4]} expr={e} size={456} /></div>
            </div>
            <p class="cap">{e}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// The closet's sparkle pad (STYLE.md §5.3): a Lilac 200 ellipse 300 x 48 with three gold twinkles on its rim.
function SparklePad({ width = 300 }) {
  const tw = (x, y, r) => `M${x},${y - r}Q${x + r * 0.24},${y - r * 0.24} ${x + r},${y}Q${x + r * 0.24},${y + r * 0.24} ${x},${y + r}Q${x - r * 0.24},${y + r * 0.24} ${x - r},${y}Q${x - r * 0.24},${y - r * 0.24} ${x},${y - r}Z`;
  return (
    <svg viewBox="0 0 320 70" width={width * 320 / 300} style="position:absolute;bottom:-14px;left:50%;transform:translateX(-50%)">
      <ellipse cx="160" cy="38" rx="150" ry="24" style="fill:var(--c-lilac-200)" />
      {[[30, 30, 10], [292, 34, 12], [210, 62, 8]].map(([x, y, r]) => (
        <path d={tw(x, y, r)} style="fill:var(--c-gold);stroke:var(--c-gold-deep);stroke-width:2.5px;stroke-linejoin:round" />
      ))}
    </svg>
  );
}

function Hero() {
  return (
    <div style="width:560px;height:700px;display:flex;align-items:flex-start;justify-content:center;padding-top:16px;background:var(--c-petal-100)">
      <div style="position:relative"><SparklePad /><div style="position:relative"><Avatar recipe={HERO} size={640} /></div></div>
    </div>
  );
}

function All() {
  const all = [];
  for (const skin of SPIKE_SKINS) for (const hair of Object.keys(HAIRS)) for (const outfit of Object.keys(OUTFITS)) {
    all.push(make(skin, hair, outfit, HAIR_COLORS[all.length % HAIR_COLORS.length], `${EYE_STYLES[all.length % 2]}-${EYE_COLORS[all.length % EYE_COLORS.length]}`));
  }
  return (
    <div style="width:1760px;padding:10px;display:grid;grid-template-columns:repeat(9,192px);gap:0;background:var(--c-cream)">
      {all.map((r) => <div class="cell"><Avatar recipe={r} size={310} /><p class="cap" style="font-size:14px">{r.skin}, {r.hair}, {r.top}</p></div>)}
    </div>
  );
}

const cycle = (list, v) => list[(list.indexOf(v) + 1) % list.length];

function Swapper() {
  const [r, setR] = useState(HERO);
  const [expr, setExpr] = useState('happy');
  const outfitOf = Object.keys(OUTFITS).find((k) => OUTFITS[k].top === r.top) || 'popstar';
  const set = (patch) => setR({ ...r, ...patch });
  return (
    <div style="display:flex;gap:32px;align-items:center;justify-content:center;padding:24px">
      <div class="pad"><Avatar recipe={r} expr={expr} size={560} /></div>
      <div style="display:flex;flex-direction:column;gap:16px;max-width:520px">
        <div class="chips">
          <button class="chip" onClick={() => set({ skin: cycle(SKINS, r.skin) })}>Skin: {r.skin}</button>
          <button class="chip" onClick={() => set({ hair: cycle(Object.keys(HAIRS), r.hair) })}>Hair: {HAIRS[r.hair].label}</button>
          <button class="chip" onClick={() => set({ hairColor: cycle(HAIR_COLORS, r.hairColor) })}>Colour: {r.hairColor}</button>
          <button class="chip" onClick={() => set(pickOutfit(cycle(Object.keys(OUTFITS), outfitOf)))}>Outfit: {OUTFITS[outfitOf].label}</button>
          <button class="chip" onClick={() => { const [s, c] = r.eyes.split('-'); set({ eyes: `${s}-${cycle(EYE_COLORS, c)}` }); }}>Eyes: {r.eyes.split('-')[1]}</button>
          <button class="chip" onClick={() => { const [s, c] = r.eyes.split('-'); set({ eyes: `${cycle(EYE_STYLES, s)}-${c}` }); }}>Lashes: {r.eyes.startsWith('lashes') ? 'on' : 'off'}</button>
          <button class="chip" onClick={() => setExpr(cycle(EXPRESSIONS, expr))}>Face: {expr}</button>
        </div>
        <pre style="font-size:14px;white-space:pre-wrap;color:var(--c-ink-soft)">{JSON.stringify(r)}</pre>
      </div>
    </div>
  );
}

function Small() {
  return (
    <div style="padding:16px;display:flex;gap:8px;align-items:flex-end;background:var(--c-cream)">
      {GRID.slice(0, 7).map((r) => <Avatar recipe={r} size={150} />)}
      {GRID.slice(0, 4).map((r) => <Avatar recipe={r} size={96} />)}
    </div>
  );
}

function Page() {
  const view = new URLSearchParams(location.search).get('view');
  return (
    <>
      <style>{css}</style>
      {view === 'grid' && <Grid />}
      {view === 'expr' && <Expressions />}
      {view === 'hero' && <Hero />}
      {view === 'all' && <All />}
      {view === 'small' && <Small />}
      {!view && (
        <>
          <h2>Tap to change</h2>
          <Swapper />
          <h2>Mix and match</h2>
          <Grid />
          <h2>Faces</h2>
          <Expressions />
          <h2>Every skin, hair and outfit</h2>
          <All />
        </>
      )}
    </>
  );
}

render(<Page />, document.getElementById('app'));
