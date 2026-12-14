// recipe: make-it (docs/escape-quests.md "Quest formats"). A recipe card hangs over the kitchen with one to four
// lines ("Take the lime.", "Add five grapes."); she reads the line that is lit and taps that thing in the room, and
// it hops into the bowl. One reading decision per line (engine/quest.js parts), in order, each with the same 3-step
// hint ladder. A wrong thing bounces off the bowl with its own oops line (a sock in a cake? yuck!); a tap on the bowl
// itself just asks her to read the card. Done lines turn gold; when the last one is in, the step gives what it made.
import { useEffect } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { ReadingText } from '../reading/ReadingText.jsx';
import { Twinkle } from '../Icon.jsx';
import { useClue } from './escape-parts.jsx';
import { Room } from './Room.jsx';
import { Bag } from './Bag.jsx';

const NEXT_LINE_MS = 650;

export function Recipe({ c, quest, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const item = c.item;
  const s = c.step;
  const last = c.part >= c.parts - 1;
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || s.say || 'Read the recipe. Then tap what it says!', totalWords: item.words?.length ?? 0 });
  const clue = useClue(item, f, { focus: item.focus });
  const done = f.phase === 'celebrate' || f.phase === 'done';

  useEffect(() => {
    if (f.phase !== 'done' || last) return undefined;
    const t = setTimeout(() => f.next(), NEXT_LINE_MS);
    return () => clearTimeout(t);
  }, [f.phase]);

  function tap(h, el) {
    if (f.locked) return;
    if (h.id === s.bowl) {
      f.speak('Read the recipe card. Then tap the thing it says!');
      return;
    }
    if (h.id === item.at) {
      f.right(h.id, { el: el.closest('.quest-room-layer')?.querySelector(`[data-hotspot="${s.bowl}"]`) ?? el, word: clue.word });
      return;
    }
    if (f.step >= 3) return; // the companion is showing it
    f.wrong(h.id, { consequence: item.oops?.[h.id] ?? h.oops });
  }

  const gives = last && done ? s.gives : null;
  const bag = gives && !c.world.bag.includes(gives) ? [...c.world.bag, gives] : c.world.bag;
  return (
    <GameFrame f={f} room>
      <Room
        quest={quest} room={s.room} world={c.world} onTap={tap} enter={c.part === 0} bowl={s.bowl}
        wrongKey={f.wrongKey} rightKey={done ? s.bowl : null} target={f.step >= 3 && !done ? item.at : null}
        usedExtra={done ? [item.at] : []}
        reveal={gives && quest.things?.[gives] ? { at: s.bowl, thing: quest.things[gives] } : null}
      />
      <div class="quest-top">
        <div class={`quest-recipe ${c.part === 0 ? 'is-enter' : ''}`}>
          <span class="quest-clue-pin" aria-hidden="true" />
          {s.lines.map((l, k) => {
            const now = k === c.part;
            const past = k < c.part || (now && done);
            return (
              <div key={l.id} class={`quest-recipe-line ${now ? 'is-now' : ''} ${past ? 'is-done' : ''}`}>
                <span class="quest-recipe-mark" aria-hidden="true">{past ? <Twinkle size={26} /> : <span class="quest-recipe-dot" />}</span>
                {now
                  ? <ReadingText text={item.text} words={item.words} stage={item.stage} size="lg" glow={clue.glow} lit={clue.lit} gold={clue.gold}
                    onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'} />
                  : <ReadingText text={l.text} words={l.words} stage={l.stage} size="lg" gold={past ? (l.words ?? []).map((_, j) => j) : []}
                    isKnown={isKnown} />}
              </div>
            );
          })}
        </div>
      </div>
      {quest.things && bag.length > 0 && <div class="quest-bottom"><Bag quest={quest} ids={bag} fresh={gives} /></div>}
    </GameFrame>
  );
}
