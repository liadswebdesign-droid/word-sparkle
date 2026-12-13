// Content step of the build: read every reading item under content/, tag it with the decodability tagger, and refuse
// any item whose stage is above its zone's stage (PLAN §4 rule 6). Item schema: content/README.md.
import fs from 'node:fs';
import path from 'node:path';
import { createTagger, UndecodableWordError } from './tagger.mjs';

export const KINDS = ['real', 'nonsense', 'heart', 'meaning']; // same set as src/engine/learner.js
const DATA_FILES = new Set(['stages.json', 'word-overrides.json', 'names.json']);

function itemFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...itemFiles(p));
    else if (e.name.endsWith('.json')) out.push(p);
  }
  return out;
}

/**
 * buildContent({ contentDir }) -> { items, errors }. items carry { ...item, stage, words, graphemes?, tricky? };
 * errors is a list of human-readable lines; any error means the build must fail.
 */
export function buildContent({ contentDir }) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(contentDir, f), 'utf8'));
  const stages = read('stages.json').stages;
  const tagger = createTagger({ stages, overrides: read('word-overrides.json').overrides, names: read('names.json').names });
  const files = itemFiles(contentDir).filter((p) => !(path.dirname(p) === contentDir && DATA_FILES.has(path.basename(p))));
  const items = [];
  const errors = [];
  const seen = new Map();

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
      if (typeof item?.text !== 'string' || !item.text.trim()) bad.push('text must be a non-empty string');
      if (item?.choices !== undefined && !(Array.isArray(item.choices) && item.choices.every((c) => typeof c === 'string' && c.trim()))) {
        bad.push('choices must be an array of non-empty strings');
      }
      if (item?.answer !== undefined && Array.isArray(item.choices) && !item.choices.includes(item.answer)) {
        bad.push('answer must be one of choices');
      }
      if (item?.pattern !== undefined && typeof item.pattern !== 'string') bad.push('pattern must be a string');
      if (bad.length) {
        errors.push(`${where}: ${bad.join('; ')}`);
        continue;
      }
      seen.set(item.id, rel);

      // everything shown as reading: the text and each choice (answer is one of the choices)
      const texts = [{ text: item.text, nonsense: item.kind === 'nonsense' }, ...(item.choices ?? []).map((c) => ({ text: c, nonsense: false }))];
      let tagged;
      try {
        tagged = texts.map(({ text, nonsense }) => tagger.stageOfText(text, { nonsense }));
      } catch (e) {
        if (!(e instanceof UndecodableWordError)) throw e;
        errors.push(`${where}: ${e.message}`);
        continue;
      }
      const stage = Math.max(...tagged.map((t) => t.stage));
      if (stage > item.zone) {
        const above = tagged.flatMap((t) => t.words).filter((w) => w.stage > item.zone);
        errors.push(`${where} (zone ${item.zone}) reads at stage ${stage}; above the zone: ` +
          above.map((w) => `"${w.word}" (${w.stage}, ${w.via})`).join(', '));
        continue;
      }
      const words = tagged[0].words.map((w) => ({ ...w, tricky: tagger.trickyOf(w) }));
      const out = { ...item, stage, words };
      if (words.length === 1) Object.assign(out, { graphemes: words[0].graphemes, tricky: words[0].tricky });
      items.push(out);
    }
  }
  return { items, errors };
}
