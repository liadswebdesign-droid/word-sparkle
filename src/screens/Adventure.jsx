// Adventure: a chapter she runs, jumps and flies through (docs: adventure/*). params { chapterId? }.
//   - adventure/world.js moves her, view.js draws it, World.jsx holds the scene's elements; nothing here renders while she
//     runs. This screen only acts at events: a spot, the end of a scene, the way back;
//   - a spot stops her: a talk (TalkPanel), a spell she types (SpellPanel, spells.js) or a puzzle (PuzzleSpot);
//   - adventure/run.js keeps her place after every spot (Back or a reload: she stands at the last finished one) and records
//     each spell and puzzle like a quest step;
//   - before each spot the daily timer is asked; at the limit Rest opens. Running never keeps her past it for long;
//   - a level-up earned at a spot is celebrated before she runs on (components/LevelUp.jsx);
//   - what is on the screen never shows a level, a count or a comparison. Stars she catches are only fun.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { getRecipe, listProfiles } from '../lib/profiles.js';
import { createSession } from '../lib/session.js';
import { getSparkles } from '../lib/rewards.js';
import { hush, say, unlockAudio } from '../lib/audio.js';
import { loadPlayData } from '../play/data.js';
import { dictOf } from '../play/dict.js';
import { PlayerContext } from '../games/GameFrame.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { Twinkle } from '../components/Icon.jsx';
import { LevelUp, LEVEL_UP_LINE } from '../components/LevelUp.jsx';
import { QuestEnd } from '../components/quest/QuestEnd.jsx';
import { BANDS, bandOf } from '../adventure/bands.js';
import { CHAPTER_1, createAdventureRun } from '../adventure/run.js';
import { WORDS, chapterOf } from '../adventure/data.js';
import { World, sceneArt } from '../adventure/World.jsx';
import { Controls, newInput } from '../adventure/Controls.jsx';
import { SpellPanel } from '../adventure/SpellPanel.jsx';
import { TalkPanel } from '../adventure/TalkPanel.jsx';
import { PuzzleSpot } from '../adventure/PuzzleSpot.jsx';
import { Home } from '../adventure/Home.jsx';
import { openSpot } from '../adventure/world.js';
import { readyArt, thingArt } from '../adventure/art.js';
import { named } from '../adventure/spells.js';
import '../styles/games.css';
import '../styles/quest.css';
import '../styles/adventure.css';

export const meta = { id: 'adventure', needsProfile: true, timed: true, safeForUpdate: false };

