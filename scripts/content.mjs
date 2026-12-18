#!/usr/bin/env node
// Content build (npm run content; also runs before dev and build): tags every reading item under content/ and writes
// src/gen/content.json. Exits 1, printing the offending words, when an item reads above its zone's stage or a word
// cannot be tagged.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContent } from './content-lib.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { items, errors } = buildContent({ contentDir: path.join(APP, 'content') });
if (errors.length) {
  console.error(`content: ${errors.length} problem(s); nothing written:`);
  for (const e of errors) console.error('  ' + e);
  process.exit(1);
}
const out = path.join(APP, 'src/gen/content.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ items }, null, 2) + '\n');
console.log(`content: tagged ${items.length} item(s), wrote`, path.relative(APP, out));

// ---- game data for the word games: content/play/ -> src/gen/play.json ----
import { buildPlay } from './play-lib.mjs';
const rd = (f) => JSON.parse(fs.readFileSync(path.join(APP, 'content', f), 'utf8'));
const built = buildPlay({
  playDir: path.join(APP, 'content/play'),
  stages: rd('stages.json').stages,
  overrides: rd('word-overrides.json').overrides,
  names: rd('names.json').names,
  items,
});
if (built.errors.length) {
  console.error(`play: ${built.errors.length} problem(s); nothing written:`);
  for (const e of built.errors) console.error('  ' + e);
  process.exit(1);
}
const playOut = path.join(APP, 'src/gen/play.json');
fs.writeFileSync(playOut, JSON.stringify(built.play) + '\n');
const { words, pictures, rhymes, gardens, parts } = built.play;
console.log(`play: ${Object.keys(words).length} words, ${pictures.length} pictures, ${rhymes.length} rhymes, ${gardens.length} gardens, ` +
  `${parts.who.length}/${parts.did.length}/${parts.where.length} parts, wrote`, path.relative(APP, playOut));

// ---- the adventure chapter: content/adventure/ -> src/gen/adventure.json ----
import { buildAdventure } from './adventure-lib.mjs';
const real = new Set([...Object.keys(built.play.words), ...(built.play.extra ?? [])]);
const adv = buildAdventure({ contentDir: path.join(APP, 'content'), artDir: path.join(APP, 'public/art'), isWord: (w) => real.has(w) });
if (adv.errors.length) {
  console.error(`adventure: ${adv.errors.length} problem(s); nothing written:`);
  for (const e of adv.errors) console.error('  ' + e);
  process.exit(1);
}
const advOut = path.join(APP, 'src/gen/adventure.json');
fs.writeFileSync(advOut, JSON.stringify(adv.adventure) + '\n');
console.log(`adventure: ${Object.keys(adv.adventure.words).length} words in the spell book, ${adv.adventure.chapters.length} chapter(s), wrote`, path.relative(APP, advOut));
for (const n of adv.notes) console.log('  note: ' + n);
