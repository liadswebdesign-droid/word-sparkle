// A small stand-in for src/gen/adventure.json, of the same shape, so that the engine and its tests run without the real
// chapter: few words, short texts, and puzzles with one button (StandIn in components/PuzzleSpot.jsx).
const W = (a, pic, stage, ...does) => ({ a, pic, stage, does });
const words = {
  bridge: W('a bridge', '🌉', 5, 'cross'), boat: W('a boat', '⛵', 5, 'cross'), raft: W('a raft', '🛶', 2, 'cross'), log: W('a log', '🪵', 1, 'cross'),
  ship: W('a ship', '🚢', 2, 'cross'), plank: W('a plank', '🪵', 2, 'cross'), rocks: W('rocks', '🪨', 2, 'cross', 'climb'), whale: W('a whale', '🐋', 5, 'cross'),
  cake: W('a cake', '🎂', 4, 'eat', 'play'), fish: W('a fish', '🐟', 2, 'eat'), jam: W('jam', '🍓', 1, 'eat'), bun: W('a bun', '🥐', 1, 'eat'), honey: W('honey', '🍯', 8, 'eat'),
  pizza: W('a pizza', '🍕', 8, 'eat'), apple: W('an apple', '🍎', 6, 'eat', 'play'), ham: W('ham', '🍖', 1, 'eat'), soup: W('soup', '🍲', 5, 'eat', 'warm'),
  lamp: W('a lamp', '💡', 2, 'light'), sun: W('the sun', '☀️', 1, 'light', 'warm'), fire: W('a fire', '🔥', 4, 'light', 'warm'), torch: W('a torch', '🔦', 5, 'light'), candle: W('a candle', '🕯️', 8, 'light'), star: W('a star', '⭐', 5, 'light'),
  ladder: W('a ladder', '🪜', 8, 'climb'), rope: W('a rope', '🪢', 4, 'climb'), steps: W('steps', '🪜', 2, 'climb'), stairs: W('stairs', '🪜', 8, 'climb'), vine: W('a vine', '🌿', 4, 'climb'), giraffe: W('a giraffe', '🦒', 8, 'climb'), trampoline: W('a trampoline', '🤸', 11, 'climb', 'play'),
  kite: W('a kite', '🪁', 4, 'fly', 'play'), dragon: W('a dragon', '🐉', 8, 'fly'), balloon: W('a balloon', '🎈', 8, 'fly', 'play'), broom: W('a broom', '🧹', 5, 'fly'), plane: W('a plane', '✈️', 4, 'fly'), rocket: W('a rocket', '🚀', 8, 'fly'), jet: W('a jet', '✈️', 1, 'fly'), wings: W('wings', '🪽', 2, 'fly'),
  key: W('a key', '🔑', 5, 'open'), bell: W('a bell', '🔔', 2, 'open', 'play'), hammer: W('a hammer', '🔨', 8, 'open'), axe: W('an axe', '🪓', 4, 'open'),
  hat: W('a hat', '🎩', 1, 'warm'), blanket: W('a blanket', '🧣', 8, 'warm', 'sleep'), scarf: W('a scarf', '🧣', 5, 'warm'), socks: W('socks', '🧦', 2, 'warm'),
  ball: W('a ball', '⚽', 2, 'play'), drum: W('a drum', '🥁', 2, 'play'), doll: W('a doll', '🪆', 2, 'play'), game: W('a game', '🎲', 4, 'play'),
  bed: W('a bed', '🛏️', 1, 'sleep'), pillow: W('a pillow', '🛌', 8, 'sleep'), cot: W('a cot', '🛏️', 1, 'sleep'), song: W('a song', '🎵', 2, 'sleep', 'play'), moon: W('the moon', '🌙', 5, 'sleep', 'light'),
  duck: { ...W('a duck', '🦆', 2), oops: 'Quack! It just wants to say hello.' }, coat: W('a coat', '🧥', 5, 'warm'), spoon: W('a spoon', '🥄', 5), sock: W('a sock', '🧦', 2), teapot: W('a teapot', '🫖', 8, 'warm'), robot: W('a robot', '🤖', 6),
};
const same = (b2, b5, b8) => ({ 2: b2, 5: b5, 8: b8 });
const spell = (id, needs, say, clue, done, not, ideas) => ({ id, type: 'spell', needs, say, clue, done, not, ideas });
const puzzle = (id, kind, say, done) => ({ id, type: 'puzzle', kind, say, bands: same({ word: 'moon' }, { word: 'cloud' }, { word: 'castle' }), done });

