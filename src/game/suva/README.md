# Drive Suva (Noqublox)

A drivable 3D map of Suva built from OpenStreetMap, with street names, a map and
search, a list of places to stay, the latest photos of the Sardar Complex side
street, **Monsta Autocare**, a car wash you can drive into and start washing, and
**buses** you can drive (the Nasese bus, the Vatuwaqa bus, Shore Buses, Wainibokasi
and the Sunbeam coach) with a **bus bay** at Monsta Autocare where a bus gets a new
paint job.

Open it from the Noqublox page: **🚗 Drive around Suva**, **🧽 Monsta Autocare car
wash** to start at the car wash, or **🚌 Drive the Nasese bus** to start in the green
bus at the bus bay. That is the separate Drive Suva screen (loaded only when opened, its
own JavaScript chunk). **Suva is also part of the Raiwai world itself:** in **🏘️ Explore
the neighbourhood**, walk or drive out of the west end of McFarlane Road and you carry on
down the real one, into the real Suva, with the same character and controls and no loading
screen (see "Raiwai and Suva are one world" below). The car wash, the bus bay, the big
map's search and the places-to-stay list are still only on the separate screen for now.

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
  The way in and the lane are wide: the lane between the canopy posts is 6.7 m clear
  and the canopy is 4.8 m up, for a bus up to 15 m long, 2.6 m wide and 3.8 m high (the
  local bus is 10.6 m, the coach 12.2 m; 15 m is the size the bay was designed for, not
  a legal limit). The buildings on the way in from Burerua Street are left off the map.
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
| `raiwaiPlace.ts` | Where the hand-built Raiwai sits on the real map, pure: the turn and shift (`ANCHOR`, `ANGLE_DEG`), converting between the two, the hand-built map's edge as a ring, and the real road drawn out of the west end. Used by the Noqublox engine. |
| `raiwaiLink.ts` | The older hand-over between the separate Drive Suva screen and Raiwai, pure: where the join is on the real McFarlane Road, which gate you come out of, where you start on either side. |
| `raiwaiGateModel.ts` | The green RAIWAI gate over McFarlane Road at the join. |
| `BusPanels.tsx` | The vehicle picker and the paint panel (with a preview). |
| `spots.ts` | The hand-picked places and the photo/video list. **The file to edit for new content.** |
| `mapDraw.ts`, `SuvaMap.tsx` | The map (minimap and full map, drawn on a canvas from the same files), search, places to stay. |
| `search.ts` | Searching streets and places by name. |
| `SuvaDrive.tsx` | The screen: HUD, controls, panels, photos. |

The map files are in `public/osm/suva/`, made by `tools/osm/` (see its README for
the licence, how to refresh them, and how Viti Levu would be added).
The tests are `tests/house/suva.test.ts`, `tests/house/buses.test.ts`,
`tests/house/raiwaiPlace.test.ts`, `tests/house/raiwaiLink.test.ts` and `tests/tools/osm.test.ts`.

## Raiwai and Suva are one world

**Is Raiwai inside Suva?** Yes: OpenStreetMap lists Raiwai as a suburb of Suva and
puts McFarlane Road in it ("McFarlane Road, Raiwai, Suva").

**Most of the map's buildings made way for build plots (Dec 2026).** In Explore mode only
the buildings OpenStreetMap gives a name (about 430 of 26,800: banks, malls, hotels,
schools, churches…) are drawn and solid (`SuvaWorld.keep`). The roads, signs and places
are all still there. In their place stand 24 build plots by the roads, spread from
McFarlane Road to the city centre (`../house/suvaPlots.ts`, picked by
`tools/osm/suva-plots.ts`), where players build by typing or by sending a photo of a
house or shop. The separate Drive Suva screen still shows every building.

**One scene.** In Explore mode the Noqublox engine (`../house/engine.ts`) streams this
map's OpenStreetMap tiles (`world.ts`, the same code as Drive Suva) into the hand-built
Raiwai scene. You walk, drive the blue car or the Nasese bus with the same keys and the
same character as in Raiwai. Real buildings are solid (you slide along them and cars stop
at them), the HUD names the street and suburb you're on, and the corner map (and the big
one, **M**) turns into the OpenStreetMap map of Suva while you're out there.

**Where Raiwai sits.** The hand-built Raiwai was modelled from drone photos, not surveyed:
it has no latitude and longitude, its McFarlane Road is 278 m long and straight, and
OpenStreetMap's is about 730 m long and bends. So it is **put onto** the real map
(`raiwaiPlace.ts`): a rigid placement, a turn and a shift with no stretching, that puts
both ends of the hand-built road on the real McFarlane Road, 278 m apart along it.
`ANCHOR` and `ANGLE_DEG` are the one place along the real road where that works and the
real road past the west end stays closest to the hand-built road's line (within 3.3 m for
90 m), so the way out is straight on. That is a choice, not a survey; the tests check that
both ends are on the real road (within 1.5 m).

