import { describe, expect, it } from 'vitest';
import content from '../../gen/content.json';
import { isTyped } from '../../lib/typed.js';
import { GROW_MAX, canCheck, createTyping, erase, hasGap, isAnswer, lookAgain, nearly, press, shownWord, typedWord } from './typing.js';
import { isChecked, soundsLike } from './homophones.js';

const type = (s, letters) => [...letters].reduce(press, s);
const typed = content.items.filter(isTyped);

describe('the word she is typing', () => {
  it('letters fill the slots in order; the space of a pair is not typed', () => {
    const s = type(createTyping('big pig'), 'bigpig');
    expect(s.slots).toHaveLength(6);
    expect(typedWord(s)).toBe('big pig');
    expect(isAnswer(s)).toBe(true);
  });
  it('the article is given, not typed', () => {
    expect(createTyping('an umbrella').slots).toHaveLength(8);
    expect(isAnswer(type(createTyping('an umbrella'), 'umbrella'))).toBe(true);
  });
  it('a full word takes no more letters, a growing one takes a few too many and then stops', () => {
    expect(typedWord(type(createTyping('a cat'), 'cats'))).toBe('cat');
    const g = type(createTyping('cat', { grow: true }), 'cats');
    expect(typedWord(g)).toBe('cats');
    expect(type(g, 'abcdefghijklmnop').slots).toHaveLength(GROW_MAX);
  });
  it('a growing row never tells how many letters there are', () => {
    const s = createTyping('ship', { grow: true });
    expect(s.slots).toEqual([]);
    expect(hasGap(press(s, 's'))).toBe(false);
  });
  it('erase takes her last letter out', () => {
    expect(typedWord(erase(type(createTyping('cat', { grow: true }), 'cab')))).toBe('ca');
    expect(typedWord(erase(type(createTyping('a cat'), 'cab')))).toBe('ca');
    const empty = createTyping('cat', { grow: true });
    expect(erase(empty)).toBe(empty);
  });
  it('capitals come by themselves and are never her mistake', () => {
    const s = type(createTyping("They're", { grow: true }), "they're");
    expect(typedWord(s)).toBe("They're");
    expect(isAnswer(s)).toBe(true);
    expect(typedWord(press(createTyping('No', { grow: true }), 'k'))).toBe('K');
  });
  it('a wrong try: right letters in the right place stay, and the next letters go into the holes', () => {
    let s = lookAgain(type(createTyping('ship', { grow: true }), 'shap'));
    expect(s.slots).toEqual(['s', 'h', '', 'p']);
    expect(canCheck(s)).toBe(false);
    expect(erase(s)).toBe(s); // what is right cannot be taken out
    s = press(s, 'i');
    expect(isAnswer(s)).toBe(true);
    expect(erase(s).slots).toEqual(['s', 'h', '', 'p']);
  });
  it('in the gap of a sentence a hole shows, the open end does not', () => {
    const s = lookAgain(type(createTyping('weather', { grow: true }), 'wexther'));
    expect(shownWord(s)).toBe('we_ther');
    expect(shownWord(lookAgain(type(createTyping("They're", { grow: true }), 'their')))).toBe('The');
    expect(shownWord(createTyping('weather', { grow: true }))).toBe('');
  });
  it('one letter too many ("shipp"): the rest is right, so the check key works at once', () => {
    const s = lookAgain(type(createTyping('ship', { grow: true }), 'shipp'));
    expect(typedWord(s)).toBe('ship');
    expect(canCheck(s)).toBe(true);
    expect(canCheck(createTyping('ship', { grow: true }))).toBe(false);
  });
  it('after the model she types the whole word', () => {
    expect(lookAgain(type(createTyping('ship'), 'shap'), { all: true }).slots).toEqual(['', '', '', '']);
  });
});

describe('homophones (hear-pick only)', () => {
  it('another spelling of the same sound, both ways, whatever the case', () => {
    expect(soundsLike('sea', 'see')).toBe(true);
    expect(soundsLike('see', 'Sea')).toBe(true);
    expect(soundsLike("they're", 'there')).toBe(true);
    expect(soundsLike('sea', 'sea')).toBe(false);
    expect(soundsLike('ship', 'sheep')).toBe(false);
  });
  it('every typed hear-pick answer was checked for a second spelling', () => {
    // a new answer fails here: add its sound group, or put it in "alone", in homophones.json
    expect(typed.filter((i) => i.game === 'hear-pick' && !isChecked(i.answer)).map((i) => i.answer)).toEqual([]);
  });
});

describe('almost the word (nearly)', () => {
  const row = (answer, typed) => nearly(answer, typed).slots.map((ch) => ch || '_').join('');
  it('keeps her right letters in the places they belong to', () => {
    expect(row('bridge', 'brige')).toBe('bri_ge');
    expect(row('boat', 'bote')).toBe('bo_t');
    expect(row('ladder', 'lader')).toMatch(/^la(d_|_d)er$/);
    expect(row('balloon', 'baloon')).toMatch(/^ba(l_|_l)oon$/);
    expect(row('cake', 'cakke')).toBe('cake');
    expect(row('cat', 'xyz')).toBe('___');
  });
  it('they are kept, the rest is hers to fill', () => {
    const s = nearly('bridge', 'brige');
    expect(canCheck(s)).toBe(false); // nothing to check before her first new letter
    expect(isAnswer(press(s, 'd'))).toBe(true);
    expect(typedWord(erase(press(s, 'd')))).toBe(typedWord(s));
  });
});

describe('free typing (no answer)', () => {
  it('takes any letters up to its own length', () => {
    const s = type(createTyping('', { grow: true, max: 16 }), 'abcdefghijklmnopqrst');
    expect(typedWord(s)).toHaveLength(16);
    expect(shownWord(s)).toBe(typedWord(s));
  });
});
