// suspect: the detective's moment (docs/escape-quests.md "Quest formats"). The clue note holds two or three short
// clues ("It is big. It is in the mud."); the suspects line up below, each a picture that shows what it is like (big
// or little, muddy or clean, wet or dry). Only one fits every clue, so the note is the only way to know. It is always
// a silly mix-up, never a baddie: the right one glows, the missing thing pops out (`gives`) and `explain` (narrated)
// says what really happened. A wrong one says which clue it does not fit (`oops`, narrated) and wobbles; then the
// same 3-step hint ladder (step 3: the companion reads the clues with her and the right one pulses).
import { useMemo } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { arrange } from '../../games/shuffle.js';
import { useClue, ClueNote } from './escape-parts.jsx';
import { Bag, ThingPic } from './Bag.jsx';

const BASE = import.meta.env.BASE_URL;

export function Suspect({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const suspects = useMemo(() => arrange(item.suspects, item.suspects.findIndex((x) => x.id === item.answer)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || 'Read the clues. Who was it?', totalWords: item.words?.length ?? 0 });
  const clue = useClue(item, f, { focus: item.focus });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const thing = quest.things?.[item.gives];

  function tap(x, el) {
    if (f.locked) return;
    if (x.id === item.answer) {
      f.right(x.id, { el, word: clue.word, praise: item.explain });
      return;
    }
    if (f.step >= 3) return; // the companion is showing who
    f.wrong(x.id, { consequence: x.oops });
  }

  const target = f.step >= 3 && !done ? item.answer : null;
  const bag = done && item.gives && !c.world.bag.includes(item.gives) ? [...c.world.bag, item.gives] : c.world.bag;
  return (
    <GameFrame f={f}>
      <div class="quest-top"><ClueNote item={item} f={f} clue={clue} isKnown={isKnown} class="is-enter is-case" /></div>
      <div class={`quest-suspects quest-suspects-${suspects.length}`}>
        {suspects.map((x, i) => {
          const state = f.wrongKey === x.id ? 'is-muddled' : done && x.id === item.answer ? 'is-it' : done ? 'is-cleared' : '';
          return (
            <button
              key={x.id} type="button" data-choice={x.id} data-suspect={x.id} aria-label={x.name}
              class={`quest-suspect ${state} ${target === x.id ? 'is-target' : ''}`} style={{ '--i': i }}
              onClick={(e) => tap(x, e.currentTarget)}
            >
              {x.art
                ? <img class="quest-suspect-art" src={`${BASE}art/${x.art}.webp`} alt="" draggable={false} />
                : <span class="quest-suspect-pic" aria-hidden="true">{x.pic}</span>}
              {done && x.id === item.answer && thing && <span class="quest-reveal is-suspect" aria-hidden="true"><ThingPic thing={thing} /></span>}
            </button>
          );
        })}
      </div>
      {quest.things && bag.length > 0 && <div class="quest-bottom"><Bag quest={quest} ids={bag} fresh={done ? item.gives : null} /></div>}
    </GameFrame>
  );
}
