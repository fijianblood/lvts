// The OpenStreetMap converter (tools/osm/convert.ts): made-up OpenStreetMap elements in,
// the map files out, then read back with the same loader the game uses.
// Run with: node --test tests/tools/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, joinWays, landFromCoast, type OsmElement } from '../../tools/osm/convert.ts';
import type { Region } from '../../tools/osm/regions.ts';
import { SuvaData } from '../../src/game/suva/data.ts';
import { toLatLon } from '../../src/game/suva/geo.ts';
import { ringArea } from '../../src/game/suva/geo.ts';
import { unpackRing, type RegionIndex } from '../../src/game/suva/format.ts';
import { webFromTags, roadFromTags, buildingFromTags } from '../../src/game/suva/osmTags.ts';

const REGION: Region = {
  id: 'test',
  name: 'Testville',
  bbox: [178.43, -18.15, 178.46, -18.13],
  origin: { lat: -18.14, lon: 178.445 },
  start: { street: 'Long Road', lat: -18.14, lon: 178.445 },
};
const O = REGION.origin;

/** Nodes at metre positions (x east, z south) from the origin. */
const nodeAt = (id: number, x: number, z: number, tags?: Record<string, string>): OsmElement => {
  const [lat, lon] = toLatLon(O, x, z);
  return { type: 'node', id, lat, lon, ...(tags ? { tags } : {}), timestamp: '2025-03-01T00:00:00Z' };
};

function world(): OsmElement[] {
  return [
    // a long road across three tiles (x -1400 .. 1400 along z = 0)
    nodeAt(1, -1400, 0), nodeAt(2, 0, 0), nodeAt(3, 1400, 0),
    { type: 'way', id: 100, nodes: [1, 2, 3], tags: { highway: 'residential', name: 'Long Road', oneway: 'yes' }, timestamp: '2025-02-01T00:00:00Z' },
    // an unnamed track and a footway that is not a road for cars but is still a path
    nodeAt(4, 50, 50), nodeAt(5, 90, 50),
    { type: 'way', id: 101, nodes: [4, 5], tags: { highway: 'track' } },
    // a service road that is only a parking aisle: dropped
    nodeAt(6, 50, 80), nodeAt(7, 90, 80),
    { type: 'way', id: 102, nodes: [6, 7], tags: { highway: 'service', service: 'parking_aisle' } },
    // a house 10 x 8 m, and a hut that is too small to keep (2 x 2 m)
    nodeAt(10, 20, -30), nodeAt(11, 30, -30), nodeAt(12, 30, -22), nodeAt(13, 20, -22),
    { type: 'way', id: 200, nodes: [10, 11, 12, 13, 10], tags: { building: 'house', 'building:levels': '2' } },
    nodeAt(14, 60, -30), nodeAt(15, 62, -30), nodeAt(16, 62, -28), nodeAt(17, 60, -28),
    { type: 'way', id: 201, nodes: [14, 15, 16, 17, 14], tags: { building: 'shed' } },
    // a hotel mapped as a building with a name
    nodeAt(20, 100, -60), nodeAt(21, 120, -60), nodeAt(22, 120, -40), nodeAt(23, 100, -40),
    { type: 'way', id: 202, nodes: [20, 21, 22, 23, 20], tags: { building: 'hotel', tourism: 'hotel', name: 'Bayview Hotel', stars: '3', website: 'https://bayview.example' } },
    // a hostel mapped as a single point
    nodeAt(30, -200, 300, { tourism: 'hostel', name: 'Backpackers Rest' }),
    // a suburb
    nodeAt(31, 0, 0, { place: 'suburb', name: 'Testburb' }),
    // a point with no name is not a place to go
    nodeAt(32, 10, 10, { tourism: 'hotel' }),
    // the coast: walking east along z = 600 with the land on the left (north, which is z < 600), well past the box's edges
    nodeAt(40, -2000, 600), nodeAt(41, 0, 600), nodeAt(42, 2000, 600),
    { type: 'way', id: 300, nodes: [40, 41], tags: { natural: 'coastline' } },
    { type: 'way', id: 301, nodes: [41, 42], tags: { natural: 'coastline' } },
  ];
}

const raw = (files: Record<string, unknown>) => (url: string) => {
  if (!(url in files)) return Promise.reject(new Error(`no ${url}`));
  return Promise.resolve(JSON.parse(JSON.stringify(files[url])));
};

