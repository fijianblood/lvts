// Praying in Raiwai's places of worship: sitting in a pew in the Methodist Church with your head bowed, and the salah in
// the Raiwai Jame Masjid, lining up on a prayer mat to face the Qibla (qibla.ts) with a compass first. Your figure does the
// movements, and the camera stands back so you can see it (and others see you: the poses go to the shared world).
// Pure data and maths, no three.js.
//
// What is true, and what is chosen:
//  - Muslims pray five times a day: Fajr, Dhuhr, Asr, Maghrib and Isha, of 2, 4, 4, 3 and 4 rak'ahs (units) of their
//    obligatory part. The game shows a prayer of two rak'ahs, as Fajr is, so every movement comes in its usual order:
//    the opening takbir, standing (qiyam), bowing (ruku), standing up again, two prostrations (sujood) with a sitting
//    between, the second rak'ah the same, the sitting (tashahhud), and the salam to the right and the left. Then a du'a,
//    a personal prayer, which many make after it.
//  - The words are the usual short ones said in each position. Schools of law differ on details (where the hands are
//    held, what is said in the short sitting); the game keeps to what they share and says so in the How to play.
//  - The figures are our own brick people; nothing is copied from anyone's pictures.
import { PLAN, FACE_ANGLE } from './raiwaiPlan.ts';
import type { XZ } from './layout.ts';

/** The poses for praying (figures.ts draws them). Their numbers in the shared world are WORSHIP_FIRST and on, in this order. */
export const WORSHIP_POSES = ['pray', 'takbir', 'qiyam', 'ruku', 'itidal', 'sujood', 'jalsa', 'salamR', 'salamL', 'dua'] as const;
export type WorshipPose = (typeof WORSHIP_POSES)[number];
/** The shared world's number for the first praying pose (the server keeps 20 to 29: workers/neighbourhood world.ts). */
export const WORSHIP_FIRST = 20;
/** A praying pose's number in the shared world. */
export const worshipPoseNumber = (p: WorshipPose) => WORSHIP_FIRST + WORSHIP_POSES.indexOf(p);
/** The praying pose for a number from the shared world, or null if it isn't one. */
export const worshipPoseOf = (n: number | undefined): WorshipPose | null =>
  n !== undefined && Number.isInteger(n) && n >= WORSHIP_FIRST && n < WORSHIP_FIRST + WORSHIP_POSES.length ? WORSHIP_POSES[n - WORSHIP_FIRST] : null;

/** One position of the salah: the pose, how long it's held (seconds), its name, what is said, and what you do. */
export interface SalahStep { pose: WorshipPose; secs: number; name: string; say?: string; does: string; rakah: 1 | 2 }

const takbir = 'Allāhu Akbar';
const ruku = (rakah: 1 | 2): SalahStep => ({ pose: 'ruku', secs: 3.5, rakah, name: 'Rukūʿ (bowing)', say: 'Subḥāna Rabbiyal-ʿAẓīm', does: 'Bow with your hands on your knees and your back straight.' });
const rise = (rakah: 1 | 2): SalahStep => ({ pose: 'itidal', secs: 2.6, rakah, name: 'Iʿtidāl (standing up)', say: 'Samiʿa-llāhu liman ḥamidah · Rabbanā wa laka-l-ḥamd', does: 'Stand up straight again.' });
const sujood = (rakah: 1 | 2, second: boolean): SalahStep => ({ pose: 'sujood', secs: 3.5, rakah, name: second ? 'Sujūd (second prostration)' : 'Sujūd (prostration)', say: 'Subḥāna Rabbiyal-Aʿlā', does: 'Forehead and nose, palms, knees and toes on the ground.' });
const sit = (rakah: 1 | 2): SalahStep => ({ pose: 'jalsa', secs: 2.4, rakah, name: 'Jalsah (sitting)', say: 'Rabbi-ghfir lī', does: 'Sit up calmly for a moment between the two prostrations.' });

