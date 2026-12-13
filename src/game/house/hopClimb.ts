// Games in the shared world (explore mode), as plain data for the engine and
// collision.ts:
// - Hop & Climb: an obstacle course over a pool on the open lot behind the
//   Methodist Church. Hop the stepping stones, climb the brick steps, jump the
//   spinning bar, cross the beam and stand on the gold star's tower. Fall in the
//   water and you're back at the last checkpoint.
// - The Riddle Hunt: six "?" posts along McFarlane Road with children's riddles.
// Every gap can be jumped at a walk, and every step up is at most three bricks,
// so the youngest players can finish it too.
import type { Solid } from './collision.ts';
import { heightAt } from './layout.ts';

const STUD = 0.4, BRICK = 0.48;

/** The pool the course stands in. */
export const POOL = { x0: 128, x1: 154, z0: -44, z1: -10 };
/** The ground there (it's flat), and the brick row everything is built up from. */
export const GROUND = heightAt((POOL.x0 + POOL.x1) / 2, (POOL.z0 + POOL.z1) / 2);
const BASE = Math.ceil(GROUND / BRICK) * BRICK;

export type ColumnKind = 'start' | 'check' | 'finish' | 'gold';
export interface Column { x: number; z: number; w: number; d: number; bricks: number; color: string; kind?: ColumnKind }

/** Snap a part w studs wide so its edges fall on the stud grid (the studs then line up with its sides). */
const snap = (v: number, studs: number) => Math.round((v - (studs * STUD) / 2) / STUD) * STUD + (studs * STUD) / 2;
const col = (x: number, z: number, w: number, d: number, bricks: number, color: string, kind?: ColumnKind): Column => ({ x: snap(x, w), z: snap(z, d), w, d, bricks, color, kind });

export const COLUMNS: Column[] = [
  col(141, -8, 6, 6, 1, '#f2f2f2', 'start'),
  col(141, -11.4, 3, 3, 2, '#e8322b'),
  col(141, -14.2, 3, 3, 2, '#f5b400'),
  col(143.4, -16.4, 3, 3, 3, '#2f6fd8'),
  col(146.2, -19, 6, 6, 3, '#2fae4a', 'check'),
  col(146.2, -22.6, 4, 4, 5, '#e8322b'),
  col(143, -24.6, 4, 4, 7, '#f5b400'),
  col(143, -27.6, 4, 4, 9, '#2f6fd8'),
  col(138.4, -29.6, 12, 12, 10, '#f5b400'),
  col(133.2, -29.6, 6, 6, 10, '#2fae4a', 'check'),
  col(133.2, -34, 2, 10, 10, '#8e44ad'),
  col(133.2, -38.4, 6, 6, 11, '#ffffff', 'finish'),
  // the HARD course on from the finish (the kids, Dec 2026): blocks two studs wide, always up, no checkpoint, a gold trophy at the top
  col(136.4, -38.4, 2, 2, 12, '#111827'),
  col(138.8, -38.4, 2, 2, 13, '#dc2626'),
  col(141.2, -38.4, 2, 2, 14, '#111827'),
  col(143.6, -38.4, 2, 2, 15, '#dc2626'),
  col(146.0, -38.4, 2, 2, 16, '#111827'),
  col(148.4, -38.4, 2, 2, 17, '#dc2626'),
  col(150.8, -38.4, 2, 2, 18, '#111827'),
  col(150.8, -36.0, 2, 2, 19, '#dc2626'),
  col(150.8, -33.6, 2, 2, 20, '#111827'),
  col(150.8, -30.8, 4, 4, 21, '#d4a72c', 'gold'),
];
/** Stars for reaching the gold trophy, once a visit. */
export const HARD_STARS = 3;

export const columnTop = (c: Column) => BASE + c.bricks * BRICK;
export const columnRect = (c: Column) => ({ x0: c.x - (c.w * STUD) / 2, x1: c.x + (c.w * STUD) / 2, z0: c.z - (c.d * STUD) / 2, z1: c.z + (c.d * STUD) / 2 });
export const START = COLUMNS[0];

