// Picks the build plots in the real Suva around Raiwai (Noqublox's explore world),
// from the OpenStreetMap files in public/osm/suva, and writes them to
// src/game/house/suvaPlots.ts. Run it again only to change the plots: the order is
// the plots' numbers, and builds are kept by number on the Neighbourhood server.
//
//   node tools/osm/suva-plots.ts
//
// A plot is a 12 m square where a house or shop stood (most of the map's buildings
// are left out of the explore world now, Dec 2026), its front 1.5 m back from a
// named road and facing it, on land, clear of every road and of the named
// buildings that stay. They're spread out (each as far as it can be from the
// others) within PICK_R of Raiwai's west end, so there's one in every part of Suva.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { frame, toRaiwai, insideEdge } from '../../src/game/suva/raiwaiPlace.ts';
import { pointInRing, ringsOverlap, ringArea } from '../../src/game/suva/geo.ts';
import { SERVICE, unpackRing, type Building, type Road, type Ring } from '../../src/game/suva/format.ts';
import { decodeTile } from '../../src/game/suva/data.ts';
import { GRID, SUVA_PLOT_COUNT } from '../../workers/neighbourhood/src/builds.ts';

const DIR = 'public/osm/suva/';
const SIZE = GRID * 0.4;            // a plot's side (m)
const SETBACK = 1.5;                // from the road's edge to the plot's front
const PICK_R = 2600;                // how far from Raiwai's west end (m): the city centre is about 2.2 km away
const index = JSON.parse(readFileSync(`${DIR}index.json`, 'utf8'));
const base = { land: (JSON.parse(readFileSync(`${DIR}base.json`, 'utf8')) as { land: number[][] }).land.map((r) => unpackRing(r)) };
const f = frame(index.origin);
const start = { x: index.start.x as number, z: index.start.z as number };

const roads: Road[] = [];
const named: Building[] = [];
const spots: Building[] = [];
for (const file of readdirSync(DIR).filter((n) => /^t_\d+_\d+\.json$/.test(n)).sort()) {
  const raw = JSON.parse(readFileSync(DIR + file, 'utf8'));
  // the same corner as SuvaData.tileCorner
  const t = decodeTile(raw, index.tileX0 + raw.i * index.tile, index.tileZ0 + raw.j * index.tile);
  // a road crossing tiles comes in a piece per tile: keep every piece
  roads.push(...t.roads);
  for (const b of t.buildings) (b.n ? named : spots).push(b);
}

// road pieces in 50 m cells, for "how near is the nearest road"
const CELL = 50;
type Seg = { x1: number; z1: number; x2: number; z2: number; r: Road };
const grid = new Map<string, Seg[]>();
for (const r of roads) {
  for (let i = 0; i + 3 < r.p.length; i += 2) {
    const s: Seg = { x1: r.p[i], z1: r.p[i + 1], x2: r.p[i + 2], z2: r.p[i + 3], r };
    const pad = r.w / 2 + 2;
    for (let cx = Math.floor((Math.min(s.x1, s.x2) - pad) / CELL); cx <= Math.floor((Math.max(s.x1, s.x2) + pad) / CELL); cx++) {
      for (let cz = Math.floor((Math.min(s.z1, s.z2) - pad) / CELL); cz <= Math.floor((Math.max(s.z1, s.z2) + pad) / CELL); cz++) {
        const k = `${cx},${cz}`;
        (grid.get(k) ?? grid.set(k, []).get(k)!).push(s);
      }
    }
  }
}
const near = (x: number, z: number) => grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
function foot(s: Seg, x: number, z: number) {
  const dx = s.x2 - s.x1, dz = s.z2 - s.z1, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / l2));
  const fx = s.x1 + dx * t, fz = s.z1 + dz * t;
  return { fx, fz, d: Math.hypot(x - fx, z - fz) };
}
const centroid = (p: Ring) => { let x = 0, z = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / n, z / n]; };
const onLand = (x: number, z: number) => base.land.some((r) => r.length >= 6 && pointInRing(x, z, r));

