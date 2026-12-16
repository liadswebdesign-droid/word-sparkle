// The screens of the word games: every file in components/play/games/ is one. The rules are in src/play/<id>.js, the
// order in src/play/index.js; a game shows in the menu once it has both.
//
// A VIEW FILE exports
//   export const id = 'board';                     the game's id
//   export const tint = 'var(--c-...)';            its menu tile's colour
//   export function Art()                          its picture on that tile (an svg that fills its box)
//   export default function View({ r })            the middle of the screen while they play; r = what Match.jsx gives it:
//     r.state, r.data        the state (never change it) and the play data
//     r.me, r.them           seats: 0 | 1
//     r.mine                 true while she may move; otherwise her tiles rest
//     r.phase                'mine' | 'cheer' (her word is being said) | 'think' | 'show' (the friend's word) | 'party'
//     r.ctx                  her { stage, rng, data } for the engine's helpers; never show the stage
//     r.send(move)           play her move ({ type, ... }) -> true if the rules took it. The match then says state.last.words,
//                            cheers, gives the friend its beat, shows its word and hands the turn back
//     r.wrong(key)           a try that does not work: the soft sound and LINES.note[key], said and shown by <Tray>
//     r.note                 that note while it shows, or null (Tray draws it)
//     r.hint                 { step: 0 | 1 | 2, tick, of }: step 1 shows a little, 2 shows all; of = game.hint(...)
//     r.say(word)            say a word she tapped
//   optional
//   export function Backdrop({ state, r, party })  the whole screen behind everything, from the start to the party
//   export function Badge({ state, seat, me })     a small thing beside a player (points); gone at the party
//   export const ownWords = true                   the backdrop already shows the words, so the party does not list them
// Shared pieces (tiles that tap and drag, the tray, icons) are in parts.jsx; styles in styles/together.css.
const modules = import.meta.glob('./games/*.jsx', { eager: true });
export const VIEWS = Object.fromEntries(Object.values(modules).map((m) => [m.id, { ...m, View: m.default }]));
