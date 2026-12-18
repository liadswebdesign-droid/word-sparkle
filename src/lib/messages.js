// The phone's texts (PLAN T2.4): which messages a girl has, which are read, which are answered.
//
//   inbox(profileId, stage, now?, messages?) -> [{ ...message, deliveredOn, read, replied, narrated }]
//   unreadCount(profileId, stage, now?, messages?)   unreadCountFor(profileId, now?)   (the Hub badge can use this)
//   markRead(profileId, id)        replyTo(profileId, msg, choice, opts) -> { correct, reward, already? }
//
// Pacing: at most PER_DAY new messages per Israel-local day, only ones at or below her stage, oldest first (zone, then
// file order). The quota is per calendar day and never banks: a day she does not open the phone adds nothing to a
// backlog, and nothing ever expires or is removed once delivered.
// Reading rule: a delivered message above her stage (the stage fell after delivery) comes back with `narrated: true`;
// the UI plays it and shows no text. A narrated message needs no reply and records no learner result.
// State, per girl, in profileStore key `phone`: { v:1, delivered:[{id,day}], read:{id:true}, replied:{id:choice}, rewarded:{id:true} }.
import content from '../gen/content.json';
import stagesJson from '../../content/stages.json';
import { profileStore } from './store.js';
import { israelDate } from '../engine/days.js';
import { createLearner } from '../engine/learner.js';
import { createHistory } from '../engine/history.js';

export const PER_DAY = 3;
const KEY = 'phone';

/** Display names are placeholders until the girls choose (PLAN D5); art is public/art/char-<id>.webp. */
export const CHARACTERS = Object.freeze({
  unicorn: { name: 'Unicorn', art: 'art/char-unicorn.webp' },
  muddler: { name: 'Muddler', art: 'art/char-muddler.webp' },
  'friend-1': { name: 'Sunny', art: 'art/char-friend-1.webp' },
  'friend-2': { name: 'Pearl', art: 'art/char-friend-2.webp' },
  'friend-3': { name: 'Nova', art: 'art/char-friend-3.webp' },
});

/** Every phone message in the generated content, in file order. */
export const allMessages = () => (content.items || []).filter((i) => i.game === 'message');

const stageOfMessage = (m) => (Number.isInteger(m.stage) ? m.stage : m.zone);
const fresh = () => ({ v: 1, delivered: [], read: {}, replied: {}, rewarded: {} });
const load = (profileId) => {
  const s = profileStore(profileId).get(KEY, null);
  return s && s.v === 1 ? { ...fresh(), ...s } : fresh();
};
const save = (profileId, state) => profileStore(profileId).set(KEY, state);

export function inbox(profileId, stage, now = Date.now(), messages = allMessages()) {
  const st = load(profileId);
  const today = israelDate(now);
  const byId = new Map(messages.map((m) => [m.id, m]));
  const have = new Set(st.delivered.map((d) => d.id));
  const slots = PER_DAY - st.delivered.filter((d) => d.day === today).length;
  if (slots > 0) {
    const next = messages
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => !have.has(m.id) && stageOfMessage(m) <= stage)
      // planner 2026-12-13: messages near her stage first (zone >= stage-1), in story order; easier ones after
      .sort((a, b) => (a.m.zone < stage - 1) - (b.m.zone < stage - 1) || a.m.zone - b.m.zone || a.i - b.i)
      .slice(0, slots);
    if (next.length) {
      st.delivered = [...st.delivered, ...next.map(({ m }) => ({ id: m.id, day: today }))];
      save(profileId, st);
    }
  }
  return st.delivered
    .filter((d) => byId.has(d.id))
    .map((d) => {
      const m = byId.get(d.id);
      return { ...m, deliveredOn: d.day, read: !!st.read[d.id], replied: st.replied[d.id] ?? null, narrated: stageOfMessage(m) > stage };
    });
}

export const unreadCount = (profileId, stage, now, messages) => inbox(profileId, stage, now, messages).filter((m) => !m.read).length;

const learnerFor = (profileId) => createLearner({ storage: profileStore(profileId), stages: stagesJson.stages });
/** The Hub badge: her unread count at her own stage. */
export const unreadCountFor = (profileId, now) => unreadCount(profileId, learnerFor(profileId).getStage(), now);

export function markRead(profileId, id) {
  const st = load(profileId);
  if (st.read[id]) return;
  st.read[id] = true;
  save(profileId, st);
}

/**
 * She taps one preset reply. A wrong one changes nothing (she tries again); the right one is recorded once as a
 * 'real' learner result (firstTry = opts.firstTry, no hints, tappedWords/totalWords = the words she tapped for help) and grants the message's `reward` sparkles once.
 */
export function replyTo(profileId, msg, choice, { firstTry = true, tappedWords = 0, totalWords = 0, learner, history, now = Date.now } = {}) {
  if (!msg.reply) throw new TypeError(`replyTo: ${msg.id} has no reply`);
  const st = load(profileId);
  if (st.replied[msg.id]) return { correct: true, reward: 0, already: true };
  if (choice !== msg.reply.answer) return { correct: false, reward: 0 };
  const ps = profileStore(profileId);
  const evt = (learner || createLearner({ storage: ps, stages: stagesJson.stages, now })).record(msg.id, {
    correct: true, firstTry, hintsUsed: 0, tappedWords, totalWords, kind: 'real', pattern: msg.pattern, stage: stageOfMessage(msg),
  });
  (history || createHistory({ storage: ps, now })).onRecord(evt);
  st.replied[msg.id] = choice;
  st.read[msg.id] = true;
  let reward = 0;
  if (msg.reward > 0 && !st.rewarded[msg.id]) {
    reward = msg.reward;
    st.rewarded[msg.id] = true;
    ps.set('sparkles', (Number(ps.get('sparkles', 0)) || 0) + reward);
  }
  save(profileId, st);
  return { correct: true, reward };
}
