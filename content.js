'use strict';
// Astronaut Garbage Man: everything the game shows and says, in one place.
// game.js runs it; tools/catalog.js reads it to list every line for the recordings, so nothing is said that
// wasn't recorded. Plain script (no modules) so the browser and the jsc command line can both load it.
// The curriculum (what is taught, in what order) is written up in CURRICULUM.md; the levels are the AREAS list below.

// The narrator's voice. Recordings are filed under this name, whoever is playing.
const HERO = 'Hero';

// Players are made on the "Who is playing?" screen: a grown-up types a name and picks a rocket colour. Each player has
// their own progress, badges and grown-up settings, saved on that phone or computer only. No names live in this file.
// The colours a player can pick (rocket, suit and name card). tools/blender/make_art.py renders a rocket for each id.
const PAINTS = [
  { id: 'green', label: 'Green', paint: '#3aa655', paint2: '#2c8545', card: '#1f6f3c' },
  { id: 'purple', label: 'Purple', paint: '#8e44c9', paint2: '#6f2fa3', card: '#5b2a8a' },
  { id: 'blue', label: 'Blue', paint: '#2f86e0', paint2: '#2168b8', card: '#1c4f8f' },
  { id: 'red', label: 'Red', paint: '#e0483a', paint2: '#b8352a', card: '#8f2a22' },
  { id: 'orange', label: 'Orange', paint: '#f08a24', paint2: '#c96d12', card: '#9a5310' },
  { id: 'pink', label: 'Pink', paint: '#e8609f', paint2: '#c2447f', card: '#963463' },
];
const MAX_PLAYERS = 6;
const NAME_MAX = 12; // letters in a player's name

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const BAG_COLORS = ['#43a047', '#1e88e5', '#fb8c00', '#d81b60', '#8e24aa', '#00acc1', '#6d4c41', '#546e7a'];
const STICKERS = ['🦄', '🦖', '🚒', '🌈', '🐳', '🍩', '🦁', '🎈', '🐢', '🛸', '🦋', '🍉', '🐧', '🌻', '🏆', '🐶'];
const COLORS = {
  red: '#e53935', blue: '#1e88e5', yellow: '#fdd835', green: '#43a047',
  purple: '#8e24aa', orange: '#fb8c00', pink: '#f06292', brown: '#8d5a3b',
};
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart']; // for the colour-and-shape lesson
const SHAPES_ALL = ['circle', 'square', 'triangle', 'rectangle', 'star', 'heart', 'oval', 'diamond', 'pentagon', 'hexagon'];
const OBJECTS = ['🍎', '⭐', '🐟', '🚀', '🍪', '🦆', '🥫', '🌙'];

// One upgrade for the rocket per finished trip, in this order.
const UPGRADES = [
  { id: 'stripes', name: 'racing stripes' },
  { id: 'antenna', name: 'a space antenna' },
  { id: 'fins', name: 'red fins' },
  { id: 'boosters', name: 'super boosters' },
  { id: 'stars', name: 'star stickers' },
  { id: 'gold', name: 'gold wheels' },
];

// ---------- small helpers (used by the lessons and by game.js) ----------

const rand = n => Math.floor(Math.random() * n);
const pick = arr => arr[rand(arr.length)];
const shuffle = arr => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const cap = s => String(s)[0].toUpperCase() + String(s).slice(1);
const an = w => (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w;
const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => String(a + i));
const seq = (a, b, step) => { const out = []; for (let n = a; n <= b; n += step) out.push(String(n)); return out; };
const cans = k => (+k === 1 ? 'can' : 'cans');
const near = (list, v, d) => list.filter(n => n !== v && Math.abs(+n - +v) <= d);

const big = t => `<span class="big">${t}</span>`;
const numItem = v => ({ label: v, speak: v, cls: 'number' });
const letterItem = v => ({ label: v, speak: v, cls: 'letter' });
const objs = (n, e, crossed = 0) => `<span class="objs">${Array.from({ length: n }, (_, i) => `<i${i >= n - crossed ? ' class="x"' : ''}>${e}</i>`).join('')}</span>`;
const grp = (n, e) => `<span class="grp">${Array.from({ length: +n }, () => `<i>${e}</i>`).join('')}</span>`;
const tenFrame = n => `<span class="tf">${Array.from({ length: 10 }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</span>`;
// What the speech bubble shows when the thing to remember is hidden (see "ref" below).
const HIDDEN = { none: '<span class="hidden-ref">👂</span>', peek: '<span class="hidden-ref">🧠</span>' };

// Words picked by the whole game for letters etc. come from data/words.csv and data/pictures.csv (see parseCSV).

// ---------- the curriculum: five subjects, each a ladder of levels ----------
//
// Every level (an "area") is one trip: three stops, five pieces of trash each. Each stop has a REFERENCE setting (ref)
// that is slowly taken away as the levels go up, so the child goes from matching to really knowing:
//   show  the answer is on screen in the speech bubble (find the letter that looks like this one)
//   pic   a partial clue stays on screen (the picture but not the word; the sum but not the objects)
//   peek  the bubble shows it for a moment, then hides it (hold it in your head)
//   none  only the voice says it (you have to know it)
// If a child misses twice the bubble shows the answer again and the right piece glows, so nobody gets stuck.

const STRANDS = [
  { id: 'letters', name: 'Letter Land', short: 'Letters', icon: '🔤', sky: ['#1b1040', '#3b1f7a'] },
  { id: 'numbers', name: 'Number Nebula', short: 'Numbers', icon: '🔢', sky: ['#06213a', '#0f4c6b'] },
  { id: 'shapes', name: 'Shape Sector', short: 'Shapes', icon: '🔷', sky: ['#3a0f3a', '#7a2f6b'] },
  { id: 'words', name: 'Word World', short: 'Words', icon: '📖', sky: ['#082a1a', '#14603a'] },
  { id: 'math', name: 'Math Moon', short: 'Math', icon: '➕', sky: ['#2a1a05', '#6a4510'] },
];

