#!/usr/bin/env node
// Stub content build: writes an empty src/gen/content.json. Real content (T3.x) will be generated here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(APP, 'src/gen/content.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ items: [] }, null, 2) + '\n');
console.log('content: wrote', path.relative(APP, out));