/** The spinning bar on the big yellow platform: jump it or it knocks you back. */
const SPIN = COLUMNS[8];
export const SPINNER = { x: SPIN.x, z: SPIN.z, top: columnTop(SPIN), half: 2.2, speed: 1.4 };

/** Where the bar is at time t (seconds): its angle about the hub. */
export const spinnerAngle = (t: number) => t * SPINNER.speed;

/** Does the bar at angle a hit someone of radius r standing at (x, z) on the platform? */
export function spinnerHits(x: number, z: number, r: number, a: number): boolean {
  const ex = Math.cos(a) * SPINNER.half, ez = -Math.sin(a) * SPINNER.half;
  const px = x - SPINNER.x, pz = z - SPINNER.z;
  const t = Math.max(-1, Math.min(1, (px * ex + pz * ez) / (SPINNER.half * SPINNER.half)));
  return Math.hypot(px - ex * t, pz - ez * t) < r + 0.15;
}

/** The arch over the way in, south of the start. */
export const ARCH = { z: snap(-5.4, 1), x: [snap(138.6, 1), snap(143.4, 1)], bricks: 7 };

export const inPool = (x: number, z: number) => x > POOL.x0 && x < POOL.x1 && z > POOL.z0 && z < POOL.z1;

// ── the Riddle Hunt ────────────────────────────────────────────────────────
export interface Riddle { q: string; options: [string, string, string]; answer: 0 | 1 | 2 }

/**
 * Children's riddles: classic ones and plenty from around Fiji. Each post asks one picked at random (not one you've
 * just had), with the answers in a new order every time, and a wrong answer means a new riddle after a short wait,
 * so the answers can't just be learnt or guessed through (the kids, Dec 2026). `answer` is the right one's place in `options`.
 */
