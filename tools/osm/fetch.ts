// Download the OpenStreetMap data for a region, one small cell at a time, from the
// OpenStreetMap API (the openstreetmap-website server): GET /api/0.6/map.json?bbox=...
//
//   node tools/osm/fetch.ts --region suva [--cache tools/osm/.cache] [--cell 0.01]
//
// It is polite on purpose: one request at a time, a pause between requests, a
// User-Agent that says what this is, and every cell is saved, so running it again
// only fetches what is missing. A cell the API says is too big (more than 50,000
// nodes) is split in four. Behind a proxy, run it with NODE_USE_ENV_PROXY=1.
//
// The data is © OpenStreetMap contributors, available under the Open Database
// Licence (ODbL): https://www.openstreetmap.org/copyright
import { mkdirSync, existsSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REGIONS } from './regions.ts';

const API = process.env.OSM_API ?? 'https://api.openstreetmap.org/api/0.6/map.json';
const UA = 'lvts-noqublox-map-builder/1.0 (+https://fijianblood.github.io/lvts/)';
const PAUSE_MS = 1500;

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const q = (n: number) => n.toFixed(6);

/** The file name a cell is saved under. */
function cellFile(w: number, s: number, e: number, n: number): string {
  return `cell_${q(w)}_${q(s)}_${q(e)}_${q(n)}.json`;
}

async function getCell(w: number, s: number, e: number, n: number, cache: string, depth = 0): Promise<number> {
  const file = join(cache, cellFile(w, s, e, n));
  if (existsSync(file)) return 0;
  // a cell that was split before has a marker
  if (existsSync(`${file}.split`)) return splitCell(w, s, e, n, cache, depth);
  for (let attempt = 1; attempt <= 5; attempt++) {
    const url = `${API}?bbox=${q(w)},${q(s)},${q(e)},${q(n)}`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (res.status === 400) {
        const body = await res.text();
        if (/too many nodes|node limit|50000/i.test(body) && depth < 4) {
          writeFileSync(`${file}.split`, body.slice(0, 200));
          return splitCell(w, s, e, n, cache, depth);
        }
        throw new Error(`400 ${body.slice(0, 160)}`);
      }
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
      const text = await res.text();
      JSON.parse(text);   // refuse to save anything that isn't JSON
      writeFileSync(file, text);
      await sleep(PAUSE_MS);
      return 1;
    } catch (err) {
      const wait = 4000 * attempt;
      console.warn(`  ${file}: ${(err as Error).message}; retrying in ${wait / 1000}s (${attempt}/5)`);
      await sleep(wait);
    }
  }
  throw new Error(`gave up on ${file}`);
}

async function splitCell(w: number, s: number, e: number, n: number, cache: string, depth: number): Promise<number> {
  const mx = (w + e) / 2, my = (s + n) / 2;
  let got = 0;
  for (const [a, b, c, d] of [[w, s, mx, my], [mx, s, e, my], [w, my, mx, n], [mx, my, e, n]]) got += await getCell(a, b, c, d, cache, depth + 1);
  return got;
}

async function main() {
  const id = arg('region', 'suva')!;
  const region = REGIONS[id];
  if (!region) throw new Error(`unknown region "${id}" (known: ${Object.keys(REGIONS).join(', ')})`);
  const cache = resolve(arg('cache', join('tools', 'osm', '.cache', id))!);
  const cell = Number(arg('cell', '0.01'));
  mkdirSync(cache, { recursive: true });
  const [W, S, E, N] = region.bbox;
  const cols = Math.ceil((E - W) / cell - 1e-9), rows = Math.ceil((N - S) / cell - 1e-9);
  console.log(`${region.name}: ${cols} x ${rows} cells of ${cell} degrees into ${cache}`);
  let fetched = 0, done = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const w = W + i * cell, s = S + j * cell;
    const e = Math.min(E, w + cell), n = Math.min(N, s + cell);
    fetched += await getCell(w, s, e, n, cache);
    done++;
    if (done % 10 === 0 || done === cols * rows) console.log(`  ${done}/${cols * rows} cells (${fetched} downloaded now)`);
  }
  console.log(`done: ${readdirSync(cache).filter((f) => f.endsWith('.json')).length} cell files in ${cache}`);
}

await main();