// Places on each area's map, shared by all areas: three stops, then the Recycling Star.
const SPOTS = [{ x: 27, y: 62 }, { x: 48, y: 30 }, { x: 69, y: 60 }, { x: 89, y: 30 }];
const HOME = { x: 9, y: 42 };
const recycleStop = { id: 'recycle', name: 'Recycling Star', short: 'the recycling star', icon: '♻️', recycle: true };

const CLIENTS = { Zib: '👽', Robo: '🤖', Bloop: '🐙', Iggy: '🐧', Pixel: '👾', Crabby: '🦀', Squidge: '🦑', Shelly: '🐌', Buzz: '🐝' };
const WHO = Object.keys(CLIENTS);
const PLACES = [['Space Station', '🛰️'], ['Moon Base', '🌕'], ['Planet', '🪐'], ['Comet', '☄️'], ['Ship', '🛸'], ['Crater', '🌑'],
  ['Dome', '🔭'], ['Star', '🌟']];
const BGS = [['#0e1a3f', '#26346e', '#5c6a8a'], ['#05071a', '#1c2040', '#b4b4bf'], ['#2b0f4d', '#6a2a8f', '#2fb8a0'],
  ['#0c2d4a', '#3a7ca5', '#dff3ff'], ['#2a0d3a', '#7a2f6b', '#f2a7c3'], ['#1a1410', '#4a3a2e', '#8d7560'],
  ['#08303a', '#13705f', '#7cc576'], ['#120a2e', '#2d1b69', '#544a8c'], ['#1f1a05', '#5a4a12', '#d9c27a']];

const G = (type, o = {}) => ({ type, ...o });
const AREAS = [];
// area(subject, name, [badge name, badge icon], [[ref, lesson, lesson...], x3])
function area(strand, name, badge, stops) {
  const level = AREAS.filter(a => a.strand === strand).length + 1, i = AREAS.length;
  const s = STRANDS.find(x => x.id === strand);
  AREAS.push({
    id: strand[0] + level, strand, level, name, icon: badge[1], badge: { name: badge[0], icon: badge[1] },
    sky: s.sky,
    stops: stops.map(([ref, ...games], k) => {
      const who = WHO[(i * 3 + k) % WHO.length], [type, icon] = PLACES[(i * 3 + k) % PLACES.length];
      return {
        id: 's' + (k + 1), name: `${who}'s ${type}`, short: `${who}'s ${type.toLowerCase()}`, icon, client: CLIENTS[who], who,
        games: games.map(g => ({ ref, ...g })), bg: BGS[(i * 3 + k) % BGS.length], ...SPOTS[k],
      };
    }),
  });
}

const LETTERS_AM = 'ABCDEFGHIJKLM', LETTERS_NZ = 'NOPQRSTUVWXYZ';
const PRIMARY = ['red', 'blue', 'yellow', 'green'];
const FOUR = ['circle', 'square', 'triangle', 'rectangle'];

// LETTERS: recognise capitals, then small letters, then know the order of the alphabet.
area('letters', 'Alphabet Alley', ['Letter Spotter', '🔍'], [
  ['show', G('letters', { set: LETTERS_AM })], ['show', G('letters', { set: LETTERS_AM })], ['peek', G('letters', { set: LETTERS_AM })]]);
area('letters', 'Letter Lagoon', ['Letter Finder', '🧭'], [
  ['show', G('letters', { set: LETTERS_NZ })], ['peek', G('letters', { set: LETTERS_NZ })], ['none', G('letters')]]);
area('letters', 'Little Letter Lane', ['Little Letter Pro', '✏️'], [
  ['show', G('bigsmall')], ['peek', G('bigsmall')], ['none', G('bigsmall')]]);
area('letters', 'Alphabet Order Orbit', ['Alphabet Ace', '🥇'], [
  ['show', G('afterletter')], ['show', G('afterletter'), G('beforeletter')], ['none', G('afterletter'), G('beforeletter')]]);

// NUMBERS: 1 to 5, 1 to 10, counting a group, the teens, then number order and counting by tens.
area('numbers', 'Counting Cove', ['Number Hunter', '🎯'], [
  ['show', G('numbers', { max: 5 }), G('count', { max: 5 })], ['show', G('numbers', { max: 5 }), G('count', { max: 5 })],
  ['peek', G('numbers', { max: 5 }), G('count', { max: 5 })]]);
area('numbers', 'Ten Town', ['Number Boss', '👑'], [
  ['show', G('numbers', { max: 10 }), G('count', { max: 10 })], ['peek', G('numbers', { max: 10 }), G('count', { max: 10 })],
  ['none', G('numbers', { max: 10 }), G('count', { max: 10 })]]);
area('numbers', 'Count It Crater', ['Super Counter', '🧮'], [
  ['show', G('stars', { max: 6 })], ['show', G('quantity', { max: 8 })], ['none', G('quantity', { max: 10 })]]);
area('numbers', 'Teen Town', ['Teen Star', '🌟'], [
  ['show', G('numbers', { min: 11, max: 20 })], ['show', G('teenframe')], ['none', G('numbers', { min: 11, max: 20 }), G('teenframe')]]);
area('numbers', 'Number Line Lane', ['Number Ninja', '🥷'], [
  ['show', G('afternum', { min: 1, max: 20 })], ['show', G('beforenum', { min: 1, max: 20 }), G('afternum', { min: 10, max: 100, step: 10 })],
  ['none', G('afternum', { min: 1, max: 20 }), G('beforenum', { min: 1, max: 20 }), G('afternum', { min: 10, max: 100, step: 10 })]]);

// SHAPES: colours, sizes, shapes, colour-and-shape, sides and corners, patterns.
area('shapes', 'Rainbow Reef', ['Color Captain', '🎨'], [
  ['show', G('colors', { set: PRIMARY })], ['peek', G('colors')], ['none', G('colors')]]);
area('shapes', 'Big and Small Belt', ['Size Sleuth', '📏'], [
  ['show', G('sizes', { kind: 'two' })], ['show', G('sizes', { kind: 'three' })], ['show', G('sizes', { kind: 'two' }), G('sizes', { kind: 'three' })]]);
