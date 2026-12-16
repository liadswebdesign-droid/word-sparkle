// Rewards (PLAN T4.2, BP-E). The ONLY module that pays sparkles or hands out gifts.
//
// THE SPARKLE RULE: a sparkle is paid for exactly three things.
//   (a) an item becoming mastered: learner.record() flags the one result that does it (`itemMastered`: a first-try
//       success on the item's 2nd Israel-local day). Pays MASTERED_PAYS, once per item, because mastery never un-happens;
//   (b) a finished quest, the FIRST time only, `quest.reward` sparkles (plus a surprise gift);
//   (c) a finished round of a word game (screens/PlayTogether.jsx): ROUND_PAYS, the same whatever happened in it, for the
//       first ROUNDS_PAID rounds of an Israel-local day. After that a round simply pays nothing and no one says so.
// Nothing is paid for taps, tries, hints, time, opening the app or a streak. Nothing expires or is lost, and sparkles
// are spent only on cosmetics (buy), never on skipping or buying reading.
//
//   onItemResult(storage, evt)   evt = learner.record(...)'s event. Returns { sparkles } paid now (0 if none).
//   onQuestDone(storage, quest)  quest = the content item (game 'quest'). Pays on the FIRST finish only.
//                                Returns { sparkles, gift, firstTime }; gift is null or { kind, id } (always new to her).
//   onRoundDone(storage, now?)   Returns { sparkles }. Keeps only today's date and how many rounds it paid (`rounds-paid`):
//                                no score, no game, no history.
//   getSparkles(storage)         her balance (number).
//   spend(storage, n)            false (and no change) when she has less than n.
//   buy(storage, itemId)         { ok, reason? }: a two-tap confirm in the UI, then this. Never below 0; a piece she owns
//                                is never charged twice.
//   masteredWords(storage, items) / playedDays(storage)   what the garden shows (words she can read, days she played).
import { grant, isOwned, pickGift, priceOf, shopItem } from './shop.js';
import { createHistory } from '../engine/history.js';
import { israelDate } from '../engine/days.js';

const KEY = 'sparkles';
export const MASTERED_PAYS = 1;
export const ROUND_PAYS = 1;
export const ROUNDS_PAID = 3; // a day

export const getSparkles = (storage) => Math.max(0, Math.floor(Number(storage.get(KEY, 0)) || 0));
const add = (storage, n) => storage.set(KEY, getSparkles(storage) + n);

export function onItemResult(storage, evt) {
  if (evt?.itemMastered !== true) return { sparkles: 0 };
  add(storage, MASTERED_PAYS);
  return { sparkles: MASTERED_PAYS };
}

export function onQuestDone(storage, quest) {
  const done = storage.get('quests-done', []);
  if (done.includes(quest.id)) return { sparkles: 0, gift: null, firstTime: false };
  storage.set('quests-done', [...done, quest.id]);
  const n = Math.max(0, Math.floor(Number(quest.reward) || 0));
  if (n) add(storage, n);
  const pick = pickGift(storage, quest.zone);
  if (pick) grant(storage, pick.id); // kept at once: she never loses a gift by leaving before she opens it
  return { sparkles: n, gift: pick ? { kind: pick.kind, id: pick.id } : null, firstTime: true };
}

export function onRoundDone(storage, now = Date.now()) {
  const day = israelDate(now);
  const had = storage.get('rounds-paid', null);
  const n = had?.day === day && Number.isInteger(had.n) ? had.n : 0;
  if (n >= ROUNDS_PAID) return { sparkles: 0 };
  storage.set('rounds-paid', { day, n: n + 1 });
  add(storage, ROUND_PAYS);
  return { sparkles: ROUND_PAYS };
}

export function spend(storage, n) {
  const have = getSparkles(storage);
  if (!Number.isFinite(n) || n < 0 || have < n) return false;
  storage.set(KEY, have - n);
  return true;
}

/** Buys one cosmetic. reason: 'unknown' | 'owned' | 'short' (not enough sparkles; nothing changes). */
export function buy(storage, itemId) {
  const it = shopItem(itemId);
  if (!it) return { ok: false, reason: 'unknown' };
  if (isOwned(storage, itemId)) return { ok: false, reason: 'owned' };
  if (!spend(storage, priceOf(itemId))) return { ok: false, reason: 'short' };
  grant(storage, itemId);
  return { ok: true };
}

// ---- the garden: words she can read -----------------------------------------------------------------------------
const GAMES_WITH_A_WORD = ['read-pick', 'hear-pick', 'scramble'];
const clean = (t) => String(t ?? '').toLowerCase().replace(/[^a-z']/g, '');

/** The single word an item teaches, or null (letters, sentences, jokes and nonsense words have none). */
export function wordOf(it) {
  if (!it || !GAMES_WITH_A_WORD.includes(it.game) || (it.kind !== 'real' && it.kind !== 'heart')) return null;
  if (String(it.pattern ?? '').startsWith('letter:')) return null;
  // read-pick: the word on the card (text); hear-pick and scramble: the word she picks or builds (answer)
  const raw = it.game === 'read-pick' ? it.text : (it.answer ?? it.text);
  const parts = String(raw ?? '').trim().split(/\s+/);
  const w = parts.length === 1 ? clean(parts[0]) : '';
  return w.length > 1 ? w : null;
}

/** Her mastered words, oldest first, one per word: [{ id, word }]. Reads the learner's stored state (v1 shape). */
export function masteredWords(storage, items) {
  const st = storage.get('learner', null);
  const byId = new Map(items.map((it) => [it.id, it]));
  const seen = new Set();
  const out = [];
  for (const [id, s] of Object.entries(st?.items ?? {})) {
    if (!s?.mastered) continue;
    const w = wordOf(byId.get(id));
    if (!w || seen.has(w)) continue;
    seen.add(w);
    out.push({ id, word: w });
  }
  return out;
}

/** The Israel-local dates she played (a record with at least one item), oldest first. Only ever grows. */
export function playedDays(storage) {
  const h = createHistory({ storage });
  return h.dates().filter((d) => (h.day(d)?.items ?? 0) > 0);
}
