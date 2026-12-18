// Content step of the build: read every reading item under content/, validate it against its game's contract, tag it
// with the decodability tagger, and refuse any item whose stage is above its zone's stage (PLAN §4 rule 6).
// Item schema and the per-game contract: content/README.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTagger, UndecodableWordError } from './tagger.mjs';

export const KINDS = ['real', 'nonsense', 'heart', 'meaning']; // same set as src/engine/learner.js
export const GAMES = ['read-pick', 'hear-pick', 'trap', 'chain', 'scramble', 'hink-pink', 'joke', 'riddle', 'silly',
  'message', 'quest', 'chat'];
/** The quest formats (docs/escape-quests.md "Quest formats"). */
export const QUEST_FORMATS = ['show', 'hunt', 'escape', 'detective', 'errand', 'recipe'];
export const SENDERS = ['friend-1', 'friend-2', 'friend-3', 'unicorn', 'muddler'];
const DATA_FILES = new Set(['stages.json', 'word-overrides.json', 'names.json', 'scramble-blocklist.json']);
const NOT_ITEMS = new Set(['play', 'adventure']); // folders with their own build: play-lib.mjs, adventure-lib.mjs
const SRC = /^(new|bank-[A-L]-[a-z0-9-]+)$/;
const GAP = '___';
const REAL_CONTENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../content');
const ART_DIR = path.resolve(REAL_CONTENT, '../public/art'); // scene and hotspot art: public/art/<name>.webp

function itemFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!NOT_ITEMS.has(e.name)) out.push(...itemFiles(p)); }
    else if (e.name.endsWith('.json')) out.push(p);
  }
  return out;
}