area('shapes', 'Shape Station', ['Shape Spotter', '🔺'], [
  ['show', G('shapename', { set: FOUR, distract: [...FOUR, 'star', 'heart'] })], ['peek', G('shapename', { set: SHAPES_ALL.slice(0, 8) })],
  ['none', G('shapename', { set: SHAPES_ALL.slice(0, 8) })]]);
area('shapes', 'Color Shape Cove', ['Shape Master', '🔷'], [
  ['show', G('shapes')], ['peek', G('shapes')], ['none', G('shapes')]]);
area('shapes', 'Corner Cavern', ['Corner Counter', '📐'], [
  ['show', G('sides')], ['peek', G('sides')], ['none', G('sides')]]);
area('shapes', 'Pattern Planet', ['Pattern Pro', '🧩'], [
  ['show', G('pattern', { kinds: ['AB'], things: false })], ['show', G('pattern', { kinds: ['AAB', 'ABB'], things: true })],
  ['show', G('pattern', { kinds: ['ABC', 'AB', 'AAB'], things: true })]]);

// WORDS: first sounds, rhymes, syllables, first words, sight words, then sentences. Reading, step by step.
area('words', 'First Sound Flats', ['Sound Starter', '🔈'], [
  ['show', G('starts')], ['peek', G('starts')], ['none', G('starts')]]);
area('words', 'Beginning Bay', ['Sound Detective', '🕵️'], [
  ['show', G('firstletter')], ['show', G('firstletter')], ['none', G('firstletter')]]);
area('words', 'Rhyme Reef', ['Rhyme Master', '🎤'], [
  ['show', G('rhyme')], ['peek', G('rhyme')], ['none', G('rhyme')]]);
area('words', 'Clap Cluster', ['Clap Champ', '👏'], [
  ['show', G('syllables', { max: 2 })], ['show', G('syllables', { max: 3 })], ['none', G('syllables', { max: 4 })]]);
area('words', 'Word Wharf', ['Word Wizard', '🧙'], [
  ['show', G('words')], ['pic', G('words')], ['none', G('words')]]);
area('words', 'Sight Word Sky', ['Sight Star', '👀'], [
  ['show', G('sight')], ['peek', G('sight')], ['none', G('sight')]]);
area('words', 'Sentence Sea', ['Sentence Sailor', '⛵'], [
  ['show', G('sentence', { level: 'A' })], ['none', G('sentence', { level: 'A' })], ['show', G('sentence', { level: 'B' })]]);
area('words', 'Story Space', ['Super Reader', '📚'], [
  ['none', G('sentence', { level: 'B' })], ['show', G('sentence', { level: 'C' })], ['none', G('sentence', { level: 'C' })]]);

// MATH: more and fewer, one more and one less, adding, taking away, making ten.
area('math', 'More Moon', ['Compare Captain', '⚖️'], [
  ['show', G('compare', { max: 5 })], ['show', G('compare', { max: 5 })], ['show', G('compare', { max: 10 })]]);
area('math', 'Plus One Peak', ['Plus One Pal', '1️⃣'], [
  ['show', G('onemore', { max: 5 })], ['show', G('oneless', { max: 6 })], ['none', G('onemore', { max: 9 }), G('oneless', { max: 10 })]]);
area('math', 'Adding Asteroid', ['Adding Ace', '🍎'], [
  ['show', G('add', { max: 5 })], ['pic', G('add', { max: 5 })], ['none', G('add', { max: 5 })]]);
area('math', 'Big Sum Belt', ['Addition Astronaut', '🧑‍🚀'], [
  ['show', G('add', { max: 10 })], ['pic', G('add', { max: 10 })], ['none', G('add', { max: 10 })]]);
area('math', 'Take Away Tower', ['Subtraction Star', '✂️'], [
  ['show', G('sub', { max: 5 })], ['pic', G('sub', { max: 10 })], ['none', G('sub', { max: 10 })]]);
area('math', 'Make Ten Moon', ['Ten Titan', '🔟'], [
  ['show', G('maketen')], ['pic', G('maketen')], ['none', G('maketen')]]);

// ---------- what the hero says that isn't part of a lesson ----------

const SAY = {
  // A typed name can't be in a recording, so the recorded lines leave it out. The "For" versions say the name: the game
  // uses one only where a recording of it exists (a family's own copy can have them, see audio/names.json).
  intro: "Hi! I'm the Astronaut Garbage Man. I pick up trash in space. Tap the glowing stop to fly there!",
  introFor: p => `Hi! I'm ${p.name}, the Astronaut Garbage Man. I pick up trash in space. Tap the glowing stop to fly there!`,
  hello: 'Welcome back!',
  helloFor: p => `Welcome back, ${p.name}!`,
  who: 'Who is playing?',
  whereNext: s => `Where to next? Tap ${s.short}!`,
  offTo: s => `Off to ${s.short}!`,
  already: s => `We already cleaned up ${s.short}!`,
  firstGo: s => `First, let's go to ${s.short}!`,
  welcome: a => `Welcome to ${a.name}!`,
  locked: (a, prev) => `Finish ${prev.name} to open ${a.name}!`,
  opened: a => `${a.name} is open now!`,
  recycle: 'The recycling star! Tap each piece of trash to recycle it.',
  sticker: 'All recycled! You earned a sticker!',
  badge: b => `You earned the ${b.name} badge!`,
  shiny: 'It is a shiny badge! You got almost all of them right!',
  upgrade: u => `Your rocket got ${u.name}!`,
  thanks: 'Thank you! All clean!', // said by the customer
  thanksFor: p => `Thank you, ${p.name}! All clean!`,
  thats: name => `That's ${name}.`,
};

// ---------- the lessons ----------
// For each: every possible target (all), the targets this child practises (pool), what a piece of trash looks like and
// is called (item), which other things can be wrong answers (others), and the words (task).
// Signatures: all(g, ctx), pool(ctx, g), item(v, ctx), others(v, g, ctx), task(v, ctx, g), optional answer(v, ctx)
// and prep(v, g, ctx, choices) which sets up anything random for the round. g is the stop's lesson entry (it holds
// "ref" and the lesson's own settings). Lessons with noref:true always keep their picture on screen (counting cans,
// groups, patterns...). fixed:true means every possible answer is always shown. Spoken letters are always capitals:
// the voices read a capital letter as its name. A "label" is its name in the grown-ups' progress list.

