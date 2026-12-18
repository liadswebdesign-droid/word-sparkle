// clues: a row of hollow trees, and only one is the way in. She reads the clues, marks the trees that cannot be it (a leaf
// falls over the tree; tap the leaf again and it is gone) and opens the one that is left. A tap on a tree only looks at it
// (what she sees is said aloud: that names its color too); the second tap opens it. A wrong one holds something silly,
// and the clue it does not fit glows.
import { useMemo, useRef, useState } from 'preact/hooks';
import { play } from '../../lib/sfx.js';
import { bestClue, candidates, clueAgainst, ruledOut } from './clues-logic.js';
import { countWords, pause, PuzzleFrame, ReadList, usePuzzle } from './frame.jsx';
import { Thing, Tree } from './Pic.jsx';
import { THINGS } from './names.js';
import { pickVariant } from './variant.js';

const TIP = "If a tree can't be the one, tap the leaf under it.";
const AGAIN = 'Tap it again to open the door.';
const LOOK = 'Read this clue one more time.';
const TOGETHER = "Let's do this clue together. A leaf falls on every tree that doesn't fit.";
const LEAF_OFF = 'One of your leaves is on a tree that fits every clue. Can you find it?';
const ONE_LEFT = 'Only one tree has no leaf now. Open it!';
const DOUBLE_MS = 350; // a hasty double tap looks at a tree, it does not open it
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

/** "A tall pink tree with a bell, a flag and two snails." */
export function describe(t) {
  const has = [...t.on.map((x) => THINGS[x].one), ...Object.entries(t.n).filter(([, n]) => n).map(([x, n]) => (n === 1 ? THINGS[x].one : `${NUMBERS[n]} ${THINGS[x].many}`))];
  const list = has.length > 1 ? `${has.slice(0, -1).join(', ')} and ${has.at(-1)}` : has[0];
  return `A ${t.tall ? 'tall' : 'small'} ${t.color} tree${list ? ` with ${list}` : ''}.`;
}