test('landFromCoast: land is on the left of the coastline', () => {
  // walking east along y = 5 in a 10 x 10 box (y to the north): the land is the top half
  const rings = landFromCoast([[0, 5, 10, 5]], 0, 0, 10, 10);
  assert.equal(rings.length, 1);
  const r = rings[0];
  assert.equal(Math.abs(ringArea(r)), 50);
  const ys = r.filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...ys) >= 5 - 1e-9, 'nothing south of the coast');
  // the other way round: the land is the bottom half
  const back = landFromCoast([[10, 5, 0, 5]], 0, 0, 10, 10);
  assert.equal(Math.abs(ringArea(back[0])), 50);
  assert.ok(Math.max(...back[0].filter((_, i) => i % 2 === 1)) <= 5 + 1e-9);
});

test('landFromCoast: a closed island inside the box is land, one that runs clockwise is a lake', () => {
  const island = [2, 2, 4, 2, 4, 4, 2, 4, 2, 2];   // counter-clockwise
  assert.equal(landFromCoast([island], 0, 0, 10, 10).length, 1);
  const lake = [2, 2, 2, 4, 4, 4, 4, 2, 2, 2];     // clockwise
  assert.equal(landFromCoast([lake], 0, 0, 10, 10).length, 0);
});

test('joinWays: coastline ways that meet end to end become one chain', () => {
  const chains = joinWays([[1, 2], [2, 3], [3, 4], [10, 11]]);
  assert.equal(chains.length, 2);
  assert.deepEqual(chains.find((c) => c[0] === 1), [1, 2, 3, 4]);
  assert.deepEqual(chains.find((c) => c[0] === 10), [10, 11]);
});

test('convert: the files are there and the index describes them', () => {
  const { files, stats } = convert(world(), REGION, '2025-04-01');
  for (const name of ['index.json', 'base.json', 'overview.json', 'places.json']) assert.ok(files[name], name);
  const index = files['index.json'] as RegionIndex;
  assert.equal(index.id, 'test');
  assert.equal(index.generated, '2025-04-01');
  assert.equal(index.osmNewest.slice(0, 10), '2025-03-01', 'the newest edit among the elements');
  assert.match(index.attribution, /OpenStreetMap contributors/);
  assert.equal(index.tiles.length, stats.tiles);
  for (const [i, j] of index.tiles) assert.ok(files[`t_${i}_${j}.json`], `tile ${i}_${j}`);
  assert.equal(Object.keys(files).filter((k) => k.startsWith('t_')).length, index.tiles.length);
});

test('convert: a long road is cut across tiles and keeps its name', async () => {
  const { files } = convert(world(), REGION);
  const data = await SuvaData.open('', raw(files));
  const pieces = [];
  for (const [i, j] of data.allTiles) {
    const t = await data.tile(i, j);
    for (const r of t!.roads) if (r.n === 'Long Road') pieces.push({ i, j, r });
  }
  assert.ok(pieces.length >= 3, `three tiles or more, got ${pieces.length}`);
  for (const { r, i, j } of pieces) {
    const [x0, z0] = data.tileCorner(i, j);
    for (let k = 0; k < r.p.length; k += 2) {
      assert.ok(r.p[k] >= x0 - 0.2 && r.p[k] <= x0 + 1000.2, `x inside its tile (${r.p[k]})`);
      assert.ok(r.p[k + 1] >= z0 - 0.2 && r.p[k + 1] <= z0 + 1000.2, 'z inside its tile');
    }
    assert.ok(r.f & 1, 'one way');
  }
  const total = pieces.reduce((s, { r }) => { let l = 0; for (let k = 2; k < r.p.length; k += 2) l += Math.hypot(r.p[k] - r.p[k - 2], r.p[k + 1] - r.p[k - 1]); return s + l; }, 0);
  assert.ok(Math.abs(total - 2800) < 5, `the pieces add up to the road: ${total.toFixed(1)} m`);
});