const GAMES = {
  letters: {
    label: 'Capital letters',
    all: () => ALPHABET,
    pool: (ctx, g) => {
      const set = g.set ? g.set.split('') : null, mine = ctx.letters.filter(l => !set || set.includes(l));
      return mine.length ? mine : set || ALPHABET;
    },
    item: (v, ctx) => ({ label: ctx.letterCase === 'upper' ? v : v.toLowerCase(), speak: v, cls: 'letter' }),
    others: v => ALPHABET.filter(l => l !== v),
    task: (v, ctx) => ({
      bubble: big(ctx.letterCase === 'lower' ? v.toLowerCase() : v),
      prompt: `Find the letter ${v}!`, praise: `${v}! Great job!`,
    }),
  },
  bigsmall: {
    label: 'Big and little letters',
    all: () => ALPHABET,
    pool: ctx => ctx.letters,
    item: v => ({ label: v.toLowerCase(), speak: `little ${v}`, cls: 'letter' }),
    others: v => ALPHABET.filter(l => l !== v),
    task: v => ({ bubble: big(v), prompt: `This is big ${v}. Find little ${v}!`, praise: `Little ${v}! Great job!` }),
  },
  afterletter: {
    label: 'Letter after',
    all: () => ALPHABET.slice(0, -1),
    answer: v => ALPHABET[ALPHABET.indexOf(v) + 1],
    item: letterItem,
    others: v => { const n = ALPHABET.indexOf(v), ans = ALPHABET[n + 1], c = ALPHABET.filter(l => l !== v && l !== ans);
      return [c.filter(l => Math.abs(ALPHABET.indexOf(l) - n) <= 3), c]; },
    task: v => ({
      bubble: `<span class="seq"><b>${v}</b><i>→</i><u>?</u></span>`,
      prompt: `What letter comes after ${v}?`, praise: `${ALPHABET[ALPHABET.indexOf(v) + 1]} comes after ${v}!`,
    }),
  },
  beforeletter: {
    label: 'Letter before',
    all: () => ALPHABET.slice(1),
    answer: v => ALPHABET[ALPHABET.indexOf(v) - 1],
    item: letterItem,
    others: v => { const n = ALPHABET.indexOf(v), ans = ALPHABET[n - 1], c = ALPHABET.filter(l => l !== v && l !== ans);
      return [c.filter(l => Math.abs(ALPHABET.indexOf(l) - n) <= 3), c]; },
    task: v => ({
      bubble: `<span class="seq"><u>?</u><i>→</i><b>${v}</b></span>`,
      prompt: `What letter comes before ${v}?`, praise: `${ALPHABET[ALPHABET.indexOf(v) - 1]} comes before ${v}!`,
    }),
  },
  numbers: {
    label: 'Numbers',
    all: g => range(g.min || 1, g.max || 10),
    item: numItem,
    others: (v, g) => { const all = range(g.min || 1, g.max || 10).filter(n => n !== v); return [near(all, v, 2), all]; },
    task: v => ({ bubble: big(v), prompt: `Find the number ${v}!`, praise: `${v}! You found it!` }),
  },
  count: {
    label: 'Counting cans',
    noref: true, count: true,
    all: g => range(1, g.max || 10),
    task: v => ({
      bubble: `${big(v)}<span class="count-dots">${'<i></i>'.repeat(+v)}</span>`,
      prompt: `Load ${v} ${cans(v)} into the truck!`, praise: `${v} ${cans(v)}! Great counting!`,
      tank: numItem(v),
    }),
  },
  stars: {
    label: 'Counting stars',
    noref: true,
    all: g => range(1, g.max || 8),
    item: numItem,
    others: (v, g) => near(range(1, g.max || 8), v, 3),
    task: v => ({
      bubble: `<span class="star-row">${'<i>⭐</i>'.repeat(+v)}</span>`,
      prompt: 'Count the stars. Find the number!', praise: `${v} ${+v === 1 ? 'star' : 'stars'}!`,
    }),
  },
  quantity: {
    label: 'Find the group',
    all: g => range(1, g.max || 10),
    item: (v, ctx) => ({ label: grp(v, ctx.emoji), speak: v, cls: 'group' }),
    others: (v, g) => near(range(1, g.max || 10), v, 3),
    task: v => ({ bubble: big(v), prompt: `Find the group with ${v}!`, praise: `${v}! You counted ${v}!` }),
  },
  teenframe: {
    label: 'Ten and some more',
    noref: true,
    all: () => range(11, 20),
    item: numItem,
    others: v => near(range(11, 20), v, 3),
    task: v => ({
      bubble: `<span class="frames">${tenFrame(10)}${tenFrame(+v - 10)}</span>`,
      prompt: 'How many dots? Find the number!', praise: `${v}! Ten and ${+v - 10} more is ${v}!`,
    }),
  },
  afternum: {
    label: 'Number after',
    all: g => seq(g.min || 1, (g.max || 20) - (g.step || 1), g.step || 1),
    answer: (v, ctx, g) => String(+v + (g.step || 1)),
    item: numItem,
    others: (v, g) => {
      const st = g.step || 1, list = seq(g.min || 1, g.max || 20, st).filter(n => n !== v && +n !== +v + st);
      return [near(list, v, 3 * st), list];
    },
    task: (v, ctx, g) => {
      const st = g.step || 1, next = +v + st;
      return st === 1
        ? { bubble: `<span class="seq"><b>${v}</b><i>→</i><u>?</u></span>`, prompt: `What number comes after ${v}?`, praise: `${next} comes after ${v}!` }
        : { bubble: `<span class="seq"><b>${v}</b><i>→</i><u>?</u></span>`, prompt: `Count by tens. What comes after ${v}?`, praise: `${next}! Ten more than ${v}!` };
    },
  },
  beforenum: {
    label: 'Number before',
    all: g => seq((g.min || 1) + 1, g.max || 20, 1),
    answer: v => String(+v - 1),
    item: numItem,
    others: (v, g) => { const list = range(g.min || 1, g.max || 20).filter(n => n !== v && +n !== +v - 1); return [near(list, v, 3), list]; },
    task: v => ({
      bubble: `<span class="seq"><u>?</u><i>→</i><b>${v}</b></span>`,
      prompt: `What number comes before ${v}?`, praise: `${+v - 1} comes before ${v}!`,
    }),
  },
  colors: {
    label: 'Colors',
    all: g => g.set || Object.keys(COLORS),
    item: v => ({ label: `<span class="swatch" style="background:${COLORS[v]}"></span>`, speak: v, cls: 'color' }),
    others: (v, g) => (g.set || Object.keys(COLORS)).filter(c => c !== v),
    task: v => ({
      bubble: `<span class="swatch big" style="background:${COLORS[v]}"></span>`,
      prompt: `Find the color ${v}!`, praise: `${cap(v)}! Great job!`,
    }),
  },
  sizes: {
    label: 'Sizes',
    noref: true, fixed: true,
    all: g => (g.kind === 'three' ? ['biggest', 'smallest', 'middle'] : ['big', 'small']),
    item: (v, ctx) => ({
      label: `<span class="sz" style="font-size:${{ big: 17, small: 7, biggest: 18, middle: 12, smallest: 7 }[v]}vmin">${ctx.emoji}</span>`,
      speak: v, wrong: `the ${v} one`, cls: 'size',
    }),
    others: (v, g) => (g.kind === 'three' ? ['biggest', 'smallest', 'middle'] : ['big', 'small']).filter(x => x !== v),
    task: v => ({ bubble: big('🔍'), prompt: `Find the ${v} one!`, praise: `The ${v} one! Great job!` }),
  },
  shapename: {
    label: 'Shapes',
    all: g => g.set || SHAPES_ALL,
    item: (v, ctx) => ({ label: shapeSVG(`${ctx.color} ${v}`), speak: v, wrong: an(v), cls: 'shape' }),
    others: (v, g) => (g.distract || g.set || SHAPES_ALL).filter(x => x !== v),
    task: (v, ctx) => ({
      bubble: `<span class="shape-big">${shapeSVG(`${ctx.color} ${v}`)}</span>`,
      prompt: `Find the ${v}!`, praise: `${cap(an(v))}! Great job!`,
    }),
  },
  shapes: {
    label: 'Shapes and colors',
    all: () => Object.keys(COLORS).flatMap(c => SHAPES.map(s => `${c} ${s}`)),
    item: v => ({ label: shapeSVG(v), speak: v, wrong: an(v), cls: 'shape' }),
    // Wrong answers share the colour or the shape, so the child has to notice both.
    others: v => {
      const [c, s] = v.split(' ');
      return [SHAPES.filter(x => x !== s).map(x => `${c} ${x}`), Object.keys(COLORS).filter(x => x !== c).map(x => `${x} ${s}`)];
    },
    task: v => ({ bubble: `<span class="shape-big">${shapeSVG(v)}</span>`, prompt: `Find the ${v}!`, praise: `The ${v}! Great job!` }),
  },
  sides: {
    label: 'Sides and corners',
    all: () => ['3', '4', '5', '6', 'round'],
    answer: v => pick(SIDES[v]),
    item: (v, ctx) => ({ label: shapeSVG(`${ctx.color} ${v}`), speak: v, wrong: an(v), cls: 'shape' }),
    others: v => Object.keys(SIDES).filter(k => k !== v).map(k => SIDES[k]),
    speakables: (g, ctx) => ['circle', 'oval', 'triangle', 'square', 'rectangle', 'diamond', 'pentagon', 'hexagon'].map(s => GAMES.sides.item(s, ctx)),
    task: v => ({
      bubble: big(v === 'round' ? '○' : v),
      prompt: v === 'round' ? 'Find the shape with no corners!' : `Find the shape with ${v} sides!`,
      praise: v === 'round' ? 'No corners! Great job!' : `${v} sides! Great job!`,
    }),
  },
  pattern: {
    label: 'Patterns',
    noref: true,
    all: g => g.kinds,
    prep: (v, g, ctx) => {
      const pool = shuffle(g.things ? PAT_THING : PAT_COLOR), k = new Set(v).size, map = {};
      [...new Set(v)].forEach((ch, i) => { map[ch] = pool[i][0]; });
      const n = v.length * 2 + rand(v.length), items = Array.from({ length: n }, (_, i) => map[v[i % v.length]]);
      ctx.pat = { items, ans: map[v[n % v.length]], pool: pool.map(p => p[0]), k };
    },
    answer: (v, ctx) => ctx.pat.ans,
    item: x => ({ label: x, speak: patName(x), cls: 'picture' }),
    others: (v, g, ctx) => {
      const p = ctx.pat, rest = p.pool.filter(x => x !== p.ans);
      return [rest.filter(x => p.items.includes(x)), rest.filter(x => !p.items.includes(x))];
    },
    speakables: (g, ctx) => [...PAT_COLOR, ...PAT_THING].map(p => GAMES.pattern.item(p[0], ctx)),
    task: (v, ctx) => ({
      bubble: `<span class="pat">${ctx.pat.items.map(x => `<i>${x}</i>`).join('')}<u>?</u></span>`,
      prompt: 'What comes next in the pattern?', praise: 'You found the pattern! Great job!',
    }),
  },
  starts: {
    label: 'First letters (picture)',
    all: (g, ctx) => ctx.pictures.map(p => p.word),
    item: (v, ctx) => ({ label: ctx.pictures.find(p => p.word === v).pic, speak: v, wrong: an(v), cls: 'picture' }),
    others: (v, g, ctx) => ctx.pictures.map(p => p.word).filter(w => w[0] !== v[0]),
    task: v => ({
      bubble: big(v[0].toUpperCase()),
      prompt: `Find the picture that starts with ${v[0].toUpperCase()}!`, praise: `${cap(v)} starts with ${v[0].toUpperCase()}!`,
    }),
  },
  firstletter: {
    label: 'First letters (letter)',
    all: (g, ctx) => ctx.pictures.map(p => p.word),
    answer: v => v[0].toUpperCase(),
    item: letterItem,
    others: v => ALPHABET.filter(l => l !== v[0].toUpperCase()),
    task: (v, ctx) => ({
      bubble: `<span class="pic">${ctx.pictures.find(p => p.word === v).pic}</span>`,
      prompt: `What letter does ${v} start with?`, praise: `${cap(v)} starts with ${v[0].toUpperCase()}!`,
    }),
  },
  rhyme: {
    label: 'Rhymes',
    all: () => RHYME_WORDS,
    answer: v => pick(RHYMES.find(f => f.some(w => w[0] === v)).map(w => w[0]).filter(w => w !== v)),
    item: v => ({ label: RHYME_PIC[v], speak: v, wrong: an(v), cls: 'picture' }),
    others: v => RHYME_WORDS.filter(w => !RHYMES.find(f => f.some(x => x[0] === v)).some(x => x[0] === w)),
    task: v => ({
      bubble: `<span class="pic">${RHYME_PIC[v]}</span>`,
      prompt: `Which one rhymes with ${v}?`, praise: 'It rhymes! Great job!',
    }),
  },
  syllables: {
    label: 'Syllable claps',
    all: g => SYLL.filter(w => w[2].split('-').length <= (g.max || 4)).map(w => w[0]),
    answer: v => String(sylOf(v)[2].split('-').length),
    item: numItem,
    others: (v, g) => range(1, g.max || 4).filter(n => n !== String(sylOf(v)[2].split('-').length)),
    task: v => {
      const w = sylOf(v), n = w[2].split('-').length;
      return {
        bubble: `<span class="pic">${w[1]}</span><span class="clap">👏</span>`,
        prompt: `How many claps in ${v}?`, praise: `${cap(v)}! ${w[2].split('-').join(', ')}. ${n} ${n === 1 ? 'clap' : 'claps'}!`,
      };
    },
  },
  words: {
    label: 'Words',
    all: (g, ctx) => ctx.words.map(w => w.word),
    item: v => ({ label: v, speak: v, wrong: an(v), cls: 'word' }),
    others: (v, g, ctx) => ctx.words.map(w => w.word).filter(w => w !== v),
    task: (v, ctx, g) => {
      const pic = ctx.words.find(w => w.word === v).pic;
      return {
        bubble: g.ref === 'pic' ? `<span class="pic">${pic}</span>` : `<span class="pic">${pic}</span><span class="word">${v}</span>`,
        prompt: `Find the word ${v}!`, praise: `${cap(v)}! ${cap(v)} starts with ${v[0].toUpperCase()}!`,
      };
    },
  },
  sight: {
    label: 'Sight words',
    all: () => SIGHT,
    item: v => ({ label: v, speak: v, cls: 'word' }),
    others: v => { const rest = SIGHT.filter(w => w !== v);
      return [rest.filter(w => w[0] === v[0] || w.length === v.length), rest]; },
    task: v => ({ bubble: `<span class="word sight">${v}</span>`, prompt: `Find the word ${v}!`, praise: `${cap(v)}! You found it!` }),
  },
  sentence: {
    label: 'Sentences',
    noref: true,
    all: (g, ctx) => ({ A: () => ctx.words.map(w => w.word), B: () => SENT_B.flatMap(a => SENT_B_OBJ.map(o => `${a} ${o}`)), C: () => SENT_C.map(s => s[0]) }[g.level])(),
    item: (v, ctx, g) => sentenceItem(v, ctx, g),
    // g is not passed to item(); the item's look is chosen by the shape of v (see sentenceItem).
    others: (v, g, ctx) => {
      if (g.level === 'A') return ctx.words.map(w => w.word).filter(w => w !== v);
      if (g.level === 'B') {
        const [a, o] = v.split(' ');
        return [SENT_B.filter(x => x !== a).map(x => `${x} ${o}`), SENT_B_OBJ.filter(x => x !== o).map(x => `${a} ${x}`)];
      }
      return SENT_C.map(s => s[0]).filter(s => s !== v);
    },
    task: (v, ctx, g) => {
      const text = sentenceText(v, g);
      return {
        bubble: `<span class="sentence">${text}</span>`,
        // The reading help is taken away: first the voice reads the sentence, later the child reads it alone.
        prompt: g.ref === 'show' ? `Listen. ${text} Find the picture!` : 'Read the sentence. Find the picture!',
        praise: `${text} Great reading!`,
      };
    },
  },
  compare: {
    label: 'More or fewer',
    noref: true, fixed: true,
    all: () => ['more', 'fewer'],
    prep: (v, g, ctx, n) => { ctx.counts = shuffle(range(1, g.max || 5)).slice(0, Math.min(Math.max(n, 2), 3)); },
    answer: (v, ctx) => String((v === 'more' ? Math.max : Math.min)(...(ctx.counts || ['1', '2']).map(Number))),
    item: (v, ctx) => ({ label: grp(v, ctx.emoji), speak: v, cls: 'group' }),
    others: (v, g, ctx) => { const a = GAMES.compare.answer(v, ctx); return (ctx.counts || ['1', '2']).filter(c => c !== a); },
    speakables: (g, ctx) => range(1, g.max || 5).map(n => GAMES.compare.item(n, ctx)),
    task: v => ({ bubble: big(v === 'more' ? '➕' : '➖'), prompt: `Which group has ${v}?`, praise: `That group has ${v}! Great job!` }),
  },
  onemore: {
    label: 'One more',
    all: g => range(1, g.max || 5),
    answer: v => String(+v + 1),
    item: numItem,
    others: (v, g) => range(1, (g.max || 5) + 2).filter(n => n !== String(+v + 1)),
    task: v => ({
      bubble: `<span class="more">${objs(+v, '🥫')}<b>+</b><span class="new">🥫</span></span>`,
      prompt: `${v} ${cans(v)} and 1 more. How many?`, praise: `${+v + 1}! ${v} and 1 more is ${+v + 1}!`,
    }),
  },
  oneless: {
    label: 'One less',
    all: g => range(2, g.max || 6),
    answer: v => String(+v - 1),
    item: numItem,
    others: (v, g) => near(range(1, (g.max || 6) + 1), String(+v - 1), 3),
    task: v => ({
      bubble: `<span class="more">${objs(+v, '🥫', 1)}</span>`,
      prompt: `${v} ${cans(v)}. Take 1 away. How many are left?`, praise: `${+v - 1}! ${v} take away 1 is ${+v - 1}!`,
    }),
  },
  add: {
    label: 'Adding',
    all: g => addPairs(g.max || 10),
    answer: v => String(v.split('+').reduce((s, x) => s + +x, 0)),
    item: numItem,
    others: (v, g) => near(range(1, g.max || 10), String(v.split('+').reduce((s, x) => s + +x, 0)), 3),
    task: (v, ctx, g) => {
      const [a, b] = v.split('+').map(Number);
      return {
        bubble: g.ref === 'pic' ? `<span class="eq">${a} + ${b} = ?</span>`
          : `<span class="sum">${objs(a, '🥫')}<b>+</b>${objs(b, '🥫')}</span><span class="eq small">${a} + ${b}</span>`,
        prompt: `What is ${a} plus ${b}?`, praise: `${a} plus ${b} is ${a + b}!`,
      };
    },
  },
  sub: {
    label: 'Taking away',
    all: g => subPairs(g.max || 10),
    answer: v => String(v.split('-')[0] - v.split('-')[1]),
    item: numItem,
    others: (v, g) => near(range(0, g.max || 10), String(v.split('-')[0] - v.split('-')[1]), 3),
    task: (v, ctx, g) => {
      const [a, b] = v.split('-').map(Number);
      return {
        bubble: g.ref === 'pic' ? `<span class="eq">${a} − ${b} = ?</span>`
          : `<span class="sum">${objs(a, '🥫', b)}</span><span class="eq small">${a} − ${b}</span>`,
        prompt: `What is ${a} take away ${b}?`, praise: `${a} take away ${b} is ${a - b}!`,
      };
    },
  },
  maketen: {
    label: 'Make ten',
    all: () => range(1, 9),
    answer: v => String(10 - +v),
    item: numItem,
    others: v => near(range(1, 9), String(10 - +v), 3),
    task: (v, ctx, g) => ({
      bubble: g.ref === 'pic' ? `<span class="eq">${v} + ? = 10</span>` : `${tenFrame(+v)}<span class="eq small">${v} + ? = 10</span>`,
      prompt: `${v} plus what makes 10?`, praise: `${v} and ${10 - +v} make 10!`,
    }),
  },
};

