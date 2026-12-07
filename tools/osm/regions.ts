// The places the Noqublox map covers. Each region is a box on the OpenStreetMap
// (west, south, east, north in degrees) and a point everything is measured from.
//
// To add a region (Viti Levu, say): add it here, then run
//   node tools/osm/fetch.ts --region <id>   and   node tools/osm/build.ts --region <id>
// The live OpenStreetMap API is fine for a city; for all of Viti Levu use an
// OpenStreetMap extract instead (see tools/osm/README.md).

export interface Region {
  id: string;
  name: string;
  /** west, south, east, north (degrees). */
  bbox: [number, number, number, number];
  /** Metres are measured from here: x to the east, z to the south (like the game). */
  origin: { lat: number; lon: number };
  /** Where a driver starts (a road name that exists in the data, and a fallback point). */
  start: { street: string; lat: number; lon: number };
}

export const REGIONS: Record<string, Region> = {
  suva: {
    id: 'suva',
    name: 'Suva',
    // Lami and Tamavua in the west and north-west, the Suva peninsula and Suva Point in the south,
    // Laucala Bay and USP in the east, Samabula and Raiwai in the north.
    bbox: [178.385, -18.185, 178.505, -18.095],
    origin: { lat: -18.14, lon: 178.445 },
    start: { street: 'McFarlane Road', lat: -18.1388, lon: 178.4455 },
  },
};
