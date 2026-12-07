# Drive Suva (Noqublox)

A drivable 3D map of Suva built from OpenStreetMap, with street names, a map and
search, a list of places to stay, the latest photos of the Sardar Complex side
street, and **Monsta Autocare**, a car wash you can drive into and start washing.

Open it from the Noqublox page: **🚗 Drive around Suva**, or **🧽 Monsta Autocare
car wash** to start at the car wash. It is a separate screen from the hand-built
Raiwai world and is loaded only when opened (its own JavaScript chunk).

## For visitors

- **Drive:** W A S D or the arrows, **Shift** to go faster, **Space** to brake,
  **V** for a view from above, **R** to start over, **Esc** to leave. On a phone,
  the on-screen pad.
- The green sign (top left) is the street you're on, from OpenStreetMap, with the
  suburb under it. Street names also stand on signs at the roadside.
- **🗺️ / M:** the whole of Suva. Drag to move, pinch or wheel to zoom, search a
  street or a place, tap the map to drop a pin and **Drive here**.
- **🛏️:** places to stay in Suva (hotels, hostels, guest houses...), nearest
  first, with **Show on map**, **Drive there** and the place's website when
  OpenStreetMap has one.
- **🖼️ / G:** photos (and videos) of the places on the map.
- **The car wash:** drive into the free middle bay, stop straight, press **E**
  (or tap), pick a job, and watch. Four jobs from the shop's sign: General
  washing, Body polishing, Interior cleaning, Engine cleaning. The car gets
  dusty as you drive (more off the road); a wash cleans it.

## For the owner: adding new photos and videos

1. Put the file in `public/suva/media/`. For photos: JPEG, about 1280 px on the
   long side, with the location data (EXIF) taken out (a test checks this).
   Use a **new file name** for a new picture: the browser keeps images for a
   while, so reusing a name can show the old one.
2. Add a line at the top of `MEDIA` in `spots.ts` (id, `kind: 'photo'` or
   `'video'`, file, spot, title, caption, optionally `taken: 'YYYY-MM-DD'`; a
   video can have a `poster` still).
3. For a new place, add it to `SPOTS` (lat, lon, name, a line about it). Add
   `approx: true` if the pin was placed by eye; the map then says "about here".
4. `npm run test:game` checks that the files exist and belong to a place.

To move Monsta Autocare, change its `lat`, `lon` and `facing` in `SPOTS`.
`lat`/`lon` is the point on the shed's front edge the lot is measured from (about its middle); `facing` is the way a car
points as it drives into the bays (radians, 0 = north, π/2 = east, clockwise), so
the shed is that way from the yard. Any real building in OpenStreetMap that
overlaps the lot is left out of the 3D world.

## How it works

| File | What it is |
|---|---|
| `format.ts` | The map file format and its constants (road classes, widths, kinds), shared by the build tool, the game and the tests. |
| `geo.ts` | Latitude/longitude to metres (x east, z south from the region's origin), areas, point in shape, line clipping and simplifying. |
| `osmTags.ts` | What OpenStreetMap tags mean: road class and width, building kind and height, places to stay, websites. |
| `data.ts` | Loads the files, answers "which named road is this", "is this land", "what's near". No three.js. |
| `collider.ts` | Every building is solid: a grid, and "how far to push a circle out". |
| `world.ts` | The 3D world around the car: roads, buildings, water, parks, signs, beacons for places to stay, built tile by tile as you drive and thrown away behind you. |
| `look.ts` | Colours and materials. |
| `engine.ts` | The car, camera, collisions, the HUD numbers and the wash flow. Reuses the brick cars' handling from `../house/vehicles.ts`. |
| `carWash.ts` | Monsta Autocare's rules, pure: the lot, the bays, what's solid, when a wash can start, the four jobs and what each does to the car. |
| `carWashModel.ts` | Its 3D model (shed, sign, cabin, tent, the cars being washed) and the foam, spray, steam and sparkle. |
| `spots.ts` | The hand-picked places and the photo/video list. **The file to edit for new content.** |
| `mapDraw.ts`, `SuvaMap.tsx` | The map (minimap and full map, drawn on a canvas from the same files), search, places to stay. |
| `search.ts` | Searching streets and places by name. |
| `SuvaDrive.tsx` | The screen: HUD, controls, panels, photos. |

The map files are in `public/osm/suva/`, made by `tools/osm/` (see its README for
the licence, how to refresh them, and how Viti Levu would be added).
The tests are `tests/house/suva.test.ts` and `tests/tools/osm.test.ts`.

## Be honest about what this is

- **Flat.** OpenStreetMap has no ground heights, so there are no hills.
- **Monsta Autocare and Sardar Complex are placed by eye** from the owner's drone
  photos and the OpenStreetMap streets (Sardar Complex is on Burerua Street;
  Garden City is at the Carpenter Street corner, and its pin is OpenStreetMap's
  own point). The car wash model is made from the photos, not surveyed. Send an
  exact position (a Google Maps pin) and it can be moved.
- **"Sardar Complex" isn't in OpenStreetMap by name**, so it appears as a spot
  and not as a searchable place.
- **Only Suva** is built. Viti Levu needs an OpenStreetMap extract (see
  `tools/osm/README.md`).
- The car wash is in this Suva drive, **not** in the hand-built Raiwai world: the
  hand-built world has Damodar City where the car wash's land would be, and the
  vehicles there are tied to the shared server's pose numbers.
- Street names and everything else on the map are as good as OpenStreetMap is
  today, and show "© OpenStreetMap contributors".