/** A prayer of two rak'ahs, start to finish (about a minute). */
export const SALAH: readonly SalahStep[] = [
  { pose: 'takbir', secs: 2.6, rakah: 1, name: 'Takbīr (beginning)', say: takbir, does: 'Raise your hands to your ears to begin the prayer.' },
  { pose: 'qiyam', secs: 5, rakah: 1, name: 'Qiyām (standing)', say: 'Sūrat al-Fātiḥah, then another sūrah', does: 'Stand with your right hand over your left.' },
  ruku(1), rise(1), sujood(1, false), sit(1), sujood(1, true),
  { pose: 'qiyam', secs: 4.5, rakah: 2, name: 'Qiyām (second rakʿah)', say: `${takbir} · al-Fātiḥah and a sūrah`, does: 'Stand up for the second rakʿah.' },
  ruku(2), rise(2), sujood(2, false), sit(2), sujood(2, true),
  { pose: 'jalsa', secs: 5, rakah: 2, name: 'Tashahhud (sitting)', say: 'At-taḥiyyātu lillāh…', does: 'Sit, and raise your right forefinger at the testimony.' },
  { pose: 'salamR', secs: 2.4, rakah: 2, name: 'Salām (right)', say: 'As-salāmu ʿalaykum wa raḥmatullāh', does: 'Turn your face to the right.' },
  { pose: 'salamL', secs: 2.4, rakah: 2, name: 'Salām (left)', say: 'As-salāmu ʿalaykum wa raḥmatullāh', does: 'Turn your face to the left. The prayer is complete.' },
  { pose: 'dua', secs: 4, rakah: 2, name: 'Duʿāʾ', does: 'A personal prayer afterwards, hands raised, palms up.' },
];
/** How long the whole prayer takes (seconds). */
export const SALAH_SECS = SALAH.reduce((t, s) => t + s.secs, 0);
/** How long the figure takes to move from one position to the next (seconds, inside each step's time). */
export const SALAH_MOVE = 0.7;

/** Where the prayer is `t` seconds in: the step, how far the figure has moved into it from the one before (0 to 1), and whether it's over. */
export function salahAt(t: number): { i: number; k: number; done: boolean } {
  if (t < 0) return { i: 0, k: 0, done: false };
  let start = 0;
  for (let i = 0; i < SALAH.length; i++) {
    const end = start + SALAH[i].secs;
    if (t < end) return { i, k: Math.min(1, (t - start) / SALAH_MOVE), done: false };
    start = end;
  }
  return { i: SALAH.length - 1, k: 1, done: true };
}

/** Lining up: within this many degrees of the Qibla counts, held this long (seconds); A and D (or the stick) turn you this fast (degrees a second). */
export const LINE_UP = { within: 3, hold: 0.8, turn: 40, fine: 12 } as const;

/** The five daily prayers. */
export const FIVE_PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

// ── the Methodist Church's pews ─────────────────────────────────────────────

/** A place in a pew: where you sit, the way you face (the altar), the seat's height, and where you stand when you get up. */
export interface Pew { x: number; z: number; yaw: number; seat: number; stand: XZ; row: number }

/** The pews, as raiwai.ts aFrameChurch draws them (in the church's own frame, the altar toward +z): rows, either side of the aisle. */
export const CHURCH_PEWS = { z0: -10.4, z1: 7.8, step: 1.8, sideX: 3.9, halfW: 2.6, seatTop: 0.54, back: 0.27, places: [-1.7, 0, 1.7] } as const;

/** Every place in the church's pews, in the world: three to a pew. */
export const PEWS: Pew[] = (() => {
  const it = PLAN.find((p) => p.kind === 'church');
  if (!it) return [];
  const a = FACE_ANGLE[it.face], c = Math.cos(a), s = Math.sin(a);
  const toWorld = (x: number, z: number): XZ => [it.x + x * c + z * s, it.z - x * s + z * c];
  // facing the altar: the church's +z, turned with it
  const [fx, fz] = [s, c];
  const yaw = Math.atan2(-fx, -fz);
  const P = CHURCH_PEWS, out: Pew[] = [];
  let row = 0;
  for (let z = P.z0; z <= P.z1 + 1e-6; z += P.step, row++) for (const sx of [-1, 1]) for (const off of P.places) {
    const [x, wz] = toWorld(sx * P.sideX + off, z);
    out.push({ x, z: wz, yaw, seat: P.seatTop, stand: toWorld(sx * P.sideX + off, z + 0.85), row });
  }
  return out;
})();

/** The church's middle, and how far its pews reach from it (to look at the pews only when you're inside). */
export const CHURCH_AREA = (() => {
  const it = PLAN.find((p) => p.kind === 'church');
  return it ? { x: it.x, z: it.z, half: Math.max(it.w, it.d) / 2 } : { x: 0, z: 0, half: 0 };
})();
