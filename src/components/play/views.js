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
//     r.phase                'mine' | 'cheer' (her word is being said) | 'think' | 'watch' (the friend's move being made, only
//                            with watchMs) | 'show' (the friend's word is said) | 'party'
//     r.ctx                  her { stage, rng, data } for the engine's helpers; never show the stage
//     r.send(move)           play her move ({ type, ... }) -> true if the rules took it. The match then says state.last.words,
//                            cheers, gives the friend its beat, shows its word and hands the turn back
//     r.wrong(key)           a try that does not work: the soft sound and LINES.note[key], said and shown by <Tray>
//     r.note                 that note while it shows, or null (Tray draws it)
//     r.hint                 { step: 0 | 1 | 2, tick, of }: step 1 shows a little, 2 shows all; of = game.hint(...)
//     r.say(word)            say a word she tapped (all speech goes through the match: a new line ends the one before)
//     r.speak(line, say, again)   the Unicorn's bubble shows this line; say = what is heard (default: the line)
//     r.memo                 an object that stays for the round, for what hints() has to know of this screen
//   optional
//   export function Backdrop({ state, r, party })  the whole screen behind everything, from the start to the party
//   export function Badge({ state, seat, me })     a small thing beside a player (points); gone at the party
//   export const ownWords = true                   the backdrop already shows the words, so the party does not list them
//   export function Party({ state, r })            what the party shows instead of the list of words
//   export const ownCard = true                    this screen shows the friend's word itself: no big word card over it
//   export function turn({ state, me })            { line, say, again } when a turn of hers starts: the bubble's line, what is
//                                                  heard (default: the line), what "Hear it again" says (default: the same).
//                                                  say = lines and words of the game; its words are also said at the start
//   export function reply({ state })               the line the Unicorn answers a move of hers with that says no word
//   export function praise({ state })              false = no praise after this word (default: always one)
//   export function hints({ state, data, of, step, memo })   { line, say } for a hint step, in place of "Try these tiles!"
//   export function watchMs(state)                 how long the friend's move (state.last) takes to be seen being made
//   export function sound({ state })               the effect (lib/sfx.js) of the word just made, in place of the usual ones
//   export const showMs, cheerMs                   the least time the friend's word, or hers, stays
// Shared pieces (tiles that tap and drag, the tray, icons) are in parts.jsx; styles in styles/together.css.
const modules = import.meta.glob('./games/*.jsx', { eager: true });
export const VIEWS = Object.fromEntries(Object.values(modules).map((m) => [m.id, { ...m, View: m.default }]));
