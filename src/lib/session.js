// A practice session for one girl (PLAN T3.5/T3.6 play loop): builds the pool from the content at or below her
// stage, asks the learner for the next item, records each result (learner -> daily history), pays sparkles, and
// respects the daily timer. Pure apart from the injected storage and timer; screens/Play.jsx renders it.
//
//   const s = createSession({ items, storage: profileStore(id), stages, timer: nav.timer });
//   if (!s.isPlaced()) ...placement, or s.startAt(START_STAGE)
//   const n = s.next();            // { item, reason } | { stop: 'rest' } | { stop: 'empty' }; begins the timer item
//   s.finish(n.item, result);      // result from the game's onResult; returns the learner event + { sparkles } paid now
//   s.leave();                     // the item is over (Next or Back): ends the timer item
import { createLearner, PASSAGE_MIN_WORDS } from '../engine/learner.js';
import { createHistory } from '../engine/history.js';
import { onItemResult } from './rewards.js';
import { itemWords } from './itemwords.js';
import { isTyped } from './typed.js';

export const NO_BABY_WORDS_FROM = 3; // from this stage up, "read one word, tap its picture" is too easy to be practice

/** Content `game` values this loop plays (message and quest belong to the phone and quests). */
export const PLAYABLE = ['read-pick', 'hear-pick', 'trap', 'chain', 'scramble', 'hink-pink', 'joke', 'riddle', 'silly'];
export const START_STAGE = 1; // where a girl starts when there is no placement screen yet

const lower = (w) => String(w).toLowerCase().replace(/[^a-z']/g, '');
const wordsOf = (text) => String(text ?? '').split(/\s+/).map(lower).filter(Boolean);
/** "Read one word, tap its picture": the easiest item there is. */
export const isOneWordPick = (it) => it.game === 'read-pick' && wordsOf(it.text).length === 1;

/**
 * @param {object} o
 * @param {Array} o.items content.json items
 * @param {{get(key, fallback?), set(key, value)}} o.storage her profileStore
 * @param {Array} o.stages content/stages.json stages
 * @param {{beginItem(), endItem(), canStartNewItem(): boolean}} o.timer nav.timer
 * @param {string[]} [o.games] the games of the map place she plays in (lib/places.js); default: all of PLAYABLE
 */
export function createSession({ items, storage, stages, timer, games = null, now = Date.now, rng = Math.random }) {
  const learner = createLearner({ storage, stages, now, rng });
  const history = createHistory({ storage, now });
  const byId = new Map(items.map((it) => [it.id, it]));
  let drop = 0; // 'down' signals this session: each lowers the stage cap by one (never below 0)
  let followUp = null; // a scramble's chain, played right after it
  let active = null;

  const cap = () => Math.max(0, learner.getStage() - drop);
  const pool = () => {
    const c = cap();
    // placement probes (placement: true) belong to the placement check only
    const open = items.filter((it) => PLAYABLE.includes(it.game) && !it.placement && Number.isInteger(it.stage) && it.stage <= c);
    // one-word read-picks leave the pool as she grows, unless one is due for review or there is nothing else to play
    const grown = c < NO_BABY_WORDS_FROM ? open : open.filter((it) => !isOneWordPick(it) || learner.isDue(it.id));
    const all = grown.length ? grown : open;
    if (!games) return all;
    // a place plays its own games while they still hold something new at her stage whose word has rested
    // (learner.wasRecent); after that every game joins in, so a place never falls back to the easy items of lower stages
    const seen = storage.get('learner')?.items ?? {};
    const here = all.filter((it) => games.includes(it.game));
    if (!here.some((it) => it.stage === c && !seen[it.id] && !learner.wasRecent(it))) return all;
    // a place has few typed items of its own at the first stages: while none of them fits, the typed ones of the other
    // games join in, or she would only tap there
    return here.some((it) => isTyped(it) && !learner.wasRecent(it)) ? here : all.filter((it) => games.includes(it.game) || isTyped(it));
  };

  const real = new Set();
  for (const it of items) {
    [it.text, it.answer, it.say, ...(it.choices ?? []), ...(it.words ?? []).map((w) => (typeof w === 'string' ? w : w.word)),
      ...(it.sentences ?? [])].forEach((t) => wordsOf(t).forEach((w) => real.add(w)));
  }

  function next() {
    if (!timer.canStartNewItem()) return { stop: 'rest' };
    let item = null;
    let reason = 'follow-up';
    if (followUp) {
      const f = byId.get(followUp);
      followUp = null;
      if (f && PLAYABLE.includes(f.game) && f.stage <= cap()) item = f;
    }
    if (!item) {
      const choice = learner.nextItem(pool());
      if (!choice) return { stop: 'empty' };
      ({ item, reason } = choice);
    }
    active = item.id;
    timer.beginItem();
    return { item, reason };
  }

  function finish(item, result) {
    const evt = learner.record(item.id, { ...result, kind: item.kind, pattern: item.pattern, stage: item.stage, words: itemWords(item) });
    // sparkles: only a newly mastered item pays (lib/rewards.js); never a tap, a try or the clock
    const { sparkles } = onItemResult(storage, evt);
    // the passage she just read had more than a third of its words tapped: quietly ease the rest of the session
    if ((result.totalWords | 0) >= PASSAGE_MIN_WORDS && learner.levelSignal() === 'down') drop++;
    if (item.game === 'scramble' && item.chain) followUp = item.chain;
    // 90%+ over 10 items at her stage: she moves up now, between items; the next next() uses the new pool. With 5
    // misses she goes quietly back one stage instead: that already eases the session, so one 'down' of this session is paid off.
    const before = learner.getStage();
    const levelUp = learner.advanceIfReady();
    if (levelUp) drop = 0;
    else if (learner.getStage() < before) drop = Math.max(0, drop - 1);
    history.onRecord({ ...evt, stage: learner.getStage() }); // the day's record shows the stage she ends up at
    return { ...evt, sparkles, levelUp };
  }

  function leave() {
    if (active === null) return;
    active = null;
    timer.endItem();
  }

  /** Words of single-word items she has mastered (for "You know this one, try it!"). */
  function knownWords() {
    // shortcut: reads the learner's stored state (v1 shape); swap for a learner API (isItemMastered) when it exists
    const st = storage.get('learner');
    const out = new Set();
    for (const [id, s] of Object.entries(st?.items ?? {})) {
      if (!s?.mastered) continue;
      const it = byId.get(id);
      const w = it && wordsOf(it.game === 'scramble' ? it.answer : it.text);
      if (w?.length === 1) out.add(w[0]);
    }
    return out;
  }

  return {
    learner,
    history,
    /** False until placement (or startAt) gave her a stage: the learner has stored nothing yet. */
    isPlaced: () => storage.get('learner') != null,
    startAt: (stage) => learner.setStage(stage),
    cap,
    pool,
    next,
    finish,
    leave,
    knownWords,
    isReal: (w) => real.has(lower(w)),
    hint: (item, attempt) => learner.hintLadder(item, attempt),
  };
}
