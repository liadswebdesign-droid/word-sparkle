import { describe, expect, it } from 'vitest';
import { WORDS } from './data.js';
import { FIXTURE } from './fixture.js';
import { articleOf, distance, judge, named } from './spells.js';

const { words } = FIXTURE;
const REAL = new Set(['window', 'big', 'cot', 'dish', 'happy', 'a', 'sand']);
const isReal = (w) => REAL.has(w);
const at = (needs) => ({ needs });
const j = (text, needs) => judge(text, at(needs), words, isReal);

describe('judge', () => {
  it('works: the book knows it and it does what is needed here', () => {
    expect(j('bridge', 'cross')).toEqual({ is: 'works', word: 'bridge' });
    expect(j('cake', 'eat')).toEqual({ is: 'works', word: 'cake' });
  });
  it('forgives articles, capitals, spaces and a plural s', () => {
    for (const t of ['A Boat', 'aboat', 'the boat', 'theboat', 'BOATS', ' boat ', 'some boats', 'boat.']) expect(j(t, 'cross'), t).toEqual({ is: 'works', word: 'boat' });
    expect(j('anapple', 'eat').word).toBe('apple');
    expect(j('candles', 'light').word).toBe('candle');
    expect(judge('berries', at('eat'), { berry: { a: 'a berry', does: ['eat'] } }).word).toBe('berry');
    expect(judge('sock', at('warm'), { socks: { a: 'socks', does: ['warm'] } }).word).toBe('socks');
  });
  it('a word that begins with an a is still that word', () => {
    expect(judge('apple', at('eat'), { apple: { a: 'an apple', does: ['eat'] }, pple: { a: 'a pple', does: ['eat'] } }).word).toBe('apple');
  });
  it('a plural that works wins over the same letters that do not', () => {
    const book = { glass: { a: 'a glass', does: [] }, glasses: { a: 'glasses', does: ['eat'] } };
    expect(judge('glasses', at('eat'), book)).toEqual({ is: 'works', word: 'glasses' });
    expect(judge('glasses', at('eat'), { glass: { a: 'a glass', does: [] } })).toEqual({ is: 'known', word: 'glass' });
  });
  it('known: in the book, but no help here', () => {
    expect(j('duck', 'cross')).toEqual({ is: 'known', word: 'duck' });
    expect(j('the cake', 'cross')).toEqual({ is: 'known', word: 'cake' });
  });
  it('close: one letter off, two for a long word; never a word that does not work here', () => {
    for (const [t, w] of [['brige', 'bridge'], ['bote', 'boat'], ['boatt', 'boat'], ['baot', 'boat'], ['brijj', 'bridge'], ['brzj', null], ['brijje', 'bridge'], ['shipp', 'ship']]) {
      const r = j(t, 'cross');
      expect(r.word, t).toBe(w);
      expect(r.is, t).toBe(w ? 'close' : 'none');
    }
    expect(j('brige', 'eat').is).toBe('none');
    expect(j('balon', 'fly').word).toBe('balloon');
  });
  it('close: takes the word that begins like hers', () => {
    const book = { bat: { a: 'a bat', does: ['fly'] }, hat: { a: 'a hat', does: ['fly'] }, owl: { a: 'an owl', does: ['fly'] } };
    expect(judge('hatt', at('fly'), book).word).toBe('hat');
    expect(judge('het', at('fly'), book).word).toBe('hat');
  });
  it('close: a word that sounds like hers, as she would write it', () => {
    const says = (t, needs) => judge(t, at(needs), WORDS, isReal);
    for (const [t, needs, w] of [['lite', 'light', 'light'], ['nite', 'sleep', 'night'], ['roap', 'climb', 'rope'], ['trane', 'play', 'train'], ['nok', 'open', 'knock'],
      ['sox', 'warm', 'socks'], ['boks', 'climb', 'box'], ['bal', 'play', 'ball'], ['pupy', 'play', 'puppy'], ['jirafe', 'climb', 'giraffe'], ['mune', 'light', 'moon']]) {
      expect(says(t, needs), t).toEqual({ is: 'close', word: w });
    }
    expect(says('suger', 'eat').is).toBe('none'); // no burger
    expect(says('stares', 'climb').word).toBe('stairs'); // no star that comes by
  });
  it('a real word is what she means, not a slip, however long', () => {
    const real = (w) => ['wind', 'planet', 'plain'].includes(w);
    expect(judge('wind', at('fly'), WORDS, real)).toEqual({ is: 'real', word: null }); // not "So close!" to a wing
    expect(judge('planet', at('fly'), WORDS, real)).toEqual({ is: 'real', word: null });
    expect(judge('plain', at('fly'), WORDS, real)).toEqual({ is: 'close', word: 'plane' }); // but it sounds the same
    const book = { fig: { a: 'a fig', does: ['eat'] } };
    expect(judge('big', at('eat'), book, isReal)).toEqual({ is: 'real', word: null });
    expect(judge('gig', at('eat'), book, isReal)).toEqual({ is: 'close', word: 'fig' });
  });
  it('real: a word the book does not know; none: no word', () => {
    expect(j('window', 'cross')).toEqual({ is: 'real', word: null });
    expect(j('windows', 'cross')).toEqual({ is: 'real', word: null });
    expect(j('the window', 'cross')).toEqual({ is: 'real', word: null });
    expect(j('xqzv', 'cross')).toEqual({ is: 'none', word: null });
    expect(j('', 'cross')).toEqual({ is: 'none', word: null });
  });
  it('odd input does not trip it', () => {
    for (const t of ['constructor', '__proto__', 'tostring', '🦆', '12', 'a']) expect(['real', 'none']).toContain(j(t, 'cross').is);
  });
  it('never gives back a word that is not in the book', () => {
    for (const t of ['brige', 'window', 'asdf', 'duck', 'cakes', 'plop', 'lam']) for (const n of ['cross', 'eat', 'light']) {
      const { word } = j(t, n);
      expect(word === null || Object.hasOwn(words, word)).toBe(true);
    }
  });
});

describe('distance', () => {
  it('counts added, missing, changed and swapped letters', () => {
    expect([distance('boat', 'boat'), distance('bot', 'boat'), distance('boatt', 'boat'), distance('baot', 'boat'), distance('goat', 'boat'), distance('bridge', 'brij')]).toEqual([0, 1, 1, 1, 1, 3]);
  });
});

it('the article and the name come from the book', () => {
  expect([articleOf(words.apple), articleOf(words.sun), articleOf(words.socks), named(words.duck), named(words.socks)]).toEqual(['an', 'the', null, 'A duck!', 'Socks!']);
});