export const RIDDLES: Riddle[] = [
  { q: 'I have hands but I cannot clap. What am I?', options: ['A glove', 'A clock', 'A tree'], answer: 1 },
  { q: 'I am green outside and white inside, and you can drink the water inside me. What am I?', options: ['A coconut', 'A banana', 'A rock'], answer: 0 },
  { q: 'The more of me you take, the more you leave behind. What am I?', options: ['Mangoes', 'Coins', 'Footsteps'], answer: 2 },
  { q: 'I go up and down, but I never move. What am I?', options: ['Stairs', 'A bird', 'A ball'], answer: 0 },
  { q: 'I get wetter the more I dry. What am I?', options: ['Rain', 'A towel', 'A fish'], answer: 1 },
  { q: 'I have a hard shell, I live by the sea, and I walk sideways. What am I?', options: ['A turtle', 'A shark', 'A crab'], answer: 2 },
  { q: 'What has a neck but no head?', options: ['A bottle', 'A snake', 'A chair'], answer: 0 },
  { q: 'What has many keys but cannot open a single door?', options: ['A jail', 'A piano', 'A car'], answer: 1 },
  { q: 'What has one eye but cannot see?', options: ['A needle', 'A pirate', 'A cyclone'], answer: 0 },
  { q: 'What runs but never walks, and has a mouth but never talks?', options: ['A dog', 'A river', 'A bus'], answer: 1 },
  { q: 'What gets bigger the more you take away from it?', options: ['A hole', 'A cake', 'A shadow'], answer: 0 },
  { q: 'What has legs but cannot walk?', options: ['A table', 'A crab', 'A spider'], answer: 0 },
  { q: 'What can you catch but never throw?', options: ['A ball', 'A cold', 'A fish'], answer: 1 },
  { q: 'What has a face and two hands but no arms or legs?', options: ['A clock', 'A doll', 'A moon'], answer: 0 },
  { q: 'What is full of holes but still holds water?', options: ['A net', 'A sponge', 'A basket'], answer: 1 },
  { q: 'What goes up when the rain comes down?', options: ['An umbrella', 'A kite', 'A rainbow'], answer: 0 },
  { q: 'What has teeth but cannot bite?', options: ['A comb', 'A shark', 'A baby'], answer: 0 },
  { q: 'What can travel around the world while staying in a corner?', options: ['A spider', 'A stamp', 'A plane'], answer: 1 },
  { q: 'I am tall when I am young and short when I am old. What am I?', options: ['A tree', 'A candle', 'A grandpa'], answer: 1 },
  { q: 'What belongs to you, but your friends use it more than you do?', options: ['Your bike', 'Your name', 'Your bag'], answer: 1 },
  { q: 'What has a thumb and four fingers but is not alive?', options: ['A glove', 'A crab', 'A fork'], answer: 0 },
  { q: 'What kind of band never plays music?', options: ['A rubber band', 'A school band', 'A brass band'], answer: 0 },
  { q: 'What building has the most stories?', options: ['A library', 'A hotel', 'A church'], answer: 0 },
  { q: 'What month of the year has 28 days?', options: ['Only February', 'All of them', 'None of them'], answer: 1 },
  { q: 'What can you break without touching it?', options: ['A promise', 'An egg', 'A window'], answer: 0 },
  { q: 'What has words but never speaks?', options: ['A parrot', 'A book', 'A radio'], answer: 1 },
  { q: 'What goes all around a house but never moves?', options: ['A cat', 'A fence', 'The wind'], answer: 1 },
  { q: 'What is always in front of you but cannot be seen?', options: ['The future', 'Your nose', 'The sky'], answer: 0 },
  { q: 'What do you call a bear with no teeth?', options: ['A gummy bear', 'A teddy bear', 'A polar bear'], answer: 0 },
  { q: 'What flies without wings?', options: ['A bird', 'Time', 'A bee'], answer: 1 },
  { q: 'Which word is spelled wrong in every dictionary?', options: ['Wrong', 'Dictionary', 'Spelled'], answer: 0 },
  { q: 'What has four wheels and flies?', options: ['A plane', 'A rubbish truck', 'A rocket'], answer: 1 },
  { q: 'What is black when you get it, red when you use it, and grey when you throw it away?', options: ['Charcoal', 'A pen', 'A shoe'], answer: 0 },
  { q: 'What can fill a room but takes up no space?', options: ['Water', 'Light', 'Balloons'], answer: 1 },
  { q: 'What do you throw out when you want to use it, and take in when you are done?', options: ['An anchor', 'A ball', 'A fishing net'], answer: 0 },
  { q: 'I am yellow, I grow in bunches, and monkeys love me. What am I?', options: ['A lemon', 'A banana', 'A pineapple'], answer: 1 },
  { q: 'I wear a crown but I am not a king. I am sweet and spiky. What am I?', options: ['A pineapple', 'A mango', 'A crown of thorns'], answer: 0 },
  { q: 'I am a big hut with a thatched roof in a Fijian village. What am I?', options: ['A bure', 'A drua', 'A lovo'], answer: 0 },
  { q: 'I am a feast cooked in the ground with hot stones. What am I?', options: ['A tanoa', 'A lovo', 'A lali'], answer: 1 },
  { q: 'I am a wooden drum that calls the village to church. What am I?', options: ['A lali', 'A guitar', 'A bell'], answer: 0 },
  { q: 'I am the big wooden bowl where kava is mixed. What am I?', options: ['A tanoa', 'A bilo', 'A basket'], answer: 0 },
  { q: 'I am a double-hulled canoe that sailed the Pacific long ago. What am I?', options: ['A drua', 'A bure', 'A taxi'], answer: 0 },
  { q: 'I am a root you boil or bake, and Fijians eat me with almost everything. What am I?', options: ['Dalo', 'Rice', 'Bread'], answer: 0 },
  { q: 'I have eight arms and live in the sea. What am I?', options: ['An octopus', 'A crab', 'A starfish'], answer: 0 },
  { q: 'I am the biggest animal that lives in the sea. What am I?', options: ['A shark', 'A blue whale', 'A turtle'], answer: 1 },
  { q: 'I carry my house on my back and I am very slow. What am I?', options: ['A snail', 'A crab', 'A dog'], answer: 0 },
  { q: 'I am a bird that cannot fly, I am black and white, and I swim in icy seas. What am I?', options: ['A penguin', 'A parrot', 'A duck'], answer: 0 },
  { q: 'How many colours are there in a rainbow?', options: ['Seven', 'Two', 'Twelve'], answer: 0 },
  { q: 'How many legs does a spider have?', options: ['Six', 'Eight', 'Ten'], answer: 1 },
  { q: 'Which is heavier: a kilo of feathers or a kilo of rocks?', options: ['The rocks', 'The feathers', 'They weigh the same'], answer: 2 },
  { q: 'What is the capital city of Fiji?', options: ['Nadi', 'Suva', 'Lautoka'], answer: 1 },
  { q: 'What is the biggest island in Fiji?', options: ['Viti Levu', 'Vanua Levu', 'Taveuni'], answer: 0 },
  { q: 'What do bees make?', options: ['Milk', 'Honey', 'Jam'], answer: 1 },
  { q: 'What do caterpillars turn into?', options: ['Butterflies', 'Spiders', 'Bees'], answer: 0 },
  { q: 'What is frozen water called?', options: ['Steam', 'Ice', 'Sand'], answer: 1 },
  { q: 'Which planet do we live on?', options: ['Mars', 'Earth', 'Jupiter'], answer: 1 },
  { q: 'What has a bark but no bite?', options: ['A dog', 'A tree', 'A boat'], answer: 1 },
  { q: 'What room has no doors or windows?', options: ['A mushroom', 'A bathroom', 'A classroom'], answer: 0 },
  { q: 'I have a tail and a head, but no body. What am I?', options: ['A coin', 'A fish', 'A snake'], answer: 0 },
  { q: 'What has an eye but no nose, and spins over the sea?', options: ['A cyclone', 'A bird', 'A boat'], answer: 0 },
  { q: 'What do you call a sleeping bull?', options: ['A bulldozer', 'A cow', 'A buffalo'], answer: 0 },
  { q: 'What starts with T, ends with T, and has T in it?', options: ['A teapot', 'A tent', 'A toast'], answer: 0 },
];