// ---------- lesson data ----------

const SIDES = { 3: ['triangle'], 4: ['square', 'rectangle', 'diamond'], 5: ['pentagon'], 6: ['hexagon'], round: ['circle', 'oval'] };
const PAT_COLOR = [['🔴', 'red'], ['🔵', 'blue'], ['🟡', 'yellow'], ['🟢', 'green'], ['🟣', 'purple'], ['🟠', 'orange']];
const PAT_THING = [['⭐', 'star'], ['❤️', 'heart'], ['🌙', 'moon'], ['🍎', 'apple'], ['🐟', 'fish'], ['🚀', 'rocket'], ['🐶', 'dog'], ['🌳', 'tree']];
const patName = x => [...PAT_COLOR, ...PAT_THING].find(p => p[0] === x)[1];

// Rhyming families: [word, picture].
const RHYMES = [
  [['cat', '🐱'], ['hat', '🎩'], ['bat', '🦇'], ['rat', '🐀']],
  [['dog', '🐶'], ['log', '🪵'], ['frog', '🐸']],
  [['bee', '🐝'], ['tree', '🌳'], ['key', '🔑']],
  [['cake', '🎂'], ['snake', '🐍'], ['lake', '🏞️']],
  [['moon', '🌙'], ['spoon', '🥄'], ['balloon', '🎈']],
  [['boat', '⛵'], ['coat', '🧥'], ['goat', '🐐']],
  [['star', '⭐'], ['car', '🚗']],
  [['sock', '🧦'], ['clock', '🕐'], ['rock', '🪨']],
  [['fish', '🐟'], ['dish', '🍽️']],
  [['bug', '🐛'], ['mug', '☕'], ['hug', '🤗']],
  [['hen', '🐔'], ['pen', '🖊️'], ['ten', '🔟']],
  [['mouse', '🐭'], ['house', '🏠']],
  [['bear', '🐻'], ['chair', '🪑'], ['pear', '🍐']],
  [['fox', '🦊'], ['box', '📦']],
  [['bell', '🔔'], ['shell', '🐚']],
];
const RHYME_WORDS = RHYMES.flatMap(f => f.map(w => w[0]));
const RHYME_PIC = Object.fromEntries(RHYMES.flat());

