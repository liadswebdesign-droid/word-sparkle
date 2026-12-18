import { describe, it, expect, beforeEach } from 'vitest';
import { inbox, unreadCount, markRead, replyTo, PER_DAY, CHARACTERS } from './messages.js';
import { profileStore, removeProfileData } from './store.js';
import { createLearner } from '../engine/learner.js';
import stagesJson from '../../content/stages.json';

// Fixture follows content/README.md "Game items" (message) exactly.
const msg = (id, zone, extra = {}) => ({
  id, zone, stage: zone, kind: 'real', game: 'message', from: 'unicorn', text: `Hi ${id}.`, ...extra,
});
const M = [
  msg('m1', 1), msg('m2', 1), msg('m3', 1), msg('m4', 1), msg('m5', 1),
  msg('m6', 2, { from: 'friend-1', reply: { choices: ['yes', 'no'], answer: 'yes' }, reward: 5 }),
  msg('m0', 0, { from: 'muddler' }),
];
const D1_NOON = Date.UTC(2026, 11, 13, 10, 0); // 12:00 Israel, 2026-12-13
const D1_LATE = Date.UTC(2026, 11, 13, 21, 30); // 23:30 Israel, same day
const D2_EARLY = Date.UTC(2026, 11, 13, 22, 30); // 00:30 Israel, 2026-12-14
const ids = (list) => list.map((m) => m.id);

beforeEach(() => {
  removeProfileData('a');
  removeProfileData('b');
});

describe('unlock pacing', () => {
  it('delivers PER_DAY on a day, oldest first (zone, then file order)', () => {
    expect(PER_DAY).toBe(3);
    expect(ids(inbox('a', 5, D1_NOON, M))).toEqual(['m0', 'm1', 'm2']);
  });
  it('adds nothing more later the same Israel day, even at 23:30', () => {
    inbox('a', 5, D1_NOON, M);
    expect(ids(inbox('a', 5, D1_LATE, M))).toEqual(['m0', 'm1', 'm2']);
  });
  it('rolls over at Israel midnight, not UTC midnight, and never banks missed days', () => {
    inbox('a', 5, D1_NOON, M);
    expect(ids(inbox('a', 5, D2_EARLY, M))).toEqual(['m0', 'm1', 'm2', 'm3', 'm4', 'm5']);
    const skipped = Date.UTC(2026, 11, 20, 10, 0); // a week later: still only 3 new
    expect(inbox('a', 5, skipped, M)).toHaveLength(7);
  });
  it('keeps delivered messages forever (nothing expires)', () => {
    inbox('a', 5, D1_NOON, M);
    expect(ids(inbox('a', 5, Date.UTC(2027, 5, 1), M))).toContain('m0');
  });
});

describe('the level window', () => {
  it('a reply to an easy message from a lower stage does not count toward it', () => {
    const learner = createLearner({ storage: profileStore('a'), stages: stagesJson.stages });
    learner.setStage(4);
    const reply = { choices: ['Yes', 'No'], answer: 'Yes' };
    replyTo('a', msg('w1', 1, { reply }), 'Yes', { learner });
    expect(learner.rollingRate()).toBeNull();
    replyTo('a', msg('w4', 4, { reply }), 'Yes', { learner });
    expect(learner.rollingRate()).toBe(1);
  });
});

describe('stage filter', () => {
  it('never delivers above her stage; delivers later when she reaches it', () => {
    expect(ids(inbox('a', 1, D1_NOON, M))).toEqual(['m0', 'm1', 'm2']);
    expect(ids(inbox('a', 1, D2_EARLY, M))).toEqual(['m0', 'm1', 'm2', 'm3', 'm4', 'm5']);
    expect(ids(inbox('a', 1, Date.UTC(2026, 11, 15, 10), M))).not.toContain('m6');
    expect(ids(inbox('a', 2, Date.UTC(2026, 11, 15, 10), M))).toContain('m6');
  });
  it('marks a delivered message narrated when her stage is now below it', () => {
    inbox('a', 2, D1_NOON, [msg('x', 2)]);
    const [m] = inbox('a', 1, D1_NOON, [msg('x', 2)]);
    expect(m.narrated).toBe(true);
    expect(inbox('a', 2, D1_NOON, [msg('x', 2)])[0].narrated).toBe(false);
  });
});

describe('read state', () => {
  it('counts unread and drops when read', () => {
    expect(unreadCount('a', 5, D1_NOON, M)).toBe(3);
    markRead('a', 'm1');
    expect(unreadCount('a', 5, D1_NOON, M)).toBe(2);
    markRead('a', 'm1');
    expect(unreadCount('a', 5, D1_NOON, M)).toBe(2);
  });
});

describe('reply and reward', () => {
  const m6 = M[5];
  it('a wrong reply changes nothing and can be retried', () => {
    expect(replyTo('a', m6, 'no')).toEqual({ correct: false, reward: 0 });
    expect(profileStore('a').get('sparkles', 0)).toBe(0);
    expect(profileStore('a').get('learner')).toBeNull();
  });
  it('the right reply records a learner result and grants the reward exactly once', () => {
    const r = replyTo('a', m6, 'yes');
    expect(r).toEqual({ correct: true, reward: 5 });
    expect(profileStore('a').get('sparkles')).toBe(5);
    expect(profileStore('a').get('learner').items.m6).toBeTruthy();
    expect(profileStore('a').get('learner').items.m6.kind).toBe('real');
    expect(replyTo('a', m6, 'yes')).toEqual({ correct: true, reward: 0, already: true });
    expect(profileStore('a').get('sparkles')).toBe(5);
    expect(profileStore('a').get('learner').items.m6.seen).toBe(1);
  });
  it('shows up as replied in the inbox', () => {
    inbox('a', 5, D1_NOON, M);
    inbox('a', 5, D2_EARLY, M);
    inbox('a', 5, Date.UTC(2026, 11, 15, 10), M);
    replyTo('a', m6, 'yes');
    const after = inbox('a', 5, Date.UTC(2026, 11, 15, 11), M).find((m) => m.id === 'm6');
    expect(after.replied).toBe('yes');
    expect(after.read).toBe(true);
  });
});

describe('two girls', () => {
  it('keep separate inboxes, read state and sparkles', () => {
    inbox('a', 5, D1_NOON, M);
    markRead('a', 'm0');
    expect(unreadCount('b', 5, D1_NOON, M)).toBe(3);
    expect(unreadCount('a', 5, D1_NOON, M)).toBe(2);
    replyTo('a', M[5], 'yes');
    expect(profileStore('b').get('sparkles', 0)).toBe(0);
  });
});

it('knows every character the content contract names', () => {
  for (const k of ['unicorn', 'muddler', 'friend-1', 'friend-2', 'friend-3']) expect(CHARACTERS[k].art).toMatch(/^art\/char-/);
});
