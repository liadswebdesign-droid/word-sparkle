// Every line the word games say, in one place, so recordings can be listed from here (ALL_LINES). Words she makes are
// said from the word itself (say(word)), not from this list.
//
// RULES: short, warm, 2nd-grade words. The Unicorn praises her and never says a thing about a miss: the notes under
// `note` are the narrator's, shown beside the tiles and not in the Unicorn's bubble. Nobody is said to be ahead, and
// nothing hurries her.
const narrator = (text) => ({ text, speaker: 'narrator' });
const unicorn = (text) => ({ text, speaker: 'unicorn' });

export const LINES = {
  menu: narrator('Pick a game!'),
  partner: narrator('Play with Unicorn'),
  soon: narrator("Let's play this one later!"), // the games' data did not load
  again: narrator('Play again'),
  back: narrator('Back to games'),

  yourTurn: unicorn('Your turn!'),
  hintTiles: unicorn('Try these tiles!'),
  hintPlace: unicorn('Put them here!'),
  praise: ['Great job!', 'Yay! You did it!', 'You got it!', 'What a good word!', 'I love that word!'].map(unicorn),

  party: {
    board: unicorn('Look at all the words we made!'),
    garden: unicorn('Our garden is in bloom!'),
  },
  start: {
    board: unicorn('Make a word. Start on the star!'),
    garden: unicorn("Let's grow a garden! Make a word."),
  },

  note: {
    word: narrator("I don't know that word. Try one more!"),
    star: narrator('Start on the star!'),
    line: narrator('Put the tiles in one line.'),
    gap: narrator('Put the tiles side by side.'),
    touch: narrator('Touch a word on the board.'),
    short: narrator('Add one more tile.'),
    again: narrator('We have that flower! Try one more word.'),
  },
};

const flat = (x) => (x.text ? [x] : Object.values(x).flatMap(flat));
/** [{ text, speaker }], each once. */
export const ALL_LINES = [...new Map(flat(LINES).map((l) => [l.text, l])).values()];
