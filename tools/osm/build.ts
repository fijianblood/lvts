// Turn the downloaded OpenStreetMap cells (tools/osm/fetch.ts) into the files the
// game reads, in public/osm/<region>/.
//
//   node tools/osm/build.ts --region suva [--cache tools/osm/.cache/suva] [--out public/osm/suva]
//
// The map is © OpenStreetMap contributors (ODbL). The files carry no
// contributor names: only the geometry, the names and a few tags.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { REGIONS } from './regions.ts';
import { convert, type OsmElement } from './convert.ts';

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const id = arg('region', 'suva')!;
const region = REGIONS[id];
if (!region) throw new Error(`unknown region "${id}" (known: ${Object.keys(REGIONS).join(', ')})`);
const cache = resolve(arg('cache', join('tools', 'osm', '.cache', id))!);
const out = resolve(arg('out', join('public', 'osm', id))!);

const cells = readdirSync(cache).filter((f) => f.startsWith('cell_') && f.endsWith('.json')).sort();
if (!cells.length) throw new Error(`no downloaded cells in ${cache}: run tools/osm/fetch.ts first`);
const byKey = new Map<string, OsmElement>();
for (const f of cells) {
  const data = JSON.parse(readFileSync(join(cache, f), 'utf8')) as { elements: (OsmElement & { user?: unknown; uid?: unknown; changeset?: unknown })[] };
  for (const e of data.elements) {
    if (e.type !== 'node' && e.type !== 'way') continue;
    // keep only what the map needs: no contributor names or edit history
    const slim = e.type === 'node'
      ? { type: 'node' as const, id: e.id, lat: e.lat, lon: e.lon, ...(e.tags ? { tags: e.tags } : {}), ...(e.timestamp ? { timestamp: e.timestamp } : {}) }
      : { type: 'way' as const, id: e.id, nodes: e.nodes, ...(e.tags ? { tags: e.tags } : {}), ...(e.timestamp ? { timestamp: e.timestamp } : {}) };
    byKey.set(`${e.type}${e.id}`, slim);
  }
}
console.log(`${region.name}: ${cells.length} cells, ${byKey.size} nodes and ways`);

const { files, stats } = convert([...byKey.values()], region);

if (existsSync(out)) rmSync(out, { recursive: true });
mkdirSync(out, { recursive: true });
let raw = 0, gz = 0;
for (const [name, data] of Object.entries(files)) {
  const text = JSON.stringify(data);
  writeFileSync(join(out, name), text);
  raw += text.length;
  gz += gzipSync(text).length;
}
writeFileSync(join(resolve(out, '..'), 'README.txt'),
  `Map data for the Noqublox map (Drive Suva).\n\n` +
  `Made by tools/osm/build.ts from OpenStreetMap: © OpenStreetMap contributors.\n` +
  `OpenStreetMap data is available under the Open Database Licence (ODbL): https://www.openstreetmap.org/copyright\n` +
  `These files are a derived database of it and are shared under the same licence.\n` +
  `To fix a street name or add a shop, edit the map at https://www.openstreetmap.org and rebuild.\n`);
const mb = (n: number) => `${(n / 1048576).toFixed(2)} MB`;
console.log(`wrote ${Object.keys(files).length} files to ${out}: ${mb(raw)} (${mb(gz)} gzipped)`);
console.log(stats);
const biggest = Object.keys(files).map((f) => [f, statSync(join(out, f)).size] as const).sort((a, b) => b[1] - a[1]).slice(0, 4);
console.log('biggest files:', biggest.map(([f, s]) => `${f} ${(s / 1024).toFixed(0)} KB`).join(', '));