/** A riddle not among the last ones asked (`recent`, riddle indexes), at random. */
export function pickRiddle(recent: readonly number[], rand: () => number = Math.random): number {
  const fresh = RIDDLES.map((_, i) => i).filter((i) => !recent.includes(i));
  const from = fresh.length ? fresh : RIDDLES.map((_, i) => i);
  return from[Math.floor(rand() * from.length) % from.length];
}

/** A riddle's answers in a new order, and where the right one ended up. */
export function shuffleAnswers(r: Riddle, rand: () => number = Math.random): { options: string[]; answer: number } {
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { options: order.map((k) => r.options[k]), answer: order.indexOf(r.answer) };
}

/** How long (seconds) a post waits after a wrong answer before it asks a new riddle; how many recent riddles it won't repeat. */
export const RIDDLE_WAIT = 15;
export const RIDDLE_RECENT = 40;

/** The posts, on the verges of McFarlane Road: by the LvTS gate, toward the temple, the side road, the church, and past the lookout. */
export const RIDDLE_POSTS: { x: number; z: number }[] = [
  { x: 18, z: 20.6 }, { x: -6, z: 20.6 }, { x: 48, z: 20.6 }, { x: 96, z: 20.6 }, { x: 138, z: 33.8 }, { x: 180, z: 33.8 },
];
export const POST_BRICKS = 4;

/** Everything here you bump into or stand on, for collision.ts (explore mode only). */
export function gameSolids(): Solid[] {
  const out: Solid[] = COLUMNS.map((c) => ({ ...columnRect(c), top: columnTop(c) }));
  for (const x of ARCH.x) out.push({ x0: x - STUD / 2, x1: x + STUD / 2, z0: ARCH.z - STUD / 2, z1: ARCH.z + STUD / 2, top: BASE + ARCH.bricks * BRICK + 0.6 });
  out.push({ x0: SPINNER.x - 0.25, x1: SPINNER.x + 0.25, z0: SPINNER.z - 0.25, z1: SPINNER.z + 0.25, top: SPINNER.top + 0.62 });
  for (const p of RIDDLE_POSTS) {
    const base = Math.ceil(heightAt(p.x, p.z) / BRICK) * BRICK;
    out.push({ x0: p.x - STUD, x1: p.x + STUD, z0: p.z - STUD, z1: p.z + STUD, top: base + POST_BRICKS * BRICK + 1.0 });
  }
  return out;
}