// [word, picture, syllables]
const SYLL = [
  ['cat', '🐱', 'cat'], ['dog', '🐶', 'dog'], ['sun', '☀️', 'sun'], ['fish', '🐟', 'fish'],
  ['apple', '🍎', 'ap-ple'], ['rabbit', '🐰', 'rab-bit'], ['pizza', '🍕', 'piz-za'], ['tiger', '🐯', 'ti-ger'], ['monkey', '🐵', 'mon-key'],
  ['banana', '🍌', 'ba-na-na'], ['elephant', '🐘', 'el-e-phant'], ['butterfly', '🦋', 'but-ter-fly'], ['tomato', '🍅', 'to-ma-to'],
  ['watermelon', '🍉', 'wa-ter-mel-on'], ['helicopter', '🚁', 'hel-i-cop-ter'], ['alligator', '🐊', 'al-li-ga-tor'],
];
const sylOf = v => SYLL.find(w => w[0] === v);

const SIGHT = ['the', 'and', 'to', 'is', 'you', 'my', 'we', 'see', 'like', 'go', 'can', 'look', 'am', 'he', 'she', 'said', 'play',
  'are', 'me', 'in', 'it', 'up', 'no', 'yes', 'I'];

// Sentences. Level A: "I see a cat." (the picture word comes from data/words.csv). Level B: two things. Level C: a little action.
const SENT_B = ['cat', 'dog', 'pig', 'cow', 'fox'];
const SENT_B_OBJ = ['bed', 'box', 'bus', 'car', 'hat'];
const SENT_PIC = { cat: '🐱', dog: '🐶', pig: '🐷', cow: '🐮', fox: '🦊', bed: '🛏️', box: '📦', bus: '🚌', car: '🚗', hat: '🎩' };
const SENT_C = [
  ['A fish can swim.', '🐟'], ['A bird can fly.', '🐦'], ['A frog can jump.', '🐸'], ['A cow can moo.', '🐮'],
  ['A duck can quack.', '🦆'], ['A bee can buzz.', '🐝'], ['A dog can run.', '🐕'], ['A cat can nap.', '😺'],
];
function sentenceText(v, g) {
  if (g.level === 'A') return `I see ${an(v)}.`;
  if (g.level === 'B') { const [a, o] = v.split(' '); return `The ${a} is on the ${o}.`; }
  return v;
}
function sentenceItem(v, ctx) {
  if (SENT_C.some(s => s[0] === v)) return { label: SENT_C.find(s => s[0] === v)[1], speak: v.split(' ')[1], wrong: an(v.split(' ')[1]), cls: 'picture' };
  if (v.includes(' ')) { const [a, o] = v.split(' '); return { label: `<span class="duo">${SENT_PIC[a]}${SENT_PIC[o]}</span>`, speak: `the ${a} on the ${o}`, cls: 'picture' }; }
  return { label: ctx.words.find(w => w.word === v).pic, speak: v, wrong: an(v), cls: 'picture' };
}
function addPairs(max) { const out = []; for (let a = 1; a < max; a++) for (let b = 1; a + b <= max; b++) if (a >= b || max <= 5) out.push(`${a}+${b}`); return out; }
function subPairs(max) { const out = []; for (let a = 2; a <= max; a++) for (let b = 1; b < a; b++) out.push(`${a}-${b}`); return out; }

