import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildContent, scrambleOrder, spellingTiles, GAMES } from '../../scripts/content-lib.mjs';

const REAL = path.resolve(import.meta.dirname, '../../content');
const DATA = ['stages.json', 'word-overrides.json', 'names.json', 'scramble-blocklist.json'];
// a scratch content folder with the real data files plus the given item files
function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'content-'));
  for (const f of DATA) fs.copyFileSync(path.join(REAL, f), path.join(dir, f));
  for (const [name, items] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), JSON.stringify({ items }));
  }
  return dir;
}
const build = (items) => buildContent({ contentDir: fixture({ 'f.json': items }) });
const base = (id, game, rest) => ({ id, zone: 3, kind: 'real', game, src: 'new', ...rest });

describe('content build', () => {
  it('tags items and attaches per-word graphemes', () => {
    const { items, errors } = build([
      base('a', 'read-pick', { zone: 1, text: 'The red hen got wet.', pictures: ['🐔', '🐶'], picture: '🐔' }),
      base('b', 'read-pick', { zone: 4, text: 'cake', pattern: 'a_e', pictures: ['🎂', '🐍'], picture: '🎂' }),
    ]);
    expect(errors).toEqual([]);
    expect(items[0]).toMatchObject({ id: 'a', stage: 1 });
    expect(items[1]).toMatchObject({ stage: 4, graphemes: ['c', 'a_e', 'k'], tricky: 'a_e' });
  });
  it('fails an item that reads above its zone and names the words', () => {
    const { errors } = buildContent({ contentDir: fixture({ 'zones/z2.json': [
      base('sign', 'read-pick', { zone: 2, text: 'The ship is at the dock at night.', pictures: ['🚢', '🌙'], picture: '🚢' }),
    ] }) });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/sign \(zone 2\) reads at stage 8/);
    expect(errors[0]).toMatch(/"ship" \(3, decode\)/);
    expect(errors[0]).toMatch(/"night" \(8, decode\)/);
  });
  it('choices are tagged too; nonsense items ignore heart words', () => {
    const { errors } = build([
      base('q', 'riddle', { zone: 1, kind: 'meaning', text: 'Can a pig dig?', choices: ['yes', 'night'], answer: 'yes' }),
      base('n', 'hear-pick', { zone: 0, kind: 'nonsense', say: 'was', choices: ['was', 'wap'], answer: 'was' }),
    ]);
    expect(errors.join('\n')).toMatch(/q \(zone 1\) reads at stage 8.*"night"/);
    expect(errors.join('\n')).toMatch(/n \(zone 0\) reads at stage 1/);
  });
  it('rejects bad items, duplicate ids, unknown games and untaggable words', () => {
    const { errors } = build([
      base('x', 'read-pick', { text: 'cat', pictures: ['🐱', '🐶'], picture: '🐱' }),
      base('x', 'read-pick', { text: 'cat', pictures: ['🐱', '🐶'], picture: '🐱' }),
      { id: 'y', zone: 13, kind: 'word', game: 'read-pick', text: '' },
      base('w', 'karaoke', { text: 'cat' }),
      base('z', 'read-pick', { text: 'hmm, Zork sat.', pictures: ['🐱', '🐶'], picture: '🐱' }),
      base('v', 'read-pick', { src: 'my head', text: 'cat', pictures: ['🐱', '🐶'], picture: '🐱' }),
    ]);
    expect(errors).toHaveLength(5);
    expect(errors[0]).toMatch(/id also used/);
    expect(errors[1]).toMatch(/zone must be.*kind must be.*text must be/);
    expect(errors[2]).toMatch(/w: game must be/);
    expect(errors[3]).toMatch(/"hmm".*"Zork" \(looks like a name/);
    expect(errors[4]).toMatch(/v: src, when given, must be/);
  });
  it('a read-pick passage may ask picture questions instead of one picture', () => {
    const passage = base('p', 'read-pick', { text: 'A frog sat on a log.', questions: [{ say: 'Who sat?', pictures: ['🐸', '🦀'], picture: '🐸' }] });
    expect(build([passage]).errors).toEqual([]);
    expect(build([{ ...passage, questions: [{ say: 'Who sat?', pictures: ['🐸', '🦀'], picture: '🐶' }] }]).errors.join()).toMatch(/questions\[0\]\.picture must be one of pictures/);
  });
  it('every T3.7 item (zones, messages, quests) names its origin in src', () => {
    const files = ['messages.json', 'quests.json', ...fs.readdirSync(path.join(REAL, 'zones')).map((f) => 'zones/' + f)];
    const missing = files.flatMap((f) => JSON.parse(fs.readFileSync(path.join(REAL, f), 'utf8')).items).filter((it) => !it.src).map((it) => it.id);
    expect(missing).toEqual([]);
  });
  it('the real content folder builds clean', () => {
    expect(buildContent({ contentDir: REAL }).errors).toEqual([]);
  });
});

