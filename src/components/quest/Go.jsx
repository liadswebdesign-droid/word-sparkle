// go: the treasure hunt and the chase (docs/escape-quests.md "Quest formats"). Each leg is a clue she reads ("It is
// in the pan.", "It ran up the slope.") and two or three ways to go, drawn as pictures only (a door with a picture
// plaque, the next place, a path with an arrow): the clue is the only way to know which. The right way swings open
// and she walks through: the story background becomes the room the way leads to (engine/quest.js worldAt -> room).
// A wrong way reacts (its own oops line, a giggle) and never shows the right one; then the same 3-step hint ladder.
// In a chase (`chase: true`) the Muddler peeks out of the right way, giggles and runs on.
import { useEffect, useMemo } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { arrange } from '../../games/shuffle.js';
import { useClue, ClueNote } from './escape-parts.jsx';
import { Bag } from './Bag.jsx';

const BASE = import.meta.env.BASE_URL;
const NEXT_LEG_MS = 900; // after the celebration the next clue comes on its own
const ARROW = { left: 'M22 16H8m6-7-7 7 7 7', right: 'M8 16h14m-6-7 7 7-7 7', up: 'M16 24V9m-7 6 7-7 7 7', down: 'M16 8v15m-7-6 7 7 7-7' };

/** The picture of a way: its painted art or emoji, else the place it leads to. */
function WayPic({ quest, way }) {
  if (way.art) return <img class="quest-way-art" src={`${BASE}art/${way.art}.webp`} alt="" draggable={false} />;
  if (way.pic) return <span class="quest-way-pic" aria-hidden="true">{way.pic}</span>;
  const room = quest.rooms?.[way.to];
  return room ? <span class="quest-way-place" style={{ backgroundImage: `url(${BASE}art/${room.art}.webp)` }} aria-hidden="true" /> : null;
}

export function Go({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const s = c.step;
  const last = c.part >= c.parts - 1;
  // the right way is never always in the same place
  const ways = useMemo(() => arrange(item.ways, item.ways.findIndex((w) => w.id === item.answer)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || s.say || 'Read the clue. Which way?', totalWords: item.words?.length ?? 0 });
  const clue = useClue(item, f, { focus: item.focus });
  const done = f.phase === 'celebrate' || f.phase === 'done';

  useEffect(() => {
    if (f.phase !== 'done' || last) return undefined;
    const t = setTimeout(() => f.next(), NEXT_LEG_MS);
    return () => clearTimeout(t);
  }, [f.phase]);

  function tap(w, el) {
    if (f.locked) return;
    if (w.id === item.answer) {
      f.right(w.id, { el, word: clue.word });
      return;
    }
    if (f.step >= 3) return; // the companion is showing the way
    f.wrong(w.id, { consequence: w.oops });
  }

  const target = f.step >= 3 && !done ? item.answer : null;
  return (
    <GameFrame f={f}>
      <div class="quest-top"><ClueNote item={item} f={f} clue={clue} isKnown={isKnown} key={item.id} class="is-enter" /></div>
      <div class={`quest-ways quest-ways-${ways.length}`}>
        {ways.map((w, i) => {
          const state = f.wrongKey === w.id ? 'is-muddled' : done && w.id === item.answer ? 'is-going' : done ? 'is-left' : '';
          return (
            <button
              key={w.id} type="button" data-choice={w.id} data-way={w.id} aria-label={w.name}
              class={`quest-way ${state} ${target === w.id ? 'is-target' : ''}`} style={{ '--i': i }}
              onClick={(e) => tap(w, e.currentTarget)}
            >
              <span class="quest-way-frame"><WayPic quest={quest} way={w} /></span>
              {w.dir && (
                <span class="quest-way-dir" aria-hidden="true">
                  <svg width="40" height="40" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d={ARROW[w.dir]} /></svg>
                </span>
              )}
              {s.chase && done && w.id === item.answer && (
                <img class="quest-way-muddler" src={`${BASE}art/char-muddler.webp`} alt="" width="110" height="119" draggable={false} />
              )}
            </button>
          );
        })}
      </div>
      {quest.things && c.world.bag.length > 0 && <div class="quest-bottom"><Bag quest={quest} ids={c.world.bag} /></div>}
    </GameFrame>
  );
}
