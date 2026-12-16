// The word games, in menu order. Adding one: its rules in src/play/<id>.js (contract: match.js), one line here, its
// screen in src/components/play/games/<id>.jsx (contract: components/play/views.js).
import { board } from './board.js';
import { garden } from './garden.js';
import { guess } from './guess.js';
import { rhyme } from './rhyme.js';
import { silly } from './silly.js';

export const PLAY_GAMES = [board, garden, guess, rhyme, silly];
export const gameById = (id) => PLAY_GAMES.find((g) => g.id === id) ?? null;