function shapeSVG(v) {
  const [c, s] = v.split(' ');
  const fill = `fill="${COLORS[c]}" stroke="#0005" stroke-width="3"`;
  const body = {
    circle: `<circle cx="50" cy="50" r="40" ${fill}/>`,
    square: `<rect x="14" y="14" width="72" height="72" rx="5" ${fill}/>`,
    rectangle: `<rect x="4" y="26" width="92" height="48" rx="5" ${fill}/>`,
    oval: `<ellipse cx="50" cy="50" rx="45" ry="29" ${fill}/>`,
    diamond: `<path d="M50 4 L92 50 L50 96 L8 50 Z" ${fill} stroke-linejoin="round"/>`,
    triangle: `<path d="M50 8 L94 88 H6 Z" ${fill} stroke-linejoin="round"/>`,
    pentagon: `<path d="M50 6 L94 38 L77 90 H23 L6 38 Z" ${fill} stroke-linejoin="round"/>`,
    hexagon: `<path d="M27 10 H73 L96 50 L73 90 H27 L4 50 Z" ${fill} stroke-linejoin="round"/>`,
    star: `<path d="M50 6 L62 38 L96 38 L68 58 L79 92 L50 72 L21 92 L32 58 L4 38 L38 38 Z" ${fill} stroke-linejoin="round"/>`,
    heart: `<path d="M50 88 C10 60 4 34 22 20 C36 10 48 18 50 30 C52 18 64 10 78 20 C96 34 90 60 50 88 Z" ${fill}/>`,
  }[s];
  return `<svg viewBox="0 0 100 100" class="shape-svg">${body}</svg>`;
}