export interface Picked { x: number; z: number; rot: number; road: string; cx: number; cz: number }
const candidates: Picked[] = [];
for (const b of spots) {
  if (b.p.length < 6) continue;
  const area = ringArea(b.p);
  if (area < 60 || area > 1500) continue;
  const [cx, cz] = centroid(b.p);
  if (Math.hypot(cx - start.x, cz - start.z) > PICK_R) continue;
  const [rx, rz] = toRaiwai(f, cx, cz);
  if (insideEdge(rx, rz, 40)) continue;
  // the nearest named road you can drive on
  let best: { s: Seg; fx: number; fz: number; d: number } | null = null;
  for (const s of near(cx, cz)) {
    if (!s.r.n || s.r.c > SERVICE) continue;
    const ft = foot(s, cx, cz);
    if (!best || ft.d < best.d) best = { s, ...ft };
  }
  if (!best || best.d > 35 || best.d < 1) continue;
  // the plot: its front faces the road, its middle straight back from the road
  const nx = (cx - best.fx) / best.d, nz = (cz - best.fz) / best.d;
  const back = best.s.r.w / 2 + SETBACK + SIZE / 2;
  const px = best.fx + nx * back, pz = best.fz + nz * back;
  // local +z (the front) points at the road: a three.js turn of `rot` about y sends +z to (sin, cos), +x to (cos, -sin)
  const rot = Math.atan2(-nx, -nz);
  const ex = [Math.cos(rot), -Math.sin(rot)], ez = [Math.sin(rot), Math.cos(rot)];
  const x0 = px - (SIZE / 2) * (ex[0] + ez[0]), z0 = pz - (SIZE / 2) * (ex[1] + ez[1]);
  const at = (u: number, v: number): [number, number] => [x0 + u * ex[0] + v * ez[0], z0 + u * ex[1] + v * ez[1]];
  const ring: Ring = [...at(0, 0), ...at(SIZE, 0), ...at(SIZE, SIZE), ...at(0, SIZE)];
  // on land, clear of every road (with a metre to spare) and of the buildings that stay
  let ok = true;
  for (let i = 0; i <= 6 && ok; i++) for (let j = 0; j <= 6 && ok; j++) {
    const [sx, sz] = at((SIZE * i) / 6, (SIZE * j) / 6);
    if ((i % 6 === 0 && j % 6 === 0) && !onLand(sx, sz)) ok = false;
    for (const s of near(sx, sz)) if (foot(s, sx, sz).d < s.r.w / 2 + 1) { ok = false; break; }
  }
  if (!ok) continue;
  if (named.some((n) => Math.abs(n.p[0] - px) < 300 && Math.abs(n.p[1] - pz) < 300 && ringsOverlap(n.p, ring))) continue;
  candidates.push({ x: x0, z: z0, rot, road: best.s.r.n!, cx: px, cz: pz });
}

// spread out: start with the one nearest Raiwai, then each time the one farthest from all picked so far
const picked: Picked[] = [];
const first = candidates.reduce((a, c) => (Math.hypot(c.cx - start.x, c.cz - start.z) < Math.hypot(a.cx - start.x, a.cz - start.z) ? c : a));
picked.push(first);
const gap = candidates.map((c) => Math.hypot(c.cx - first.cx, c.cz - first.cz));
while (picked.length < SUVA_PLOT_COUNT) {
  let k = 0;
  for (let i = 1; i < candidates.length; i++) if (gap[i] > gap[k]) k = i;
  const c = candidates[k];
  picked.push(c);
  for (let i = 0; i < candidates.length; i++) gap[i] = Math.min(gap[i], Math.hypot(candidates[i].cx - c.cx, candidates[i].cz - c.cz));
}
// numbered nearest Raiwai first, so the low numbers are the ones you walk to first
picked.sort((a, b) => Math.hypot(a.cx - start.x, a.cz - start.z) - Math.hypot(b.cx - start.x, b.cz - start.z));

const r2 = (v: number) => Math.round(v * 100) / 100;
const out = `// The build plots out in the real Suva (Noqublox's explore world), numbered after the six in the Build Zone
// behind the house. Made by tools/osm/suva-plots.ts from OpenStreetMap (© OpenStreetMap contributors): don't
// edit by hand, and don't reorder (builds are kept by plot number on the Neighbourhood server).
// Map metres (x east, z south from the map's origin): (x, z) is the plot's back-left corner, \`rot\` its turn
// about y (three.js), so its front (local +z) faces \`road\`.

export interface SuvaPlot { x: number; z: number; rot: number; road: string }

export const SUVA_PLOTS: SuvaPlot[] = [
${picked.map((p) => `  { x: ${r2(p.x)}, z: ${r2(p.z)}, rot: ${Math.round(p.rot * 1e4) / 1e4}, road: ${JSON.stringify(p.road)} },`).join('\n')}
];
`;
writeFileSync('src/game/house/suvaPlots.ts', out);
console.log(`${candidates.length} good spots, picked ${picked.length}; nearest ${Math.round(Math.hypot(picked[0].cx - start.x, picked[0].cz - start.z))} m, farthest ${Math.round(Math.hypot(picked.at(-1)!.cx - start.x, picked.at(-1)!.cz - start.z))} m from Raiwai's west end`);
for (const p of picked) console.log(p.road, Math.round(p.cx), Math.round(p.cz));
