// Every typed item of the content, played through its real game on the keys its keyboard shows (a minimal page:
// components/typing/mini-dom.js). What it looks like is checked in the browser QA.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import content from '../gen/content.json';
import { isTyped, typedPart, TYPED_GAMES } from '../lib/typed.js';
import { fire, openPage } from '../components/typing/mini-dom.js';
import { QUIET_MS } from '../components/typing/Keyboard.jsx';
import { DIFFERENT_WORD } from './Riddle.jsx';
import { TWO_SPELLINGS } from './HearPick.jsx';
import { GAMES } from './index.js';

const typed = content.items.filter(isTyped);
const byId = (id) => content.items.find((i) => i.id === id);
const lettersOf = (item) => typedPart(item.answer).replace(/ /g, '').toLowerCase();

let page;
let said;
let results;
beforeEach(() => {
  vi.useFakeTimers();
  page = openPage();
  said = [];
  results = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  window.speechSynthesis = {
    cancel() { clearTimeout(this.t); },
    speak(u) { said.push(u.text); this.t = setTimeout(() => u.onend(), 200); },
  };
});
afterEach(() => {
  render(null, page.root);
  page.close();
  vi.useRealTimers();
});

const wait = (ms) => vi.advanceTimersByTimeAsync(ms);
async function open(item) {
  render(h(GAMES[item.game], { key: item.id, item, onResult: (r) => results.push(r) }), page.root);
  await wait(QUIET_MS);
}
const keyOf = (k) => page.all((el) => el.attrs['data-key'] === k)[0];
const tap = (k) => fire(keyOf(k), 'pointerdown');
const type = (word) => [...word].forEach(tap);
const slots = () => page.find('typing-slot').map((el) => el.childNodes.filter((c) => c.localName === 'b').map((b) => b.childNodes[0].data).join('')).join('|');
const step = () => Number(page.find('game-frame')[0].attrs['data-step']);

/** A wrong word of the right length: the first letter stays right, the last one is wrong. */
const wrongFor = (item) => {
  const w = lettersOf(item);
  return w.slice(0, -1) + 'q';
};
/** Types a whole try into the empty slots (the letters that stayed are skipped) and checks it. */
async function attempt(word) {
  const now = slots().split('|');
  const open = step() > 0 || now.length > 1 ? [...word].filter((_, i) => !now[i]) : [...word];
  type(open.join(''));
  tap('check');
  await wait(0);
}
const overGag = () => wait(9000); // the gag, a consequence, and the hint after it

describe('every typed item', () => {
  for (const game of TYPED_GAMES) {
    it(`${game}: right at once, with the keys on the screen`, async () => {
      const items = typed.filter((i) => i.game === game);
      expect(items.length).toBeGreaterThan(30);
      for (const item of items) {
        results = [];
        await open(item);
        expect([...new Set(lettersOf(item))].filter((ch) => !keyOf(ch)), item.id).toEqual([]);
        expect(!!keyOf("'"), item.id).toBe(item.answer.includes("'"));
        await attempt(lettersOf(item));
        expect(results, item.id).toEqual([{
          correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: expect.any(Number), typed: true,
        }]);
      }
    });

    it(`${game}: the answer is nowhere on the page before hint 3 (hint 2 of riddle and hink-pink shows it as one of the cards)`, async () => {
      for (const item of typed.filter((i) => i.game === game)) {
        await open(item);
        const word = typedPart(item.answer);
        // only the word itself counts, not a part of another one ("the witch's hat")
        const shows = () => new RegExp(`(^|[^a-z'])${word}([^a-z']|$)`, 'i').test(page.words(step() === 2 ? 'typing-cards' : null));
        expect(shows(), item.id).toBe(false);
        for (const n of [1, 2]) {
          await attempt(wrongFor(item));
          for (let ms = 0; ms < 9000; ms += 400) {
            if (shows()) expect.fail(`${item.id} "${word}" shows after wrong try ${n} (${ms} ms): ${page.words()}`);
            await wait(400);
          }
          expect(step(), item.id).toBe(n);
        }
      }
    }, 60000);
  }

  it.each(TYPED_GAMES)('%s: right on try 1 / 2 / 3 / 4 / 5 gives hintsUsed 0 / 1 / 2 / 3 / 3', async (game) => {
    const some = typed.filter((i) => i.game === game);
    for (const item of [some[0], some[some.length >> 1], some.at(-1)]) {
      for (let wrongs = 0; wrongs <= 4; wrongs++) {
        results = [];
        render(null, page.root);
        await open(item);
        for (let k = 0; k < wrongs; k++) {
          await attempt(wrongFor(item));
          await overGag();
        }
        await attempt(lettersOf(item));
        expect(results, `${item.id} after ${wrongs}`).toEqual([expect.objectContaining({
          typed: true, hintsUsed: Math.min(3, wrongs), firstTry: wrongs === 0, correct: wrongs < 3,
        })]);
      }
    }
  });
});

