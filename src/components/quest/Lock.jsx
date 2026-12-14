// lock and code: what stands between her and the next room (docs/escape-quests.md).
//   lock, mode spell:    the sign on a door is mixed up ("the ___ hut"); she builds the missing word from its letter
//                        tiles (the build scrambles them safely, like Scramble Tiles); the door swings open.
//   lock, mode password: the sign has a gap ("Yum! A hot ___!"); she reads the word cards and picks the one that fits.
//                        A wrong word drops into the gap and the door says what that would mean (oops, narrated).
//   code:                a chest with picture dials; the note says the order ("a cup, a pan, a bun"); she taps the
//                        pictures into the slots in that order.
// Each is one reading decision with the same 3-step hint ladder as every game. Nothing is timed, nothing is lost.
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { WordChoices, useHintSteps, readAlong, soundOutEach } from '../../games/parts.jsx';
import { arrange, scramble } from '../../games/shuffle.js';
import { sayAndWait } from '../../lib/audio.js';
import { ReadingText } from '../reading/ReadingText.jsx';
import { tilesOf, spansOf, trickyOf, wordInfos } from '../reading/graphemes.js';
import { soundOut } from '../reading/sounds.js';
import { useClue, ClueNote } from './escape-parts.jsx';
import { CharArt, isCharacter } from './CharArt.jsx';
import { ThingPic } from './Bag.jsx';

const BASE = import.meta.env.BASE_URL;

export function Lock({ c, quest, onResult, hint, onNext }) {
  return c.item.mode === 'spell'
    ? <SpellLock c={c} quest={quest} onResult={onResult} hint={hint} onNext={onNext} />
    : <PasswordLock c={c} quest={quest} onResult={onResult} hint={hint} onNext={onNext} />;
}

/** What is behind a door (`behind`: a room id, its picture; or a character, who is waiting there). */
function behindOf(quest, id) {
  if (!id) return null;
  if (quest.rooms?.[id]) return { art: `${BASE}art/${quest.rooms[id].art}.webp` };
  return isCharacter(id) ? { char: id } : null;
}

/** The painted leaf of each lock kind (public/art/prop-*.webp); the curtain is drawn by CSS. */
const LEAF_ART = { door: 'prop-door', gate: 'prop-gate' };

/**
 * A door, gate or stage curtain with a sign on it; opens when `open` and shows what was behind it. The door and the
 * gate are painted props (the leaf swings open); the curtain's two halves draw apart.
 */
function Door({ kind = 'door', open, sign, muddled, behind }) {
  const art = LEAF_ART[kind];
  return (
    <div class={`quest-door is-${kind} ${open ? 'is-open' : ''}`}>
      <div class="quest-door-glow" aria-hidden="true" style={behind?.art ? { backgroundImage: `url(${behind.art})` } : undefined}>
        {behind?.char && open && <CharArt id={behind.char} height={220} class="quest-door-who" />}
      </div>
      {kind === 'curtain' ? (
        <div class={`quest-curtain ${muddled ? 'is-muddled' : ''}`}>
          <span class="quest-curtain-half is-l" aria-hidden="true" />
          <span class="quest-curtain-half is-r" aria-hidden="true" />
          <div class="quest-door-sign">{sign}</div>
        </div>
      ) : (
        <div class={`quest-door-leaf ${art ? 'is-art' : ''} ${muddled ? 'is-muddled' : ''}`}>
          {art && <img class="quest-door-art" src={`${BASE}art/${art}.webp`} alt="" draggable={false} />}
          <div class="quest-door-sign">{sign}</div>
          {!art && <span class="quest-door-knob" aria-hidden="true" />}
        </div>
      )}
    </div>
  );
}

