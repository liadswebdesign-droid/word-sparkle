import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildContent } from '../../scripts/content-lib.mjs';

const REAL = path.resolve(import.meta.dirname, '../../content');
// a scratch content folder with the real data files plus the given item files
function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'content-'));
  for (const f of ['stages.json', 'word-overrides.json', 'names.json']) fs.copyFileSync(path.join(REAL, f), path.join(dir, f));
  for (const [name, items] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), JSON.stringify({ items }));
  }
  return dir;
}

describe('content build', () => {
  it('tags items and attaches per-word graphemes', () => {
    const { items, errors } = buildContent({ contentDir: fixture({ 'z1.json': [
      { id: 'a', zone: 1, kind: 'real', text: 'The red hen got wet.' },
      { id: 'b', zone: 4, kind: 'real', text: 'cake', pattern: 'a_e' },
    ] }) });
    expect(errors).toEqual([]);
    expect(items[0]).toMatchObject({ id: 'a', stage: 1 });
    expect(items[1]).toMatchObject({ stage: 4, graphemes: ['c', 'a_e', 'k'], tricky: 'a_e' });
  });
  it('fails an item that reads above its zone and names the words', () => {
    const { errors } = buildContent({ contentDir: fixture({ 'zones/z2.json': [
      { id: 'sign', zone: 2, kind: 'real', text: 'The ship is at the dock at night.' },
    ] }) });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/sign \(zone 2\) reads at stage 8/);
    expect(errors[0]).toMatch(/"ship" \(3, decode\)/);
    expect(errors[0]).toMatch(/"night" \(8, decode\)/);
  });
  it('choices are tagged too; nonsense items ignore heart words', () => {
    const { errors } = buildContent({ contentDir: fixture({ 'q.json': [
      { id: 'q', zone: 1, kind: 'meaning', text: 'Can a pig dig?', choices: ['yes', 'night'], answer: 'yes' },
      { id: 'n', zone: 0, kind: 'nonsense', text: 'was' },
    ] }) });
    expect(errors.join('\n')).toMatch(/q \(zone 1\) reads at stage 8.*"night"/);
    expect(errors.join('\n')).toMatch(/n \(zone 0\) reads at stage 1/);
  });
  it('rejects bad items, duplicate ids and untaggable words', () => {
    const { errors } = buildContent({ contentDir: fixture({ 'a.json': [
      { id: 'x', zone: 1, kind: 'real', text: 'cat' },
      { id: 'x', zone: 1, kind: 'real', text: 'cat' },
      { id: 'y', zone: 13, kind: 'word', text: '' },
      { id: 'z', zone: 1, kind: 'real', text: 'hmm, Zork sat.' },
    ] }) });
    expect(errors).toHaveLength(3);
    expect(errors[0]).toMatch(/id also used/);
    expect(errors[1]).toMatch(/zone must be.*kind must be.*text must be/);
    expect(errors[2]).toMatch(/"hmm".*"Zork" \(looks like a name/);
  });
  it('the real content folder builds clean', () => {
    expect(buildContent({ contentDir: REAL }).errors).toEqual([]);
  });
});