describe('the hint steps on the slots', () => {
  const ship = typed.find((i) => i.game === 'hear-pick' && i.answer === 'ship');
  it('1: the right letters stay and the slots open; 2: sounds; 3: the word shows, hides, and she types all of it', async () => {
    await open(ship);
    expect(slots()).toBe('');
    type('shxxx');
    tap('check');
    await overGag();
    expect(slots()).toBe('s|h||');
    type('ix');
    tap('check');
    await wait(1300);
    expect(page.find('typing-slot').map((el) => el.attrs.class.includes('is-lit'))).toEqual([true, true, false, false]); // sh
    await overGag();
    expect(slots()).toBe('s|h|i|');
    type('x');
    tap('check');
    await wait(1300);
    expect(slots()).toBe('s|h|i|p');
    await overGag();
    expect(slots()).toBe('|||');
    expect(said.at(-1)).toBe('Now you type it!');
  });
  it('a key hides the model at once and counts', async () => {
    await open(ship);
    for (let k = 0; k < 3; k++) {
      await attempt('shiq');
      await (k < 2 ? overGag() : wait(1300));
    }
    expect(slots()).toBe('s|h|i|p');
    tap('s');
    await wait(0);
    expect(slots()).toBe('s|||');
  });
  it('a check with open slots left is no try', async () => {
    const glove = typed.find((i) => i.answer === 'a glove');
    await open(glove);
    type('gl');
    tap('check');
    await wait(3000);
    expect(step()).toBe(0);
    expect(slots()).toBe('g|l|||');
    expect(said.at(-1)).toBe('Fill in all the letters!');
    type('ove');
    tap('check');
    await wait(0);
    expect(results[0]).toMatchObject({ firstTry: true, hintsUsed: 0 });
  });
});

describe('what she says back', () => {
  const hear = (answer) => typed.find((i) => i.game === 'hear-pick' && i.answer === answer);
  it('hear-pick takes a homophone and tells her about the other spelling', async () => {
    await open(hear('deer'));
    type('dear');
    tap('check');
    await wait(6000);
    expect(results).toEqual([expect.objectContaining({ correct: true, firstTry: true, hintsUsed: 0, typed: true })]);
    expect(said).toContain(TWO_SPELLINGS);
    expect(page.html()).toMatch(/also<\/small>deer/);
  });
  it('trap does not: the sentence decides, and her word has its consequence', async () => {
    const deer = typed.find((i) => i.game === 'trap' && i.answer === 'deer');
    expect(deer.choices).toContain('dear');
    await open(deer);
    await wait(3000);
    expect(said).toContain(deer.text.replace(/_{3,}/, 'deer')); // she heard the whole sentence
    type('dear');
    tap('check');
    await wait(100);
    expect(results).toEqual([]);
    expect(said.at(-1)).toBe(deer.oops.dear);
    await overGag();
    expect(step()).toBe(1);
  });
  it('no consequence in the content says the answer', () => {
    const says = typed.filter((i) => i.game === 'trap' && Object.values(i.oops).some((line) => new RegExp(`\\b${i.answer}s?\\b`, 'i').test(line)));
    expect(says.map((i) => i.id)).toEqual([]);
  });
  it('a consequence that says the answer does not print it', async () => {
    const witch = { ...byId('z6-tr-witch-kitten'), oops: { which: 'Which what? The kitten looks all around for its witch.' } };
    await open(witch);
    type('which');
    tap('check');
    await wait(100);
    expect(said.at(-1)).toMatch(/witch/);
    expect(page.find('game-bubble')[0].childNodes[0].data).toMatch(/looks all around for its ___/);
  });
  it('riddle: a real word that is not the one is a good idea; a slip is not', async () => {
    const cat = typed.find((i) => i.game === 'riddle' && i.answer === 'a cat');
    await open(cat);
    await vi.dynamicImportSettled();
    type('pig');
    tap('check');
    await wait(100);
    expect(said.at(-1)).toBe(DIFFERENT_WORD);
    await overGag();
    type('xqz');
    tap('check');
    await wait(100);
    expect(said.filter((x) => x === DIFFERENT_WORD)).toHaveLength(1);
  });
});

