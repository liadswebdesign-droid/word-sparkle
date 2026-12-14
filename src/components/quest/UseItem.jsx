// use-item: a note says what to use on what ("Pop the hat on the cat."). She drags that thing out of her bag onto
// that spot in the room (or taps the thing, then the spot). One reading decision with the 3-step hint ladder: the
// right thing on the right spot is the only way on. A wrong spot reacts (its own oops line, its peek); a wrong thing
// is named back to her ("That is the buns!") and goes back in the bag.
import { useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { say } from '../../lib/audio.js';
import { useClue, ClueNote, useDragThing } from './escape-parts.jsx';
import { Room } from './Room.jsx';
import { Bag, DragGhost } from './Bag.jsx';

export function UseItem({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const things = quest.things ?? {};
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || 'Read the note. Then drag the right thing!', totalWords: item.words?.length ?? 0 });
  const clue = useClue(item, f, { focus: item.focus });
  const [wrongSpot, setWrongSpot] = useState(null);
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const hotspots = quest.rooms?.[item.room]?.hotspots ?? [];

  async function drop(thing, spot, el) {
    if (f.locked) return;
    if (thing === item.thing && spot === item.at) {
      f.right(`${thing}>${spot}`, { el, word: clue.word });
      return;
    }
    if (f.step >= 3) return; // the companion is showing it
    const h = hotspots.find((x) => x.id === spot);
    const line = thing !== item.thing ? `That is ${things[thing]?.name ?? 'not it'}!` : item.oops?.[spot] ?? h?.oops;
    setWrongSpot(spot);
    await f.wrong(`${thing}>${spot}`, { consequence: line });
    setWrongSpot(null);
  }
  const d = useDragThing({ onDrop: drop, onPick: (id) => say(things[id]?.name ?? ''), disabled: f.locked });

  function tapSpot(h, el) {
    if (f.locked) return;
    if (!d.dropOn(h.id, el)) f.speak('Drag a thing from your bag!');
  }

  const bag = done ? c.world.bag.filter((t) => t !== item.thing) : c.world.bag;
  return (
    <>
      <GameFrame f={f} room>
        <Room
          quest={quest} room={item.room} world={c.world} onTap={tapSpot}
          wrongKey={f.phase === 'oops' ? wrongSpot : null} rightKey={done ? item.at : null}
          target={f.step >= 3 ? item.at : null}
          placedExtra={done ? { [item.at]: [item.thing] } : null}
        />
        <div class="quest-top"><ClueNote item={item} f={f} clue={clue} isKnown={isKnown} class="is-enter" /></div>
        <div class="quest-bottom">
          <Bag quest={quest} ids={bag} held={d.held} target={f.step >= 3 ? item.thing : null} onStart={done ? null : d.start} />
        </div>
      </GameFrame>
      <DragGhost quest={quest} ghost={d.ghost} />
    </>
  );
}