export function Clues({ data, seed, onResult, onNext }) {
  const puzzle = useMemo(() => pickVariant(data.variants, seed), [data]);
  const { trees, clues } = puzzle;
  const answer = useMemo(() => candidates(puzzle)[0], [puzzle]);
  const [marks, setMarks] = useState(() => trees.map(() => false));
  const [opened, setOpened] = useState({}); // tree -> what was in it
  const [sel, setSel] = useState(-1);
  const [glow, setGlow] = useState(-1);
  const [peek, setPeek] = useState(-1); // the tree whose silly guest is looking out right now
  const selAt = useRef(0);
  const wrongTree = useRef(-1);
  const now = useRef(marks);
  now.current = marks;

  const p = usePuzzle({ data, onResult, onNext, tip: TIP, totalWords: countWords(clues), onHint: hint });

  const mark = (list) => setMarks((m) => m.map((x, i) => (list.includes(i) ? i !== answer : x && i !== answer)));
  function hint(step) {
    const tree = wrongTree.current;
    wrongTree.current = -1;
    setSel(-1);
    if (step === 1) {
      if (tree < 0 && now.current[answer]) { setGlow(-1); return p.speak(LEAF_OFF); }
      const c = tree >= 0 ? clueAgainst(puzzle, tree) : bestClue(puzzle, now.current);
      setGlow(c);
      return p.speak(c < 0 ? ONE_LEFT : LOOK);
    }
    const good = now.current.map((x, i) => x && i !== answer);
    const c = step === 2 ? bestClue(puzzle, good) : -1;
    setGlow(c);
    mark(c < 0 ? trees.map((_, i) => i) : ruledOut(puzzle, c));
    play('wave');
    return p.speak(c < 0 ? ONE_LEFT : TOGETHER);
  }

  function leaf(i) {
    if (p.isLocked()) return;
    p.touch();
    play('tap');
    setSel(-1);
    setMarks((m) => m.map((x, k) => (k === i ? !x : x)));
  }
  function tap(i) {
    if (p.isLocked() || opened[i]) return;
    if (sel !== i) {
      selAt.current = performance.now();
      setSel(i);
      play('tap');
      return p.speak(`${describe(trees[i])} ${AGAIN}`);
    }
    if (performance.now() - selAt.current < DOUBLE_MS) return undefined;
    setSel(-1);
    if (i === answer) {
      setMarks((m) => m.map((x, k) => x && k !== i));
      setOpened((o) => ({ ...o, [i]: 'tunnel' }));
      setGlow(-1);
      return p.win();
    }
    const silly = data.silly[(Object.keys(opened).length * 3 + i) % data.silly.length];
    wrongTree.current = i;
    return p.miss(async () => {
      setOpened((o) => ({ ...o, [i]: silly.pic }));
      setPeek(i);
      play('oops');
      await Promise.all([p.speakAndWait(silly.say), pause(1500)]); // time to laugh, with the sound off too
      if (p.live.current) setMarks((m) => m.map((x, k) => x || k === i));
    });
  }

  return (
    <PuzzleFrame p={p} kind="clues">
      <div class="advp-note"><ReadList p={p} rows={clues} glow={glow} /></div>
      <div class="advp-trees" style={{ '--n': trees.length }}>
        {trees.map((t, i) => (
          <div key={i} class={`advp-tree ${sel === i ? 'is-sel' : ''} ${marks[i] ? 'is-out' : ''} ${opened[i] ? 'is-open' : ''} ${opened[i] === 'tunnel' ? 'is-it' : ''} ${p.step >= 3 && i === answer && !p.locked ? 'is-target' : ''}`} style={{ '--i': i }}>
            <button type="button" class="advp-tree-btn" data-tree={i} aria-label={describe(t)} onClick={() => tap(i)}>
              <span class={`advp-tree-box ${t.tall ? 'is-tall' : ''}`}>
                <Tree tree={t} open={opened[i]} />
                {t.on.map((id, k) => <span key={id} class={`advp-on advp-on-${id === 'swing' ? 'swing' : `${t.on.filter((x) => x !== 'swing').length}-${t.on.filter((x) => x !== 'swing').indexOf(id)}`}`} data-k={k}><Thing id={id} /></span>)}
                <span class="advp-count">{Object.entries(t.n).flatMap(([id, n]) => Array.from({ length: n }, (_, k) => <Thing key={id + k} id={id} />))}</span>
                {marks[i] && !opened[i] && <LeafPic class="advp-bigleaf" />}
                {opened[i] && opened[i] !== 'tunnel' && p.phase === 'busy' && peek === i && <span class="advp-peek" aria-hidden="true">{opened[i]}</span>}
                {sel === i && <span class="advp-knock" aria-hidden="true"><svg viewBox="0 0 32 32" width="40" height="40"><rect x="8" y="4" width="16" height="24" rx="3" fill="#fff" stroke="currentColor" stroke-width="3.500" /><circle cx="20" cy="17" r="2.200" fill="currentColor" /></svg></span>}
              </span>
            </button>
            <button type="button" class="advp-leaf" data-leaf={i} aria-pressed={marks[i]} aria-label="Not this one" disabled={!!opened[i] || p.phase === 'done'} onClick={() => leaf(i)}><LeafPic /></button>
          </div>
        ))}
      </div>
    </PuzzleFrame>
  );
}

const LeafPic = ({ class: cls = '' }) => (
  <svg class={cls} viewBox="0 0 48 48" aria-hidden="true">
    <path d="M7 41C2 17 17 4 43 6c3 24-10 42-36 35z" fill="#F0A65A" stroke="var(--c-line)" stroke-width="3" stroke-linejoin="round" />
    <path d="M7 41L30 18M15 33l1-11M22 26l11 1" fill="none" stroke="var(--c-line)" stroke-width="2.500" stroke-linecap="round" />
  </svg>
);
