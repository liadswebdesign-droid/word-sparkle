# Word game data (content/play)

`npm run content` turns these hand-checkable sources into `src/gen/play.json` (shape: PLAN.md "T5.4 INTERFACES").
The build fails, printing the offending entries, when a rule breaks. `src/engine/play-data.test.js` re-checks every
rule on the written file and shows each rule failing on deliberately broken data.

| Source | What it holds |
|---|---|
| `nouns.txt` | regular nouns; the plural is generated (`box` gives `boxes`, `city` gives `cities`) |
| `verbs.txt` | regular verbs; `-s`, `-ed`, `-ing` are generated (`hop` gives `hopped`, `hopping`) |
| `adjs.txt` | adjectives that take `-er` / `-est` |
| `plain.txt` | words taken exactly as written: little words, numbers, colours, irregular verbs and forms, mass nouns |
| `blocklist.json` | whole words kept out of the merge (mild, short); it only matters for words the content or an inflection would bring in |
| `pictures.json` | Guess My Word: the word, its picture, 4 clue pictures |
| `rhymes.json` | families by American sound; `sound` is the same string for families that sound alike (`air`, `ear`, `ie` ...) |
| `parts.json` | silly sentence parts: `who`, `did` (with an `effect`), `where` |

In every `.txt` file a `#` line is a comment and a line holding only `--` splits the list: above it are very common
words (gardens prefer them), below it less common ones. Every word of the reading content that fits 2-8 letters is added
too (unless it is on the blocklist).

## Rules worth knowing

- **Stage** comes from `scripts/tagger.mjs`. One refinement: a plural, `-ed`, `-ing` or comparative form is never earlier
  than the word it comes from, because the tagger reads some of them lower (`giraffes` reads below `giraffe`).
- **Overrides**: words that decode easier than they sound live in `content/word-overrides.json` (each with a comment). Only
  words that are not in the reading content may be added there; an override on a content word changes `content.json`.
- **Tiles** (`t`): one tile per grapheme; a split vowel is two letter tiles (`cake` is `c-a-k-e`); an `-s` / `-ed` suffix is cut
  into letters. Heart words and override words may have tiles taught after their own stage (`the`, `said`).
- **Emoji**: Emoji 13 or older only (older tablets lack the newer pictures); one code point plus optional variation selector, no joined sequences.
  `scripts/play-lib.mjs` holds the list of newer ranges it rejects.
- **Gardens**: fixed seed 20261216, so the file is the same every build. Stage 0 has only eight letters, so its gardens are the
  eight ways of leaving one letter out. From stage 3 up the sets are seeded from words that use what the stage teaches.
- **Size**: the id lists a stage-11 girl can read (rhymes, gardens, parts) must each stay under 900 bytes of JSON; parts is
  the tight one (2-character ids), so keep the parts lists short.

## Honest shortfall

Stage 0 has only 8 letters (`a m s t p f i n`), so only a few words can be named from one picture: `man`, `map`, `pin`,
`pan`. Stage 0 also has a single past-tense verb (`sat`). Those minimums are written into `MIN` in `scripts/play-lib.mjs`.