function SpellLock({ c, quest, onResult, hint, onNext }) {
  const { isKnown, isReal } = usePlayer();
  const item = c.item;
  const answer = item.answer;
  const goal = useMemo(() => tilesOf(answer, item.graphemes), [answer]);
  const tray = useMemo(() => fromBuild(item.tiles, goal) ?? scramble(goal.map((t, i) => ({ ...t, id: i })), answer, { isReal }), [answer]);
  const spans = useMemo(() => spansOf(answer, item.graphemes), [answer]);
  const tricky = item.tricky ?? trickyOf(spans);
  const [placed, setPlaced] = useState([]);
  const [litSlots, setLitSlots] = useState(null);
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say, totalWords: 1 });
  const [before, after] = item.text.split('___');
  const nBefore = wordInfos(before, []).length;

  useHintSteps(f, {
    clear: () => setLitSlots(null),
    sound: (alive) => {
      setPlaced([]);
      return soundOut(answer, spans, {
        alive,
        onLight: (k) => setLitSlots(k === null ? null : new Set(goal.map((t, i) => (t.span === k ? i : -1)).filter((i) => i >= 0))),
      });
    },
    model: async (alive) => {
      setPlaced([]);
      await sayAndWait(answer, { rate: 0.8 });
      if (alive()) f.speak('Tap the tiles with me!');
    },
  });

  const nextNeeded = goal[placed.length]?.text.toLowerCase();
  const targetId = f.step >= 3 ? tray.find((t) => !placed.includes(t.id) && t.text.toLowerCase() === nextNeeded)?.id : null;
  const done = f.phase === 'celebrate' || f.phase === 'done';

  async function put(t, el) {
    if (f.locked || placed.includes(t.id)) return;
    if (f.step >= 3 && t.id !== targetId) return;
    const next = [...placed, t.id];
    setPlaced(next);
    if (next.length < goal.length) return;
    const word = next.map((id) => tray.find((x) => x.id === id).text).join('');
    if (word.toLowerCase() === answer.toLowerCase()) f.right('word', { el: el.closest('.quest-door') ?? el, word: answer });
    else {
      await f.wrong('word');
      setPlaced([]);
    }
  }
  const takeBack = (id) => !f.locked && f.step < 3 && setPlaced(placed.filter((x) => x !== id));

  const sign = (
    <>
      {item.picture && <span class="quest-door-pic" aria-hidden="true">{item.picture}</span>}
      <div class="quest-door-line">
        {before.trim() && <ReadingText text={before.trim()} words={item.words.slice(0, nBefore)} stage={item.stage} size="xl" onTap={f.tapWord} isKnown={isKnown} gold={done ? [0, 1, 2, 3] : []} />}
        <span class={`game-tiles game-slots quest-door-slots ${f.wrongKey ? 'is-muddled' : ''}`} dir="ltr">
          {goal.map((_, i) => {
            const id = placed[i];
            const t = id === undefined ? null : tray.find((x) => x.id === id);
            return t ? (
              <button key={i} type="button" class={`game-tile game-tile-btn ${done ? 'is-gold' : ''}`} aria-label={`take back ${t.text}`} onClick={() => takeBack(id)}>{t.text}</button>
            ) : (
              <span key={i} class={`game-tile game-slot ${litSlots?.has(i) ? 'is-lit' : ''}`} aria-hidden="true" />
            );
          })}
        </span>
        {after.trim() && <ReadingText text={after.trim()} words={item.words.slice(nBefore)} stage={item.stage} size="xl" onTap={(k) => f.tapWord(`a${k}`)} isKnown={isKnown} gold={done ? [0, 1, 2, 3] : []} />}
      </div>
    </>
  );

  return (
    <GameFrame f={f}>
      <Door kind={item.lock} open={done} sign={sign} muddled={!!f.wrongKey} behind={behindOf(quest, item.behind)} />
      <div class={`game-choices game-graphemes game-n-${tray.length}`}>
        {tray.map((t) => {
          const used = placed.includes(t.id);
          const glow = f.step === 1 && !!tricky && spans[t.span]?.g === tricky;
          return (
            <button
              key={t.id} type="button" data-choice={t.text}
              class={`game-choice game-grapheme ${used ? 'is-used' : ''} ${glow ? 'is-glow' : ''} ${t.id === targetId ? 'is-target' : ''}`}
              aria-label={t.text} disabled={used} onClick={(e) => put(t, e.currentTarget)}
            >
              <span class="reading-text reading-xl" dir="ltr" lang="en">{t.text}</span>
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}

function PasswordLock({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const choices = useMemo(() => arrange(item.choices, item.choices.indexOf(item.answer)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say, totalWords: infos.length });
  const [lit, setLit] = useState(null);
  const [gold, setGold] = useState([]);
  const [modelFill, setModelFill] = useState(false);
  useHintSteps(f, {
    clear: () => { setLit(null); setGold([]); setModelFill(false); },
    sound: (alive) => soundOutEach(choices, setLit, alive),
    model: async (alive) => {
      setModelFill(true);
      const words = item.text.replace(/_{3,}/, item.answer).split(/\s+/).map((w) => w.replace(/[^A-Za-z']/g, '')).filter(Boolean);
      await readAlong(words, (g) => setGold(g.map((k) => gapIndex(item.text, k))), alive);
      if (alive()) {
        setModelFill(false);
        f.speak('Tap it!');
      }
    },
  });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const gap = done ? { text: item.answer, state: 'right' }
    : f.wrongKey ? { text: f.wrongKey, state: 'wrong' }
      : modelFill ? { text: item.answer, state: 'model' } : { state: 'empty' };
  const sign = (
    <ReadingText text={item.text} words={item.words} stage={item.stage} size="xl" gap={gap}
      gold={done ? infos.map((_, k) => k) : gold} onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'} />
  );
  return (
    <GameFrame f={f}>
      <Door kind={item.lock} open={done} sign={sign} muddled={!!f.wrongKey} behind={behindOf(quest, item.behind)} />
      <WordChoices f={f} choices={choices} answer={item.answer} lit={lit} consequenceFor={(w) => (w !== item.answer ? item.oops?.[w] : undefined)} />
    </GameFrame>
  );
}

/** code: a chest with picture dials and the note that says their order. */
export function CodeLock({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const pics = useMemo(() => arrange(item.pictures ?? item.order, -1), [item]);
  const [placed, setPlaced] = useState([]);
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || 'Read the note. Tap the pictures in that order!', totalWords: item.words?.length ?? 0 });
  const clue = useClue(item, f, { focus: item.focus, onModel: () => setPlaced([]) });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const target = f.step >= 3 && !done ? item.order[placed.length] : null;
  const thing = quest.things?.[item.gives];

  async function put(p, el) {
    if (f.locked || placed.includes(p)) return;
    if (f.step >= 3 && p !== target) return;
    const next = [...placed, p];
    setPlaced(next);
    if (next.length < item.order.length) return;
    if (next.every((x, i) => x === item.order[i])) f.right('code', { el: el.closest('.game-stage')?.querySelector('.quest-chest') ?? el, word: clue.word });
    else {
      await f.wrong('code');
      setPlaced([]);
    }
  }
  const takeBack = (p) => !f.locked && f.step < 3 && setPlaced(placed.filter((x) => x !== p));

  return (
    <GameFrame f={f}>
      <div class="quest-code">
        <ClueNote item={item} f={f} clue={clue} isKnown={isKnown} class="is-code" />
        <div class={`quest-chest ${done ? 'is-open' : ''} ${f.wrongKey ? 'is-muddled' : ''}`}>
          <img class="quest-chest-art" src={`${BASE}art/furn-toy-chest.webp`} alt="" draggable={false} />
          <div class="quest-chest-dials" dir="ltr">
            {item.order.map((_, i) => (placed[i]
              ? <button key={i} type="button" class={`quest-dial ${done ? 'is-gold' : ''}`} aria-label={`take back ${placed[i]}`} onClick={() => takeBack(placed[i])}>{placed[i]}</button>
              : <span key={i} class="quest-dial is-empty" aria-hidden="true" />))}
          </div>
          {done && thing && <span class="quest-reveal is-chest" aria-hidden="true"><ThingPic thing={thing} /></span>}
        </div>
      </div>
      <div class={`game-choices game-pics game-n-${pics.length} quest-code-pics`}>
        {pics.map((p) => (
          <button key={p} type="button" data-choice={p} aria-label={`picture ${p}`} disabled={placed.includes(p)}
            class={`game-choice quest-code-pic ${placed.includes(p) ? 'is-used' : ''} ${p === target ? 'is-target' : ''}`}
            onClick={(e) => put(p, e.currentTarget)}>
            <span class="game-emoji" aria-hidden="true">{p}</span>
          </button>
        ))}
      </div>
    </GameFrame>
  );
}

// The build's safe scrambled order (grapheme tokens) matched onto the goal tiles (same as Scramble).
function fromBuild(tokens, goal) {
  if (!Array.isArray(tokens) || tokens.length !== goal.length) return null;
  const free = goal.map((t, i) => ({ ...t, id: i }));
  const out = [];
  for (const tok of tokens) {
    const text = String(tok).replace(/^-|-$/g, '');
    const k = free.findIndex((t) => t.text.toLowerCase() === text.toLowerCase());
    if (k < 0) return null;
    out.push(free.splice(k, 1)[0]);
  }
  return out;
}

// readAlong counts the gap as a word; ReadingText's word indices skip it (same mapping as Trap).
function gapIndex(text, k) {
  const toks = text.split(/\s+/).filter((t) => /[A-Za-z_]/.test(t));
  const at = toks.findIndex((t) => /_{3,}/.test(t));
  if (at < 0 || k < at) return k;
  return k === at ? -1 : k - 1;
}
