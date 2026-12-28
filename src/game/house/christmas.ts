// Christmas in Noqublox (the kids' idea, Dec 2026): a big brick Christmas tree in
// the middle of Damodar City's car park, lights round its palms, a "Meri Kirisimasi"
// arch over the way in, and lights over the family's front gate. It all shows from
// 1 December to 6 January and puts itself away after that; the tree and the arch come down
// sooner, after 27 December (Josese, 28 Dec 2026).
import type { Solid } from './collision.ts';
import { DAMODAR_CITY, DAMODAR_PALMS } from './damodarCity.ts';
import { heightAt } from './layout.ts';

/** Christmas time: 1 December to 6 January (the device's own date). */
export function isFestive(d: Date): boolean {
  const m = d.getMonth(), day = d.getDate();
  return m === 11 || (m === 0 && day <= 6);
}

/** The tree and the Merry Christmas arch: 1 to 27 December. The lights stay up until isFestive ends. */
export function treeUp(d: Date): boolean {
  return d.getMonth() === 11 && d.getDate() <= 27;
}

const P = DAMODAR_CITY;
/** The tree: in the car park's aisle, straight ahead as you come in from the road (cars go round it). */
export const TREE = { x: P ? (P.in0 + P.in1) / 2 : 8, z: 46.8 };
/** How tall the tree is, and how wide its bottom branches reach. */
export const TREE_H = 9;
export const TREE_R = 2.2;
/** The arch over Damodar City's way in, and the lights over the family's front gate. */
export const ARCH = P ? { x0: P.in0 + 0.3, x1: P.in1 - 0.3, z: P.road + 2.2 } : null;
export const GATE_LIGHTS = { x0: 12.3, x1: 15.65, z: 21.95 };
export const PALMS = DAMODAR_PALMS;

/** What you bump into: the tree's trunk and lower branches, and the arch's two posts (only while they're up). */
export function christmasSolids(now = new Date()): Solid[] {
  if (!treeUp(now)) return [];
  // tops are heights in the world, like every solid's
  const out: Solid[] = [{ x0: TREE.x - 1.6, x1: TREE.x + 1.6, z0: TREE.z - 1.6, z1: TREE.z + 1.6, top: heightAt(TREE.x, TREE.z) + TREE_H }];
  if (ARCH) for (const x of [ARCH.x0, ARCH.x1]) out.push({ x0: x - 0.2, x1: x + 0.2, z0: ARCH.z - 0.2, z1: ARCH.z + 0.2, top: heightAt(x, ARCH.z) + 4.6 });
  return out;
}