// one passing and one failing fixture per game type
const GOOD = {
  'read-pick': base('rp', 'read-pick', { text: 'a red hat', pictures: ['🎩', '🐱', '🚌'], picture: '🎩' }),
  'hear-pick': base('hp', 'hear-pick', { say: 'ship', choices: ['ship', 'shop', 'chip'], answer: 'ship' }),
  trap: base('tr', 'trap', { kind: 'meaning', text: 'I put the hat ___ the dog.', choices: ['on', 'no'], answer: 'on', oops: { no: 'The hat says NO and runs off.' } }),
  chain: base('ch', 'chain', { words: ['ship', 'shop', 'chop', 'chip'] }),
  scramble: base('sc', 'scramble', { answer: 'ship', picture: '🚢', chain: 'ch' }),
  'hink-pink': base('hk', 'hink-pink', { say: 'a soaked puppy', choices: ['wet pet', 'wet dog', 'big pet'], answer: 'wet pet' }),
  joke: base('jk', 'joke', { kind: 'meaning', text: 'Do not bug me, said the bug.', answer: 'bug', meanings: ['a little crawly insect', 'to annoy someone'], pictures: ['🐞', '😤'] }),
  riddle: base('rd', 'riddle', { kind: 'meaning', text: 'What has hands but can not clap?', choices: ['a clock', 'a duck'], answer: 'a clock', explain: 'A clock has hands that point at the time.' }),
  silly: base('sl', 'silly', { kind: 'meaning', sentences: ['A frog can hop.', 'A plum can swim.'], silly: 1, explain: 'Plums cannot swim, they just float about thoughtfully.' }),
  message: base('ms', 'message', { from: 'unicorn', text: 'Can you help me?', reply: { choices: ['Yes!', 'No, I am a fish.'], answer: 'Yes!' }, reward: 2 }),
  quest: base('qs', 'quest', { title: 'The ship shop', steps: ['rp', 'hp', 'sc'] }),
  chat: base('ct', 'chat', { text: 'Let\'s sing!', live: 'lets-sing', picture: '🎤' }),
};
const BAD = {
  'read-pick': [{ picture: '🐶' }, /picture must be one of pictures/],
  'hear-pick': [{ choices: ['ship', 'chop'] }, /differ from the answer by exactly one grapheme: "chop"/],
  trap: [{ oops: {} }, /oops \(narrated\) must give a line for every wrong choice/],
  chain: [{ words: ['ship', 'shop', 'stop'] }, /"shop" -> "stop" must change exactly one grapheme/],
  scramble: [{ chain: 'rp' }, /chain "rp" is not a chain item/],
  'hink-pink': [{ choices: ['wet dog', 'big pet'], answer: 'wet dog' }, /must be two rhyming words/],
  joke: [{ answer: 'cat' }, /pun word\) must appear in text/],
  riddle: [{ answer: 'a clock!' }, /answer must be one of choices/],
  silly: [{ silly: 2 }, /silly must be the index/],
  message: [{ from: 'teacher' }, /from must be/],
  quest: [{ steps: ['rp', 'nope'] }, /step "nope" is not an item/],
  chat: [{ picture: 'mic' }, /picture must be an emoji/],
};

