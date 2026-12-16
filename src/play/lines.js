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
    guess: unicorn('We found all the secret words!'),
    rhyme: unicorn('All the lights are on!'),
    silly: unicorn('Look at our silly book!'),
  },
  start: {
    board: unicorn('Make a word. Start on the star!'),
    garden: unicorn("Let's grow a garden! Make a word."),
    guess: unicorn('I pick a secret word. You guess it!'),
    rhyme: unicorn('Tap the word that rhymes!'),
    silly: unicorn('I make a silly sentence. You read it!'),
  },

  guess: {
    find: unicorn('What is my word?'),
    pick: unicorn('Now pick a word for me!'),
    clues: unicorn('Tap clues for me. One, two or three!'),
    thanks: unicorn('Ooh, I love your clues!'),
    hintFirst: unicorn('It starts like this.'),
    hintWord: unicorn('My word is...'),
    hintPick: unicorn('Tap the picture you like!'),
    hintClues: unicorn('These clues will help me!'),
  },
  rhyme: {
    which: unicorn('Which word rhymes?'),
    hintEnd: unicorn('Listen to the end of the word.'),
    hintCard: unicorn('This one rhymes!'),
  },
  silly: {
    read: unicorn('Read it. Which picture is it?'),
    build: unicorn('Now you make one!'),
    thanks: unicorn('Ooh, a silly one! Let me read it.'),
    hintRead: unicorn("Let's read it together!"),
    hintPic: unicorn('It is this one!'),
    hintBuild: unicorn('Take one from each box!'),
    hintParts: unicorn('Try these!'),
  },

  // With her sister on the other tablet (T5.4d). start: the first line by game and seat (0 = the girl who asked)
  sister: {
    asking: narrator("Let's ask your sister!"),
    later: narrator("Maybe later! Let's play."),
    invite: narrator('Your sister wants to play!'),
    here: narrator('Your sister is here! Play together?'), // at the party of a round with the Unicorn
    friend: unicorn("I'm here! Let's finish it together!"), // her sister had to go: the Unicorn takes the seat
    start: {
      board: [narrator('Make a word. Start on the star!'), narrator('Your sister starts. Then you make a word!')],
      garden: [narrator('Grow a garden together! Make a word.'), narrator('Grow a garden together! Your sister starts.')],
      guess: [narrator('Your sister picks a secret word. You guess it!'), narrator('Pick a secret word for your sister!')],
      rhyme: [narrator('Tap the word that rhymes!'), narrator('Your sister hits first. Then you hit!')],
      silly: [narrator('Your sister makes a silly sentence. You read it!'), narrator('Make a silly sentence for your sister!')],
    },
    // what the Unicorn says of itself in a solo round, said of her sister
    told: {
      find: narrator('What is the secret word?'),
      pick: narrator('Pick a word for your sister!'),
      clues: narrator('Tap clues for your sister. One, two or three!'),
      cluesSent: narrator('Those are good clues!'),
      hintWord: narrator('The word is...'),
      hintClues: narrator('These clues will help her!'),
      bookSent: narrator('What a silly one! Your sister will read it.'),
    },
  },

  note: {
    word: narrator("I don't know that word. Try one more!"),
    star: narrator('Start on the star!'),
    line: narrator('Put the tiles in one line.'),
    gap: narrator('Put the tiles side by side.'),
    touch: narrator('Touch a word on the board.'),
    short: narrator('Add one more tile.'),
    again: narrator('We have that flower! Try one more word.'),
    other: narrator("That's a word too! Find the secret one."),
    some: narrator('Some letters are right! They stay.'),
    none: narrator("Let's try some other letters!"),
  },
};

const { guess, silly, sister } = LINES;
const TOLD = new Map([
  [guess.find, sister.told.find], [guess.pick, sister.told.pick], [guess.clues, sister.told.clues], [guess.thanks, sister.told.cluesSent],
  [guess.hintWord, sister.told.hintWord], [guess.hintClues, sister.told.hintClues], [silly.thanks, sister.told.bookSent],
]);
/** A line of a solo round as it is said when her sister sits there: the same, unless the Unicorn speaks of itself. */
export const withSister = (line) => TOLD.get(line) ?? line;

const flat = (x) => (x.text ? [x] : Object.values(x).flatMap(flat));
/** [{ text, speaker }], each once. */
export const ALL_LINES = [...new Map(flat(LINES).map((l) => [l.text, l])).values()];
