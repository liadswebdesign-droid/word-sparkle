# Reading content

`npm run content` (also run by `dev` and `build`) reads every `*.json` file under this folder except the four data
files below, validates each item against its game's fields (table at the end), tags each reading item with the decodability tagger (`scripts/tagger.mjs`) and writes
`src/gen/content.json`. **The build fails** when an item reads above its zone's stage or a word cannot be tagged; the
error lists the words.

## Data files

| File | What it holds |
|---|---|
| `stages.json` | Stages 0–11 (BP-A zones): UFLI lesson range, graphemes and features introduced, heart words, flash words, WCPM target, source. Zone N is stage N. |
| `word-overrides.json` | Words whose spelling reads at the wrong stage (ow /ou/, ea /ĕ/, soft g, …) or that no segmentation fits. `{ word, stage, comment }`, comment required. |
| `names.json` | Story names. They are narrated, never decoded, and tag as stage 0. A capitalised word in mid-sentence that is not listed fails the build. |
| `scramble-blocklist.json` | `rude` strings a Scramble Tiles order may never contain, `real` words it may never spell (the build adds every real word used in content/). |

Not item files either: `story.md` (the Muddler storyline the quests follow).

## Item files

Any other `.json` file here (subfolders allowed), shaped `{ "items": [ ... ] }`. One item:

```json
{ "id": "z1-rp-a-red-cap", "zone": 1, "kind": "real", "game": "read-pick", "src": "new", "text": "a red cap", "pictures": ["🧢", "🎩", "👒"], "picture": "🧢", "pattern": "short-a" }
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique across all files. Used by the learner and the daily record. |
| `zone` | yes | 0–11. The item must read at this stage or lower. |
| `kind` | yes | `real` (real words, sentences, passages), `nonsense` ("alien" words: decoded only, heart words and overrides do not apply), `heart` (a heart word), `meaning` (a meaning choice: homophones, jokes, riddles). |
| `game` | yes | Which screen plays it; one of the games in the table at the end, which also says which fields each game needs. |
| `text` | per game | What the child reads. Tagged word by word; the item's stage is the highest stage over every read field. |
| `choices` | per game | Answer options shown as reading. Each is tagged too. |
| `answer` | per game | Must be one of `choices` (scramble: the word; joke: the pun word, found in `text`). |
| `src` | no | Where the item comes from: `bank-<A-L>-<row>` (a bank in research_notes/…/wordplay_content.md) or `new`. Every zone, message and quest item carries one. |
| `pattern` | no | The phonics pattern the item practises (e.g. `a_e`, `sh`, `heart:said`); the learner tracks mastery per pattern. |

Writing rules the tagger enforces:
- Numbers are written as words ("two", not "2").
- Names go in `names.json`.
- Capitals and punctuation do not change a word's stage; a capital in mid-sentence marks a name.
- Contractions are read by their parts (`isn't` = is + n't, stage 10); `'s` reads with `-s` (stage 1). The dialogue
  contractions below are heart words instead.
- Titles are written in sentence case ("Fix the song"): a capital in mid-title would be taken for a name.
- In `hear-pick` only, a single lower-case letter is a letter-sound tile and reads at the stage its letter is taught.

## Output

`src/gen/content.json` = `{ items: [ { ...item, stage, words: [{ word, stage, via, graphemes, tricky }], graphemes?, tricky? } ] }`.
`words` are the item's main read field: `text`, the answer (`hear-pick`, `hink-pink`, `scramble`), the `title`
(`quest`), or all sentences (`silly`). `graphemes` and `tricky` sit on the item itself when that field is one word;
`hintLadder()` in `src/engine/learner.js` reads them (hint 1 glows `tricky`, hint 2 lights `graphemes` one by one).
Two games get extra output fields:
- `chain` keeps `words` as its list of strings and adds `wordGraphemes` (one grapheme list per word).
- `scramble` adds `tiles`: the answer's spelling tiles in a safe scrambled order (`spellingTiles()` then
  `scrambleOrder()` in `scripts/content-lib.mjs`). A digraph is one tile (`sh`, `ck`); a split digraph gives its
  vowel plus a final `e` tile ("cake" → c a k e); an ending loses its dash (`ing`). The order never spells the word
  itself, a blocklisted string or any real word in the content. Joining the tiles in the right order gives `answer`.

## Game items (planner, 2026-12-13): the contract between content, games, phone and placement

Every item also carries `game`, which picks the screen that plays it. Fields marked *narrated* are spoken by the
companion and are NOT tagged (any words allowed); everything the child reads is tagged as above.

| `game` | Fields | How it plays |
|---|---|---|
| `read-pick` | `text` (word, sentence or short passage), `pictures` (2–4 emoji), `picture` (the right emoji); a passage may give `questions` [{ `say` (*narrated*), `pictures`, `picture` }] instead | She reads `text`, taps the matching picture. Pictures are emoji: offline, free, no art. |
| `hear-pick` | `say` (*narrated*: the word spoken), `choices` (printed words differing from `answer` by one grapheme; `kind: heart` probes are exempt), `answer` | "Which one says /ship/?" She picks the printed word. Works for nonsense ("alien") words too. |
| `trap` | `text` with one `___` for the gap, `choices`, `answer`, `oops` (*narrated*: `{ "<wrong choice>": "<what happens>" }`, one line per wrong choice) | Trap words (was/saw, of/off) and homophones (their/there/they're). Wrong pick shows the literal consequence (`oops`, *narrated*). |
| `chain` | `words` (3–6 words, one grapheme changed per step, all tagged), `pictures?` | Word ladder: build each next word by swapping one tile. |
| `scramble` | `answer` (word), `picture` (emoji), `chain` (id of a `chain` item that starts with `answer`, played next) | Tiles are the word's graphemes (digraphs share a tile); the build writes them to `tiles`, already scrambled. Must not scramble into a real or rude word. |
| `hink-pink` | `say` (*narrated* clue), `choices`, `answer` (a rhyming pair like "big pig"; spelled alike from the first vowel) | Rhyme warm-up. |
| `joke` | `text` (the joke, read), `answer` (the pun word), `meanings` (two *narrated* meanings), `pictures` (two emoji, one per meaning), `explain?` (*narrated*: why it is funny) | Read joke → "What are the two meanings?" → tap both picture cards. Explain step narrated. |
| `riddle` | `text` ("I am…" riddle, read), `choices`, `answer`, `explain?` (*narrated*) | Riddle Door. |
| `silly` | `sentences` (2–3, tagged), `silly` (index of the silly one), `explain` (*narrated*) | Silly Sentence Spotter. |
| `message` | `from` (`friend-1`..`friend-3`, `unicorn`, `muddler`), `text`, `reply?` `{ choices, answer }`, `reward?` (sparkles) | A phone text from a friend. |
| `quest` | `steps` (ordered list of other item ids, none a quest, none above the quest's zone), `title` (tagged), `reward?` | A 2–5-minute quest = a short run of items. |

Emoji fields (`pictures`, `picture`) must hold emoji, never words. An unknown `game` fails the build.

Characters (names are placeholders until the girls choose, D5; real names go only in `names.json`): `unicorn`
(companion), `muddler`, `friend-1`..`friend-3` (the pop-star trio, art `public/art/char-friend-N.webp`).

Contractions (planner decision 2026-12-13): `I'm`, `don't`, `can't`, `you're`, `I'll` are heart words at stage 3 so
dialogue reads naturally; `it's` and `let's` already read at stage 1 (it/let + `'s`), so they are not listed as heart
words (a heart entry would raise them to 3). Every other contraction stays stage 10.
