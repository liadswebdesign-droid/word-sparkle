// game id (content item `game`, content/README.md "Game items") -> the screen that plays it.
// Every game takes { item, onResult, hint, onNext } and calls onResult once with
// { correct, firstTry, hintsUsed, tappedWords, totalWords }.
import ReadPick from './ReadPick.jsx';
import HearPick from './HearPick.jsx';
import Trap from './Trap.jsx';
import Chain from './Chain.jsx';
import Scramble from './Scramble.jsx';
import HinkPink from './HinkPink.jsx';
import Joke from './Joke.jsx';
import Riddle from './Riddle.jsx';
import Silly from './Silly.jsx';
import { PLAYABLE } from '../lib/session.js';

export const GAMES = {
  'read-pick': ReadPick,
  'hear-pick': HearPick,
  trap: Trap,
  chain: Chain,
  scramble: Scramble,
  'hink-pink': HinkPink,
  joke: Joke,
  riddle: Riddle,
  silly: Silly,
};

if (Object.keys(GAMES).sort().join() !== [...PLAYABLE].sort().join()) {
  throw new Error('games/index.js and lib/session.js PLAYABLE disagree');
}
