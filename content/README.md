# Reading content

`npm run content` (also run by `dev` and `build`) reads every `*.json` file under this folder except the three data
files below, tags each reading item with the decodability tagger (`scripts/tagger.mjs`) and writes
`src/gen/content.json`. **The build fails** when an item reads above its zone's stage or a word cannot be tagged; the
error lists the words.

## Data files

| File | What it holds |
|---|---|
| `stages.json` | Stages 0–11 (BP-A zones): UFLI lesson range, graphemes and features introduced, heart words, flash words, WCPM target, source. Zone N is stage N. |
| `word-overrides.json` | Words whose spelling reads at the wrong stage (ow /ou/, ea /ĕ/, soft g, …) or that no segmentation fits. `{ word, stage, comment }`, comment required. |
| `names.json` | Story names. They are narrated, never decoded, and tag as stage 0. A capitalised word in mid-sentence that is not listed fails the build. |

## Item files

Any other `.json` file here (subfolders allowed), shaped `{ "items": [ ... ] }`. One item:

```json
{ "id": "z1-hat-red", "zone": 1, "kind": "real", "text": "Find the red hat.", "pattern": "short-a" }
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique across all files. Used by the learner and the daily record. |
| `zone` | yes | 0–11. The item must read at this stage or lower. |
| `kind` | yes | `real` (real words, sentences, passages), `nonsense` ("alien" words: decoded only, heart words and overrides do not apply), `heart` (a heart word), `meaning` (a meaning choice: homophones, jokes, riddles). |
| `text` | yes | What the child reads. Tagged word by word; the item's stage is the highest word stage. |
| `choices` | no | Answer options shown as reading. Each is tagged too. |
| `answer` | no | Must be one of `choices`. |
| `pattern` | no | The phonics pattern the item practises (e.g. `a_e`, `sh`, `heart:said`); the learner tracks mastery per pattern. |

Writing rules the tagger enforces:
- Numbers are written as words ("two", not "2").
- Names go in `names.json`.
- Capitals and punctuation do not change a word's stage; a capital in mid-sentence marks a name.
- Contractions are read by their parts (`can't` = can + n't, stage 10); `'s` reads with `-s` (stage 1).

## Output

`src/gen/content.json` = `{ items: [ { ...item, stage, words: [{ word, stage, via, graphemes, tricky }], graphemes?, tricky? } ] }`.
`graphemes` and `tricky` sit on the item itself when `text` is one word; `hintLadder()` in `src/engine/learner.js`
reads them (hint 1 glows `tricky`, hint 2 lights `graphemes` one by one).
