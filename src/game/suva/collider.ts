// Walls for the Suva drive: every building from OpenStreetMap is solid. A grid of
// buildings, and one question: if a circle (a bumper) is at (x, z), how far must
// it move to be clear of every building? Pure maths, tested in tests/house/suva.test.ts.
import type { Ring } from './format.ts';
import { pointInRing, segDist2, ringBounds } from './geo.ts';

const CELL = 24;
const key = (cx: number, cz: number) => (cx + 32768) * 65536 + (cz + 32768);

interface Solid { ring: Ring; x0: number; x1: number; z0: number; z1: number; cells: number[] }

export class Collider {
  private grid = new Map<number, Set<Solid>>();
  private byTile = new Map<string, Solid[]>();

  /** Add a building's outline (flat x, z list), belonging to a tile so it can be taken away with it. */
  add(tile: string, ring: Ring): void {
    const b = ringBounds(ring);
    const s: Solid = { ring, ...b, cells: [] };
    for (let cz = Math.floor(b.z0 / CELL); cz <= Math.floor(b.z1 / CELL); cz++) for (let cx = Math.floor(b.x0 / CELL); cx <= Math.floor(b.x1 / CELL); cx++) {
      const k = key(cx, cz);
      let set = this.grid.get(k);
      if (!set) this.grid.set(k, set = new Set());
      set.add(s);
      s.cells.push(k);
    }
    const list = this.byTile.get(tile);
    if (list) list.push(s); else this.byTile.set(tile, [s]);
  }

  removeTile(tile: string): void {
    for (const s of this.byTile.get(tile) ?? []) for (const k of s.cells) { const set = this.grid.get(k); if (set) { set.delete(s); if (!set.size) this.grid.delete(k); } }
    this.byTile.delete(tile);
  }

  get count(): number { let n = 0; for (const l of this.byTile.values()) n += l.length; return n; }

  /** How far to move a circle (centre x, z, radius r) so it's clear of every building, or null if it already is. */
  push(x: number, z: number, r: number): [number, number] | null {
    let px = 0, pz = 0, hit = false;
    const seen = new Set<Solid>();
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) {
      const set = this.grid.get(key(cx, cz));
      if (!set) continue;
      for (const s of set) {
        if (seen.has(s)) continue;
        seen.add(s);
        if (x + r < s.x0 || x - r > s.x1 || z + r < s.z0 || z - r > s.z1) continue;
        const p = s.ring;
        let best = Infinity, bx = 0, bz = 0;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
          const { d2, t } = segDist2(x, z, p[j], p[j + 1], p[i], p[i + 1]);
          if (d2 < best) { best = d2; bx = p[j] + (p[i] - p[j]) * t; bz = p[j + 1] + (p[i + 1] - p[j + 1]) * t; }
        }
        const d = Math.sqrt(best);
        if (pointInRing(x, z, p)) {
          // inside: out through the nearest wall, and clear of it by the radius
          const dx = bx - x, dz = bz - z, len = Math.hypot(dx, dz) || 1;
          px += (dx / len) * (d + r); pz += (dz / len) * (d + r); hit = true;
        } else if (d < r) {
          const dx = x - bx, dz = z - bz, len = Math.hypot(dx, dz) || 1;
          px += (dx / len) * (r - d); pz += (dz / len) * (r - d); hit = true;
        }
      }
    }
    return hit ? [px, pz] : null;
  }
}
