// The closet (PLAN T2.2, STYLE.md 5.3): her avatar big on the left, a rail of category icons, a grid of big tiles.
// A tile tap changes the look at once (with a small hop); undo/redo walk the history; ✓ saves through setRecipe and
// goes back. Leaving any other way keeps the last saved look and asks nothing. The girls are early readers, so the
// screen has no words on it: icons everywhere, and every rail tap speaks the category's name. The one exception is
// the word that pops up and fades on a tap (rail name, or the piece of a wearable tab): she sees the spelling of what
// she hears.
import { useEffect, useRef, useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { getRecipe } from '../lib/profiles.js';
import { say } from '../lib/audio.js';
import { AVATAR_CANVAS, avatarLayers } from '../avatar/recipe.js';
import { AvatarImg, thumbFile } from '../components/AvatarImg.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { Icon, Twinkle } from '../components/Icon.jsx';
import { ClosetIcon } from '../components/closet/ClosetIcon.jsx';
import { CATEGORIES, isOn, itemsOf, lockOf, saveLook, tapItem, wear, wordOf } from '../components/closet/catalog.js';
import { ShopConfirm } from '../components/rewards/ShopConfirm.jsx';
import { buy, getSparkles } from '../lib/rewards.js';
import { profileStore } from '../lib/store.js';
import { play } from '../lib/sfx.js';
import { canRedo, canUndo, change, redo, startHistory, undo } from '../components/closet/history.js';
import '../styles/closet.css';

export const meta = { id: 'closet', needsProfile: true, safeForUpdate: true };

const BASE = import.meta.env.BASE_URL;
const ASPECT = AVATAR_CANVAS.width / AVATAR_CANVAS.height;
const RAIL = 88, GAP_RAIL = 8, GAP_GRID = 16, PAD_R = 24, PANEL_PAD = 16, TILE_GAP = 16, CTRL = 104;
// Where the art reaches, as shares of the canvas width (measured on every layer): hands 0.17 ... 0.82 in the rows
// beside the control column, the widest hair (wavy) 0.08 ... 0.91 higher up.
const HAND_L = 0.17, ART_R = 0.91;

/** All sizes from the screen size (one source for JS and CSS). 1280 x 800: stage 560, avatar 600, tiles 173 / 126.
 *  1024 x 768: stage 420, avatar 576, tiles 134 / 97. Her box top stays >= 12 % of her height below the screen top
 *  (the hat rises 10.4 %); her hands stay clear of the left control column (back, redo, undo, ✓) and her hair clear
 *  of the stage's right edge. */
function layout(w, h) {
  const stage = Math.round(Math.min(640, Math.max(400, 0.547 * w - 140)));
  const left = CTRL + 8, right = stage - 8;
  const size = Math.round(Math.min(h * 0.75, (right - left) / (ASPECT * (0.5 - HAND_L + ART_R - 0.5))));
  const bw = size * ASPECT;
  const lo = left + bw * (0.5 - HAND_L), hi = right - bw * (ART_R - 0.5);
  const gridW = w - stage - GAP_RAIL - RAIL - GAP_GRID - PAD_R - 2 * PANEL_PAD;
  const tile = Math.floor((gridW - 2 * TILE_GAP) / 3);     // pictures: 3 columns
  const swatch = Math.floor((gridW - 3 * TILE_GAP) / 4);   // colour circles: 4 columns
  return {
    stage,
    size,
    figX: Math.round((lo + hi) / 2),                        // her centre, midway in the room she has
    box: { swatch: { w: swatch, h: swatch }, avatar: { w: tile, h: tile }, tall: { w: tile, h: Math.round(tile * 1.3) } },
  };
}

// The tiles draw small thumbnails (avatar/thumb/, see AvatarImg `thumb`), so a pick has to bring the FULL-size layers
// of the big figure. They are fetched and decoded on pointerdown (a tap lasts ~80 ms), and the figure only swaps once
// they are decoded (never a blank layer); an item already loaded swaps in the same event. The worn items' layers load
// on open. Kept in a Map so the browser does not drop them (shortcut: never evicted; fine for ~200 files).
const full = new Map(); // file -> { done: boolean, p: Promise }
function loadFull(file) {
  let e = full.get(file);
  if (!e) {
    const img = new Image();
    img.decoding = 'async';
    img.src = BASE + file;
    e = { done: false, img };
    e.p = (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => { e.done = true; });
    full.set(file, e);
  }
  return e;
}
/** Starts loading the full layers of `look`; null when every one is already decoded, else a promise for the rest. */
function warmFull(look) {
  const pending = avatarLayers(look, look.face).map(({ file }) => loadFull(file)).filter((e) => !e.done);
  return pending.length ? Promise.all(pending.map((e) => e.p)) : null;
}
// Thumbnails of every look one tap away (the grid re-draws them all after each pick); tiny files.
const warmThumbs = new Set();
function preloadThumbs(looks) {
  for (const look of looks) {
    for (const { file } of avatarLayers(look, look.face)) {
      const t = thumbFile(file);
      if (warmThumbs.has(t)) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = BASE + t;
      warmThumbs.add(t);
    }
  }
}

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Her avatar wearing a candidate item, cropped to `crop` (canvas fractions) and centred in a `box` {w, h} tile. */
function AvatarCrop({ recipe, crop, box }) {
  const size = Math.round((box.h * 0.92) / (crop.y1 - crop.y0));
  const left = Math.round((box.w - size * ASPECT) / 2);
  const top = Math.round((box.h - (crop.y1 - crop.y0) * size) / 2 - crop.y0 * size);
  return (
    <span class="tile-pic" aria-hidden="true">
      <span class="tile-pic-at" style={{ left: `${left}px`, top: `${top}px` }}>
        <AvatarImg recipe={recipe} expr={recipe.face} size={size} title="" thumb />
      </span>
    </span>
  );
}

function Tile({ cat, id, look, selected, lock, fresh, onPick, onWarm, box }) {
  const preview = cat.preview === 'swatch'
    ? <span class={`tile-swatch swatch-${cat.field}`} style={{ background: `var(--${cat.field === 'skin' ? 'skin' : 'hair'}-${id})` }} />
    : <AvatarCrop recipe={wear(look, cat, id)} crop={cat.crop} box={box} />;
  const name = id ?? 'none';
  return (
    <li>
      <button type="button" class={`closet-tile ${selected ? 'is-selected' : ''} ${lock ? 'is-shop' : ''} ${fresh ? 'shop-fresh' : ''}`}
        aria-pressed={selected} aria-label={lock ? `${cat.say} ${name}, ${lock.price} sparkles` : `${cat.say} ${name}`}
        onPointerDown={() => { if (!lock) onWarm(id); }} onClick={() => onPick(id, lock)}>
        {preview}
        {id === null && <span class="tile-none" aria-hidden="true"><ClosetIcon name="none" size={box.w < 120 ? 30 : 40} /></span>}
        {lock && <span class="closet-price" aria-hidden="true"><Twinkle size={20} /><span>{lock.price}</span></span>}
        {selected && <Twinkle size={box.w < 120 ? 22 : 30} class="tile-twinkle" />}
      </button>
    </li>
  );
}

/** Three twinkles popping at the changed part; remounted (new key) on every change. */
function Burst({ at }) {
  return (
    <span class="closet-burst" style={{ top: `${at * 100}%` }} aria-hidden="true">
      <Twinkle size={34} class="b1" />
      <Twinkle size={26} class="b2" />
      <Twinkle size={30} class="b3" />
    </span>
  );
}

export default function Closet() {
  const nav = useNav();
  const id = nav.profileId;
  const [hist, setHist] = useState(() => startHistory(getRecipe(id)));
  const [catId, setCatId] = useState(CATEGORIES[0].id);
  const [burst, setBurst] = useState(null); // {n, at}
  const [ask, setAsk] = useState(null); // a special piece she is looking at (two-tap buy: the tile, then the tick)
  const [word, setWord] = useState(null); // {n, text}: the pop-up word; a new n restarts the animation, so words never stack
  const [fresh, setFresh] = useState(null); // the piece just bought (a small pop)
  const store = profileStore(id);
  const hop = useRef(null);
  const look = hist.present;
  const cat = CATEGORIES.find((c) => c.id === catId);
  const L = layout(window.innerWidth, window.innerHeight);
  const box = L.box[cat.preview === 'swatch' ? 'swatch' : cat.tall ? 'tall' : 'avatar'];

  const latest = useRef(0); // the newest pick; an older one still waiting for its decode must not land after it
  useEffect(() => { preloadThumbs(itemsOf(cat).map((item) => wear(look, cat, item))); }, [cat, look]);
  useEffect(() => { warmFull(look); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const bounce = (at) => {
    setBurst((b) => ({ n: (b?.n ?? 0) + 1, at }));
    if (reduceMotion() || !hop.current?.animate) return;
    // A small hop (STYLE.md 7.2, scaled down): squash, lift, land. scaleX x scaleY stays within 0.97 ... 1.03.
    hop.current.animate([
      { transform: 'none' },
      { transform: 'scale(1.05, 0.94)', offset: 0.18 },
      { transform: 'translateY(-4%) scale(0.97, 1.04)', offset: 0.48 },
      { transform: 'scale(1.03, 0.97)', offset: 0.76 },
      { transform: 'none' },
    ], { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  };

  const showWord = (text) => { if (text) setWord((w) => ({ n: (w?.n ?? 0) + 1, text })); };
  const warm = (item) => { warmFull(tapItem(look, cat, item)); };
  const pick = (item, lock) => {
    const next = tapItem(look, cat, item);
    // The word of the tile; "no pants" under a shirt puts the jeans on, so then it says what she gets.
    showWord(wordOf(cat, item === null && !lock ? next[cat.field] : item));
    if (lock) { setAsk({ item: lock, piece: item }); return; }
    const apply = () => {
      setHist((h) => change(h, next));
      bounce(cat.burst);
    };
    const wait = warmFull(next);
    if (!wait) { latest.current++; apply(); return; }
    const mine = ++latest.current;
    wait.then(() => { if (mine === latest.current) apply(); });
  };
  const step = (fn, ok) => {
    if (!ok(hist)) return;
    setHist((h) => (ok(h) ? fn(h) : h));
    bounce(0.4);
  };
  const leave = () => (nav.depth > 1 ? nav.back() : nav.reset('hub'));
  const done = () => {
    saveLook(id, look);
    leave();
  };
  // The tick of the shop card: buys the piece (rewards.buy never charges twice or below 0) and puts it on.
  const confirmBuy = () => {
    const { item, piece } = ask;
    if (getSparkles(store) < item.price) {
      say('Read more words to earn sparkles!');
      setAsk(null);
      return;
    }
    if (buy(store, item.id).ok) {
      play('gift');
      say('Yours!');
      setFresh(`${cat.field}:${piece}`);
      setAsk(null);
      pick(piece, null);
      return;
    }
    setAsk(null);
  };
  const chooseCat = (c) => {
    setCatId(c.id);
    say(c.say);
    showWord(c.say.toLowerCase()); // the word she hears is the word she sees
  };

  return (
    <main class="screen-fill closet-screen" aria-label="Closet"
      style={{ '--stage-w': `${L.stage}px`, '--av-size': `${L.size}px`, '--fig-x': `${L.figX}px`, '--tile-w': `${box.w}px`, '--tile-h': `${box.h}px` }}>
      <section class="closet-stage">
        <div class="closet-figure">
          <span class="sparkle-pad" aria-hidden="true">
            <Twinkle size={22} class="pad-t1" />
            <Twinkle size={16} class="pad-t2" />
            <Twinkle size={18} class="pad-t3" />
          </span>
          <div class="closet-hop" ref={hop}>
            <AvatarImg recipe={look} expr={look.face} size={L.size} title="You" />
          </div>
          {burst && <Burst key={burst.n} at={burst.at} />}
        </div>
        {word && <div key={word.n} class="closet-word" style={{ '--n': word.text.length }} aria-hidden="true">{word.text}</div>}

        <RoundButton class="corner-tl" icon="back" label="Back" onClick={leave} />
        <div class="closet-actions">
          <button type="button" class="round-btn" aria-label="Redo" title="Redo" disabled={!canRedo(hist)}
            onClick={() => step(redo, canRedo)}>
            <ClosetIcon name="redo" size={34} />
          </button>
          <button type="button" class="round-btn" aria-label="Undo" title="Undo" disabled={!canUndo(hist)}
            onClick={() => step(undo, canUndo)}>
            <ClosetIcon name="undo" size={34} />
          </button>
          <button type="button" class="closet-done" aria-label="Done" title="Done" onClick={done}>
            <Icon name="check" size={44} />
          </button>
        </div>
      </section>

      <nav class="closet-rail" aria-label="Closet sections">
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" class={`rail-btn ${c.id === catId ? 'is-active' : ''}`}
            aria-pressed={c.id === catId} aria-label={c.say} title={c.say} onClick={() => chooseCat(c)}>
            <ClosetIcon name={c.id} />
          </button>
        ))}
      </nav>

      <div class="closet-panel">
        <ul key={catId} class={`closet-grid grid-${cat.preview}`} role="list" aria-label={cat.say}>
          {itemsOf(cat).map((item) => {
            const lock = lockOf(store, cat, item);
            return (
              <Tile key={item ?? 'none'} cat={cat} id={item} look={look} box={box} selected={isOn(look, cat, item)}
                lock={lock} fresh={fresh === `${cat.field}:${item}`} onPick={pick} onWarm={warm} />
            );
          })}
        </ul>
      </div>
      {ask && <ShopConfirm item={ask.item} balance={getSparkles(store)} onYes={confirmBuy} onNo={() => setAsk(null)} />}
    </main>
  );
}
