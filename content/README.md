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

## Game items (planner, 2026-12-13): the contract between content, games, phone and placement

Every item also carries `game`, which picks the screen that plays it. Fields marked *narrated* are spoken by the
companion and are NOT tagged (any words allowed); everything the child reads is tagged as above.

| `game` | Fields | How it plays |
|---|---|---|
| `read-pick` | `text` (word, sentence or short passage), `pictures` (2–4 emoji), `picture` (the right emoji) | She reads `text`, taps the matching picture. Pictures are emoji: offline, free, no art. |
| `hear-pick` | `say` (*narrated*: the word spoken), `choices` (printed words differing by one grapheme), `answer` | "Which one says /ship/?" She picks the printed word. Works for nonsense ("alien") words too. |
| `trap` | `text` with `___` for the gap, `choices`, `answer` | Trap words (was/saw, of/off) and homophones (their/there/they're). Wrong pick shows the literal consequence (`oops`, *narrated*). |
| `chain` | `words` (3–6 words, one grapheme changed per step, all tagged), `pictures?` | Word ladder: build each next word by swapping one tile. |
| `scramble` | `answer` (word), `picture` (emoji), `chain` (id of a `chain` item to play next) | Tiles are the word's graphemes (digraphs share a tile). Must not scramble into a real or rude word. |
| `hink-pink` | `say` (*narrated* clue), `choices`, `answer` (a rhyming pair like "fat cat") | Rhyme warm-up. |
| `joke` | `text` (the joke, read), `answer` (the pun word), `meanings` (two *narrated* meanings), `pictures` (two emoji, one per meaning) | Read joke → "What are the two meanings?" → tap both picture cards. Explain step narrated. |
| `riddle` | `text` ("I am…" riddle, read), `choices`, `answer`, `explain?` (*narrated*) | Riddle Door. |
| `silly` | `sentences` (2–3, tagged), `silly` (index of the silly one), `explain` (*narrated*) | Silly Sentence Spotter. |
| `message` | `from` (`friend-1`..`friend-3`, `unicorn`, `muddler`), `text`, `reply?` `{ choices, answer }`, `reward?` (sparkles) | A phone text from a friend. |
| `quest` | `steps` (ordered list of other item ids), `title` (tagged), `reward?` | A 2–5-minute quest = a short run of items. |

Characters (names are placeholders until the girls choose, D5; real names go only in `names.json`): `unicorn`
(companion), `muddler`, `friend-1`..`friend-3` (the pop-star trio, art `public/art/char-friend-N.webp`).

Contractions (planner decision): `I'm`, `it's`, `don't`, `can't`, `let's`, `you're`, `I'll` are heart words from
stage 3 so dialogue reads naturally; every other contraction stays stage 10.