describe('quick fingers and real keys', () => {
  const eight = typed.find((i) => i.game === 'scramble' && i.answer.length === 8);
  it('eight letters between two renders all arrive in order', async () => {
    await open(eight);
    type(eight.answer); // no time passes between the presses
    await wait(0);
    expect(slots().replace(/\|/g, '')).toBe(eight.answer);
  });
  it('a hasty double tap on Next types nothing into the next word', async () => {
    const item = byId('z4-hp-cape');
    render(h(GAMES[item.game], { key: 'next', item, onResult: (r) => results.push(r) }), page.root);
    await wait(QUIET_MS - 100);
    tap('y');
    await wait(0);
    expect(slots().replace(/\|/g, '')).toBe('');
    await wait(100);
    await attempt(lettersOf(item));
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ correct: true, hintsUsed: 0 });
  });
  it('check pressed twice counts once, wrong or right', async () => {
    await open(eight);
    type('xx');
    tap('check');
    tap('check');
    await overGag();
    tap('check');
    expect(step()).toBe(1);
    type(eight.answer);
    tap('check');
    tap('check');
    await overGag();
    expect(results).toHaveLength(1);
    expect(results[0].hintsUsed).toBe(1);
  });
  it('a hasty second press on check is no second try: what she got right stays after her second try', async () => {
    await open(eight);
    for (let k = 0; k < 2; k++) {
      await attempt(wrongFor(eight));
      tap('check');
      await wait(100);
      expect(slots().replace(/\|/g, '')).toBe(wrongFor(eight)); // her word stands still during the gag
      await overGag();
    }
    expect(step()).toBe(2);
    expect(slots().replace(/\|/g, '')).toBe(eight.answer.slice(0, -1));
  });
  it('no key gets in while the world reacts', async () => {
    await open(eight);
    type('xx');
    tap('check');
    await wait(300);
    type('ab');
    tap('erase');
    tap('erase');
    tap('erase');
    await wait(0);
    expect(slots().replace(/\|/g, '')).toBe('xx');
  });
  it('letters, Backspace and Enter of a real keyboard; a held letter and a shortcut do nothing', async () => {
    await open(eight);
    [...eight.answer.toUpperCase()].forEach((ch) => page.key(ch));
    page.key('q');
    page.key('Backspace');
    page.key('s', { repeat: true });
    page.key('r', { metaKey: true });
    page.key("'");
    page.key('Enter');
    await wait(0);
    expect(results).toEqual([expect.objectContaining({ firstTry: true, typed: true })]);
  });
  it('leaving while the narrator speaks ends it: nothing more is said, no key is heard', async () => {
    await open(eight);
    type('xx');
    tap('check');
    await wait(1300);
    render(null, page.root);
    const n = said.length;
    await wait(20000);
    expect(window.listeners.keydown).toBeUndefined();
    expect(said).toHaveLength(n);
  });
  it('nothing on the page can be typed into', async () => {
    for (const game of TYPED_GAMES) {
      await open(typed.find((i) => i.game === game));
      expect(page.html()).not.toMatch(/<input|<textarea|contenteditable/i);
    }
  });
});

describe('items that are not typed keep their tap version', () => {
  it('a letter, a nonsense word, a placement probe and a phrase show choices and no keys', async () => {
    const taps = [
      content.items.find((i) => i.game === 'hear-pick' && i.answer.length === 1),
      content.items.find((i) => i.game === 'hear-pick' && i.kind === 'nonsense' && !i.placement),
      { ...typed.find((i) => i.game === 'hear-pick'), placement: true },
      content.items.find((i) => i.game === 'riddle' && !isTyped(i)),
    ];
    for (const item of taps) {
      results = [];
      render(null, page.root);
      await open(item);
      expect(page.find('typing-key'), item.id).toHaveLength(0);
      fire(page.all((el) => el.attrs['data-choice'] === item.answer)[0], 'click');
      await wait(0);
      expect(results[0], item.id).toMatchObject({ firstTry: true });
      expect(results[0], item.id).not.toHaveProperty('typed');
    }
  });
});