const FEET = 436; // where her feet are on the 800-high screen while the keys are open: between the clue and her letters
const WIPE_MS = 380;
const LEAVE_MS = 260; // the panel slides away (styles/adventure.css adv-dock-out)
const ART_MS = 5000; // never wait longer for pictures
const GRACE_MS = 60 * 1000; // at the daily limit she may run on this long, if no spot comes first
const PAYOFF = { speaker: 'muddler', say: 'You saved me! And look, we have a piece of a very old map!' };

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Adventure({ params }) {
  const nav = useNav();
  const id = nav.profileId;
  const store = useMemo(() => profileStore(id), [id]);
  const chapter = useMemo(() => chapterOf(params?.chapterId ?? CHAPTER_1), [params?.chapterId]);
  const run = useMemo(() => {
    const r = createAdventureRun({ chapter, storage: store, stages: stagesData.stages, words: WORDS });
    if (r.isComplete()) r.replay(); // opened again after the end: from the start (it stays finished)
    return r;
  }, [chapter, store]);
  const recipe = useMemo(() => getRecipe(id), [id]);
  const session = useMemo(() => createSession({ items: content.items, storage: store, stages: stagesData.stages, timer: nav.timer }), [id]);
  const dict = useRef(null); // the big word list; until it is here, the words of the reading items
  const player = useMemo(() => {
    const known = session.knownWords();
    return { recipe, isKnown: (w) => known.has(String(w).toLowerCase()), isReal: (w) => dict.current?.isWord(w) || session.isReal(w) };
  }, [session]);
  const input = useMemo(newInput, []);
  const api = useRef(null);
  const reduced = useMemo(calm, []);

  const [scene, setScene] = useState(null); // { n, scene, done, made, start, face, flying, before }
  const [panel, setPanel] = useState(null); // { n, spot, band, leaving }
  const [busy, setBusy] = useState(true); // a show, a wipe: her buttons rest
  const [flying, setFlying] = useState(false);
  const [wiped, setWiped] = useState(true); // the white cloud over a scene change
  const [moment, setMoment] = useState(null); // the level-up celebration: what comes after it
  const [home, setHome] = useState(0); // the way home: 1 on the cloud, 2 the map falls
  const [end, setEnd] = useState(null); // { reward }
  const [sparkles, setSparkles] = useState(() => getSparkles(store));
  const live = useRef(true);
  const active = useRef(false); // an item of the daily timer is open
  const last = useRef(null); // the last spot's reward, level-up

  // ---- the daily timer: one item from spot to spot ------------------------------------------------------------------
  const close = () => {
    if (!active.current) return;
    active.current = false;
    nav.timer.endItem();
  };
  /** May she go on? Else Rest opens; her place is saved. */
  const open = () => {
    close();
    if (!nav.timer.canStartNewItem()) {
      if (nav.hasScreen('rest')) nav.reset('rest', { profileId: id });
      return false;
    }
    active.current = true;
    nav.timer.beginItem();
    return true;
  };
  const resting = useRef(false); // she runs and no spot, show or panel is on
  resting.current = !panel && !busy && !moment && !end;
  useEffect(() => {
    let over = 0;
    const t = setInterval(() => {
      over = resting.current && !nav.timer.canStartNewItem() ? over + 5000 : 0;
      if (over >= GRACE_MS) close();
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // ---- scenes ---------------------------------------------------------------------------------------------------------
  async function enter(at, { start, face = 1, flying: air = false } = {}) {
    const next = chapter.scenes[at];
    setBusy(true);
    setWiped(true);
    const made = run.made();
    await Promise.all([pause(scene ? WIPE_MS : 0), Promise.race([readyArt(sceneArt({ scene: next, made, words: WORDS, recipe })), pause(ART_MS)])]);
    if (!live.current) return;
    run.enter(next.id);
    setFlying(air);
    // she cannot walk from the castle back into the sky: she came on the wing
    setScene((p) => ({ n: (p?.n ?? 0) + 1, at, scene: next, done: run.place().done, made, start, face, flying: air, before: at > 0 && chapter.scenes[at - 1].mode !== 'fly' }));
    await pause(60);
    if (!live.current) return;
    setWiped(false);
    setBusy(false);
    // the next scene's pictures, while she plays this one
    if (chapter.scenes[at + 1]) setTimeout(() => live.current && readyArt(sceneArt({ scene: chapter.scenes[at + 1], made, words: WORDS, recipe })), 4000);
  }

  useEffect(() => {
    live.current = true;
    loadPlayData().then((d) => { dict.current = dictOf(d); }).catch(() => {}); // without it the reading items' words must do
    if (!open()) return undefined;
    const { scene: sceneId, done, at } = run.place();
    const no = Math.max(0, chapter.scenes.findIndex((s) => s.id === sceneId));
    const spot = chapter.scenes[no].spots.find((s) => s.id === at); // the last finished one, when it is in this scene
    enter(no, { start: params?.x ?? spot?.x, flying: chapter.scenes[no].mode === 'fly' && done.includes('s-fly') });
    return () => { live.current = false; close(); hush(); };
  }, [run]);

  // ---- what happens on the way -------------------------------------------------------------------------------------------
  const onEvent = (e) => {
    if (e.type === 'spot') reach(e.id);
    else if (e.type === 'exit' && scene.at + 1 < chapter.scenes.length) enter(scene.at + 1);
    else if (e.type === 'back') {
      const before = chapter.scenes[scene.at - 1];
      enter(scene.at - 1, { start: before.level.exit - 130, face: -1 });
    }
  };

  function reach(spotId) {
    if (!open()) return;
    const spot = scene.scene.spots.find((s) => s.id === spotId);
    const band = bandOf(run.learner.getStage()) ?? BANDS[0];
    if (spot.type === 'spell') api.current.view.lift(FEET);
    setPanel((p) => ({ n: (p?.n ?? 0) + 1, spot, band }));
  }

  /** The panel slides away and the world has the screen again. */
  async function fold() {
    setBusy(true);
    setPanel((p) => p && { ...p, leaving: true });
    api.current?.view.lift(null);
    await pause(LEAVE_MS);
    if (live.current) setPanel(null);
    return live.current && !!api.current;
  }
  function finish(spot, more) {
    const r = run.finish(spot.id, more);
    last.current = r;
    setSparkles(getSparkles(store));
    return r;
  }
  /** The spot's show is over: celebrate a level-up, or on she goes. */
  function goOn(spot) {
    if (spot.done) say(spot.done);
    setBusy(false);
  }
  async function afterShow(spot) {
    if (!live.current) return;
    if (last.current?.levelUp) {
      last.current = { ...last.current, levelUp: null };
      if (api.current) api.current.w.hold = true;
      setMoment({ then: () => { if (api.current) api.current.w.hold = false; goOn(spot); } });
    } else goOn(spot);
  }

  async function onSpell(spot, band, { word, result }) {
    finish(spot, { word, result: { ...result, stage: band } });
    const ready = readyArt([thingArt(word, WORDS[word]).src]);
    say(named(WORDS[word]));
    if (!(await fold())) return;
    await ready;
    await api.current?.place(spot.id, word);
    await api.current?.act(spot.id, word);
    if (spot.needs === 'fly') setFlying(true);
    afterShow(spot);
  }
  async function onPuzzle(spot) {
    if (!(await fold())) return;
    openSpot(api.current.w, spot.id);
    api.current.w.hold = true;
    await api.current.solve(spot.id);
    afterShow(spot);
  }
  async function onTalk(spot) {
    const r = finish(spot);
    if (r.done) {
      setHome((h) => Math.max(h, 2)); // the map has fallen by now, whatever the lines said
      await pause(home < 2 ? 1900 : 0);
      if (!live.current) return;
      setPanel(null);
      setEnd({ reward: r.reward }); // the item stays open: a limit reached now waits until she leaves this screen
      return;
    }
    if (!(await fold())) return;
    openSpot(api.current.w, spot.id);
    setBusy(false);
  }
  /** The last talk is the way home: it begins and the map falls when the lines speak of it. */
  const onLine = (spot) => (i) => {
    if (spot.id !== chapter.scenes.at(-1).spots.at(-1).id) return;
    const { say: text } = spot.lines[i];
    if (/\bmap\b/i.test(text)) setHome(2);
    else if (/\bhome\b/i.test(text)) setHome((h) => Math.max(h, 1));
  };

  const seed = useMemo(() => {
    const girls = listProfiles();
    return Math.max(0, girls.findIndex((p) => p.id === id)) + run.plays() * Math.max(1, girls.length);
  }, [run]);

  if (import.meta.env.DEV) window.__adv = { api, input, run, chapter }; // QA reads her place here
  const spot = panel?.spot;
  let body = null;
  if (spot?.type === 'spell') {
    body = (
      <SpellPanel key={panel.n} spot={spot} band={panel.band} words={WORDS} player={player} show={(w) => api.current?.silly(w)}
        fizzle={() => api.current?.fizzle()} onDone={(r) => onSpell(spot, panel.band, r)} />
    );
  } else if (spot?.type === 'puzzle') {
    body = (
      <PuzzleSpot key={panel.n} spot={spot} band={panel.band} seed={seed} player={player} hint={run.hint}
        onResult={(r) => finish(spot, { result: { ...r, stage: panel.band } })} onNext={() => onPuzzle(spot)} />
    );
  } else if (spot?.type === 'talk') {
    body = <TalkPanel key={panel.n} lines={spot.lines} onLine={onLine(spot)} onDone={() => onTalk(spot)} />;
  }

  return (
    <main class={`screen-fill game-play adv-play ${panel ? 'is-talking' : ''}`} onPointerDown={() => unlockAudio()}>
      {scene && (
        <World key={scene.n} scene={scene.scene} done={scene.done} made={scene.made} start={scene.start} face={scene.face} flying={scene.flying} before={scene.before}
          words={WORDS} recipe={recipe} input={input} api={api} onEvent={onEvent} reduced={reduced} />
      )}
      {scene && <Controls key={`c${scene.n}`} input={input} flying={flying} away={busy || !!panel || !!moment || !!end} />}
      {home > 0 && <Home recipe={recipe} map={home > 1} />}
      <PlayerContext.Provider value={player}>
        {body && <div class={`adv-panel ${panel.leaving ? 'is-leaving' : ''}`}>{body}</div>}
        {end && <QuestEnd quest={{ payoff: chapter.payoff ?? PAYOFF }} reward={end.reward} onDone={() => { close(); nav.replace('map'); }} />}
      </PlayerContext.Provider>
      <RoundButton class="corner-tl adv-back" icon="back" label="Back" onClick={() => { close(); nav.back(); }} />
      {!(spot && spot.type !== 'talk' && !panel.leaving) && ( // a clue and a puzzle need the room
        <div class="corner-tr adv-corner">
          <span class="game-sparkles" aria-label={`${sparkles} sparkles`}>
            <Twinkle size={36} />
            <span>{sparkles}</span>
          </span>
        </div>
      )}
      {moment && <LevelUp line={LEVEL_UP_LINE} onDone={() => { const { then } = moment; setMoment(null); then(); }} />}
      <div class={`adv-wipe ${wiped ? 'is-on' : ''}`} aria-hidden="true" />
    </main>
  );
}