function parseCSV(text) {
  return text.split(/\r?\n/).slice(1)
    .map(line => line.split(',').map(s => s.trim()))
    .filter(([word, pic]) => word && pic && !word.startsWith('#'))
    .map(([word, pic]) => ({ word: word.toLowerCase(), pic }));
}

// ---------- every line the game can say, for the recordings ----------

const flat = o => (Array.isArray(o[0]) ? o.flat() : o);
function baseCtx(words, pictures) {
  return { words, pictures, letters: ALPHABET, letterCase: 'upper', emoji: '🍎', color: 'red' };
}

// Every line the game can say, as [speaker, words]. tools/catalog.js prints it for tools/make_voices.py.
function allLines(words, pictures) {
  const out = new Map();
  const add = (who, text) => out.set(`${who}|${text}`, [who, text]);
  const ctx = baseCtx(words, pictures);
  [SAY.intro, SAY.hello, SAY.who, SAY.recycle, SAY.sticker, SAY.shiny].forEach(t => add(HERO, t));
  UPGRADES.forEach(u => add(HERO, SAY.upgrade(u)));
  range(1, 20).forEach(n => { add(HERO, n); add(HERO, SAY.thats(n)); }); // counting, the review, wrong numbers
  for (const area of AREAS) {
    const prev = AREAS.find(a => a.strand === area.strand && a.level === area.level - 1) || area;
    [SAY.welcome(area), SAY.locked(area, prev), SAY.opened(area), SAY.badge(area.badge)].forEach(t => add(HERO, t));
    for (const s of [...area.stops, recycleStop]) {
      [SAY.whereNext(s), SAY.offTo(s), SAY.already(s), SAY.firstGo(s)].forEach(t => add(HERO, t));
    }
    for (const stop of area.stops) {
      add(stop.who, SAY.thanks);
      for (const g of stop.games) {
        const game = GAMES[g.type];
        const addItem = it => { add(HERO, it.speak); add(HERO, SAY.thats(it.wrong || it.speak)); };
        for (const v of game.all(g, ctx)) {
          if (game.prep) game.prep(v, g, ctx, 3);
          const t = game.task(v, ctx, g);
          add(stop.who, t.prompt);
          add(HERO, t.praise);
          if (t.tank) add(HERO, t.tank.speak);
          if (game.item) {
            const ans = game.answer ? game.answer(v, ctx, g) : v;
            [ans, ...flat(game.others(v, g, ctx))].forEach(x => addItem(game.item(x, ctx, g)));
          }
        }
        if (game.speakables) game.speakables(g, ctx).forEach(addItem);
      }
    }
  }
  return [...out.values()];
}