// ---- field checks ----
const str = (v) => typeof v === 'string' && v.trim().length > 0;
const strList = (v, min, max = Infinity) => Array.isArray(v) && v.length >= min && v.length <= max && v.every(str);
const distinct = (v) => new Set(v).size === v.length;
/** An emoji field holds pictures only: no letters or digits, at least one pictographic character. */
export const isEmoji = (v) => str(v) && (/^[0-9#*]\uFE0F?\u20E3$/u.test(v) || // keycap: 6️⃣
  (!/[A-Za-z0-9]/.test(v) && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(v)));
const plainWord = (w) => w.toLowerCase().replace(/[^a-z' -]/g, '');

/** Shape rules per game (README "Game items"). Each pushes human-readable problems onto bad. */
const SHAPE = {
  'read-pick'(it, bad) {
    if (!str(it.text)) bad.push('text must be a non-empty string');
    // a passage may ask several picture questions instead of one: questions: [{ say (narrated), pictures, picture }]
    if (it.questions !== undefined) {
      if (!(Array.isArray(it.questions) && it.questions.length > 0)) bad.push('questions, when given, must be a non-empty list');
      else it.questions.forEach((q, i) => {
        if (!str(q?.say)) bad.push(`questions[${i}].say (narrated) must be a non-empty string`);
        pictureSet(q ?? {}, bad, `questions[${i}].`);
      });
    } else pictureSet(it, bad, '');
  },
  'hear-pick'(it, bad) {
    if (!str(it.say)) bad.push('say (narrated) must be a non-empty string');
    choicesWithAnswer(it, bad);
  },
  trap(it, bad) {
    if (!str(it.text) || it.text.split(GAP).length !== 2) bad.push(`text must hold exactly one ${GAP} gap`);
    if (!choicesWithAnswer(it, bad)) return;
    const wrong = it.choices.filter((c) => c !== it.answer);
    if (!(it.oops && typeof it.oops === 'object' && wrong.every((c) => str(it.oops[c])))) {
      bad.push('oops (narrated) must give a line for every wrong choice: { "<choice>": "<what happens>" }');
    }
  },
  chain(it, bad) {
    if (!(strList(it.words, 3, 6) && distinct(it.words))) bad.push('words must be 3-6 distinct words');
    if (it.pictures !== undefined && !(Array.isArray(it.pictures) && it.pictures.length === it.words?.length && it.pictures.every(isEmoji))) {
      bad.push('pictures, when given, must be one emoji per word');
    }
  },
  scramble(it, bad) {
    if (!str(it.answer) || /\s/.test(it.answer.trim())) bad.push('answer must be one word');
    if (!isEmoji(it.picture)) bad.push('picture must be an emoji');
    if (!str(it.chain)) bad.push('chain must be the id of a chain item');
  },
  'hink-pink'(it, bad) {
    if (!str(it.say)) bad.push('say (narrated clue) must be a non-empty string');
    if (!choicesWithAnswer(it, bad)) return;
    const pair = it.answer.trim().split(/\s+/);
    if (pair.length !== 2 || rime(pair[0]) !== rime(pair[1])) bad.push(`answer "${it.answer}" must be two rhyming words`);
  },
  joke(it, bad) {
    if (!str(it.text)) bad.push('text must be a non-empty string');
    if (!str(it.answer)) bad.push('answer (the pun word) must be a non-empty string');
    else if (str(it.text) && !plainWord(it.text).includes(plainWord(it.answer))) bad.push('answer (the pun word) must appear in text');
    if (!(strList(it.meanings, 2, 2))) bad.push('meanings (narrated) must be two strings');
    if (!(Array.isArray(it.pictures) && it.pictures.length === 2 && it.pictures.every(isEmoji) && distinct(it.pictures))) {
      bad.push('pictures must be two distinct emoji, one per meaning');
    }
  },
  riddle(it, bad) {
    if (!str(it.text)) bad.push('text must be a non-empty string');
    choicesWithAnswer(it, bad);
    if (it.explain !== undefined && !str(it.explain)) bad.push('explain (narrated), when given, must be a non-empty string');
  },
  silly(it, bad) {
    if (!strList(it.sentences, 2, 3)) bad.push('sentences must be 2-3 strings');
    else if (!(Number.isInteger(it.silly) && it.silly >= 0 && it.silly < it.sentences.length)) bad.push('silly must be the index of one of sentences');
    if (!str(it.explain)) bad.push('explain (narrated) must be a non-empty string');
  },
  message(it, bad) {
    if (!SENDERS.includes(it.from)) bad.push(`from must be ${SENDERS.join('|')}`);
    if (!str(it.text)) bad.push('text must be a non-empty string');
    if (it.reply !== undefined) {
      if (!(it.reply && strList(it.reply.choices, 2) && distinct(it.reply.choices))) bad.push('reply.choices must be 2+ distinct strings');
      else if (!it.reply.choices.includes(it.reply.answer)) bad.push('reply.answer must be one of reply.choices');
    }
    if (it.reward !== undefined && !(Number.isInteger(it.reward) && it.reward > 0)) bad.push('reward must be a positive whole number of sparkles');
  },
  // a preset phrase the twins send each other (PLAN T5.2): live = its id in lib/live-ids.json (the database allows only
  // those ids), picture = what the bubble shows when the reader is not at its stage yet (then it is narrated)
  chat(it, bad) {
    if (!str(it.text)) bad.push('text must be a non-empty string');
    if (!(typeof it.live === 'string' && /^[a-z0-9-]+$/.test(it.live))) bad.push('live must be the phrase id in lib/live-ids.json');
    if (!isEmoji(it.picture)) bad.push('picture must be an emoji');
  },
  quest(it, bad) {
    if (!str(it.title)) bad.push('title must be a non-empty string');
    // format (docs/escape-quests.md "Quest formats"): what kind of quest it is; the map never puts two alike in a row
    if (it.format !== undefined && !QUEST_FORMATS.includes(it.format)) bad.push(`format, when given, must be ${QUEST_FORMATS.join('|')}`);
    if (!(Array.isArray(it.steps) && it.steps.length > 0)) bad.push('steps must be a non-empty list');
    else {
      const ids = it.steps.filter((s) => typeof s === 'string');
      if (!distinct(ids)) bad.push('minigame steps (item ids) must be distinct');
      const own = it.steps.filter((s) => s && typeof s === 'object' && s.id !== undefined).map((s) => s.id);
      if (!distinct(own)) bad.push('step ids must be distinct within the quest');
      it.steps.forEach((s, i) => {
        if (typeof s === 'string') {
          if (!str(s)) bad.push(`steps[${i}] must be an item id or a step object`);
        } else if (!s || typeof s !== 'object' || !STEP_SHAPE[s.type]) {
          bad.push(`steps[${i}].type must be ${Object.keys(STEP_SHAPE).join('|')} (or the step is an item id string)`);
        } else {
          STEP_SHAPE[s.type](s, bad, `steps[${i}].`, it);
          if (s.pattern !== undefined && typeof s.pattern !== 'string') bad.push(`steps[${i}].pattern must be a string`);
        }
      });
    }
    escapeWorld(it, bad);
    if (it.payoff !== undefined) {
      if (!(it.payoff && SENDERS.includes(it.payoff.speaker))) bad.push(`payoff.speaker must be ${SENDERS.join('|')}`);
      if (!str(it.payoff?.say)) bad.push('payoff.say (narrated) must be a non-empty string');
    }
    if (it.reward !== undefined && !(Number.isInteger(it.reward) && it.reward > 0)) bad.push('reward must be a positive whole number of sparkles');
  },
};

// Story steps inside a quest (README "Quest steps"). A step is an item id string (a minigame step) or one of these.
/** What a magic word can make happen to its target (src/styles/quest.css draws each as quest-fx-<name>). */
export const EFFECTS = ['steam', 'hop', 'spin', 'pop', 'sleep', 'squash', 'tip', 'glow', 'wobble', 'shake', 'grow', 'shrink'];
const stepId = (s) => s.id === undefined || (str(s.id) && /^[a-z0-9-]+$/.test(s.id));
const STEP_SHAPE = {
  dialogue(s, bad, at) {
    if (!SENDERS.includes(s.speaker)) bad.push(`${at}speaker must be ${SENDERS.join('|')}`);
    if (!str(s.say)) bad.push(`${at}say (narrated) must be a non-empty string`);
  },
  'read-sign'(s, bad, at) {
    if (!str(s.text)) bad.push(`${at}text (the sign she reads) must be a non-empty string`);
    if (s.say !== undefined && !str(s.say)) bad.push(`${at}say (narrated), when given, must be a non-empty string`);
    pictureSet(s, bad, at);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  'pick-object'(s, bad, at) {
    if (!str(s.text)) bad.push(`${at}text (the thing to find, e.g. "the hat") must be a non-empty string`);
    if (s.say !== undefined && !str(s.say)) bad.push(`${at}say (narrated), when given, must be a non-empty string`);
    pictureSet(s, bad, at);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  'magic-word'(s, bad, at) {
    if (!str(s.say)) bad.push(`${at}say (narrated: what should happen, never the word) must be a non-empty string`);
    if (!(isEmoji(s.target) || SENDERS.includes(s.target))) bad.push(`${at}target must be an emoji or a character (${SENDERS.join('|')})`);
    // art: a painted picture of the target (public/art/<art>.webp), drawn instead of the emoji
    if (s.art !== undefined && !artExists(s.art)) bad.push(`${at}art, when given, must be an image in public/art`);
    if (!(strList(s.choices, 2, 3) && distinct(s.choices) && s.choices.every((c) => !/\s/.test(c.trim())))) {
      bad.push(`${at}choices must be 2-3 distinct single words`);
    } else if (!s.choices.includes(s.answer)) bad.push(`${at}answer must be one of choices`);
    const fx = s.effects;
    if (!(fx && typeof fx === 'object' && Object.entries(fx).every(([w, e]) => s.choices?.includes(w) && EFFECTS.includes(e)))) {
      bad.push(`${at}effects must map choices to one of ${EFFECTS.join('|')}`);
    } else if (!fx[s.answer]) bad.push(`${at}effects must give the answer "${s.answer}" an effect`);
    if (s.oops !== undefined && !(s.oops && typeof s.oops === 'object' && Object.entries(s.oops).every(([w, l]) => s.choices?.includes(w) && w !== s.answer && str(l)))) {
      bad.push(`${at}oops (narrated), when given, maps wrong choices to a line`);
    }
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
};

// ---- escape-room steps (docs/escape-quests.md, README "Escape steps") ----
// A quest that uses them declares its rooms and the things that go in her bag:
//   rooms: { <room id>: { art, counter?, hotspots: [{ id, pic | art, x, y, size?, name, peek?, oops? }] } }
//   things: { <thing id>: { pic, art?, name } }
// name / oops are narrated; pic and peek are emoji (peek may be "muddler"); art is public/art/<art>.webp (a painted
// prop-*, or a char-* when a character stands in the room). A thing's pic is its fallback; art is drawn when given.
export const LOCKS = ['door', 'chest', 'gate', 'curtain'];
const slug = (v) => str(v) && /^[a-z0-9-]+$/.test(v);
const oneWord = (v) => str(v) && !/\s/.test(v.trim());
const artExists = (name) => slug(name) && (!fs.existsSync(ART_DIR) || fs.existsSync(path.join(ART_DIR, `${name}.webp`)));
const roomOf = (q, id) => (q?.rooms && typeof q.rooms === 'object' ? q.rooms[id] : undefined);
const hotspotIds = (room) => (Array.isArray(room?.hotspots) ? room.hotspots.map((h) => h?.id) : []);
const hasThing = (q, id) => !!(q?.things && typeof q.things === 'object' && q.things[id]);

function roomField(s, bad, at, q) {
  if (!str(s.room) || !roomOf(q, s.room)) {
    bad.push(`${at}room must name one of the quest's rooms (${Object.keys(q?.rooms ?? {}).join('|') || 'none declared'})`);
    return null;
  }
  return roomOf(q, s.room);
}
function hotspotField(room, id, bad, label) {
  if (room && !hotspotIds(room).includes(id)) bad.push(`${label} "${id}" is not a hotspot of the room`);
}
function givesField(s, bad, at, q) {
  if (s.gives !== undefined && !hasThing(q, s.gives)) bad.push(`${at}gives "${s.gives}" is not one of the quest's things`);
}
function optSay(s, bad, at) {
  if (s.say !== undefined && !str(s.say)) bad.push(`${at}say (narrated), when given, must be a non-empty string`);
  // focus: the word the hint ladder glows and sounds out (default: the hardest word); it must be in the text
  if (s.focus !== undefined && !(str(s.focus) && str(s.text) && s.text.toLowerCase().split(/[^a-z']+/).includes(s.focus.toLowerCase()))) {
    bad.push(`${at}focus, when given, must be one word of text`);
  }
}

Object.assign(STEP_SHAPE, {
  explore(s, bad, at, q) {
    const room = roomField(s, bad, at, q);
    optSay(s, bad, at);
    if (!(Array.isArray(s.finds) && s.finds.length >= 1 && s.finds.length <= 4)) {
      bad.push(`${at}finds must be 1-4 things to find`);
      return;
    }
    if (!distinct(s.finds.map((f) => f?.id))) bad.push(`${at}finds ids must be distinct`);
    if (!distinct(s.finds.map((f) => f?.at))) bad.push(`${at}finds must each hide in a different hotspot`);
    s.finds.forEach((f, j) => {
      const fa = `${at}finds[${j}].`;
      if (!f || typeof f !== 'object') return bad.push(`${fa} must be an object`);
      if (!slug(f.id)) bad.push(`${fa}id must be lower-case letters, digits and dashes`);
      if (!str(f.text)) bad.push(`${fa}text (the clue she reads) must be a non-empty string`);
      optSay(f, bad, fa);
      hotspotField(room, f.at, bad, `${fa}at`);
      givesField(f, bad, fa, q);
      // a show cue: the hotspot does something (the drum shakes, the lamp glows) instead of, or as well as, giving
      if (f.fx !== undefined && !EFFECTS.includes(f.fx)) bad.push(`${fa}fx, when given, must be one of ${EFFECTS.join('|')}`);
    });
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  lock(s, bad, at, q) {
    if (!LOCKS.includes(s.lock)) bad.push(`${at}lock must be ${LOCKS.join('|')}`);
    if (!str(s.say)) bad.push(`${at}say (narrated: what the lock wants) must be a non-empty string`);
    if (!str(s.text)) bad.push(`${at}text (the sign on the lock, read) must be a non-empty string`);
    if (!oneWord(s.answer)) bad.push(`${at}answer must be one word`);
    if (s.mode === 'spell') {
      if (!(str(s.text) && s.text.split(GAP).length === 2)) bad.push(`${at}text must hold exactly one ${GAP} gap (where the word goes)`);
      if (s.picture !== undefined && !isEmoji(s.picture)) bad.push(`${at}picture, when given, must be an emoji`);
    } else if (s.mode === 'password') {
      if (!(strList(s.choices, 2, 3) && distinct(s.choices) && s.choices.every(oneWord))) bad.push(`${at}choices must be 2-3 distinct single words`);
      else if (!s.choices.includes(s.answer)) bad.push(`${at}answer must be one of choices`);
      if (s.oops !== undefined && !(s.oops && typeof s.oops === 'object' && Object.entries(s.oops).every(([w, l]) => s.choices?.includes(w) && w !== s.answer && str(l)))) {
        bad.push(`${at}oops (narrated), when given, maps wrong choices to a line`);
      }
    } else bad.push(`${at}mode must be spell|password`);
    if (s.behind !== undefined && !(roomOf(q, s.behind) || SENDERS.includes(s.behind))) bad.push(`${at}behind, when given, must be a room id or a character`);
    givesField(s, bad, at, q);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  'use-item'(s, bad, at, q) {
    const room = roomField(s, bad, at, q);
    optSay(s, bad, at);
    if (!str(s.text)) bad.push(`${at}text (what to use on what, read) must be a non-empty string`);
    if (!hasThing(q, s.thing)) bad.push(`${at}thing "${s.thing}" is not one of the quest's things`);
    hotspotField(room, s.at, bad, `${at}at`);
    if (s.becomes !== undefined && !isEmoji(s.becomes)) bad.push(`${at}becomes, when given, must be an emoji`);
    if (s.oops !== undefined && !(s.oops && typeof s.oops === 'object' && Object.entries(s.oops).every(([h, l]) => hotspotIds(room).includes(h) && h !== s.at && str(l)))) {
      bad.push(`${at}oops (narrated), when given, maps wrong hotspots to a line`);
    }
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  'follow-directions'(s, bad, at, q) {
    const room = roomField(s, bad, at, q);
    optSay(s, bad, at);
    if (!str(s.text)) bad.push(`${at}text (the directions she reads) must be a non-empty string`);
    if (!(strList(s.taps, 2, 3) && distinct(s.taps))) bad.push(`${at}taps must be 2-3 distinct hotspot ids, in order`);
    else s.taps.forEach((h, j) => hotspotField(room, h, bad, `${at}taps[${j}]`));
    givesField(s, bad, at, q);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  code(s, bad, at, q) {
    if (!LOCKS.includes(s.lock)) bad.push(`${at}lock must be ${LOCKS.join('|')}`);
    optSay(s, bad, at);
    if (!str(s.text)) bad.push(`${at}text (the code note, read) must be a non-empty string`);
    if (!(Array.isArray(s.order) && s.order.length >= 2 && s.order.length <= 4 && s.order.every(isEmoji) && distinct(s.order))) {
      bad.push(`${at}order must be 2-4 distinct emoji, in the order the note says`);
    } else if (s.pictures !== undefined && !(Array.isArray(s.pictures) && s.pictures.length <= 5 && s.pictures.every(isEmoji) && distinct(s.pictures) && s.order.every((p) => s.pictures.includes(p)))) {
      bad.push(`${at}pictures, when given, must be up to 5 distinct emoji holding every one of order`);
    }
    givesField(s, bad, at, q);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  // treasure hunt / chase: each leg is a clue she reads and the way she picks (2-3 ways, pictures only)
  go(s, bad, at, q) {
    if (s.room !== undefined) roomField(s, bad, at, q);
    optSay(s, bad, at);
    if (!(Array.isArray(s.legs) && s.legs.length >= 1 && s.legs.length <= 3)) {
      bad.push(`${at}legs must be 1-3 legs`);
      return;
    }
    if (!distinct(s.legs.map((l) => l?.id))) bad.push(`${at}legs ids must be distinct`);
    if (s.chase !== undefined && typeof s.chase !== 'boolean') bad.push(`${at}chase, when given, must be true or false`);
    s.legs.forEach((l, j) => {
      const la = `${at}legs[${j}].`;
      if (!l || typeof l !== 'object') return bad.push(`${la} must be an object`);
      if (!slug(l.id)) bad.push(`${la}id must be lower-case letters, digits and dashes`);
      if (!str(l.text)) bad.push(`${la}text (the clue she reads) must be a non-empty string`);
      optSay(l, bad, la);
      if (!(Array.isArray(l.ways) && l.ways.length >= 2 && l.ways.length <= 3 && distinct(l.ways.map((w) => w?.id)))) {
        bad.push(`${la}ways must be 2-3 ways with distinct ids`);
        return;
      }
      l.ways.forEach((w, k) => {
        const wa = `${la}ways[${k}].`;
        if (!slug(w?.id)) bad.push(`${wa}id must be lower-case letters, digits and dashes`);
        if (w?.to !== undefined && !roomOf(q, w.to)) bad.push(`${wa}to, when given, must name one of the quest's rooms`);
        if (!(isEmoji(w?.pic) || artExists(w?.art) || (w?.to && roomOf(q, w.to)))) bad.push(`${wa}needs a picture: pic (emoji), art, or a room to show`);
        if (!str(w?.name)) bad.push(`${wa}name (narrated) must be a non-empty string`);
        if (w?.oops !== undefined && !str(w.oops)) bad.push(`${wa}oops (narrated), when given, must be a non-empty string`);
        if (w?.dir !== undefined && !DIRS.includes(w.dir)) bad.push(`${wa}dir, when given, must be ${DIRS.join('|')}`);
      });
      if (!l.ways.some((w) => w?.id === l.answer)) bad.push(`${la}answer must be one of the ways`);
      // an arrow on only some ways points at the answer: all ways get one, or none does
      if (l.ways.some((w) => w?.dir !== undefined) && !l.ways.every((w) => w?.dir !== undefined)) bad.push(`${la}dir must be on every way or on none (an arrow on one way gives the answer away)`);
    });
    givesField(s, bad, at, q);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  // detective: she reads the clues and picks who did it (2-4 suspects; it is always a silly mix-up, never mean)
  suspect(s, bad, at, q) {
    optSay(s, bad, at);
    if (!str(s.text)) bad.push(`${at}text (the clues she reads) must be a non-empty string`);
    if (!(Array.isArray(s.suspects) && s.suspects.length >= 2 && s.suspects.length <= 4 && distinct(s.suspects.map((x) => x?.id)))) {
      bad.push(`${at}suspects must be 2-4 suspects with distinct ids`);
    } else {
      s.suspects.forEach((x, k) => {
        const xa = `${at}suspects[${k}].`;
        if (!slug(x?.id)) bad.push(`${xa}id must be lower-case letters, digits and dashes`);
        if (!(isEmoji(x?.pic) || artExists(x?.art))) bad.push(`${xa}needs pic (an emoji) or art (an image in public/art)`);
        if (!str(x?.name)) bad.push(`${xa}name (narrated) must be a non-empty string`);
        if (x?.oops !== undefined && !str(x.oops)) bad.push(`${xa}oops (narrated), when given, must be a non-empty string`);
      });
      if (!s.suspects.some((x) => x?.id === s.answer)) bad.push(`${at}answer must be one of the suspects`);
    }
    if (s.explain !== undefined && !str(s.explain)) bad.push(`${at}explain (narrated), when given, must be a non-empty string`);
    givesField(s, bad, at, q);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
  // recipe: a card of 1-4 lines read in order; each line puts one thing from the room into the bowl
  recipe(s, bad, at, q) {
    const room = roomField(s, bad, at, q);
    optSay(s, bad, at);
    hotspotField(room, s.bowl, bad, `${at}bowl`);
    if (!(Array.isArray(s.lines) && s.lines.length >= 1 && s.lines.length <= 4)) {
      bad.push(`${at}lines must be 1-4 recipe lines`);
      return;
    }
    if (!distinct(s.lines.map((l) => l?.id))) bad.push(`${at}lines ids must be distinct`);
    if (!distinct(s.lines.map((l) => l?.at))) bad.push(`${at}lines must each use a different thing`);
    s.lines.forEach((l, j) => {
      const la = `${at}lines[${j}].`;
      if (!l || typeof l !== 'object') return bad.push(`${la} must be an object`);
      if (!slug(l.id)) bad.push(`${la}id must be lower-case letters, digits and dashes`);
      if (!str(l.text)) bad.push(`${la}text (the recipe line she reads) must be a non-empty string`);
      optSay(l, bad, la);
      hotspotField(room, l.at, bad, `${la}at`);
      if (l.at === s.bowl) bad.push(`${la}at must not be the bowl`);
      if (l.oops !== undefined && !(l.oops && typeof l.oops === 'object' && Object.entries(l.oops).every(([h, t]) => hotspotIds(room).includes(h) && h !== l.at && str(t)))) {
        bad.push(`${la}oops (narrated), when given, maps wrong hotspots to a line`);
      }
    });
    givesField(s, bad, at, q);
    if (!stepId(s)) bad.push(`${at}id, when given, must be lower-case letters, digits and dashes`);
  },
});
export const STEP_TYPES = ['minigame', ...Object.keys(STEP_SHAPE)];
export const ESCAPE_TYPES = ['explore', 'lock', 'use-item', 'follow-directions', 'code'];
/** Every room step (README "Room steps"): the escape kit plus go, suspect and recipe. */
export const ROOM_TYPES = [...ESCAPE_TYPES, 'go', 'suspect', 'recipe'];
/** Steps made of parts, each its own reading decision. */
const PARTS = { explore: 'finds', recipe: 'lines', go: 'legs' };
export const DIRS = ['left', 'right', 'up', 'down'];

/** Rooms and things of an escape quest, and the bag walked in step order: a thing is used only once she holds it. */
function escapeWorld(q, bad) {
  if (q.rooms !== undefined) {
    if (!(q.rooms && typeof q.rooms === 'object' && !Array.isArray(q.rooms))) bad.push('rooms must be { <room id>: { art, hotspots } }');
    else for (const [id, sc] of Object.entries(q.rooms)) {
      const at = `rooms.${id}.`;
      if (!slug(id)) bad.push(`room id "${id}" must be lower-case letters, digits and dashes`);
      if (!artExists(sc?.art)) bad.push(`${at}art must name an image in public/art (without .webp)`);
      if (!(Array.isArray(sc?.hotspots) && sc.hotspots.length >= 2 && sc.hotspots.length <= 12)) {
        bad.push(`${at}hotspots must be 2-12 hotspots`);
        continue;
      }
      if (!distinct(sc.hotspots.map((h) => h?.id))) bad.push(`${at}hotspot ids must be distinct`);
      sc.hotspots.forEach((h, j) => {
        const ha = `${at}hotspots[${j}].`;
        if (!slug(h?.id)) bad.push(`${ha}id must be lower-case letters, digits and dashes`);
        if (!(isEmoji(h?.pic) || (h?.pic === undefined && artExists(h?.art)))) bad.push(`${ha}needs pic (an emoji) or art (an image in public/art)`);
        if (!(Number.isFinite(h?.x) && h.x >= 0 && h.x <= 100 && Number.isFinite(h?.y) && h.y >= 0 && h.y <= 100)) bad.push(`${ha}x and y must be 0-100 (% of the room)`);
        if (h?.size !== undefined && !(Number.isFinite(h.size) && h.size >= 0.5 && h.size <= 2.5)) bad.push(`${ha}size, when given, must be 0.5-2.5`);
        if (!str(h?.name)) bad.push(`${ha}name (narrated, "the pot") must be a non-empty string`);
        if (h?.peek !== undefined && !(isEmoji(h.peek) || h.peek === 'muddler')) bad.push(`${ha}peek, when given, must be an emoji or "muddler"`);
        if (h?.oops !== undefined && !str(h.oops)) bad.push(`${ha}oops (narrated), when given, must be a non-empty string`);
      });
      // counter: a drawn shelf things stand on (decor only)
      const c = sc.counter;
      if (c !== undefined && !(c && [c.x1, c.x2, c.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 100) && c.x1 < c.x2)) {
        bad.push(`${at}counter, when given, must be { x1, x2, y } (% of the room, x1 < x2)`);
      }
    }
  }
  if (q.things !== undefined) {
    if (!(q.things && typeof q.things === 'object' && !Array.isArray(q.things))) bad.push('things must be { <thing id>: { pic, name } }');
    else for (const [id, t] of Object.entries(q.things)) {
      if (!slug(id)) bad.push(`thing id "${id}" must be lower-case letters, digits and dashes`);
      if (!isEmoji(t?.pic)) bad.push(`things.${id}.pic must be an emoji`);
      if (t?.art !== undefined && !artExists(t.art)) bad.push(`things.${id}.art, when given, must name an image in public/art`);
      if (!str(t?.name)) bad.push(`things.${id}.name (narrated) must be a non-empty string`);
    }
  }
  if (!Array.isArray(q.steps)) return;
  const bag = new Set();
  q.steps.forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    if (s.type === 'explore') (Array.isArray(s.finds) ? s.finds : []).forEach((f) => f?.gives && bag.add(f.gives));
    else if (['recipe', 'go', 'suspect'].includes(s.type) && s.gives) bag.add(s.gives);
    else if (s.type === 'use-item' && hasThing(q, s.thing)) {
      if (!bag.has(s.thing)) bad.push(`steps[${i}].thing "${s.thing}" is not in her bag yet (no earlier step gives it, or it was used already)`);
      bag.delete(s.thing);
    } else if (['lock', 'code', 'follow-directions'].includes(s.type) && s.gives) bag.add(s.gives);
  });
}

function pictureSet(it, bad, at) {
  if (!(Array.isArray(it.pictures) && it.pictures.length >= 2 && it.pictures.length <= 4 && it.pictures.every(isEmoji) && distinct(it.pictures))) {
    bad.push(`${at}pictures must be 2-4 distinct emoji`);
  } else if (!it.pictures.includes(it.picture)) bad.push(`${at}picture must be one of pictures`);
}

function choicesWithAnswer(it, bad) {
  if (!(strList(it.choices, 2) && distinct(it.choices))) {
    bad.push('choices must be 2+ distinct non-empty strings');
    return false;
  }
  if (!it.choices.includes(it.answer)) {
    bad.push('answer must be one of choices');
    return false;
  }
  return true;
}

// shortcut: spelling rime (from the first vowel on), so "moon tune" would fail; fine for the CVC-to-VCe hink pinks
// of zones 1-3. Upgrade to a sound-based rime if a later zone needs spelling-different rhymes.
const rime = (w) => {
  const s = w.toLowerCase().replace(/[^a-z]/g, '');
  const i = s.slice(1).search(/[aeiouy]/);
  return i < 0 ? s : s.slice(i + 1);
};

/** Every string the child reads, per game. Narrated fields (say, meanings, explain, oops) and emoji are not here. */
function readingFields(it) {
  const out = [];
  const add = (field, text) => str(text) && out.push({ field, text });
  add('text', it.text);
  add('title', it.title);
  (Array.isArray(it.choices) ? it.choices : []).forEach((c, i) => add(`choices[${i}]`, c));
  if (it.game === 'scramble') add('answer', it.answer);
  if (it.game === 'chain') (it.words ?? []).forEach((w, i) => add(`words[${i}]`, w));
  if (it.game === 'silly') (it.sentences ?? []).forEach((s, i) => add(`sentences[${i}]`, s));
  if (it.game === 'message') (it.reply?.choices ?? []).forEach((c, i) => add(`reply.choices[${i}]`, c));
  if (it.game === 'quest') {
    (it.steps ?? []).forEach((s, i) => {
      if (!s || typeof s !== 'object') return; // minigame steps are tagged as their own items
      add(`steps[${i}].text`, s.text);
      (Array.isArray(s.choices) ? s.choices : []).forEach((c, j) => add(`steps[${i}].choices[${j}]`, c));
      if (s.type === 'lock' && s.mode === 'spell') add(`steps[${i}].answer`, s.answer); // she spells it
      for (const [type, field] of Object.entries(PARTS)) {
        if (s.type === type) (Array.isArray(s[field]) ? s[field] : []).forEach((f, j) => add(`steps[${i}].${field}[${j}].text`, f?.text));
      }
    });
  }
  return out;
}

/** Number of positions where two grapheme lists differ, or Infinity when their lengths differ. */
export function graphemeDistance(a, b) {
  if (a.length !== b.length) return Infinity;
  return a.reduce((n, g, i) => n + (g === b[i] ? 0 : 1), 0);
}

// ---- scramble order ----
/**
 * spellingTiles("cake", ["c","a_e","k"]) -> ["c","a","k","e"]: the tiles a word is built from, in spelling order. A
 * digraph keeps one tile (sh, ck, ng); a split digraph gives its vowel tile plus a final "e" tile (the magic e); an
 * affix loses its marker ("-ing" -> "ing"). Falls back to single letters if the graphemes do not spell the word.
 */
export function spellingTiles(word, graphemes) {
  const tiles = [];
  let magicE = false;
  for (const g of graphemes) {
    if (/^[aeiou]_e$/.test(g)) { tiles.push(g[0]); magicE = true; } else tiles.push(g.replace(/^-|-$/g, ''));
  }
  if (magicE) tiles.push('e');
  const w = word.toLowerCase();
  return tiles.join('') === w ? tiles : [...w];
}

let defaultBlocklist;
const loadBlocklist = (dir) => {
  const f = path.join(dir, 'scramble-blocklist.json');
  const j = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  return { rude: (j.rude ?? []).map((w) => w.toLowerCase()), real: (j.real ?? []).map((w) => w.toLowerCase()) };
};

const hashSeed = (seed) => {
  if (Number.isInteger(seed)) return seed >>> 0;
  let h = 2166136261; // FNV-1a over the seed's text
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
};
function rng(seed) { // mulberry32
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function orders(tiles, next) {
  if (tiles.length <= 7) { // every distinct order
    const out = new Map();
    const walk = (left, acc) => {
      if (!left.length) return out.set(acc.join('\u0000'), acc);
      left.forEach((t, i) => walk([...left.slice(0, i), ...left.slice(i + 1)], [...acc, t]));
    };
    walk(tiles, []);
    return [...out.values()];
  }
  // shortcut: words of 8+ tiles sample 5000 shuffles instead of 40320+ orders; no such scramble exists in zones 0-5
  return Array.from({ length: 5000 }, () => {
    const a = [...tiles];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  });
}

/**
 * scrambleOrder(graphemes, seed, { avoid, rude }?) -> the graphemes in a shuffled order (one tile per grapheme).
 * Never returns the original spelling, a word in `avoid` (default: the blocklist's real words) or anything containing
 * a `rude` string (default: the blocklist's rude list). Prefers orders that leave the fewest tiles in their own place.
 * Deterministic for a given seed (number or string). Throws when no order qualifies.
 */
export function scrambleOrder(graphemes, seed = 0, opts = {}) {
  if (!Array.isArray(graphemes) || graphemes.length < 2) throw new Error('scrambleOrder: need at least two graphemes');
  defaultBlocklist ??= loadBlocklist(REAL_CONTENT);
  const avoid = new Set([...(opts.avoid ?? defaultBlocklist.real)].map((w) => w.toLowerCase()));
  const rude = opts.rude ?? defaultBlocklist.rude;
  const original = graphemes.join('').toLowerCase();
  const next = rng(seed);
  const ok = orders(graphemes, next).filter((o) => {
    const s = o.join('').toLowerCase();
    return s !== original && !avoid.has(s) && !rude.some((r) => s.includes(r));
  });
  if (!ok.length) throw new Error(`scrambleOrder: no safe order for "${graphemes.join('')}"`);
  const fixed = (o) => o.reduce((n, t, i) => n + (t === graphemes[i] ? 1 : 0), 0);
  const least = Math.min(...ok.map(fixed));
  const best = ok.filter((o) => fixed(o) === least).sort((a, b) => a.join('').localeCompare(b.join('')));
  return [...best[Math.floor(next() * best.length)]];
}

/**
 * A quest's steps as the app gets them: item id strings stay strings (minigame steps); story steps get an `id`
 * (`<quest id>#<step id or index>`, what the learner records), and reading steps get kind 'real', their stage and
 * tagged `words` (`text`, or the answer for magic-word, plus `choiceWords`), and `graphemes` / `tricky` for one word.
 */
function questSteps(quest, byField, tagger) {
  const tag = (w) => ({ ...w, tricky: tagger.trickyOf(w) });
  return quest.steps.map((s, i) => {
    if (typeof s === 'string') return s;
    const out = { ...s, id: `${quest.id}#${s.id ?? i}` };
    if (s.type === 'dialogue') return out;
    const tagged = (field) => byField.get(field);
    const oneWordInfo = (words) => (words.length === 1 ? { graphemes: words[0].graphemes, tricky: words[0].tricky } : {});
    const field = PARTS[s.type];
    if (field) {
      // each part (a find, a recipe line, a hunt leg) is its own reading decision: id <quest>#<step>.<part>
      out[field] = s[field].map((f, j) => {
        const t = tagged(`steps[${i}].${field}[${j}].text`);
        const words = t.words.map(tag);
        return { ...f, id: `${out.id}.${f.id}`, kind: 'real', stage: t.stage, words, pattern: f.pattern ?? s.pattern, ...oneWordInfo(words) };
      });
      return Object.assign(out, { stage: Math.max(0, ...out[field].map((f) => f.stage)) });
    }
    if (ROOM_TYPES.includes(s.type)) {
      // the text she reads; a spelled or picked word gives the hint ladder its graphemes (the answer word)
      const words = tagged(`steps[${i}].text`).words.map(tag);
      const fields = [tagged(`steps[${i}].text`)];
      Object.assign(out, { kind: 'real', words });
      if (s.type === 'lock' && s.mode === 'spell') {
        const a = tagged(`steps[${i}].answer`);
        fields.push(a);
        Object.assign(out, { answerWords: a.words.map(tag), ...oneWordInfo(a.words.map(tag)) });
      } else if (s.type === 'lock') {
        const choiceWords = s.choices.map((_, j) => tagged(`steps[${i}].choices[${j}]`).words.map(tag));
        s.choices.forEach((_, j) => fields.push(tagged(`steps[${i}].choices[${j}]`)));
        Object.assign(out, { choiceWords, ...oneWordInfo(choiceWords[s.choices.indexOf(s.answer)]) });
      } else Object.assign(out, oneWordInfo(words));
      return Object.assign(out, { stage: Math.max(0, ...fields.map((t) => t.stage)) });
    }
    let words;
    if (s.type === 'magic-word') {
      const choiceWords = s.choices.map((_, j) => byField.get(`steps[${i}].choices[${j}]`).words.map(tag));
      words = choiceWords[s.choices.indexOf(s.answer)];
      Object.assign(out, { choiceWords });
    } else words = byField.get(`steps[${i}].text`).words.map(tag);
    const stage = Math.max(0, ...[byField.get(`steps[${i}].text`), ...(s.choices ?? []).map((_, j) => byField.get(`steps[${i}].choices[${j}]`))]
      .filter(Boolean).map((t) => t.stage));
    Object.assign(out, { kind: 'real', stage, words });
    if (words.length === 1) Object.assign(out, { graphemes: words[0].graphemes, tricky: words[0].tricky });
    return out;
  });
}

/**
 * buildContent({ contentDir }) -> { items, errors }. items carry { ...item, stage, words, graphemes?, tricky? } (chain
 * items keep their `words` strings and get `wordGraphemes`; scramble items get `tiles`, spellingTiles() in scrambled order). errors is a list of
 * human-readable lines; any error means the build must fail.
 */
export function buildContent({ contentDir }) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(contentDir, f), 'utf8'));
  const stages = read('stages.json').stages;
  const tagger = createTagger({ stages, overrides: read('word-overrides.json').overrides, names: read('names.json').names });
  const blocklist = loadBlocklist(contentDir);
  const files = itemFiles(contentDir).filter((p) => !(path.dirname(p) === contentDir && DATA_FILES.has(path.basename(p))));
  const items = [];
  const errors = [];
  const seen = new Map();
  const vocab = new Set(blocklist.real); // every real word in the content: a scramble may not spell any of them

  // one reading string -> tagger result; single letters are letter-sound tiles in hear-pick (zone 0 sweep)
  const tagText = (text, { nonsense, letters }) => {
    const t = text.trim();
    if (letters && /^[a-z]$/.test(t)) {
      const stage = tagger.unitStage(t);
      if (stage === undefined) throw new UndecodableWordError(`"${t}" is not a taught letter`, [{ word: t, reason: 'letter' }]);
      return { stage, words: [{ word: t, stage, via: 'letter', graphemes: [t] }] };
    }
    return tagger.stageOfText(text, { nonsense });
  };

  for (const file of files.sort()) {
    const rel = path.relative(contentDir, file);
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      errors.push(`${rel}: not valid JSON (${e.message})`);
      continue;
    }
    if (!Array.isArray(data?.items)) {
      errors.push(`${rel}: expected { "items": [...] }`);
      continue;
    }
    for (const item of data.items) {
      const where = `${rel}: ${item?.id ?? '(no id)'}`;
      const bad = [];
      if (typeof item?.id !== 'string' || !item.id) bad.push('id must be a non-empty string');
      else if (seen.has(item.id)) bad.push(`id also used in ${seen.get(item.id)}`);
      if (!Number.isInteger(item?.zone) || item.zone < 0 || item.zone >= stages.length) bad.push(`zone must be 0-${stages.length - 1}`);
      if (!KINDS.includes(item?.kind)) bad.push(`kind must be ${KINDS.join('|')}`);
      if (!GAMES.includes(item?.game)) bad.push(`game must be ${GAMES.join('|')}`);
      else SHAPE[item.game](item, bad);
      if (item?.src !== undefined && !SRC.test(item.src)) bad.push('src, when given, must be "new" or "bank-<A-L>-<n>"');
      if (item?.pattern !== undefined && typeof item.pattern !== 'string') bad.push('pattern must be a string');
      if (bad.length) {
        errors.push(`${where}: ${bad.join('; ')}`);
        continue;
      }
      seen.set(item.id, rel);

      const nonsense = item.kind === 'nonsense';
      const letters = item.game === 'hear-pick';
      const fields = readingFields(item);
      let tagged;
      try {
        tagged = fields.map((f) => ({ ...f, ...tagText(f.text, { nonsense, letters }) }));
      } catch (e) {
        if (!(e instanceof UndecodableWordError)) throw e;
        errors.push(`${where}: ${e.message}`);
        continue;
      }
      const stage = Math.max(...tagged.map((t) => t.stage));
      if (stage > item.zone) {
        const above = tagged.flatMap((t) => t.words).filter((w) => w.stage > item.zone);
        errors.push(`${where} (zone ${item.zone}) reads at stage ${stage}; above the zone: ` +
          [...new Map(above.map((w) => [w.word, w])).values()].map((w) => `"${w.word}" (${w.stage}, ${w.via})`).join(', ') +
          (item.game === 'quest' ? ` [in ${tagged.filter((t) => t.stage > item.zone).map((t) => t.field).join(', ')}]` : ''));
        continue;
      }
      if (!nonsense) for (const t of tagged) for (const w of t.words) vocab.add(w.word.toLowerCase().replace(/[^a-z]/g, ''));
      const byField = new Map(tagged.map((t) => [t.field, t]));
      const graphemesOf = (field) => byField.get(field).words.flatMap((w) => w.graphemes);

      // grapheme rules that need the tagger
      // heart words are not decoded by graphemes, so their look-alike distractors are exempt (placement heart probes)
      if (item.game === 'hear-pick' && item.kind !== 'heart') {
        const ans = graphemesOf(`choices[${item.choices.indexOf(item.answer)}]`);
        const far = item.choices.filter((c, i) => c !== item.answer && graphemeDistance(graphemesOf(`choices[${i}]`), ans) !== 1);
        if (far.length) bad.push(`choices must differ from the answer by exactly one grapheme: ${far.map((c) => `"${c}"`).join(', ')}`);
      }
      let wordGraphemes;
      if (item.game === 'chain') {
        wordGraphemes = item.words.map((_, i) => graphemesOf(`words[${i}]`));
        for (let i = 1; i < wordGraphemes.length; i++) {
          if (graphemeDistance(wordGraphemes[i - 1], wordGraphemes[i]) !== 1) {
            bad.push(`"${item.words[i - 1]}" -> "${item.words[i]}" must change exactly one grapheme ` +
              `(${wordGraphemes[i - 1].join('-')} vs ${wordGraphemes[i].join('-')})`);
          }
        }
      }
      if (bad.length) {
        errors.push(`${where}: ${bad.join('; ')}`);
        continue;
      }

      // the field whose words describe the item (hint ladder, graphemes); chain and silly use all their words
      const answerField = `choices[${item.choices?.indexOf(item.answer)}]`;
      const primary = { 'hear-pick': answerField, 'hink-pink': answerField, scramble: 'answer', quest: 'title', chain: null, silly: null };
      const field = item.game in primary ? primary[item.game] : 'text';
      const words = (field ? byField.get(field).words : tagged.flatMap((t) => t.words)).map((w) => ({ ...w, tricky: tagger.trickyOf(w) }));
      const out = { ...item, stage, words };
      if (words.length === 1) Object.assign(out, { graphemes: words[0].graphemes, tricky: words[0].tricky });
      if (item.game === 'chain') Object.assign(out, { words: item.words, wordGraphemes });
      if (item.game === 'quest') out.steps = questSteps(item, byField, tagger);
      items.push(out);
    }
  }

  // cross-item rules
  const byId = new Map(items.map((it) => [it.id, it]));
  const failed = new Set();
  for (const it of items) {
    const bad = [];
    if (it.game === 'scramble') {
      const ch = byId.get(it.chain);
      if (!ch || ch.game !== 'chain') bad.push(`chain "${it.chain}" is not a chain item`);
      else if (ch.words[0] !== it.answer) bad.push(`chain "${it.chain}" must start with the scramble's answer "${it.answer}"`);
      try {
        it.tiles = scrambleOrder(spellingTiles(it.answer, it.graphemes), it.id, { avoid: vocab, rude: blocklist.rude });
      } catch (e) {
        bad.push(e.message);
      }
    }
    if (it.game === 'quest') {
      // a spelling lock's tiles: the answer's spelling tiles in a safe scrambled order (same rules as scramble)
      for (const s of it.steps) {
        if (!(s && s.type === 'lock' && s.mode === 'spell')) continue;
        try {
          s.tiles = scrambleOrder(spellingTiles(s.answer, s.graphemes ?? [...s.answer]), s.id, { avoid: vocab, rude: blocklist.rude });
        } catch (e) {
          bad.push(`${s.id}: ${e.message}`);
        }
      }
      for (const id of it.steps.filter((s) => typeof s === 'string')) {
        const step = byId.get(id);
        if (!step) bad.push(`step "${id}" is not an item`);
        else if (step.game === 'quest') bad.push(`step "${id}" is a quest`);
        else if (step.zone > it.zone) bad.push(`step "${id}" is zone ${step.zone}, above the quest's zone ${it.zone}`);
      }
    }
    if (bad.length) {
      errors.push(`${seen.get(it.id)}: ${it.id}: ${bad.join('; ')}`);
      failed.add(it.id);
    }
  }
  return { items: items.filter((it) => !failed.has(it.id)), errors };
}
