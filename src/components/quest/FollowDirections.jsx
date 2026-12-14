// follow-directions: a short written direction with two or three parts ("Tap the big cup. Tap the pig."). She taps
// the things in the order the note says. One reading decision (one note) with one hint ladder, played in rounds like
// a Chain: each right tap is a small gold moment and stays marked; a tap out of order or on the wrong thing makes
// the room react and moves the ladder on. When the last tap lands, the trick pays out (`gives` pops into her bag).
import { useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { useClue, ClueNote } from './escape-parts.jsx';
import { Room } from './Room.jsx';
import { Bag } from './Bag.jsx';

export function FollowDirections({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || 'Read the note. Do what it says!', totalWords: item.words?.length ?? 0 });
  const clue = useClue(item, f, { focus: item.focus });
  const [got, setGot] = useState(0);
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const want = item.taps[got];

  function tap(h, el) {
    if (f.locked) return;
    if (h.id === want) {
      const final = got + 1 >= item.taps.length;
      setGot(got + 1);
      f.right(h.id, { el, final, word: final ? clue.word : undefined });
      return;
    }
    if (f.step >= 3) return; // the companion is showing the next one
    f.wrong(h.id, { consequence: h.oops });
  }

  const thing = quest.things?.[item.gives];
  const lastAt = item.taps[item.taps.length - 1];
  const bag = done && item.gives && !c.world.bag.includes(item.gives) ? [...c.world.bag, item.gives] : c.world.bag;
  return (
    <GameFrame f={f} room>
      <Room
        quest={quest} room={item.room} world={c.world} onTap={tap}
        wrongKey={f.wrongKey} rightKey={f.rightKey} target={f.step >= 3 && !done ? want : null}
        marked={item.taps.slice(0, got)}
        reveal={done && thing ? { at: lastAt, thing } : null}
      />
      <div class="quest-top"><ClueNote item={item} f={f} clue={clue} isKnown={isKnown} class="is-enter" /></div>
      {quest.things && <div class="quest-bottom"><Bag quest={quest} ids={bag} fresh={done ? item.gives : null} /></div>}
    </GameFrame>
  );
}