test('convert: roadAt finds the road and says its name', async () => {
  const { files } = convert(world(), REGION);
  const data = await SuvaData.open('', raw(files));
  for (const [i, j] of data.allTiles) await data.tile(i, j);
  const hit = data.roadAt(100, 1, 12, true);
  assert.equal(hit?.road.n, 'Long Road');
  assert.ok(hit!.edge < 0, 'on the road');
  assert.equal(data.roadAt(100, 400, 12, true), null, 'far from every named road');
  // the track is a road you can drive on, but it has no name
  const track = data.roadAt(70, 50);
  assert.equal(track?.road.n, undefined);
  assert.equal(data.roadAt(70, 50, 12, true), null, 'when only named roads count');
  // the parking aisle was dropped
  assert.equal(data.roadAt(70, 80, 3), null);
});

test('convert: buildings (too-small ones dropped) and places to stay', async () => {
  const { files, stats } = convert(world(), REGION);
  const data = await SuvaData.open('', raw(files));
  const all = [];
  for (const [i, j] of data.allTiles) all.push(...(await data.tile(i, j))!.buildings);
  assert.equal(all.length, 2, 'the house and the hotel; the 4 m² hut is dropped');
  const house = all.find((b) => b.id === 200)!;
  assert.equal(Math.round(ringArea(house.p)), 80);
  assert.ok(house.h > 0, 'two levels have a height');

  const places = await data.places();
  const stays = places.pois.filter((p) => p.k === 'stay').map((p) => p.n).sort();
  assert.deepEqual(stays, ['Backpackers Rest', 'Bayview Hotel']);
  const hotel = places.pois.find((p) => p.n === 'Bayview Hotel')!;
  assert.equal(hotel.s, 3);
  assert.equal(hotel.web, 'https://bayview.example/', 'the address, tidied (URL.toString)');
  assert.equal(hotel.t, 'hotel');
  assert.ok(Math.abs(hotel.x - 110) < 1 && Math.abs(hotel.z + 50) < 1, 'at the middle of its outline');
  assert.equal(stats.stays, 2);
  assert.ok(!places.pois.some((p) => !p.n), 'every place has a name');
  assert.ok(places.streets.some((s) => s.n === 'Long Road'), 'streets are searchable by name');
  assert.ok(data.base.places.some((p) => p.n === 'Testburb'));
});

test('convert: the coastline makes the north the land and the south the sea', async () => {
  const { files } = convert(world(), REGION);
  const data = await SuvaData.open('', raw(files));
  assert.ok(data.isLand(0, 0), 'the road is on land');
  assert.ok(data.isLand(500, 500), 'just north of the coast');
  assert.ok(!data.isLand(0, 900), 'south of the coast is sea');
  assert.ok(!data.isLand(500, 1500), 'far south is sea');
  // the base rings are decimetre-packed in the file and back to metres on load
  const packed = (files['base.json'] as { land: number[][] }).land[0];
  const back = unpackRing(packed);
  assert.ok(Math.abs(back[0]) < 3000);
});

test('convert: the same input gives the same files', () => {
  const a = convert(world(), REGION, '2025-04-01'), b = convert(world(), REGION, '2025-04-01');
  assert.deepEqual(a.files, b.files);
});

test('tags: a website needs to be http(s); roads and buildings follow the OpenStreetMap tags', () => {
  assert.equal(webFromTags({ website: 'example.com/stay' }), 'https://example.com/stay');
  assert.equal(webFromTags({ 'contact:website': 'http://example.com' }), 'http://example.com/');
  assert.equal(webFromTags({ website: 'javascript:alert(1)' }), undefined, 'never a script address');
  assert.equal(webFromTags({}), undefined);

  assert.equal(roadFromTags({ highway: 'footway', name: 'Stairs' })?.c, 8, 'a footway is a path');
  assert.equal(roadFromTags({ highway: 'proposed', name: 'Not built' }), null);
  assert.equal(roadFromTags({ highway: 'primary', name: ' Queen Elizabeth Drive ' })?.n, 'Queen Elizabeth Drive', 'the name is trimmed, not changed');
  const bridge = roadFromTags({ highway: 'secondary', bridge: 'yes', lanes: '2' })!;
  assert.ok(bridge.f & 2, 'bridge flag');
  assert.equal(roadFromTags({ highway: 'residential', oneway: '-1' })?.reverse, true);
  assert.equal(buildingFromTags({ highway: 'residential' }), null);
  assert.ok(buildingFromTags({ building: 'yes' }));
}) ;
