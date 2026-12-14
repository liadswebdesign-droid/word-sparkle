// explore: a room with things hidden in it. A note (read) says where to look ("Look in the pot."); she taps that
// spot and the hidden thing pops out into her bag. One reading decision per find (engine/quest.js parts), each with
// the same 3-step hint ladder as every game. A wrong spot makes the room react (its peek pops out: the Muddler
// giggling, a sock, a mouse) and never shows where the thing is; tapping everything is no shortcut, because after
// three wrong spots the companion reads the note with her and the thing is not counted as found by herself.
// Show night uses the same step as cue cards: a find with `fx` makes its hotspot perform ("Bang the drum!" -> the
// drum shakes; a lamp that glows stays lit, engine/quest.js LASTING_FX), with or without giving a thing.
import { useEffect } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { useClue, ClueNote } from './escape-parts.jsx';
import { Room } from './Room.jsx';
import { Bag } from './Bag.jsx';

const NEXT_FIND_MS = 650; // after the celebration the next note comes on its own (the room stays)

export function Explore({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const s = c.step;
  const last = c.part >= c.parts - 1;
  const cue = !!item.fx;
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || s.say || (cue ? 'Read the cue card. Then tap!' : 'Read the note. Then tap where it says!'), totalWords: item.words?.length ?? 0 });
  const clue = useClue(item, f, { focus: item.focus });
  const done = f.phase === 'celebrate' || f.phase === 'done';

  useEffect(() => {
    if (f.phase !== 'done' || last) return undefined;
    const t = setTimeout(() => f.next(), NEXT_FIND_MS);
    return () => clearTimeout(t);
  }, [f.phase]);

  function tap(h, el) {
    if (f.locked) return;
    if (h.id === item.at) {
      f.right(h.id, { el, word: clue.word });
      return;
    }
    if (f.step >= 3) return; // the companion is showing it: other spots just wait
    f.wrong(h.id, { consequence: h.oops });
  }

  const thing = quest.things?.[item.gives];
  const bag = done && item.gives && !c.world.bag.includes(item.gives) ? [...c.world.bag, item.gives] : c.world.bag;
  return (
    <GameFrame f={f} room>
      <Room
        quest={quest} room={s.room} world={c.world} onTap={tap} enter={c.part === 0}
        wrongKey={f.wrongKey} rightKey={f.rightKey} target={f.step >= 3 ? item.at : null}
        reveal={done && thing ? { at: item.at, thing } : null}
        fxAt={done && cue ? { at: item.at, fx: item.fx } : null}
      />
      <div class="quest-top">
        <ClueNote item={item} f={f} clue={clue} isKnown={isKnown} key={item.id} class={`${c.part === 0 ? 'is-enter' : 'is-next'} ${cue ? 'is-cue' : ''}`} />
      </div>
      {(quest.things && (!cue || item.gives || bag.length > 0)) && (
        <div class="quest-bottom"><Bag quest={quest} ids={bag} fresh={done ? item.gives : null} /></div>
      )}
    </GameFrame>
  );
}
