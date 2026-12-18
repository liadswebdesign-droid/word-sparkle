// Dev-only page (not in the build): play every mini-game with the fixtures in src/games/fixtures.json.
//   /dev/games.html?item=fx-trap-saw            one item
//   &do=wrong,wrong,wrong   autoplay: wrong / right picks, in order (QA screenshots of each hint step); a typed item
//                           (lib/typed.js) is typed on its keys, wrong = its last letter is another one
//   /dev/games.html?play=1[&fresh=1]           the real Play loop over the fixtures (fake nav, dev profile)
import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import '@fontsource/andika/latin-400.css';
import '@fontsource/fredoka/latin-600.css';
import '../src/styles/app.css';
import fixtures from '../src/games/fixtures.json';
import content from '../src/gen/content.json';
import { GAMES } from '../src/games/index.js';
import { PlayerContext } from '../src/games/GameFrame.jsx';
import { isTyped, typedPart } from '../src/lib/typed.js';
import { chainStep } from '../src/games/Chain.jsx';
import { defaultRecipeV2 } from '../src/avatar/recipe.js';
import { NavContext } from '../src/lib/nav.js';
import { store } from '../src/lib/store.js';
import Play from '../src/screens/Play.jsx';

const q = new URLSearchParams(location.search);
// ?src=gen plays the real build (src/gen/content.json) instead of the fixtures; placement probes are left out
const ITEMS = q.get('src') === 'gen' ? content.items.filter((it) => !it.placement && GAMES[it.game]) : fixtures.items;
const DEV_ID = 'dev-games';
const player = { recipe: { ...defaultRecipeV2, outfit: 'witch' }, isKnown: (w) => w === 'red', isReal: () => false };

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(cond, ms = 8000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) return false;
    await pause(50);
  }
  return true;
}
const frame = () => document.querySelector('.game-frame');
const playing = () => frame()?.classList.contains('is-play');

/** The data-choice of the right answer for an item (scramble and joke are handled separately). */
function rightKey(item, round) {
  if (item.game === 'read-pick') return item.questions?.[round].picture ?? item.picture;
  if (item.game === 'silly') return String(item.silly);
  if (item.game === 'chain') return chainStep(item.words[round], item.words[round + 1], item.wordGraphemes?.[round]).to;
  return item.answer;
}

/** Types a right or a wrong word into the open slots and presses the check key. */
async function typeIt(item, right) {
  const press = (k) => document.querySelector(`[data-key="${CSS.escape(k)}"]`).click();
  await until(() => !document.querySelector('.typing-slot.is-model'));
  const word = typedPart(item.answer).toLowerCase().replace(/ /g, '');
  const want = right ? word : word.slice(0, -1) + 'q';
  const here = [...document.querySelectorAll('.typing-slot')].map((e) => e.querySelector('b')?.textContent);
  for (const [i, ch] of [...want].entries()) {
    if (here[i]) continue;
    press(ch);
    await pause(60);
  }
  press('check');
}

async function autoplay(item, actions) {
  await until(() => frame());
  await pause(400);
  let round = 0; // multi-round items (chain swaps, passage questions)
  for (const a of actions) {
    await until(playing);
    const buttons = [...document.querySelectorAll('[data-choice]:not(:disabled)')];
    if (isTyped(item)) {
      await typeIt(item, a === 'right');
    } else if (item.game === 'scramble') {
      if (a === 'right') {
        // spell the answer from the tray: at each position take the longest unused tile that matches
        const free = [...buttons];
        for (let p = 0; p < item.answer.length;) {
          const b = free.filter((x) => item.answer.startsWith(x.dataset.choice, p)).sort((x, y) => y.dataset.choice.length - x.dataset.choice.length)[0];
          if (!b) break;
          free.splice(free.indexOf(b), 1);
          p += b.dataset.choice.length;
          b.click();
          await pause(120);
        }
      } else {
        for (const b of buttons) {
          b.click();
          await pause(120);
        }
      }
    } else if (item.game === 'joke') {
      for (const b of buttons) {
        b.click();
        await pause(300);
      }
    } else {
      const key = rightKey(item, round);
      const b = a === 'right' ? buttons.find((x) => x.dataset.choice === key) : buttons.find((x) => x.dataset.choice !== key);
      b?.click();
      if (a === 'right') round++;
    }
    await pause(150);
  }
  document.body.dataset.autoplay = 'done';
}

function OneGame({ item }) {
  const [log, setLog] = useState([]);
  window.__results = log; // QA: what the learner would get
  const [n, setN] = useState(0);
  const Game = GAMES[item.game];
  useEffect(() => {
    const actions = (q.get('do') || '').split(',').filter(Boolean);
    if (actions.length) autoplay(item, actions);
  }, []);
  return (
    <PlayerContext.Provider value={player}>
      <main class="screen-fill game-play">
        <Game
          key={n} item={item} hint={undefined}
          onResult={(r) => setLog((l) => [...l, r])}
          onNext={() => setN(n + 1)}
        />
        {!q.has('clean') && (
          <nav class="dev-bar">
            {(q.get('src') === 'gen' ? [item] : ITEMS).map((it) => (
              <a key={it.id} href={`?item=${it.id}`} class={it.id === item.id ? 'is-on' : ''}>{it.id.replace('fx-', '')}</a>
            ))}
            <a href="?play=1&fresh=1">play loop</a>
            <code>{log.map((r) => JSON.stringify(r)).join(' | ')}</code>
          </nav>
        )}
      </main>
    </PlayerContext.Provider>
  );
}

function PlayLoop() {
  const timer = useMemo(() => ({ beginItem() {}, endItem() {}, canStartNewItem: () => true }), []);
  const [depth, setDepth] = useState(2);
  const nav = {
    navigate() {}, replace() {}, reset() {}, back: () => setDepth(1), hasScreen: () => false,
    profileId: DEV_ID, params: {}, depth, screenId: 'play', timer,
  };
  if (depth === 1) return <p style="padding:48px;font-family:sans-serif">Back pressed (would return to the Hub). <a href="?play=1">again</a></p>;
  return (
    <NavContext.Provider value={nav}>
      <Play items={ITEMS} />
    </NavContext.Provider>
  );
}

if (q.get('fresh') === '1') for (const k of store.keys()) if (k.startsWith(`profile:${DEV_ID}:`)) store.remove(k);
const item = ITEMS.find((it) => it.id === q.get('item')) ?? ITEMS[0];
render(q.has('play') ? <PlayLoop /> : <OneGame item={item} />, document.getElementById('app'));
