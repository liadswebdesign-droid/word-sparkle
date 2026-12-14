// Quest: one story from the town map, played step by step (PLAN T4.1). params { questId }.
//   - engine/quest.js runs it: every reading step is recorded like a Play item; progress is saved after each step,
//     so Back or a reload resumes at the first unfinished step;
//   - minigame steps play the existing games (GAMES) inside the same PlayerContext as Play; story steps render
//     components/quest/*;
//   - before each step the daily timer is asked; at the limit Rest opens (she picks up here another day);
//   - a room step's room is the whole screen: its picture is the story background (SceneBg art), and the step lays
//     its hotspots over it (components/quest/Room.jsx); other steps show the room she is in, else the zone's place;
//   - a level-up earned on a step (run.answer -> levelUp) is celebrated as she moves on (components/LevelUp.jsx);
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
import { EscapeStep, isEscapeStep } from '../components/quest/EscapeStep.jsx';
import { SCENES, sceneOfZone } from '../lib/scenes.js';
import { SceneBg } from '../components/scene/SceneBg.jsx';
import { LevelUp, levelUpLine } from '../components/LevelUp.jsx';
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
  const pendingUp = useRef(null); // a level-up earned on the step in front of her: celebrated when she moves on
  const [moment, setMoment] = useState(null); // { line } while the level-up celebration shows
  const lastRoom = useRef(null); // the room behind the end screen

  const leave = () => {
    if (!active.current) return;
    active.current = false;
    nav.timer.endItem();
  };

  const show = () => {
    if (pendingUp.current) {
      const to = pendingUp.current.to;
      pendingUp.current = null;
      leave();
      setMoment({ line: levelUpLine(to) });
      return;
    }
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
    if (r.levelUp) pendingUp.current = r.levelUp;
    setSparkles(getSparkles(store));
  };
  const onDialogueNext = () => {
    const r = run.answer();
    if (r.done) lastDone.current = r.reward;
    show();
  };

  if (!run) return null;
  if (import.meta.env.DEV) {
    window.__questStep = cur?.c ?? null; // QA: the e2e walk reads the step, never the child
    // QA: the quest walk passes a minigame step (each game has its own QA) as a first-try answer
    window.__questPassGame = () => {
      if (cur?.c?.type !== 'minigame') return false;
      onResult({ correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: 1 });
      show();
      return true;
    };
  }
  const { done, total } = run.progress();
  const c = cur?.c;
  let body = null;
  if (cur?.end) {
    body = <QuestEnd quest={quest} reward={cur.reward} onDone={() => nav.back()} />;
  } else if (c?.type === 'dialogue') {
    body = <QuestDialogue key={`${c.index}:${cur.n}`} step={c.step} onNext={onDialogueNext} />;
  } else if (c && isEscapeStep(c.type)) {
    body = <EscapeStep key={`${c.index}:${cur.n}`} c={c} quest={quest} onResult={onResult} hint={run.hint} onNext={show} />;
  } else if (c) {
    const Step = c.type === 'minigame' ? GAMES[c.item.game] : STORY[c.type];
    body = Step && <Step key={`${c.index}:${cur.n}`} item={c.item} onResult={onResult} hint={run.hint} onNext={show} />;
  }

  // the quest's place; a step may name another scene (`scene`), and the change crossfades as that step starts. In a
  // room quest the room she is in is the background (its hotspots lie over it, so it is drawn whole, never a card)
  const stepScene = c?.step?.scene ?? c?.item?.scene;
  const scene = SCENES[stepScene] ? stepScene : sceneOfZone(quest?.zone);
  const roomId = SCENES[stepScene] ? null : (c?.world?.room ?? (cur?.end ? lastRoom.current : null));
  if (c?.world) lastRoom.current = c.world.room ?? lastRoom.current;
  const roomArt = roomId ? quest.rooms?.[roomId]?.art : undefined;

  return (
    <main class="screen-fill game-play quest-play has-scene">
      <SceneBg scene={scene} art={roomArt} />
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
      <PlayerContext.Provider value={player}>{moment ? null : body}</PlayerContext.Provider>
      {moment && <LevelUp line={moment.line} onDone={() => { setMoment(null); show(); }} />}
    </main>
  );
}
