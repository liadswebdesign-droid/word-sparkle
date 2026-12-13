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