const chapter = {
  id: 'adv-1', title: 'The Castle in the Clouds',
  scenes: [
    { id: 'woods', mode: 'run', spots: [
      { id: 'w-start', type: 'talk', lines: [{ who: 'plane', say: 'Help! I am stuck in the castle in the clouds!' }, { who: 'unicorn', say: 'That is the Muddler! Come on, let us go and get him.' }] },
      spell('w-river', 'cross', 'Oh no, a river. What could help you get over it?', same('The river is big and wet. You can not swim.', 'The river is wide and deep. You can not swim, and the fish will not help.', 'The river is wide and deep, and the water is freezing. You need something that will take you to the other side.'), 'It works! Over you go!', 'it does not get you over the river.', same(['raft', 'log', 'ship'], ['boat', 'bridge', 'raft'], ['boat', 'bridge', 'whale'])),
      spell('w-bear', 'eat', 'Shh! A big bear is in the way, and his tummy is rumbling.', same('The bear is big. He wants a snack.', 'The bear will not let you pass. His tummy is empty and he wants a snack.', 'The sleepy bear is blocking the path. His stomach is rumbling so loudly that the leaves are shaking.'), 'Yum, yum, yum! The bear loves it.', 'the bear can not eat it.', same(['jam', 'fish', 'bun'], ['cake', 'fish', 'ham'], ['honey', 'pizza', 'apple'])),
      puzzle('w-trees', 'clues', 'One of these trees is the way in. Which one?', 'You found the way in!'),
    ] },
    { id: 'cave', mode: 'run', spots: [
      spell('c-dark', 'light', 'It is so dark in here. I can not see my own nose!', same('It is black in the cave. You can not see.', 'The cave is as dark as night. You need to see where to step.', 'The tunnel ahead is pitch black. Nobody can walk safely where nothing shines.'), 'Wow! Now we can see everything!', 'it is still dark.', same(['lamp', 'sun', 'lamp'], ['torch', 'lamp', 'fire'], ['candle', 'torch', 'moon'])),
      puzzle('c-code', 'code', 'The door wants a secret word.', 'Click! The door is open.'),
      spell('c-wall', 'climb', 'The way out is all the way up there!', same('The rock is tall. You can not jump up.', 'The wall is so high. A jump will not get you to the top.', 'The wall is much higher than you can jump. You need something that reaches all the way to the top.'), 'Up, up, up you go!', 'you are still down here.', same(['steps', 'rocks', 'steps'], ['rope', 'steps', 'vine'], ['ladder', 'stairs', 'rope'])),
    ] },
    { id: 'sky', mode: 'fly', spots: [
      spell('s-fly', 'fly', 'The castle is up in the sky! How will you get there?', same('The path ends. You must go up in the sky.', 'This is the end of the path. Only the birds can go on from here.', 'The path stops at the edge of the sky. From here you can only travel the way birds do.'), 'Hold on tight! We are flying!', 'it can not fly.', same(['jet', 'wings', 'jet'], ['kite', 'plane', 'broom'], ['dragon', 'rocket', 'balloon'])),
      puzzle('s-route', 'route', 'Storm clouds! Plan a safe way to the castle.', 'What a pilot! Off you go!'),
    ] },
    { id: 'castle', mode: 'run', spots: [
      spell('k-gate', 'open', 'The gate is shut. Nobody hears us knocking.', same('The gate is shut. You can not get in.', 'The gate is shut tight, and no one is home to let you in.', 'The castle gate is locked, and nobody answers when you knock.'), 'The gate swings open!', 'the gate is still shut.', same(['bell', 'bell', 'bell'], ['key', 'bell', 'axe'], ['key', 'hammer', 'bell'])),
      spell('k-cold', 'warm', 'It is the Wind! It is only a baby, and it is shivering.', same('The Wind is cold. It is sad and wet.', 'Brrr! The Wind is so cold that it can not stop shaking.', 'The baby Wind is shivering, and every shiver blows snow across the castle.'), 'Ahh! Now the Wind is nice and warm.', 'the Wind is still cold.', same(['hat', 'sun', 'socks'], ['coat', 'scarf', 'fire'], ['blanket', 'teapot', 'soup'])),
      spell('k-bored', 'play', 'Now the Wind is huffing. It has nothing to do all day!', same('The Wind is not cold. It wants to have fun.', 'The Wind is warm now, but it has no one and nothing to play with.', 'The Wind feels warm, but it is so bored that it keeps knocking over the flowers.'), 'Whee! The Wind is laughing!', 'the Wind is still bored.', same(['ball', 'drum', 'doll'], ['kite', 'game', 'ball'], ['balloon', 'game', 'drum'])),
      spell('k-tired', 'sleep', 'Look, the Wind is yawning. A very big yawn!', same('The Wind had fun. Now it must rest.', 'The Wind had so much fun that it can not keep its eyes open.', 'After all that fun, the Wind is yawning. One more yawn like that could blow the roof off.'), 'Good night, little Wind.', 'the Wind is still awake.', same(['bed', 'cot', 'song'], ['moon', 'bed', 'song'], ['pillow', 'blanket', 'moon'])),
      { id: 'k-end', type: 'talk', lines: [{ who: 'muddler', say: 'You came! I had a lovely time. I ate all the snacks.' }, { who: 'unicorn', say: 'Oh, Muddler! Let us all float home.' }] },
    ] },
  ],
};
export const FIXTURE = { words, chapters: [chapter] };
