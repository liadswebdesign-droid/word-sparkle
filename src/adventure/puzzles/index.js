// The logic puzzles of the adventure, by kind: clues (which one is it?), code (signs for letters), route (plan the way).
//   const P = PUZZLES[spot.kind];
//   <P key={...} data={spot.bands[band]} seed={whole number} band player={{ recipe }} onResult onNext />
// P fills the box it is given (about 1024x680 or more) and leaves 96 px free at its top left. It says data.say itself, gives
// its own three hint steps, calls onResult({ correct, firstTry, hintsUsed, tappedWords, totalWords, typed? }) exactly once
// when she has solved it, and onNext when she taps Next; spot.done is the engine's to say after that. Nothing is saved here.
import { Clues } from './Clues.jsx';
import { Code } from './Code.jsx';
import { Route } from './Route.jsx';

export const PUZZLES = { clues: Clues, code: Code, route: Route };