- **Inside the hand-built map's edge** (`WORLD_EDGE` in `layout.ts`) nothing from
  OpenStreetMap is drawn or solid: Raiwai is there instead (its buildings, its terrain,
  the hills and the sea). OpenStreetMap buildings inside it are left out, its street
  signs and name tags are hidden, and the real road past the west end is drawn (`ROAD_OUT`)
  up to the edge.
- **Beyond the edge** the real map is: flat ground at the road's level (OpenStreetMap has
  no heights), its buildings, roads, parks and water, streamed in about a kilometre
  round you. The made-up hills and open sea only show until the real map has loaded.
- **In and out on any side** (Dec 2026): no wall on the edge. `raiwaiPlace.ts` `roadsIn` carries the real roads
  on inside until something is in the way; `NEAR_HOUSES` keeps every real house round the edge. The engine gives
  `SuvaWorld` Raiwai's lawn (`lawn`), which also makes the ground and roads take the light and the houses brick.
- **Other players:** the shared-world server (`workers/neighbourhood`) used to clamp
  positions to the Raiwai map; it now allows `WORLD_REACH` (15 km) so friends can follow
  you out into Suva. It must be redeployed (its action runs on merge to main).
- **Phones:** the real map streams a smaller area (700 m instead of 900 m).

On the separate Drive Suva screen the green **RAIWAI gate** and the `raiwaiLink.ts` hand-over
(drive into the gate and the page swaps to Raiwai) still work. The other direction no longer
exists: leaving Raiwai by its west end now carries on in the one world, not on that screen.
The screen goes when its car wash, bus bay, map search and places to stay are moved across.

## Be honest about what this is

- **Flat.** OpenStreetMap has no ground heights, so there are no hills to walk or drive on.
  The mountains on the skyline are real, though: `house/skyline.ts`, made by `tools/terrain/skyline.py` from open
  height data (Terrain Tiles on AWS; SRTM data courtesy of the U.S. Geological Survey), drawn 2.2 times taller than they
  look from Raiwai so they show over the roofs.
- **Monsta Autocare and Sardar Complex are placed from the owner's Google Maps
  screenshots**: the satellite picture was lined up with OpenStreetMap's roads and
  buildings using its 10 m scale bar (about 3 m out where it was checked), so the pins
  are still marked "about here". Sardar Complex is on Burerua Street at the Grantham
  Road corner. The Damodar City pin is not placed by eye: it is the middle of
  OpenStreetMap's own "Damodar Car Park" area (the photo there is of that car park).
  There is no Garden City pin here: the OpenStreetMap files in `public/osm/suva/` have
  no place by that name, so nothing here can say where it is. The car wash model is made from the drone photos, not
  surveyed; the bus bay and its canopy are **not in any photo**, they are a design for the
  yard's east side. Send an exact position (a Google Maps pin) and it can be moved.
  Burerua Girls Hostel is on Google Maps but not in OpenStreetMap, so it is not on the map.
- **"Sardar Complex" isn't in OpenStreetMap by name**, so it appears as a spot
  and not as a searchable place.
- **Only Suva** is built. Viti Levu needs an OpenStreetMap extract (see
  `tools/osm/README.md`).
- The car wash is in this Suva drive only, **not** in the hand-built Raiwai world (that
  world has Damodar City where its land would be). The green Nasese bus **is** in Raiwai
  now and drivable there (pose number 7 in the shared world: **the neighbourhood server
  has to be redeployed** or other players will see you standing instead of driving it).
  The brick cars, the van and the cars parked on McFarlane Road were moved a little to
  make room for the bus to drive the whole road.
- **The buses are LvTS's own brick-style models**, 10.6 m (local) and 12.2 m (coach), made
  to look like the buses in the photos, not copies of them. Their paint schemes
  (colours, stripes, lettering) were redrawn by hand from the photos and skin templates
  the owner sent; no photo or skin file is used or shipped. The names on them (Nasese
  Buses, Central Transport Co Ltd, Shore Buses, Sunbeam, Wainibokasi Bus) are real
  companies', and the photos and skin artwork are other people's work. **The owner says all
  the bus companies agreed to their names, logos and colours being shown** (that was
  told to me in chat, not seen in writing here). **The number plates are invented,** in the
  Fiji format the owner gave (two letters, a space and three digits, like PC 236, HA 986,
  JK 888): **MV 248** on the Nasese bus is the owner's choice ("any"); the rest (FG 417,
  KR 530, BW 762, RD 195, and LV 001 on a visitor's own bus) are ones I picked because the
  owner said to give any. None was read off a photo, so one could match a real vehicle by
  chance. To use a real plate, change the last argument of that bus's `P(...)` line in
  `LIVERIES` in `buses.ts`.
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
