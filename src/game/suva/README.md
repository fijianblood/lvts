# Drive Suva (Noqublox)

A drivable 3D map of Suva built from OpenStreetMap, with street names, a map and
search, a list of places to stay, the latest photos of the Sardar Complex side
street, **Monsta Autocare**, a car wash you can drive into and start washing, and
**buses** you can drive (the Nasese bus, the Vatuwaqa bus, Shore Buses, Wainibokasi
and the Sunbeam coach) with a **bus bay** at Monsta Autocare where a bus gets a new
paint job.

Open it from the Noqublox page: **🚗 Drive around Suva**, **🧽 Monsta Autocare car
wash** to start at the car wash, or **🚌 Drive the Nasese bus** to start in the green
bus at the bus bay. It is a separate screen from the hand-built Raiwai world and is
loaded only when opened (its own JavaScript chunk).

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
- **Vehicles (the 🚗/🚌 button, or B):** the brick car or one of five buses. Buses are
  longer, slower to get going and wide on the corners; Shift speeds them up too.
- **The car wash:** drive into the free middle bay, stop straight, press **E**
  (or tap), pick a job, and watch. Four jobs from the shop's sign: General
  washing, Body polishing, Interior cleaning, Engine cleaning. The car gets
  dusty as you drive (more off the road); a wash cleans it.
- **The bus bay:** in a bus, drive in under the steel canopy with the BUS BAY sign
  (nose toward the shed), stop with the middle of the bus over the line on the floor.
  The panel tells you what is missing while you line up (straighten, move to the
  middle, roll forward or back, stop). Press **E** (or tap 🎨): pick one of the five
  schemes, or **Make my own** (a pattern, four colours, the name along the sides, the
  front board and the plate). A paint gantry then rolls along the bus nose to tail: it
  sands, sprays the base coat, paints the stripes and lettering, then clear-coats. A
  stopped job (Esc or E) leaves the bus as it was. Your paint is kept while the page is
  open, not after.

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

To move Monsta Autocare, change its `lat`, `lon` and `facing` in `SPOTS` (the bus bay
moves with it).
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
| `buses.ts` | The buses, pure: the two bodies (local bus, coach) and their handling, the five colour schemes, cleaning what a visitor types into a paint, the list of vehicles, the bus bay's rules (is the bus on the mark) and the paint job's timing. |
| `busLivery.ts` | Draws a paint (the two sides, the front, the back) on canvases, in metres on the bus, so a coach and a local bus both come out right. |
| `busModel.ts` | The 3D bus (brick style: studded roof, rounded blocks, wheels that roll and steer, brake lights), dirt, and the paint sweep from nose to tail. |
| `busBayModel.ts` | The bus bay's canopy, painted lane and sign, and the rail-mounted paint gantry with its spray. |
| `BusPanels.tsx` | The vehicle picker and the paint panel (with a preview). |
| `spots.ts` | The hand-picked places and the photo/video list. **The file to edit for new content.** |
| `mapDraw.ts`, `SuvaMap.tsx` | The map (minimap and full map, drawn on a canvas from the same files), search, places to stay. |
| `search.ts` | Searching streets and places by name. |
| `SuvaDrive.tsx` | The screen: HUD, controls, panels, photos. |

The map files are in `public/osm/suva/`, made by `tools/osm/` (see its README for
the licence, how to refresh them, and how Viti Levu would be added).
The tests are `tests/house/suva.test.ts`, `tests/house/buses.test.ts` and
`tests/tools/osm.test.ts`.

## Be honest about what this is

- **Flat.** OpenStreetMap has no ground heights, so there are no hills.
- **Monsta Autocare and Sardar Complex are placed from the owner's Google Maps
  screenshots**: the satellite picture was lined up with OpenStreetMap's roads and
  buildings using its 10 m scale bar (about 3 m out where it was checked), so the pins
  are still marked "about here". Sardar Complex is on Burerua Street at the Grantham
  Road corner; Garden City is at the Carpenter Street corner, and its pin is
  OpenStreetMap's own point. The car wash model is made from the drone photos, not
  surveyed; the bus bay and its canopy are **not in any photo**, they are a design for the
  yard's east side. Send an exact position (a Google Maps pin) and it can be moved.
  Burerua Girls Hostel is on Google Maps but not in OpenStreetMap, so it is not on the map.
- **"Sardar Complex" isn't in OpenStreetMap by name**, so it appears as a spot
  and not as a searchable place.
- **Only Suva** is built. Viti Levu needs an OpenStreetMap extract (see
  `tools/osm/README.md`).
- The car wash and the buses are in this Suva drive, **not** in the hand-built Raiwai
  world: the hand-built world has Damodar City where the car wash's land would be, and
  the vehicles there are tied to the shared server's pose numbers (a bus would need that
  list made longer on the server first). The green Nasese bus parked in Raiwai is still
  only a prop.
- **The buses are LvTS's own brick-style models**, 10.6 m (local) and 12.2 m (coach), made
  to look like the buses in the photos, not copies of them. Their paint schemes
  (colours, stripes, lettering) were redrawn by hand from the photos and skin templates
  the owner sent; no photo or skin file is used or shipped. The names on them (Nasese
  Buses, Central Transport Co Ltd, Shore Buses, Sunbeam, Wainibokasi Bus) are real
  companies', and the photos and skin artwork are other people's work: **check that the
  companies are happy to be shown before this goes live.** The number plates are made up.
- **The "Vatuwaqa bus" is named from the owner's message;** the lettering drawn on it is
  "Central Transport Co Ltd", as seen in the photo, and the front board says VATUWAQA.
- **Lining up takes a little driving.** Burerua Street bends past the yard's red tent, and
  a long bus needs a wide swing to line up with the bus bay from there. In a test with a
  simple scripted driver (not a person), both the Nasese bus and the Sunbeam coach lined
  up and stopped on the mark from 2 of the 4 start points tried; from the one next to the
  tent the coach got stuck on it and the Nasese bus arrived crooked, and one start point
  faced away from the bay. Reversing and trying again works, and **🧽 Monsta Autocare**
  or **🚌 Drive the Nasese bus** on the start card (or the map's "Drive there") start the
  bus lined up just outside the entrance.
- Street names and everything else on the map are as good as OpenStreetMap is
  today, and show "© OpenStreetMap contributors".

## Credits

- Map data © OpenStreetMap contributors (ODbL), shown on screen.
- The idea of a city bus and a coach whose body is a recolourable paint part, with its
  own lights, came from looking at
  [rogelgarcia/bus_simulator](https://github.com/rogelgarcia/bus_simulator) (MIT licence,
  © 2026 Rogel Garcia). That repository ships no 3D bus models, and none of its code,
  models or numbers is used here.
