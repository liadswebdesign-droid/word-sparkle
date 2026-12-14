// database.rules.json is generated from lib/live-schema.js. This test fails when the file is stale; `npm run rules`
// (UPDATE_RULES=1) rewrites it. The behaviour of the rules is tested on the emulator: tests/rules (npm run test:rules).
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { allowLists, buildRules, rulesText, PHRASE_IDS, STICKER_IDS } from './live-schema.js';

const FILE = fileURLToPath(new URL('../../database.rules.json', import.meta.url));

describe('database.rules.json', () => {
  it('is up to date with lib/live-schema.js', () => {
    if (process.env.UPDATE_RULES) writeFileSync(FILE, rulesText());
    expect(readFileSync(FILE, 'utf8')).toBe(rulesText());
  });

  it('has every allow-list filled with id-shaped values and no duplicates in the chat lists', () => {
    for (const [name, list] of Object.entries(allowLists())) {
      expect(list.length, name).toBeGreaterThan(0);
      for (const v of list) expect(v, name).toMatch(/^[a-z0-9-]+$/);
    }
    expect(new Set(PHRASE_IDS).size).toBe(PHRASE_IDS.length);
    expect(new Set(STICKER_IDS).size).toBe(STICKER_IDS.length);
  });

  it('never grants a read at the root, /families or a whole family', () => {
    const r = buildRules().rules;
    expect(r['.read']).toBe(false);
    expect(r.families['.read']).toBeUndefined();
    expect(r.families.$fid['.read']).toBeUndefined();
    expect(r.families.$fid.pkeys['.read']).toBeUndefined();
    expect(r.families.$fid.pkeys.$pk['.read']).toBeUndefined();
  });

  it('lists the same pets as the room stage draws (components/room/Stage.jsx PETS)', () => {
    const src = readFileSync(fileURLToPath(new URL('../components/room/Stage.jsx', import.meta.url)), 'utf8');
    const m = src.match(/const PETS = \[([^\]]*)\]/);
    expect(m, 'PETS in Stage.jsx').toBeTruthy();
    const stage = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    expect(allowLists().pets).toEqual(stage);
  });

  it('stays well under the 256 KB rules size limit', () => {
    expect(rulesText().length).toBeLessThan(64 * 1024);
  });
});
