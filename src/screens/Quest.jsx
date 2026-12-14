// Quest: one story from the town map, played step by step (PLAN T4.1). params { questId }.
//   - engine/quest.js runs it: every reading step is recorded like a Play item; progress is saved after each step,
//     so Back or a reload resumes at the first unfinished step;
//   - minigame steps play the existing games (GAMES) inside the same PlayerContext as Play; story steps render
//     components/quest/*;
//   - before each step the daily timer is asked; at the limit Rest opens (she picks up here another day);
//   - the end shows the payoff and what rewards.onQuestDone paid. No girl's numbers are shown here.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { getRecipe } from '../lib/profiles.js';
import { createSession } from '../lib/session.js';
import { getSparkles } from '../lib/rewards.js';
import { createQuestRun } from '../engine/quest.js';
import { GAMES } from '../games/index.js';
import { PlayerContext } from '../games/GameFrame.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { Twinkle } from '../components/Icon.jsx';
import { QuestDialogue } from '../components/quest/QuestDialogue.jsx';
import { ReadSign, PickObject } from '../components/quest/ReadSign.jsx';
import { MagicWord } from '../components/quest/MagicWord.jsx';
import { QuestEnd } from '../components/quest/QuestEnd.jsx';
import '../styles/games.css';
import '../styles/quest.css';

export const meta = { id: 'quest', needsProfile: true, timed: true, safeForUpdate: false };

const STORY = { 'read-sign': ReadSign, 'pick-object': PickObject, 'magic-word': MagicWord };

export default function Quest({ params, items = content.items }) {
  const nav = useNav();
  const id = nav.profileId;
  const questId = params?.questId ?? nav.params?.questId;
  const store = useMemo(() => profileStore(id), [id]);
  const quest = useMemo(() => items.find((it) => it.id === questId && it.game === 'quest') ?? null, [items, questId]);
  const run = useMemo(() => (quest ? createQuestRun({ quest, items, storage: store, stages: stagesData.stages }) : null), [quest, id]);
  // the same player context as Play: her avatar, words she has mastered, the real-word list
  const session = useMemo(() => createSession({ items, storage: store, stages: stagesData.stages, timer: nav.timer }), [id, items]);
  const [cur, setCur] = useState(null); // { c, n } | { end, reward }
  const [sparkles, setSparkles] = useState(() => getSparkles(store));
  const active = useRef(false);
  const lastDone = useRef(null);

  const leave = () => {
    if (!active.current) return;
    active.current = false;
    nav.timer.endItem();
  };

  const show = () => {
    const c = run.current();
    if (!c) {
      // The end screen keeps the last step's item open: a limit reached during that step waits until she leaves
      // (Back / Map unmounts this screen, which ends the item), so Rest never hides her sparkles and gift.
      setCur({ end: true, reward: lastDone.current ?? run.lastReward() });
      return;
    }
    leave();
    if (!nav.timer.canStartNewItem()) {
      if (nav.hasScreen('rest')) nav.reset('rest', { profileId: id });
      return;
    }
    active.current = true;
    nav.timer.beginItem();
    setCur((p) => ({ c, n: (p?.n ?? 0) + 1 }));
  };

  useEffect(() => {
    if (!run) {
      nav.back();
      return undefined;
    }
    if (run.isComplete()) run.replay(); // opened again from the map: play it again (it stays finished)
    show();
    return leave;
  }, [run]);

  const player = useMemo(() => {
    const known = session.knownWords();
    return { recipe: getRecipe(id), isKnown: (w) => known.has(String(w).toLowerCase()), isReal: session.isReal };
  }, [session, cur?.n]);

  const onResult = (result) => {
    const r = run.answer(result);
    if (r.done) lastDone.current = r.reward;
    setSparkles(getSparkles(store));
  };
  const onDialogueNext = () => {
    const r = run.answer();
    if (r.done) lastDone.current = r.reward;
    show();
  };

  if (!run) return null;
  if (import.meta.env.DEV) window.__questStep = cur?.c ?? null; // QA: the e2e walk reads the step, never the child
  const { done, total } = run.progress();
  const c = cur?.c;
  let body = null;
  if (cur?.end) {
    body = <QuestEnd quest={quest} reward={cur.reward} onDone={() => nav.back()} />;
  } else if (c?.type === 'dialogue') {
    body = <QuestDialogue key={`${c.index}:${cur.n}`} step={c.step} onNext={onDialogueNext} />;
  } else if (c) {
    const Step = c.type === 'minigame' ? GAMES[c.item.game] : STORY[c.type];
    body = Step && <Step key={`${c.index}:${cur.n}`} item={c.item} onResult={onResult} hint={run.hint} onNext={show} />;
  }

  return (
    <main class="screen-fill game-play quest-play">
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={() => { leave(); nav.back(); }} />
      {!cur?.end && (
        <div class="quest-progress" role="img" aria-label={`${done} of ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} class={`quest-pip ${i < done ? 'is-done' : ''} ${i === c?.index ? 'is-now' : ''}`}>
              {i < done ? <Twinkle size={26} /> : null}
            </span>
          ))}
        </div>
      )}
      <div class="corner-tr">
        <span class="game-sparkles" aria-label={`${sparkles} sparkles`}>
          <Twinkle size={36} />
          <span>{sparkles}</span>
        </span>
      </div>
      <PlayerContext.Provider value={player}>{body}</PlayerContext.Provider>
    </main>
  );
}