describe('game validator', () => {
  it('covers every game in the README table', () => {
    expect(Object.keys(GOOD).sort()).toEqual([...GAMES].sort());
    expect(Object.keys(BAD).sort()).toEqual([...GAMES].sort());
  });
  it('a good item of every game passes', () => {
    const { items, errors } = build(Object.values(GOOD));
    expect(errors).toEqual([]);
    expect(items).toHaveLength(GAMES.length);
  });
  for (const game of GAMES) {
    it(`${game}: a broken item fails`, () => {
      const [patch, msg] = BAD[game];
      const others = Object.values(GOOD).filter((it) => it.game !== game);
      const { errors } = build([...others, { ...GOOD[game], ...patch }]);
      expect(errors.join('\n')).toMatch(msg);
    });
  }
  it('narrated and emoji fields are never tagged', () => {
    const { errors } = build([
      ...Object.values(GOOD).filter((it) => it.game !== 'joke'),
      { ...GOOD.joke, zone: 1, meanings: ['thoughtfully enormous', 'extraordinary'], pictures: ['🐞', '😤'] },
    ]);
    expect(errors).toEqual([]);
  });
  it('an emoji field must hold an emoji, not a word', () => {
    const { errors } = build([{ ...GOOD['read-pick'], pictures: ['hat', '🐱'], picture: 'hat' }]);
    expect(errors.join('\n')).toMatch(/pictures must be 2-4 distinct emoji/);
  });
  it('hear-pick takes single letters for the letter-sound sweep', () => {
    const { items, errors } = build([base('l', 'hear-pick', { zone: 0, say: 'mmm', choices: ['m', 's', 't'], answer: 'm' })]);
    expect(errors).toEqual([]);
    expect(items[0]).toMatchObject({ stage: 0, graphemes: ['m'] });
    expect(build([base('l', 'hear-pick', { zone: 0, say: 'd', choices: ['d', 's'], answer: 'd' })]).errors.join()).toMatch(/stage 1/);
  });
  it('a scramble chain must start from the scrambled word; tiles come out scrambled', () => {
    const { items, errors } = build(Object.values(GOOD));
    expect(errors).toEqual([]);
    const sc = items.find((it) => it.id === 'sc');
    expect([...sc.tiles].sort()).toEqual(['i', 'p', 'sh']);
    expect(sc.tiles.join('')).not.toBe('ship');
    expect(items.find((it) => it.id === 'ch')).toMatchObject({ words: ['ship', 'shop', 'chop', 'chip'], wordGraphemes: [['sh', 'i', 'p'], ['sh', 'o', 'p'], ['ch', 'o', 'p'], ['ch', 'i', 'p']] });
    const { errors: e2 } = build([...Object.values(GOOD).filter((it) => it.game !== 'scramble'), { ...GOOD.scramble, answer: 'chip', picture: '🍟' }]);
    expect(e2.join()).toMatch(/must start with the scramble's answer "chip"/);
  });
  it('a quest step may not sit above the quest zone', () => {
    const { errors } = build([...Object.values(GOOD).filter((it) => it.game !== 'read-pick'), { ...GOOD['read-pick'], zone: 4 }]);
    expect(errors.join()).toMatch(/step "rp" is zone 4, above the quest's zone 3/);
  });
});

describe('spellingTiles', () => {
  it('digraphs keep one tile, a split digraph gives vowel + magic e, endings lose the dash', () => {
    expect(spellingTiles('ship', ['sh', 'i', 'p'])).toEqual(['sh', 'i', 'p']);
    expect(spellingTiles('cake', ['c', 'a_e', 'k'])).toEqual(['c', 'a', 'k', 'e']);
    expect(spellingTiles('fishing', ['f', 'i', 'sh', '-ing'])).toEqual(['f', 'i', 'sh', 'ing']);
    expect(spellingTiles('odd', ['odd'])).toEqual(['odd']);
    expect(spellingTiles('cat', ['x'])).toEqual(['c', 'a', 't']); // graphemes that do not spell the word: letters
  });
  it('a magic-e scramble in the build joins back to its answer', () => {
    const { items, errors } = build([
      base('ck', 'chain', { zone: 4, words: ['cake', 'lake', 'like'] }),
      base('sk', 'scramble', { zone: 4, answer: 'cake', picture: '🎂', chain: 'ck' }),
    ]);
    expect(errors).toEqual([]);
    const tiles = items.find((it) => it.id === 'sk').tiles;
    expect([...tiles].sort()).toEqual(['a', 'c', 'e', 'k']);
    expect(tiles.join('')).not.toBe('cake');
  });
});

describe('scrambleOrder', () => {
  it('never returns the original order and keeps one tile per grapheme', () => {
    for (let seed = 0; seed < 50; seed++) {
      const o = scrambleOrder(['sh', 'i', 'p'], seed);
      expect(o.join('')).not.toBe('ship');
      expect([...o].sort()).toEqual(['i', 'p', 'sh']);
    }
    expect(scrambleOrder(['i', 't'], 'x')).toEqual(['t', 'i']);
  });
  it('never spells a blocklisted real or rude word', () => {
    const family = ['stop', 'tops', 'pots', 'spot', 'post', 'opts'];
    for (let seed = 0; seed < 50; seed++) {
      expect(family).not.toContain(scrambleOrder(['s', 't', 'o', 'p'], seed).join(''));
      expect(scrambleOrder(['d', 'o', 'g'], seed).join('')).not.toBe('god');
    }
    expect(() => scrambleOrder(['d', 'o', 'g'], 1, { avoid: [], rude: ['o'] })).toThrow(/no safe order/);
  });
  it('is deterministic per seed and prefers no tile in its own place', () => {
    expect(scrambleOrder(['c', 'a', 't'], 'z1-sc-cat')).toEqual(scrambleOrder(['c', 'a', 't'], 'z1-sc-cat'));
    for (let seed = 0; seed < 20; seed++) {
      const o = scrambleOrder(['f', 'r', 'o', 'g'], seed);
      expect(o.some((t, i) => t === ['f', 'r', 'o', 'g'][i])).toBe(false);
    }
  });
  it('throws when no order qualifies', () => {
    expect(() => scrambleOrder(['a', 'a'], 0)).toThrow(/no safe order/);
    expect(() => scrambleOrder(['a'], 0)).toThrow(/at least two/);
  });
});
