# OpenStreetMap map builder (Drive Suva)

Makes the map files the Noqublox **Drive Suva** game reads (`public/osm/<region>/`)
from [OpenStreetMap](https://www.openstreetmap.org). Street names, road types,
buildings, the coastline and places to stay all come from there; nothing is typed
in by hand. (The few hand-picked spots, like Monsta Autocare, are in
`src/game/suva/spots.ts` and say on the map when a pin is "about here".)

## Licence: keep the credit

OpenStreetMap data is © OpenStreetMap contributors, available under the
[Open Database Licence](https://www.openstreetmap.org/copyright) (ODbL). The files
in `public/osm/` are a derived database of it and are shared under the same
licence. The game shows "© OpenStreetMap contributors" (linked) on the drive
screen and the map; don't remove it. The files carry geometry, names and a few
tags only, no contributor names.

To fix a wrong street name or add a shop, edit the map at openstreetmap.org (that
helps everyone), then rebuild here.

## Make or refresh Suva

Needs Node 22.18 or newer. Run from the repository folder:

```bash
node tools/osm/fetch.ts --region suva
node tools/osm/build.ts --region suva
```

- `fetch.ts` downloads the region in small cells (0.01°) from the OpenStreetMap
  API (`/api/0.6/map.json`), one request at a time with a pause between them and a
  User-Agent that says what this is. Every cell is saved in `tools/osm/.cache/suva/`
  (git-ignored), so running it again only downloads what's missing. To get newer
  data, delete the cache folder first. Behind a proxy, run it with
  `NODE_USE_ENV_PROXY=1`.
- `build.ts` turns the cells into `public/osm/suva/`: an index, the coastline and
  big parks and water, a road overview, a searchable list of streets and places,
  and one small file per 1 km tile (roads, buildings, areas, places). It prints the
  sizes (Suva is about 2.5 MB, 0.8 MB when gzipped) and the counts.
- Rebuilding from the same cells gives the same files.

Then check and look:

```bash
npm run test:tools   # the converter, on made-up data
npm run test:game    # includes the shipped files: counts, names, spots
npm run dev          # open /noqublox/ and press "Drive around Suva"
```

## What the files hold

| File | What |
|---|---|
| `index.json` | The region: origin, bounds, tile list, start point, when it was made, when OpenStreetMap's newest edit in it was, counts. |
| `base.json` | Land (from the coastline), big water, parks, named places (suburbs). |
| `overview.json` | Main roads and every named road, simplified, for the zoomed-out map. |
| `places.json` | Every named street and every named place of interest, for search and the places-to-stay list. |
| `t_<i>_<j>.json` | One 1 km tile: roads (with names), buildings, areas, waterways, places. Decimetre numbers, each point measured from the one before. |

Metres are measured from the region's origin: x east, z south, like the game.
The format is described in `src/game/suva/format.ts`.

## Adding another region (Viti Levu)

1. Add it to `regions.ts` (id, name, west/south/east/north box, origin, start
   street).
2. For a city, the same two commands work with `--region <id>`.
3. **For all of Viti Levu, don't use the API.** It is meant for small areas and is
   slow and unfriendly for an island-sized box. Use an OpenStreetMap extract
   instead: download a Fiji extract (for example from
   [Geofabrik](https://download.geofabrik.de/australia-oceania/fiji.html)), cut it
   to the box with a tool such as `osmium extract`, convert it to JSON elements
   (`osmium export` / `osmium cat -f json`) in the shape `convert.ts` takes
   (`OsmElement`: nodes and ways with their tags), and feed those to `convert()`
   from a small script like `build.ts`. The converter handles a coastline that
   ends exactly on the box's edge, which is what a cut extract gives.
4. The browser loads only the tiles near the car, so a bigger region costs
   download only where people drive. The overview and base files grow with the
   region; check their sizes before publishing.

> Status: only Suva has been built so far. The sandbox this was made in could
> reach the OpenStreetMap API but not Overpass or Geofabrik, so the Viti Levu
> extract has not been tried.

## Known limits

- OpenStreetMap has no heights for the ground, so the 3D world is flat.
- Building heights are only there where mappers added them; the rest get a
  height from the kind of building.
- A name that isn't in OpenStreetMap (for example "Sardar Complex") can't appear
  from it; add it there, or as a spot in `src/game/suva/spots.ts`.
