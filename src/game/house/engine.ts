// The Noqublox engine: builds the house, the compound and Raiwai from
// layout.ts, runs the first- or third-person controller against collision.ts
// (with floor heights for slopes and stairs), animates doors, gates, windows,
// collectibles and the family, keeps the clock, and draws the minimap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { softBox } from './softBox.ts';
import { TinyThings, Later, anyInView, awayFrom, seenPast, FURNITURE_FAR, type Span } from './farOff.ts';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CinematicSky, FILM, lightDir } from './sky.ts';
import {
  C, ROOMS, WALLS, DOORS, WINDOWS, PROPS, COLLECTIBLES, GOLDEN_SPOTS, SPAWN, EXPLORE_SPAWN, EXIT_ZONE, POSTER, PROMO_SPOTS, SEATS, SWINGS, TREEHUT, EHOUSE,
  BARRIERS, TREES, NEIGHBOURS, RAMPS, NPC_SPOTS, BACK_Y, ROAD_Y, GROUND_BREAKS, PARKED, MCFARLANE,
  WALL_H, CEIL_H, DOOR_TOP, HOUSE, WORLD_EDGE, CINEMA_SCREEN, beyondEdge, roomAt, roomAtLevel, groundY, groundAt, heightAt, floorAt, PRAYER_MATS,
  EDGE_SLOPE, type GameMode, type WallRun, type Prim, type Door, type HingedDoor, type WindowSpec, type Room, type XYZ, type Barrier, type NpcSpot,
} from './layout.ts';
import { buildStaticWorld, buildCameraWorld, doorOBB, bodyOBB, moveAndSlide, circleHitsOBB, blocked, resolve, runsInto, supportAt, airStep, jumpSpeed, JUMP, JUMP_ROAM, BOUNCE, SLIDE_SPEED, rebound, type OBB, type StaticWorld } from './collision.ts';
import { CHARACTERS, characterById, firstName, type Character, type CharacterId, type Look } from './characters.ts';
import { buildFigure, animate, applyPose, blendPose, bakeStatic, bakeMoving, onePiece, type Rig } from './figures.ts';
import { SALAH, SALAH_SECS, LINE_UP, PEWS, CHURCH_AREA, CHURCH_PEWS, salahAt, worshipPoseNumber, worshipPoseOf, type WorshipPose } from './worship.ts';
import { QIBLA_BEARING, QIBLA_YAW, bearingOfYaw, turnToQibla, compassPoint } from './qibla.ts';
import { dressFigure, dressCar } from './dressUp.ts';
import { loadWardrobe } from './starShop.ts';
import type { Say } from './talk.ts';
import { ChoreSystem, type ChoreCallbacks, type ChoreFocus } from './choreSystem.ts';
import { PLACES } from './chores.ts';
import { SHOP_SPOTS, SHOP_LINE, VISITOR_SPOTS, visitorYaw, shopBox, visitorCharacter, type ShopSpot, type VisitorCharacter } from './neighbourhood.ts';
import { SHOP_PROMOS, type PromoId } from './promos.ts';
import { Minimap } from './minimap.ts';
import { shopTall } from './shopInsides.ts';
import { Sfx } from './audio.ts';
import { CarRadio } from './radio.ts';
import { turnWanted, easeTurn } from './turning.ts';
import { AutoQuality, LEVELS, saveAuto, savedAuto, savedQuality, saveQuality, type Level, type Quality } from './quality.ts';
import { TREE_BED } from './treehouse.ts';
import { FixIt, GEN_USE, FIX_SECS, FIX_STARS } from './fixit.ts';
import { Animals } from './zoo.ts';
import { PetPals } from './petPals.ts';
import { BEST_STARS, PALS, befriend, heartsFor, isOrder, loadPets, modeAfter, pairKey, petInfo, reply, savePets, understand, type PetInfo, type PetMode, type PetWord } from './pets.ts';
import { ALL_NEW_SHOPS } from './newShops.ts';
import { drawFilm } from './film.ts';
import { SISTER_HOUSE, sisterHouseModel, sisterHousePush } from './sisterHouse.ts';
import * as T from './textures.ts';
import * as R from './raiwai.ts';
import { raiwaiArrival, type Side } from '../suva/raiwaiLink.ts';
import { SuvaWorld } from '../suva/world.ts';
import type { SuvaData } from '../suva/data.ts';
import { drawMap, type MapSpot } from '../suva/mapDraw.ts';
import { frame, groupPlacement, toMap, toRaiwai, vecToRaiwai, worldRing, insideEdge, ROAD_OUT, ROAD_OUT_WIDTH, NEAR_HOUSES, roadsIn, type Frame } from '../suva/raiwaiPlace.ts';
import { skyAt, gameHour, shiftTo, isDiwali, type Sky } from './daynight.ts';
import * as D from './diwali.ts';
import { PLAN, YARD_SIGNS, SIGNS, RAIWAI_TREES, POLE_RUNS, FACE_ANGLE, footprint, houseSpec, rng, type PlanItem } from './raiwaiPlan.ts';
import { tagBricks, setPlasticCoat } from './bricks.ts';
import { glance, VEHICLES, DIMS, MACHINE_KINDS, vehicleModel, nextSpeed, steerFor, drive, bumpers, outline, poseForVehicle, vehicleForPose, rigPose, applyRig, type VehicleModel, type VehicleSpec, type VehicleKind } from './vehicles.ts';
import { RIDE_SEATS, inVehicle, pickSeat, alightSpot } from './rides.ts';
import { vehicleBody, walkerBody } from './crowd.ts';
import { PLOTS, ZONE_Y, PLATE, PLOT_SIZE, PLOT_COUNT, ZONE_PLOT_COUNT, BIG_PLOT_FROM, isBigPlot, bigPlots, plotName, plotSize, CELL, GRID, localBrickBox, toPlot, fromPlot, onPlot, plotMiddle, brickColor, buildObstacles, type Build, type Plot } from './buildZone.ts';
import { placeSuvaPlots } from './suvaBuild.ts';
import { SERVICE, TUNNEL } from '../suva/format.ts';
import { TowerScene, hookRest } from './towerScene.ts';
import { SITE, SITE_Y, CRANE, CRANE_BOX, TIP_BAY, SOIL, GRAVEL, SCOOPS, LOAD_REACH, EMPTY_TOWER, FLOORS_MAX, TOWER, inRect, nearHeap, hookSpot, palletUnder, overTower, swingTo, towerTop, type TowerState } from './towerSite.ts';
import { SUVA_PLOTS } from './suvaPlots.ts';
import { waterAt, sinkAt, inSea, SEA, SEA_CROSSINGS, LAGOONS, BEACH, SWIM_SPEED } from './swim.ts';
import { isFestive, treeUp, TREE, TREE_H, TREE_R, ARCH as XMAS_ARCH, GATE_LIGHTS, PALMS as XMAS_PALMS } from './christmas.ts';
import { AVENUE, KIOSK } from './avenue.ts';
import { BENCH, CONTROLS, DOORWAY, FACTORY, FIELD, FLY, PAD, batteryLeft, flyStep, missing, overPad, type Flight } from './droneField.ts';
import { droneModel, showParts, type DroneModel } from './droneModel.ts';
import { COLUMNS, columnTop, columnRect, START, SPINNER, spinnerAngle, spinnerHits, ARCH, inPool, POOL, GROUND, RIDDLES, RIDDLE_POSTS, POST_BRICKS, RIDDLE_WAIT, shuffleAnswers, fijiDay, riddlesForDay, postRiddle, cleanRiddles, readProgress, HARD_STARS, type Column, type Riddle } from './hopClimb.ts';
/** The beds at home (layout.ts bed()): the kids' two, bedroom 3's and the main bedroom's (x, z of the mattress's middle). */
const BEDS: [number, number, number][] = [[6.95, 0.15, 0], [8.85, 0.15, 0], [9.9, -2.45, 0], [8.0, -6.45, 0], [(TREE_BED.x0 + TREE_BED.x1) / 2, (TREE_BED.z0 + TREE_BED.z1) / 2, TREEHUT.up]];
/** Night: when the beds offer sleep; and the hour you wake up. */
const isNight = (h: number) => h >= 18.75 || h < 5.5;
const WAKE_HOUR = 7;
/** Today's Riddle Hunt on this device: the posts solved and how many riddles each has asked (hopClimb.ts readProgress). */
const RIDDLES_TODAY = 'noqublox-riddles-today';
import { partModel, goldenChip, palm, bushTree, banana, breadfruit, van, paint, tint, joinColours, type Finish, type Detail } from './models.ts';
import { HomeLife } from './homeLife.ts';
import { countdown } from './newYear.ts';
import { electionDays, votingSeason } from './election.ts';
import { ELECTION_HOUSE, EH_H, PANEL, PANEL_SPOTS } from './electionHouse.ts';
import { PARTIES, showLogos, showPhotos } from './parties.ts';
import { HALL_BOARD, HALL, HALL_Y, HALL_H, VOTE_SPOT } from './pollingPlace.ts';
import { switchedRoomAt, thingIndex, MENUS, type Menu, type MenuId, type Outcome } from './homeThings.ts';
import { readOutfits, wearing, type Outfit } from './outfits.ts';

export type GameState = 'intro' | 'playing' | 'paused' | 'won';

export interface RunResult {
  timeMs: number;
  items: number;
  total: number;
  golden: boolean;
  rooms: number;
  totalRooms: number;
  /** Stars earned from chores this game. */
  stars: number;
}

export interface PerkPill { text: string; tone: string; title: string }
export interface TalkStart { player: Character; npc: Character; room: string | null; turn: number }
const SENSE = ['🧊 Cold', '🌤️ Warm', '🔥 Hot', '🔥 Very hot!'];

export interface EngineHud {
  timer: HTMLElement;
  prompt: HTMLElement;
  minimap: HTMLCanvasElement;
}

export interface EngineCallbacks extends ChoreCallbacks {
  onPickup: (info: { name: string; count: number; total: number; golden: boolean }) => void;
  onWin: (result: RunResult) => void;
  onPause: (reason: 'lock-lost' | 'poster' | 'manual') => void;
  onRooms?: (visited: number, total: number) => void;
  onMap?: (expanded: boolean) => void;
  /** Someone in the family (or the cat) said something. */
  /** A conversation starts (you, them, the Golden Chip's room or null, a number to vary the lines) or ends (null). */
  onTalk?: (talk: TalkStart | null) => void;
  /** Something said in passing (the cat). */
  onSay?: (lines: Say[]) => void;
  onView?: (third: boolean) => void;
  /** You walked up to a shop on the street and pressed E. */
  onShop?: (spot: ShopSpot) => void;
  /** Found the hidden reward card in Digicel or Vodafone (promos.ts). */
  onPromo?: (id: PromoId) => void;
  /** A perk's live readout for the HUD (warmer/colder, the Golden Chip's room), or null. */
  onPerk?: (pill: PerkPill | null) => void;
  /** You pressed E at a riddle post: show its riddle (answer with answerRiddle()). */
  onRiddle?: (r: { index: number; q: string; options: string[] }) => void;
  /** How many riddle posts you've solved. */
  onRiddles?: (solved: number, total: number) => void;
  /** Stars were earned, and what for (account.ts sends it to your account). */
  onEarn?: (what: string) => void;
  /** Hop & Climb's clock (null when you're not on the course) and your best time on this device. */
  onHop?: (h: { time: number | null; best: number | null }) => void;
  /** You pressed E in the polling place (pollingPlace.ts). */
  onVote?: () => void;
  /** You pressed E in the Election House (electionHouse.ts): the list of parties. */
  onParties?: () => void;
  /** You pressed E at the drone workbench; and a hard bump shook your drone's propellers loose. */
  onDroneBench?: () => void;
  onDroneBump?: () => void;
  /** You pressed E at the USP Room Finder kiosk. */
  onKiosk?: () => void;
  /** You went to sleep (true) and woke up in the morning (false): the game dims the screen meanwhile. */
  onSleep?: (asleep: boolean) => void;
  /** You pressed E at a Build Zone plot's sign. */
  onBuildPlot?: (plot: number) => void;
  /** You got into (or out of) a site machine or the tower crane: the game shows its work button (Q). */
  onMachine?: (kind: 'excavator' | 'backhoe' | 'dumper' | 'crane' | 'drone' | null) => void;
  /** Noqu Tower: a truckload tipped, or a pallet put on top. The game tells the server (or keeps count itself offline). */
  onTowerWork?: (what: 'deliver' | 'lift') => Promise<{ ok: boolean; tower?: TowerState; error?: string; made?: string }>;
  /** Noqu Tower's count changed (for the HUD). */
  onTower?: (t: TowerState) => void;
  /** You pressed E standing on a plot with a build (inside a house…): add something where you stand. */
  onBuildHere?: (plot: number, parent: Build, at: [number, number]) => void;
  /** Out in the real Suva (past the edge of the hand-built map): the street you're on and the suburb, from OpenStreetMap; null again when you're back in Raiwai. */
  onStreet?: (s: { street: string | null; suburb: string | null } | null) => void;
  /** You got into a vehicle (driving or riding) or out of one. */
  onInCar?: (inCar: boolean) => void;
  /** The radio's station changed (its name, or null for off). */
  onRadio?: (station: string | null) => void;
  /** Home life (homeThings.ts): a menu to pick from (the stove, Noqu Burger's counter), or null to close it. Answer with pickMenu(). */
  onMenu?: (menu: Menu | null) => void;
  /** You're talking to a pet (pets.ts): show its card, or null to close it. Answer with petWord(), petTell() or closePet(). */
  onPet?: (card: PetCard | null) => void;
  /** You opened the wardrobe: show the clothes card (answer with setOutfit()). */
  onClothes?: () => void;
}

/** The pet you're talking to, for its card: the last thing it said, how good friends you are, and who it's friends with. */
export interface PetCard { index: number; info: PetInfo; line: string; hearts: number; mode: PetMode; friends: string[]; /** How many pets are out with you. */ out: number }

export interface EngineOptions { touch: boolean; baseUrl: string }

const REACH = 1.8;
/** How close you have to be to a hidden reward card to pick it up. */
const PROMO_REACH = 1.5;
/**
 * How you're posed, as friends see it in the shared world: standing (or
 * walking), sitting on a seat, sitting on the ground (or going down the slide),
 * or on a swing.
 */
export const Pose = { stand: 0, seat: 1, floor: 2, swing: 3 } as const;
/** Only for the engine's own bookkeeping (never sent): riding along as a passenger. */
const RIDING = 100;
/** How far back the camera stands while you pray, so you see your figure (m). */
const PRAY_CAM = 3.8;
/** Eye height in each praying position, as a share of standing (first person, if you switch to it while praying). */
const PRAY_EYE: Record<WorshipPose, number> = { pray: 0.6, takbir: 1, qiyam: 1, itidal: 1, ruku: 0.62, sujood: 0.28, jalsa: 0.55, salamR: 0.55, salamL: 0.55, dua: 0.55 };
// 4 and up: driving one of the vehicles (vehicles.ts, poseForVehicle)
/** Sitting on a swing: the height of the seat below the hips (as on a bench), and how far you can swing (radians). */
const SWING_SEAT = 0.45;
const SWING_MAX = 0.95;
/** How long a swing takes to swing there and back, from its rope's length (a pendulum). */
const swingRate = (rope: number) => Math.sqrt(JUMP.gravity / rope) * 0.75;
/** The slide under you, if you're on one: the way down it (a unit vector). */
function slideAt(x: number, z: number, feet: number): [number, number] | null {
  for (const r of RAMPS) {
    if (!r.slide || x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
    if (Math.abs(heightAt(x, z) - feet) > 0.5) continue;
    return r.axis === 'x' ? [r.y1 < r.y0 ? 1 : -1, 0] : [0, r.y1 < r.y0 ? 1 : -1];
  }
  return null;
}
const PICKUP = 0.85;
const LOOK = 0.0022;
/** One mouse event never turns you more than this many pixels' worth: some browsers (Chrome on Linux especially) now and then report a huge jump. */
const LOOK_SPIKE = 140;
/** How quickly the view catches up with the mouse (s): small enough to feel direct, enough to take the judder out. */
const LOOK_EASE = 0.045;
/** A thumb on glass reports in bigger, less even steps than a mouse, so it gets a little more. */
const TOUCH_EASE = 0.07;
/** The mouse settings, kept on this device: lock the mouse to look (like a shooter game) or keep it free and drag to look; and how fast. */
const MOUSE_PREFS = 'noqublox-mouse';
export type LookSpeed = 'slow' | 'normal' | 'fast';
const SPEEDS: Record<LookSpeed, number> = { slow: 0.6, normal: 1, fast: 1.5 };
const AREAS = ROOMS.filter((r) => r.area);
/** Signs drawn in code (Garden City, Damodar City), by the name their props give in `tex`. */
const NAMED_TEX: Record<string, () => THREE.Texture> = {
  gcsign: T.gardenCitySign, gcboard: T.gardenCityBoard, gcbanner: T.comingSoonBanner, gcbuild: T.constructionSign,
  ...Object.fromEntries(SHOP_PROMOS.map((p) => [`promo-${p.id}`, () => T.promoBoard(p)])),
  lomasign: T.lomaSign, lomacastle: T.lomaCastleBanner, lomaslide: T.lomaSlideSign,
  ...Object.fromEntries(ALL_NEW_SHOPS.map((n) => [`ns-${n.id}`, () => T.shopNameSign(n.name, n.sub, n.bg, n.fg)])),
  gcsoon: () => T.shopComingSoon('Garden City'), gcup: () => T.floorSign('FIRST FLOOR', 'Up the stairs', 1), gcdown: () => T.floorSign('WAY OUT', 'Down the stairs', -1), dcsoon: () => T.shopComingSoon('Damodar City'), dcname: T.damodarCitySign,
};
const DEFAULT_SIGHT = 5.5;
/** Feet this far above the floor count as up on something (walking down stairs your feet trail the steps by a few cm). */
const LIFTED = 0.15;

// ── geometry helpers ────────────────────────────────────────────────────────
type Buckets = Map<string, THREE.BufferGeometry[]>;
/** Scenery is joined in patches this big (m), so the ones out of view can be skipped. */
const PATCH = 48;
/** People further than this are too small to see: they aren't drawn. */
const PEOPLE_FAR = 60;
/** Vehicles further than this are drawn as one simple piece. */
const CAR_FAR = 45;
/** A shop's logo is fetched when you're this near (m). */
const LOGO_NEAR = 70;
/** People in the house, seen from outside: only through a window or a door, so sooner. */
const INDOORS_FAR = 13;
/** The house without a hand's width along its outside walls. */
const HOUSE_IN = { x0: HOUSE.x0 + 0.2, x1: HOUSE.x1 - 0.2, z0: HOUSE.z0 + 0.2, z1: HOUSE.z1 - 0.2 };
const inHouse = (x: number, z: number) => x > HOUSE.x0 && x < HOUSE.x1 && z > HOUSE.z0 && z < HOUSE.z1 && roomAt(x, z)?.id !== 'veranda';

function boxGeo(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const g = new THREE.BoxGeometry(Math.max(1e-3, x1 - x0), Math.max(1e-3, y1 - y0), Math.max(1e-3, z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** Preview only: turn a ?time= value (night, dusk, 18:30 ...) into a local hour, or undefined to use the real clock. */
/** The colour of a clear night with the moon up, outdoors. */
const MOONLIT = new THREE.Color('#8fa6d8');

function parseTimeParam(v: string | null): number | undefined {
  if (!v) return undefined;
  const named: Record<string, number> = { night: 22, midnight: 0, day: 12, noon: 12, dawn: 6.3, sunrise: 6.3, dusk: 18.5, sunset: 18.5, evening: 19.5 };
  if (v in named) return named[v];
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(v);
  if (m) { const h = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0); return h >= 0 && h < 24 ? h : undefined; }
  return undefined;
}

/** Furniture: a box with softly rounded edges that catch the light (thin parts stay sharp). */
function furnBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const min = Math.min(w, h, d);
  if (min < 0.04) return boxGeo(x0, y0, z0, x1, y1, z1);
  const g = softBox(w, h, d, Math.min(0.022, min * 0.18));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** What each colour in the house is made of: its sheen, and wood grain, fabric weave or plaster. */
const WOOD = { finish: 'satin', detail: 'wood' } as const;
const FABRIC = { finish: 'cloth', detail: 'fabric' } as const;
const PLASTER = { finish: 'matte', detail: 'plaster' } as const;
const SURFACES: Record<string, { finish: Finish; detail?: Detail }> = {
  [C.doorWood]: WOOD, [C.frameWood]: WOOD, [C.darkWood]: WOOD, [C.counter]: WOOD, [C.oak]: WOOD,
  [C.sofa]: FABRIC, [C.sofa2]: FABRIC, [C.greyChair]: FABRIC, [C.sheetBeige]: FABRIC, [C.sheetWhite]: FABRIC, [C.quilt]: FABRIC,
  [C.wall]: PLASTER, [C.wallOut]: PLASTER, [C.plaster]: PLASTER,
  [C.steel]: { finish: 'metal' }, [C.fridge]: { finish: 'gloss' }, [C.black]: { finish: 'satin' },
  [C.stepTile]: { finish: 'matte' }, [C.tile]: { finish: 'matte' },
};
const hsl = { h: 0, s: 0, l: 0 };
function surfaceFor(color: string): { finish: Finish; detail?: Detail } {
  const known = SURFACES[color.toLowerCase()];
  if (known) return known;
  // other browns are wooden furniture
  new THREE.Color(color).getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.h > 0.03 && hsl.h < 0.12 && hsl.s > 0.25 && hsl.l > 0.12 && hsl.l < 0.6) return WOOD;
  return { finish: 'matte' };
}

function push(b: Buckets, key: string, g: THREE.BufferGeometry, brick = true) {
  // merging needs every piece alike: unindexed (rounded boxes come that way), with position, normal and uv (roof shapes come without some)
  if (g.index) g = g.toNonIndexed();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  // walls and other big pieces are drawn as bricks (bricks.ts); small things and trees stay smooth
  tagBricks(g, brick);
  const list = b.get(key);
  if (list) list.push(g); else b.set(key, [g]);
}

/** A horizontal rectangle whose UVs follow world x/z, so neighbouring floors tile seamlessly. */
function worldPlane(x0: number, z0: number, x1: number, z1: number, y: number, tile: number, down = false) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  g.rotateX(down ? Math.PI / 2 : -Math.PI / 2);
  g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tile, -pos.getZ(i) / tile);
  uv.needsUpdate = true;
  return g;
}

/**
 * A horizontal strip whose height follows the ground (groundY), split at the
 * slope's break lines so it lies exactly on the terrain.
 */
function groundStrip(x0: number, z0: number, x1: number, z1: number, lift: number, tile: number): THREE.BufferGeometry[] {
  const cuts = [z0, ...GROUND_BREAKS.filter((z) => z > z0 && z < z1), z1];
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const g = worldPlane(x0, cuts[i], x1, cuts[i + 1], 0, tile);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) pos.setY(k, groundAt(pos.getX(k), pos.getZ(k)) + lift);
    pos.needsUpdate = true;
    g.computeVertexNormals();
    out.push(g);
  }
  return out;
}

/**
 * The ground of the hand-built map: a grid whose rows land on every slope break, out to the edge of the map (WORLD_EDGE);
 * past that is the real Suva, drawn flat at the road's level, which the ground here has eased down to by the edge (groundAt).
 */
function terrain(): THREE.BufferGeometry {
  // rows and columns land where the ground starts easing down to the edge, too
  const e = WORLD_EDGE;
  const xs: number[] = [e.x0];
  for (let x = e.x0 + 5; x < e.x1; x += 5) { if (x - 5 < e.x0 + EDGE_SLOPE && x > e.x0 + EDGE_SLOPE) xs.push(e.x0 + EDGE_SLOPE); if (x - 5 < e.x1 - EDGE_SLOPE && x > e.x1 - EDGE_SLOPE) xs.push(e.x1 - EDGE_SLOPE); xs.push(x); }
  xs.push(e.x1);
  const zs = new Set<number>([...GROUND_BREAKS, e.z0, e.z0 + EDGE_SLOPE, 180, 220, SHORE]);
  for (let z = -130; z <= 150; z += 2.5) zs.add(z);
  // cut into the bank for the polling place's floor (a hair inside its walls, so the ground outside stays as it is)
  const H = HALL, hair = 0.02;
  xs.push(H.x0, H.x0 + hair, H.x1 - hair, H.x1);
  xs.sort((a, b) => a - b);
  for (const z of [H.z0, H.z0 + hair, H.z1 - hair, H.z1]) zs.add(z);
  const cut = (x: number, z: number) => x > H.x0 + hair / 2 && x < H.x1 - hair / 2 && z > H.z0 + hair / 2 && z < H.z1 - hair / 2;
  const zl = [...zs].filter((z) => z >= e.z0 && z <= SHORE).sort((a, b) => a - b);
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (const z of zl) for (const x of xs) { pos.push(x, cut(x, z) ? HALL_Y - 0.1 : groundAt(x, z) - 0.02, z); uv.push(x / 4, -z / 4); }
  const w = xs.length;
  for (let j = 0; j < zl.length - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Where the hand-built ground ends, south of the lagoon: the real Suva carries on from there. */
const SHORE = WORLD_EDGE.z1;

/** A round bar from a to b. */
function tubeGeo(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, Math.max(1e-3, len), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}

/** A gate leaf in its own frame: hinge at the origin, running along +x. */
function gateGeo(width: number, height: number, style: 'grille' | 'bars'): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const f = 0.035;
  parts.push(boxGeo(0.02, 0.05, -f / 2, width - 0.02, 0.05 + f, f / 2), boxGeo(0.02, height - f, -f / 2, width - 0.02, height, f / 2));
  parts.push(boxGeo(0.02, 0.05, -f / 2, 0.02 + f, height, f / 2), boxGeo(width - 0.02 - f, 0.05, -f / 2, width - 0.02, height, f / 2));
  const bars = Math.max(2, Math.round(width / 0.12));
  for (let i = 1; i < bars; i++) {
    const x = 0.02 + ((width - 0.04) * i) / bars;
    parts.push(boxGeo(x - 0.008, 0.05, -0.008, x + 0.008, height, 0.008));
  }
  if (style === 'grille') {
    // scroll rings in a band across the upper half, like the ironwork in the photos
    parts.push(boxGeo(0.02, height * 0.62, -0.01, width - 0.02, height * 0.62 + 0.02, 0.01));
    const n = Math.max(1, Math.round(width / 0.32));
    for (let i = 0; i < n; i++) {
      const ring = new THREE.TorusGeometry(Math.min(0.1, width / n / 2.6), 0.008, 4, 14);
      ring.translate(0.02 + ((width - 0.04) * (i + 0.5)) / n, height * 0.78, 0);
      parts.push(ring);
    }
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

/** Solid wall pieces of a run, in 3D: full-height spans, lintels over doors, and the wall below and above windows. */
function wallBoxes(w: WallRun): [number, number, number, number, number, number][] {
  const out: [number, number, number, number, number, number][] = [];
  const h = w.t / 2;
  const piece = (a: number, b: number, y0: number, y1: number) => {
    if (b - a < 1e-3 || y1 - y0 < 1e-3) return;
    out.push(w.at === 'x' ? [w.line - h, y0, a, w.line + h, y1, b] : [a, y0, w.line - h, b, y1, w.line + h]);
  };
  let cursor = w.from;
  for (const o of [...w.openings].sort((a, b) => a.from - b.from)) {
    piece(cursor, o.from, 0, WALL_H);
    if (o.kind === 'window') { piece(o.from, o.to, 0, o.sill ?? 0.9); piece(o.from, o.to, o.top ?? DOOR_TOP, WALL_H); }
    else piece(o.from, o.to, o.top ?? DOOR_TOP, WALL_H);
    cursor = Math.max(cursor, o.to);
  }
  piece(cursor, w.to, 0, WALL_H);
  return out;
}

/** A box in world space given as along/height/across a wall run. */
function onWall(w: WallRun, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number) {
  return w.at === 'x' ? boxGeo(w.line + n0, y0, a0, w.line + n1, y1, a1) : boxGeo(a0, y0, w.line + n0, a1, y1, w.line + n1);
}

/**
 * Fold a static group into the colour buckets (one draw call per colour instead
 * of one per part). Only plain painted meshes are baked (keeping their finish);
 * anything textured or see-through stays as is.
 */
function bake(group: THREE.Object3D, buckets: Buckets, scene: THREE.Object3D, brick = true) {
  group.updateMatrixWorld(true);
  const keep: THREE.Object3D[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.transparent || mat.map) { keep.push(m); return; }
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const finish = (mat.userData.finish as Finish | undefined) ?? 'matte';
    const key = `#${mat.color.getHexString(THREE.SRGBColorSpace)}${mat.emissive.getHex() ? `|e${mat.emissive.getHexString(THREE.SRGBColorSpace)}` : ''}${finish !== 'matte' ? `|f${finish}` : ''}`;
    push(buckets, key, g, brick);
  });
  for (const k of keep) { k.updateMatrixWorld(true); const c = k.clone(); c.matrix.copy(k.matrixWorld); c.matrixAutoUpdate = false; scene.add(c); }
}

/** Another player in the shared world: their figure, name tag, speech bubble, and where they're heading. */
interface Remote {
  rig: Rig;
  tag: THREE.Sprite;
  bubble?: THREE.Sprite;
  /** Where they are: x, feet height, z, facing, and how they're posed (Pose: 0 when missing). */
  target: number[];
  crawl: boolean;
  pose: number;
  /** The swing they're on (an index into SWINGS), and how far through its swing it is. */
  swing?: number;
  swingT: number;
  phase: number;
  speed: number;
  /** How fast they're going (m/s, as drawn), for stopping a little early for someone coming at speed. */
  vx: number;
  vz: number;
  height: number;
  bubbleUntil: number;
  /** The vehicle they're driving, when they are (and what kind it is). */
  car?: VehicleModel;
  carKind?: VehicleKind;
  /** Their name, for "Ride along in Zane's blue car". */
  name: string;
  /** The last place they drove a vehicle to (x, y, z, facing): where it stays when they get out or go. */
  lastDrive?: [number, number, number, number];
  /** How they look, and themselves as one piece for when they're far off (made the first time it's wanted). */
  look: Look;
  plain?: THREE.Mesh;
  /** Riding as a passenger: the driver's id and the seat; and what their figure is fixed to now. */
  ride?: { d: string; s: number };
  host?: THREE.Object3D;
}

/** A flat picture that always faces the camera, `w` metres wide, drawn on a canvas. */
function canvasSprite(cw: number, ch: number, w: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const g = canvas.getContext('2d');
  if (g) draw(g);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(w, (w * ch) / cw, 1);
  sprite.renderOrder = 5;
  return sprite;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** A player's name over their head (and, smaller, who they're playing as). */
function labelSprite(name: string, sub?: string): THREE.Sprite {
  const W = 512, H = sub ? 132 : 92;
  const BIG = '700 46px system-ui, sans-serif', SMALL = '500 30px system-ui, sans-serif';
  return canvasSprite(W, H, sub ? 1.15 : 1.0, (g) => {
    /** `t` cut short (with …) to fit `max` pixels in `font`; and its width. */
    const fit = (t: string, font: string, max: number): [string, number] => {
      g.font = font;
      let s = t;
      while (s.length > 1 && g.measureText(s === t ? s : `${s}…`).width > max) s = s.slice(0, -1);
      const out = s === t ? t : `${s.trimEnd()}…`;
      return [out, g.measureText(out).width];
    };
    const [top, tw] = fit(name, BIG, W - 60);
    const [low, lw] = sub ? fit(sub, SMALL, W - 60) : ['', 0];
    const bw = Math.min(W - 8, Math.max(tw, lw) + 44);
    g.fillStyle = 'rgba(15,23,42,0.72)';
    roundRect(g, (W - bw) / 2, 4, bw, H - 8, 26);
    g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.font = BIG;
    g.fillText(top, W / 2, sub ? 48 : H / 2 + 2);
    if (sub) { g.fillStyle = '#cbd5e1'; g.font = SMALL; g.fillText(low, W / 2, 98); }
  });
}

/** What a player just said, in a white bubble over their head (wrapped to a few lines). */
function bubbleSprite(text: string): THREE.Sprite {
  const W = 640, PAD = 28, LH = 44, MAXW = W - PAD * 2;
  const measure = document.createElement('canvas').getContext('2d');
  const font = '500 36px system-ui, sans-serif';
  const lines: string[] = [];
  if (measure) {
    measure.font = font;
    let cur = '';
    for (const word of text.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (measure.measureText(next).width <= MAXW) { cur = next; continue; }
      if (cur) lines.push(cur);
      cur = word;
      while (measure.measureText(cur).width > MAXW && cur.length > 1) {   // one very long word: break it
        let cut = cur.length;
        while (cut > 1 && measure.measureText(cur.slice(0, cut)).width > MAXW) cut--;
        lines.push(cur.slice(0, cut));
        cur = cur.slice(cut);
      }
    }
    if (cur) lines.push(cur);
  } else lines.push(text);
  const shown = lines.slice(0, 4);
  if (lines.length > 4) shown[3] = `${shown[3].replace(/.$/, '')}…`;
  const H = shown.length * LH + PAD * 2 + 18;
  return canvasSprite(W, H, 1.9, (g) => {
    g.font = font;
    const tw = Math.max(...shown.map((l) => g.measureText(l).width));
    const bw = Math.min(W - 6, tw + PAD * 2), bx = (W - bw) / 2, bh = H - 22;
    g.fillStyle = 'rgba(255,255,255,0.95)';
    roundRect(g, bx, 3, bw, bh, 22);
    g.fill();
    g.beginPath(); g.moveTo(W / 2 - 14, bh + 2); g.lineTo(W / 2, H - 3); g.lineTo(W / 2 + 14, bh + 2); g.closePath(); g.fill();
    g.fillStyle = '#0f172a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    shown.forEach((l, i) => g.fillText(l, W / 2, 3 + PAD + LH * i + LH / 2 - 4));
  });
}

interface DoorRig { door: Door; pivot: THREE.Object3D; open: number; target: number }
interface WindowRig { spec: WindowSpec; sashes: { pivot: THREE.Object3D; dir: number }[]; open: number; target: number }
interface Item {
  id: string; name: string; pos: XYZ; group: THREE.Group; ring: THREE.Mesh; spin?: THREE.Object3D;
  golden: boolean; taken: boolean; seen: boolean; phase: number; base: number;
}
interface Burst { mesh: THREE.InstancedMesh; vel: THREE.Vector3[]; t: number }
type FocusKind = 'home' | 'door' | 'window' | 'poster' | 'npc' | 'shop' | 'promo' | 'seat' | 'pew' | 'pray' | 'vehicle' | 'ride' | 'riddle' | 'vote' | 'parties' | 'kiosk' | 'plot' | 'buildhere' | 'bed' | 'fix' | 'generator' | 'pet' | 'crane' | 'bench' | 'controls' | ChoreFocus;

const HOP_BEST = 'noqublox-hop-best';

/** A drivable vehicle (vehicles.ts): where it is now, and its model. */
interface Car { spec: VehicleSpec; model: VehicleModel; /** Its simple copy, for when it's far off. */ far?: THREE.Group; x: number; z: number; y: number; yaw: number; speed: number; steer: number; /** Another player is driving it (the one you see is theirs): not drawn, not solid, not for the taking. */ hidden?: boolean }

export class HouseEngine {
  state: GameState = 'intro';
  private opts: EngineOptions;
  private hud: EngineHud;
  private cb: EngineCallbacks;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  /** The hunt (timer, parts, Golden Chip, win at the gate) or exploring the neighbourhood (out onto the street). */
  private mode: GameMode = 'hunt';
  private worlds = {
    hunt: { walk: buildStaticWorld(), crawl: buildStaticWorld({ crawl: true }), cam: buildCameraWorld() },
    explore: { walk: buildStaticWorld({ mode: 'explore' }), crawl: buildStaticWorld({ crawl: true, mode: 'explore' }), cam: buildCameraWorld('explore') },
  };
  private get worldCam(): StaticWorld { return this.worlds[this.mode].cam; }
  private char: Character = characterById('josese');
  /** Your feet: the floor (eased on stairs), whatever you're standing on, or in the air when jumping. */
  private floorY = 0;
  /** Jumping or falling, and how fast you're going up (m/s). */
  private air = false;
  private vy = 0;
  private third = false;
  private cars: Car[] = [];
  /** The vehicle you're driving (an index into cars), or -1 on foot. */
  private driving = -1;
  private thirdBeforeDrive = false;
  /** Hop & Climb and the riddle posts (hopClimb.ts), shown when exploring. */
  private games = new THREE.Group();
  /** Hop & Climb itself (part of games): only drawn when you're within sight of it. */
  private course = new THREE.Group();
  /** The USP Room Finder kiosk on the avenue (avenue.ts). */
  private avenue = new THREE.Group();
  /** Christmas (christmas.ts): the tree, its lights (three colours that twinkle in turn) and the star. */
  private xmas = new THREE.Group();
  private xmasLights: THREE.MeshStandardMaterial[] = [];
  private xmasStar: THREE.Object3D | null = null;
  /** The Build Zone (buildZone.ts): the plots, and what's built on each (approved builds, or the player's own one waiting for LvTS). */
  private zone = new THREE.Group();
  // ── the Noqu Tower site (towerSite.ts, towerScene.ts) ──
  private site = new TowerScene();
  private towerState: TowerState = EMPTY_TOWER;
  /** Scoops in the dump truck (SCOOPS is a truckload): kept on this device. */
  private truckLoad = 0;
  /** A machine at work: digging, scooping or tipping (`t0` in game time, `swing`: how far the excavator turns to the truck). */
  private job: { car: number; kind: 'excavator' | 'backhoe' | 'dumper'; t0: number; dur: number; swing: number; done: () => void } | null = null;
  /** Working the tower crane: where the jib points, the trolley's reach, the hook's height, whether it carries a pallet, and the hook going down or up. */
  private craneOn = false;
  /** Your drone (droneField.ts): in the air, with where you stand at the controls meanwhile; its model; and the view straight down. */
  private flying: (Flight & { from: [number, number]; yaw0: number; birdsEye: boolean; hop: number; bumpAt: number }) | null = null;
  private drone?: DroneModel;
  private craneS = { slew: Math.PI * 0.62, reach: 14, hookY: 0, carrying: false, move: null as null | { t0: number; dur: number; from: number; to: number; then: () => void } };
  /** Every build plot: the Build Zone's six, then (once the real Suva has loaded) the ones out in Suva (suvaBuild.ts). */
  private plots: Plot[] = [...PLOTS];
  private plotBuilds: ({ build: Build; mine: boolean; group: THREE.Group; obbs: OBB[] } | null)[] = Array.from({ length: PLOT_COUNT }, () => null);
  /** The Suva plots on the map (map metres). */
  private plotSpots: MapSpot[] = [];
  private approvedBuilds: Build[] = [];
  private myBuilds: Build[] = [];
  private spinBar = new THREE.Group();
  private hopStar: THREE.Object3D | null = null;
  private riddleSigns: THREE.Mesh[] = [];
  /** Sleeping (the kids, Dec 2026): at night you can sleep in a bed at home and wake up in the morning. */
  /** In the water (swim.ts), and whether you've been told how swimming works. */
  private swimming = false;
  private toldSwim = false;
  /** How far your own clock runs ahead of everyone's (ms), after a night's sleep. */
  private clockShift = 0;
  private nightTold = false;
  private hourNow = 12;
  private sleepUntil = -1;
  private riddleDone: boolean[] = RIDDLE_POSTS.map(() => false);
  /** The riddle each post is asking now (picked when you walk up, kept until it's answered), and when a post asks again after a wrong answer. */
  private riddleNow: ({ r: Riddle; options: string[]; answer: number } | null)[] = RIDDLE_POSTS.map(() => null);
  private riddleWait: number[] = RIDDLE_POSTS.map(() => -1);
  /** The day the riddles are for (Fiji), Loma's new ones for it (setRiddles), that day's whole list, and how many each post has asked. */
  private riddleDay = '';
  private riddleFresh: Riddle[] = [];
  private riddleList: Riddle[] = [];
  private riddleTries: number[] = RIDDLE_POSTS.map(() => 0);
  private askMat: THREE.Material[] = [];
  private solvedMat: THREE.Material[] = [];
  private hop = { check: [START.x, columnTop(START), START.z] as XYZ, onStart: false, time: -1, best: null as number | null, told: -1 };
  private player?: Rig;
  /** The family (and visitors' characters): where each is now (`at`, `yaw`); the standing ones stroll about near their spot (`walk`). */
  private npcs: { id: CharacterId; char: Character; rig: Rig; spot: NpcSpot; obb?: OBB; baseQuat: THREE.Quaternion; visitor?: boolean; at: XYZ; yaw: number; walk?: { to: [number, number] | null; wait: number; phase: number; room: string | null } }[] = [];
  /** Other players in the shared world (explore mode): eased towards where they last said they were. */
  private remotes = new Map<string, Remote>();
  /** The shared world's connection, set by the game while you're in it: asks to put you in or out of a passenger seat. */
  private net?: { ride(d: string, s: number): void; alight(): void; nudge(): void; me(): string };
  setNet(net: { ride(d: string, s: number): void; alight(): void; nudge(): void; me(): string } | undefined) { this.net = net; }
  /** Riding along in another player's vehicle: whose (their id), which seat, what kind it is, and where it was last (x, y, z, facing: for getting out). */
  private riding: { d: string; s: number; kind: VehicleKind; at: [number, number, number, number]; name: string } | null = null;
  /** Where other players last left the vehicles (vehicle → x, y, z, facing): put back after a reset. */
  private sharedParked = new Map<number, [number, number, number, number]>();
  /** The players whose vehicles the prompt offers a ride in, in order (the focus names one by its place in this list). */
  private rideTargets: string[] = [];
  /** Sitting: on the ground (Z), on a bench or a swing (E: SEATS), facing `yaw`; null when standing. */
  private seat: { kind: 'floor' | 'bench' | 'swing' | 'pew' | 'salah'; i: number; yaw: number } | null = null;
  /** The salah on a prayer mat in the masjid (worship.ts): lining up to the Qibla with the compass, then praying. */
  private salah: { phase: 'lineup' | 'pray'; held: number; t: number } | null = null;
  /** First person before you sat down to pray (the camera stands back to show you, and goes back when you get up). */
  private thirdBeforePray = false;
  /** The compass and the words of each position of the salah, over the game (made when first needed). */
  private prayPanel: { root: HTMLDivElement; dial: SVGGElement; ring: SVGCircleElement; text: HTMLDivElement; shown: string } | null = null;
  /** Going down the slide (you sit on it till the bottom). */
  private sliding = false;
  /** On a swing: how far it swings (radians) and where it is in its swing. */
  private swingAmp = 0;
  private swingT = 0;
  /** The swings, drawn here because they move: each one's pivot, its angle now, and who's on it ('me', a friend's id, or null). */
  private swingRigs: { pivot: THREE.Group; angle: number; rider: string | null }[] = [];
  private posed = 0;
  private remoteSort = 0;
  /** A chat box or panel has the keyboard and mouse: keys don't move you, and freeing the mouse doesn't pause. */
  private uiOpen = false;
  /** On a computer: false (the default) keeps the mouse free, so you can click the buttons on the screen, and you drag in the game to look; true locks it to the game. */
  private mouseLook = false;
  private lookSpeed: LookSpeed = 'normal';
  /** Mouse turning not shown yet (eased in a little each frame, so the view moves smoothly). */
  private lookPending: [number, number] = [0, 0];
  /** When the mouse was last freed from the game (the Esc that frees it isn't also a pause). */
  private unlockedAt = -1e9;
  /** The first mouse report after the lock is taken can be a big jump: skip it. */
  private skipMove = false;
  private worn: string[] = loadWardrobe().worn;
  private doors: DoorRig[] = [];
  private windows: WindowRig[] = [];
  private items: Item[] = [];
  private bursts: Burst[] = [];
  private minimap: Minimap;
  readonly sfx = new Sfx();
  /** The radio (radio.ts): plays wherever you are while the game is running. */
  readonly radio = new CarRadio();
  private wasInCar = false;
  /** The HARD course's trophy: its stars are paid once a visit. */
  private hardDone = false;
  /** The zoo's animals and the fish (zoo.ts). */
  private animals: Animals | null = null;
  /** Loma the bird, the dogs and the cat (petPals.ts), how good friends you are, and what they've said so far. */
  private pals: PetPals | null = null;
  private petMemory = loadPets();
  private petLines = 0;
  /** When talking last made you better friends, how long you've been out together, and where you were (your speed, for them). */
  private petGrew = -9;
  private petWalk = 0;
  private petFrom: [number, number] = [0, 0];
  /** Screen 1's film (film.ts): redrawn a dozen times a second while you're near the cinema. */
  private film: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; last: number } | null = null;
  private hardSaid = false;
  /** Fix-it jobs (fixit.ts): the broken-down car's smoke, the lamps that go off in a blackout, where you stood to start a fix. */
  private fixit = new FixIt();
  private smoke: THREE.Mesh[] = [];
  private lampGlow: THREE.Mesh | null = null;
  /** Home life (homeLife.ts): switches, candles, cupboards, the TV and devices, cooking, Noqu Burger; and each switched room's ceiling lights. */
  private home!: HomeLife;
  private roomGlow = new Map<string, THREE.Mesh>();
  private menuOpen: MenuId | null = null;
  private nextBubble = 0;
  /** The New Year countdown over the front gate (newYear.ts), and when to look at the date again. */
  /** The election countdown (election.ts): the polling place's board and the signs on the lawns, sharing one drawing. */
  private elSign: { group: THREE.Group; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; drawn: string } | null = null;
  private nySign: { group: THREE.Group; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; drawn: string } | null = null;
  private nyCheck = 0;
  private fanSwing = 0;
  /** What each family character wears on this device (outfits.ts), by id. */
  private outfits: Record<string, Outfit> = readOutfits();
  private fixAt: [number, number] = [0, 0];
  private fanHead?: THREE.Object3D;
  private clock?: { tex: THREE.CanvasTexture; redraw: () => void };
  private textures: THREE.Texture[] = [];
  /** Raiwai near the house (also seen from the compound in the hunt), and the rest (only when exploring). */
  private raiwaiNear = new THREE.Group();
  private raiwaiFar = new THREE.Group();
  /** The furniture in the house, and everything on the street side of its walls: each drawn only when it can be seen (farOff.ts). */
  private indoors = new THREE.Group();
  private yard = new THREE.Group();
  private tiny = new TinyThings();
  private later = new Later();
  /** Off only while testing, to compare the pictures. */
  private unseen = true;
  /** The house's windows and outside doors: with none of them in sight, a room shows nothing of the street. */
  private lookouts = WALLS.filter((w) => w.exterior).flatMap((w) => w.openings.map((o) => {
    const y0 = o.kind === 'window' ? (o.sill ?? 0.9) : 0, y1 = o.top ?? DOOR_TOP, a = w.line - 0.4, b = w.line + 0.4;
    return w.at === 'x'
      ? { box: new THREE.Box3(new THREE.Vector3(a, y0 - 0.2, o.from - 0.2), new THREE.Vector3(b, y1 + 0.2, o.to + 0.2)), span: { ax: w.line, az: o.from, bx: w.line, bz: o.to } }
      : { box: new THREE.Box3(new THREE.Vector3(o.from - 0.2, y0 - 0.2, a), new THREE.Vector3(o.to + 0.2, y1 + 0.2, b)), span: { ax: o.from, az: w.line, bx: o.to, bz: w.line } };
  }));
  /** The walls between the rooms, from above, without their doorways (and a little short, so a sliver of a view still counts). */
  private partitions: Span[] = WALLS.filter((w) => !w.exterior).flatMap((w) => {
    const cuts = [w.from, ...[...w.openings].sort((p, q) => p.from - q.from).flatMap((o) => [o.from, o.to]), w.to], out: Span[] = [];
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i] + 0.06, b = cuts[i + 1] - 0.06;
      if (b > a) out.push(w.at === 'x' ? { ax: w.line, az: a, bx: w.line, bz: b } : { ax: a, az: w.line, bx: b, bz: w.line });
    }
    return out;
  });
  /** The hills behind the town and the sea beyond it: drawn while you're in or near the hand-built map, not out in the real Suva. */
  /** Raiwai's lawn, which the real Suva's ground wears too. */
  private lawn?: THREE.Texture;
  private scenery = new THREE.Group();
  /** The made-up hills and open sea: only until the real Suva has loaded, which then stands all round instead. */
  private backdrop = new THREE.Group();
  private sceneryShown = true;
  /** The real Suva (OpenStreetMap) all round the hand-built map, once its data has loaded: one world, see suva/raiwaiPlace.ts. */
  private suva?: { world: SuvaWorld; data: SuvaData; f: Frame; since: number; streetAt: number; street: string | null | undefined };

  // player
  private pos: [number, number] = [SPAWN.pos[0], SPAWN.pos[2]];
  private vel: [number, number] = [0, 0];
  private yaw = SPAWN.yaw;
  private pitch = -0.05;
  private bob = 0;
  private keys = new Set<string>();
  private touchMove: [number, number] = [0, 0];
  /** How fast you're turning as you walk (turning.ts), in radians a second; right is positive. */
  private turning = 0;
  private running = false;

  // run
  private elapsed = 0;
  private started = false;
  private collected = 0;
  private golden = false;
  private visited = new Set<string>();
  private goldenIndex = 0;
  private perkKey: string | undefined = undefined;
  /** Index into `npcs` of who you're talking to. */
  private talkingTo: number | null = null;
  private chores!: ChoreSystem;
  /** Climbed the treehouse this game (the map's been revealed). */
  private lookedOut = false;
  /** Been up the Raiwai Lookout this time (exploring). */
  private lookedOutTower = false;
  private talkTurn = Math.floor(Math.random() * 12);

  private raf = 0;
  private last = 0;
  private revealClock = 0;
  private promptText = '';
  private focus: { kind: FocusKind; index: number } | null = null;
  private visible = true;
  private disposed = false;
  private io?: IntersectionObserver;
  private ro?: ResizeObserver;
  private time = 0;
  private perf = { step: 0, hud: 0, render: 0, calls: 0, tris: 0 };
  /** Soft shading where surfaces meet (computers only; switched off if the frame rate drops). */
  private composer?: EffectComposer;
  private ao?: GTAOPass;
  /** How much is drawn (quality.ts): what the player picked, and Auto's judge. */
  private quality: Quality = savedQuality();
  private auto = new AutoQuality(savedAuto());
  private mapAt = 0;
  private seenFrom = '';
  /** Testing only: never switch the soft shading off. */
  private aoPinned = false;
  private sun!: THREE.DirectionalLight;
  /** Where the sun's shadows are centred: the compound, or (exploring) wherever in Raiwai you've walked to. */
  private sunAt: [number, number] = [10, 11];
  // day/night (follows the player's own clock) and the Diwali lights
  private hemi!: THREE.HemisphereLight;
  /** The dome with its sun, clouds and mountains; the water and the wet roads mirror it (sky.ts). */
  private sky: CinematicSky;
  /** Soft light for indoors, and the sky's own light with the hour it was last worked out for. */
  private roomEnv?: THREE.Texture;
  private skyEnv?: THREE.Texture;
  private skyEnvAt = { hour: NaN, hills: false };
  private bloom?: UnrealBloomPass;
  /** The hour the light follows; which way it was last aimed from, and when. */
  private lightHour = 12;
  private aimed = { dir: new THREE.Vector3(), at: -Infinity };
  private skyHourApplied = NaN;
  private timeOverride?: number;   // preview only: ?time=night|day|dawn|dusk|HH[:MM]
  readonly diwali: boolean;        // are the Diwali lights lit? (today's date, or ?diwali=1)

  constructor(container: HTMLElement, hud: EngineHud, cb: EngineCallbacks, opts: EngineOptions) {
    this.container = container;
    this.hud = hud;
    this.cb = cb;
    this.opts = opts;
    this.sky = new CinematicSky(opts.touch);
    setPlasticCoat(!opts.touch);
    // preview overrides (?time=night, ?diwali=1); otherwise the real clock and date decide
    const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
    this.timeOverride = parseTimeParam(q.get('time'));
    const dq = q.get('diwali');
    this.diwali = dq === '1' || dq === 'on' ? true : dq === '0' || dq === 'off' ? false : isDiwali();
    this.renderer = new THREE.WebGLRenderer({ antialias: !opts.touch, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.touch ? 1.25 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // film-like response to light, keeping the family's clothes their true colours
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(opts.touch ? 76 : 72, 1, 0.05, 160);
    this.camera.rotation.order = 'YXZ';

    // the sky, sun, fog and fill light all follow the player's clock (see updateDayNight)
    this.scene.add(this.sky.dome);
    this.scene.fog = new THREE.Fog(new THREE.Color('#a9dcff'), 34, 110);
    // soft light bouncing round a room: gives every surface gentle shading and reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.roomEnv = pmrem.fromScene(room, 0.04).texture;
    this.scene.environment = this.roomEnv;
    this.scene.environmentIntensity = 0.45;
    room.dispose();
    pmrem.dispose();
    const hemi = new THREE.HemisphereLight('#f4f8ff', '#b9ab98', 0.6);
    this.hemi = hemi;
    this.scene.add(hemi);
    // the sun: its colour and strength change through the day, and it crosses the sky from east to west (sky.ts).
    // followSun redraws the shadows each time it has moved a little
    const sun = new THREE.DirectionalLight('#fff0d4', 6.5);
    this.sun = sun;
    this.scene.add(sun, sun.target);
    this.updateDayNight(true);
    this.aimSun(10, 11);
    // sun shadows: the roof and walls keep the sun out, so it only reaches indoors
    // through the windows and doors. Drawn once, and again only when something moves
    // (a door, who's standing where), so they cost almost nothing per frame.
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 100 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = opts.touch ? 1.5 : 3;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.buildHouse();
    this.buildCompound();
    this.buildRaiwai();
    this.buildCars();
    this.buildGames();
    this.buildKiosk();
    this.buildDrones();
    if (isFestive(new Date())) this.buildChristmas();
    this.buildNewYearSign();
    // the zoo
    this.animals = new Animals();
    this.animals.addSeaFish(SEA, 20);
    // the film on Screen 1 at Damodar Cinemas
    if (CINEMA_SCREEN) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 256;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(CINEMA_SCREEN.x1 - CINEMA_SCREEN.x0, CINEMA_SCREEN.y1 - CINEMA_SCREEN.y0), new THREE.MeshBasicMaterial({ map: tex }));
      scr.position.set((CINEMA_SCREEN.x0 + CINEMA_SCREEN.x1) / 2, (CINEMA_SCREEN.y0 + CINEMA_SCREEN.y1) / 2, CINEMA_SCREEN.z);
      scr.rotation.y = Math.PI;   // facing the seats
      this.scene.add(scr);
      this.film = { ctx: cv.getContext('2d')!, tex, last: -1 };
    }
    this.scene.add(this.animals.group);
    this.pals = new PetPals(bubbleSprite);
    this.pals.onPals = (a, b) => this.petsMadeFriends(a, b);
    this.scene.add(this.pals.group);
    this.buildZone();
    this.site.root.visible = this.mode === 'explore';
    this.scene.add(this.site.root);
    this.craneS.hookY = hookRest(0);
    this.site.setCrane(this.craneS.slew, this.craneS.reach, this.craneS.hookY, 0);
    this.buildItems();
    this.chores = new ChoreSystem(this.scene, {
      onChores: (s) => this.cb.onChores?.(s),
      onWork: (w) => this.cb.onWork?.(w),
      onChoreDone: (d) => { this.sfx.pickup(); this.cb.onChoreDone?.(d); },
      onUnlock: (p) => { this.sfx.golden(); this.cb.onUnlock?.(p); this.cb.onRooms?.(this.visited.size, this.areaTotal); },
      onHint: (t) => this.cb.onHint?.(t),
      onEarn: (what) => this.cb.onEarn?.(what),
    });
    this.minimap = new Minimap(hud.minimap);   // before the family: picking a character sets up the map
    this.home = new HomeLife();
    this.scene.add(this.home.group);
    this.buildFamily();
    this.reset();
    this.setupShadows();
    if (!opts.touch) this.setupAO();

    try {
      const m = JSON.parse(localStorage.getItem(MOUSE_PREFS) ?? '{}') as { lock?: boolean; speed?: LookSpeed };
      this.mouseLook = m.lock === true;
      if (m.speed && m.speed in SPEEDS) this.lookSpeed = m.speed;
    } catch { /* the defaults */ }
    this.bindInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.io = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1].isIntersecting;
      if (this.visible) this.kick();
    }, { rootMargin: '80px' });
    this.io.observe(container);
    this.resize();
    this.kick();
  }

  // ── building the house ──────────────────────────────────────────────────
  private tex(t: THREE.Texture) { this.textures.push(t); return t; }

  private buildHouse() {
    const solid: Buckets = new Map();

    // floors and ceilings
    const floorTex: Record<string, { tex: THREE.Texture; tile: number }> = {
      tile: { tex: this.tex(T.floorTile()), tile: 0.5 },
      bath: { tex: this.tex(T.bathTile()), tile: 0.3 },
      veranda: { tex: this.tex(T.verandaTile()), tile: 0.33 },
      concrete: { tex: this.tex(T.concrete()), tile: 2 },
      deck: { tex: this.tex(T.deck()), tile: 1 },
      road: { tex: this.tex(T.asphalt()), tile: 3 },
    };
    const floors = new Map<string, THREE.BufferGeometry[]>();
    const ceilings: THREE.BufferGeometry[] = [];
    for (const room of ROOMS) {
      if (room.floor === 'grass' || room.floor === 'stairs') continue;
      const kind = floorTex[room.floor];
      const list = floors.get(room.floor) ?? [];
      if (room.ground) list.push(...groundStrip(room.x0, room.z0, room.x1, room.z1, room.floor === 'road' ? 0.004 : 0.012, kind.tile));
      else list.push(worldPlane(room.x0, room.z0, room.x1, room.z1, (room.y ?? 0) + 0.002, kind.tile));
      floors.set(room.floor, list);
      if (room.ceiling) ceilings.push(worldPlane(room.x0, room.z0, room.x1, room.z1, CEIL_H, 1.2, true));
    }
    for (const [kind, list] of floors) {
      const mesh = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ map: floorTex[kind].tex }));
      if (kind === 'road') this.sky.road(mesh.material);
      this.scene.add(mesh);
    }
    const ceilMat = new THREE.MeshStandardMaterial({ map: this.tex(T.ceiling()), color: '#ffffff' });
    this.scene.add(new THREE.Mesh(mergeGeometries(ceilings), ceilMat));

    // walls, door frames and window frames
    for (const wall of WALLS) {
      for (const [x0, y0, z0, x1, y1, z1] of wallBoxes(wall)) push(solid, C.wall, boxGeo(x0, y0, z0, x1, y1, z1));
      const n = wall.t / 2 + 0.018;
      for (const o of wall.openings) {
        if (o.kind === 'window') {
          const top = o.top ?? DOOR_TOP, sill = o.sill ?? 0.9;
          push(solid, C.trim, onWall(wall, o.from - 0.05, o.from, sill, top, -n, n));
          push(solid, C.trim, onWall(wall, o.to, o.to + 0.05, sill, top, -n, n));
          push(solid, C.trim, onWall(wall, o.from - 0.05, o.to + 0.05, top, top + 0.05, -n, n));
          const inside = -(wall.outward ?? 1);
          push(solid, C.trim, onWall(wall, o.from - 0.08, o.to + 0.08, sill - 0.04, sill, Math.min(inside * (n + 0.07), -n * inside), Math.max(inside * (n + 0.07), -n * inside)));
        } else if (o.id !== 'slider') {
          const top = o.top ?? DOOR_TOP;
          push(solid, C.frameWood, onWall(wall, o.from - 0.05, o.from, 0, top, -n, n));
          push(solid, C.frameWood, onWall(wall, o.to, o.to + 0.05, 0, top, -n, n));
          push(solid, C.frameWood, onWall(wall, o.from - 0.05, o.to + 0.05, top, top + 0.06, -n, n));
        }
      }
    }

    // bathroom tile skins and mosaic band
    const tileSkins: THREE.BufferGeometry[] = [];
    const mosaicBand: THREE.BufferGeometry[] = [];
    for (const room of ROOMS.filter((r) => r.tiled)) this.skinRoom(room, tileSkins, mosaicBand);
    if (tileSkins.length) this.scene.add(new THREE.Mesh(mergeGeometries(tileSkins), new THREE.MeshStandardMaterial({ map: this.tex(T.bathTile()) })));
    if (mosaicBand.length) this.scene.add(new THREE.Mesh(mergeGeometries(mosaicBand), new THREE.MeshStandardMaterial({ map: this.tex(T.mosaic()) })));

    // furniture
    const before = this.scene.children.length;
    const furniture: Buckets = new Map(), street: Buckets = new Map();
    const glow: THREE.BufferGeometry[] = [];
    // the ceiling lights of a room with a light switch go in that room's own glow (homeThings.ts), so the switch can turn them off
    const glowRooms = new Map<string, THREE.BufferGeometry[]>();
    for (const prim of PROPS) {
      const room = prim.kind === 'box' && prim.emissive && !prim.tex ? switchedRoomAt((prim.min[0] + prim.max[0]) / 2, (prim.min[2] + prim.max[2]) / 2) : null;
      const [px, pz] = prim.kind === 'box' ? [(prim.min[0] + prim.max[0]) / 2, (prim.min[2] + prim.max[2]) / 2] : prim.kind === 'slope' ? [(prim.x0 + prim.x1) / 2, (prim.z0 + prim.z1) / 2] : [prim.base[0], prim.base[2]];
      // on or beside the outside walls it stays with the house
      const to = inHouse(px, pz) && awayFrom(HOUSE_IN, px, pz) === 0 ? furniture : awayFrom(HOUSE, px, pz) > 0.5 ? street : solid;
      this.addPrim(prim, to, room ? (glowRooms.get(room) ?? glowRooms.set(room, []).get(room)!) : glow);
    }
    this.flush(furniture, this.indoors);
    this.flush(street, this.yard);
    this.scene.add(this.indoors, this.yard);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fffdf5' });
    for (const [room, list] of glowRooms) { const m = new THREE.Mesh(mergeGeometries(list), lampMat); this.roomGlow.set(room, m); this.scene.add(m); }
    this.buildSwings();
    // the signs drawn in code (coming-soon boards, the LvTS plaques…): one mesh per texture
    for (const [name, list] of this.namedPlanes) this.scene.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ map: this.named.get(name) })));
    this.namedPlanes.clear();
    if (glow.length) { this.lampGlow = new THREE.Mesh(mergeGeometries(glow), new THREE.MeshBasicMaterial({ color: '#fffdf5' })); this.scene.add(this.lampGlow); }

    // the bedroom-3 fan head, animated
    const fan = new THREE.Group();
    fan.position.set(7.9, 1.15, -2.45);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10), paint(C.black));
    hub.rotation.x = Math.PI / 2;
    fan.add(hub);
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 4, 20), paint('#6b7076'));
    cage.position.z = 0.08;
    fan.add(cage);
    const blades = new THREE.Group();
    blades.position.z = 0.08;
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.07, 0.01), paint('#9aa0a6'));
      b.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.1, Math.sin((i / 3) * Math.PI * 2) * 0.1, 0);
      b.rotation.z = (i / 3) * Math.PI * 2;
      blades.add(b);
    }
    fan.add(blades);
    fan.userData.blades = blades;
    this.scene.add(fan);
    this.fanHead = fan;

    // the pictures, lamps and other single things inside go with the furniture
    const room = new THREE.Box3(new THREE.Vector3(HOUSE_IN.x0, -0.1, HOUSE_IN.z0), new THREE.Vector3(HOUSE_IN.x1, CEIL_H + 0.05, HOUSE_IN.z1)), box = new THREE.Box3();
    for (const o of this.scene.children.slice(before)) if (o !== this.indoors && o !== this.yard && room.containsBox(box.setFromObject(o)) && inHouse((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2)) this.indoors.add(o);

    this.buildWindows(solid);
    this.buildDoors(solid);
    this.buildPoster(solid);

    this.flush(solid);

    // roof over the house and the veranda
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 2.1, 4, 1), paint(C.roof));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(6.2 / Math.SQRT1_2, 1, 10.9 / Math.SQRT1_2);
    roof.position.set(5.5, WALL_H + 1.05, 2.7);
    this.scene.add(roof);
    const eave = new THREE.Mesh(boxGeo(-0.15, WALL_H, 13, 12.5, WALL_H + 0.12, 15.6), paint(C.roof));
    this.scene.add(eave);
  }

  /** Merge each colour bucket into one mesh. */
  private flush(buckets: Buckets, parent: THREE.Object3D = this.scene, patch = PATCH) {
    // one mesh for each finish and glow in each patch of ground, whatever the colours (each corner carries its own), instead of
    // one for every colour over the whole map: far fewer things to draw, and what's behind you isn't drawn at all
    const joined = new Map<string, { list: THREE.BufferGeometry[]; mat: THREE.MeshStandardMaterial }>();
    for (const [key, list] of buckets) {
      if (key === 'transparent' || !list.length) continue;
      const [color, ...rest] = key.split('|');
      const em = rest.find((r) => r.startsWith('e'))?.slice(1);
      const finish = rest.find((r) => r.startsWith('f'))?.slice(1) as Finish | undefined;
      const surface = finish ? { finish } : em ? { finish: 'matte' as Finish } : surfaceFor(color);
      const mat = paint('#ffffff', { emissive: em ? `#${em}` : undefined, finish: surface.finish, brick: true, tinted: true });
      const c = new THREE.Color(color);
      for (const g of list) {
        tint(g, c);
        g.computeBoundingBox();
        const b = g.boundingBox!;
        const at = `${surface.finish}|${em ?? ''}|${Math.floor((b.min.x + b.max.x) / 2 / patch)}|${Math.floor((b.min.z + b.max.z) / 2 / patch)}`;
        const to = joined.get(at);
        if (to) to.list.push(g); else joined.set(at, { list: [g], mat });
      }
    }
    for (const { list, mat } of joined.values()) parent.add(new THREE.Mesh(mergeGeometries(list), mat));
  }

  private skinRoom(room: Room, tiles: THREE.BufferGeometry[], band: THREE.BufferGeometry[]) {
    const inset = 0.006;
    for (const wall of WALLS) {
      const h = wall.t / 2;
      const a0 = Math.max(wall.from, wall.at === 'x' ? room.z0 : room.x0);
      const a1 = Math.min(wall.to, wall.at === 'x' ? room.z1 : room.x1);
      if (a1 - a0 < 0.05) continue;
      for (const side of [-1, 1]) {
        const face = wall.line + side * (h + inset);
        const probe = wall.line + side * (h + 0.05);
        const inRoom = wall.at === 'x' ? probe > room.x0 && probe < room.x1 : probe > room.z0 && probe < room.z1;
        if (!inRoom) continue;
        const openings = wall.openings.filter((o) => o.to > a0 && o.from < a1).sort((a, b) => a.from - b.from);
        const strip = (s0: number, s1: number, y0: number, y1: number, into: THREE.BufferGeometry[], tile: number) => {
          if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return;
          const g = new THREE.PlaneGeometry(s1 - s0, y1 - y0);
          const uv = g.attributes.uv as THREE.BufferAttribute;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (s0 + uv.getX(i) * (s1 - s0)) / tile, (y0 + uv.getY(i) * (y1 - y0)) / (into === band ? (y1 - y0) : tile));
          if (wall.at === 'x') { g.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(face, (y0 + y1) / 2, (s0 + s1) / 2); }
          else { if (side < 0) g.rotateY(Math.PI); g.translate((s0 + s1) / 2, (y0 + y1) / 2, face); }
          into.push(g);
        };
        const run = (s0: number, s1: number) => {
          strip(s0, s1, 0, 1.05, tiles, 0.3);
          strip(s0, s1, 1.05, 1.15, band, 0.5);
          strip(s0, s1, 1.15, 2.1, tiles, 0.3);
        };
        let c = a0;
        for (const o of openings) {
          run(c, Math.max(c, o.from));
          if (o.kind === 'window') {
            const sill = o.sill ?? 0.9, top = o.top ?? DOOR_TOP;
            const s0 = Math.max(a0, o.from), s1 = Math.min(a1, o.to);
            if (sill > 0) { strip(s0, s1, 0, Math.min(sill, 1.05), tiles, 0.3); if (sill > 1.15) { strip(s0, s1, 1.05, 1.15, band, 0.5); strip(s0, s1, 1.15, sill, tiles, 0.3); } }
            if (top < 2.1) strip(s0, s1, top, 2.1, tiles, 0.3);
          }
          c = Math.max(c, o.to);
        }
        run(c, a1);
      }
    }
  }

  private addPrim(prim: Prim, solid: Buckets, glow: THREE.BufferGeometry[]) {
    if (prim.kind === 'box') {
      if (prim.color === 'transparent') return;
      const [x0, y0, z0] = prim.min, [x1, y1, z1] = prim.max;
      if (prim.tex) { this.addTexturedBox(prim, solid); return; }
      if (prim.emissive) { glow.push(boxGeo(x0, y0, z0, x1, y1, z1)); return; }
      push(solid, prim.color, prim.plain ? boxGeo(x0, y0, z0, x1, y1, z1) : furnBox(x0, y0, z0, x1, y1, z1));
      return;
    }
    if (prim.kind === 'slope') {
      // a box sheared so its top runs from y0 to y1 along z (or x): a slide, the top of a wall beside it
      const alongX = prim.axis === 'x';
      const g = boxGeo(prim.x0, -prim.thick, prim.z0, prim.x1, 0, prim.z1);
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const t = alongX ? (pos.getX(i) - prim.x0) / (prim.x1 - prim.x0) : (pos.getZ(i) - prim.z0) / (prim.z1 - prim.z0);
        pos.setY(i, pos.getY(i) + prim.y0 + (prim.y1 - prim.y0) * t);
      }
      g.computeVertexNormals();
      push(solid, prim.color, g);
      return;
    }
    if (prim.kind === 'cyl') {
      const g = new THREE.CylinderGeometry(prim.top ?? prim.r, prim.r, prim.h, prim.seg ?? 12);
      const [x, y, z] = prim.base;
      if (prim.axis === 'x') { g.rotateZ(Math.PI / 2); g.translate(x, y, z); }
      else if (prim.axis === 'z') { g.rotateX(Math.PI / 2); g.translate(x, y, z); }
      else g.translate(x, y + prim.h / 2, z);
      push(solid, prim.color, g);
      return;
    }
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(prim.r, prim.h, prim.seg ?? 8, 1, prim.opacity !== undefined),
      prim.opacity !== undefined
        ? new THREE.MeshStandardMaterial({ color: prim.color, transparent: true, opacity: prim.opacity, side: THREE.DoubleSide, depthWrite: false })
        : paint(prim.color),
    );
    cone.position.set(prim.base[0], prim.base[1] + prim.h / 2, prim.base[2]);
    this.scene.add(cone);
  }

  /** The small LvTS plaque on the buildings: the logo (as on the TV) and the number, white, with a thin border. */
  private lvtsPlaque(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 240;
    const g = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const draw = (logo?: HTMLImageElement) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 240);
      g.strokeStyle = '#c9d3e6'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 234);
      if (logo) {
        const s = Math.min(470 / logo.width, 140 / logo.height), lw = logo.width * s, lh = logo.height * s;
        g.drawImage(logo, (512 - lw) / 2, 18 + (140 - lh) / 2, lw, lh);
      }
      g.fillStyle = '#1b2a5c'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 46px "Space Grotesk", Arial, sans-serif';
      g.fillText('Call 8331088', 256, 196);
      tex.needsUpdate = true;
    };
    draw();
    const img = new Image();
    img.onload = () => { draw(img); this.kick(); };
    img.src = `${this.opts.baseUrl}logo.jpg`;
    return tex;
  }

  /** One texture per name, however many boxes show it (Garden City's signs). */
  private named = new Map<string, THREE.Texture>();
  private namedTex(name: string, make: () => THREE.Texture) {
    let t = this.named.get(name);
    if (!t) { t = this.tex(make()); this.named.set(name, t); }
    return t;
  }

  /**
   * A business's logo on a sign board filling one face of a box (`tex: 'logo/file.webp:-z'`, or
   * 'logo/file.webp@#070707:-z' for a board that isn't white). The box's colour is the board's frame.
   */
  private addLogoBox(prim: Extract<Prim, { kind: 'box' }>, spec: string, face: string) {
    const [file, bg = '#ffffff'] = spec.split('@');
    const [x0, y0, z0] = prim.min, [x1, y1, z1] = prim.max;
    const w = face.endsWith('x') ? z1 - z0 : x1 - x0, h = y1 - y0;
    const board = this.logoBoard(file, bg, prim.color, Math.max(0.1, w - 0.16), Math.max(0.1, h - 0.16));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    if (face === '-z') board.position.set(cx, cy, z0 + 0.03);
    if (face === '+z') { board.rotation.y = Math.PI; board.position.set(cx, cy, z1 - 0.03); }
    if (face === '+x') { board.rotation.y = -Math.PI / 2; board.position.set(x1 - 0.03, cy, cz); }
    if (face === '-x') { board.rotation.y = Math.PI / 2; board.position.set(x0 + 0.03, cy, cz); }
    this.scene.add(board);
  }

  /** Planes showing a shared sign texture, by texture name, merged into one mesh each once the props are built. */
  private namedPlanes = new Map<string, THREE.BufferGeometry[]>();

  private addTexturedBox(prim: Extract<Prim, { kind: 'box' }>, solid?: Buckets) {
    const [x0, y0, z0] = prim.min, [x1, y1, z1] = prim.max;
    const [name, face] = (prim.tex ?? '').split(':');
    if (name.startsWith('logo/')) { this.addLogoBox(prim, name.slice(5), face); return; }
    if (solid && !prim.emissive && (name in NAMED_TEX || name === 'lvts')) {
      // a shared sign: its box joins the colour buckets, its face waits to be merged with the others like it
      this.namedTex(name, name === 'lvts' ? () => this.lvtsPlaque() : NAMED_TEX[name]);
      push(solid, prim.color, boxGeo(x0, y0, z0, x1, y1, z1));
      const w = face.endsWith('x') ? z1 - z0 : x1 - x0, h = y1 - y0, e = 0.004;
      const g = new THREE.PlaneGeometry(w, h);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
      if (face === '+x') g.rotateY(Math.PI / 2).translate(x1 + e, cy, cz);
      else if (face === '-x') g.rotateY(-Math.PI / 2).translate(x0 - e, cy, cz);
      else if (face === '+z') g.translate(cx, cy, z1 + e);
      else g.rotateY(Math.PI).translate(cx, cy, z0 - e);
      const list = this.namedPlanes.get(name) ?? [];
      list.push(g);
      this.namedPlanes.set(name, list);
      return;
    }
    let tex: THREE.Texture;
    if (name === 'tv') {
      // the LvTS logo on the TV (what the family watch), at its own shape on a white screen
      const c = document.createElement('canvas');
      c.width = 768; c.height = 405;
      const g = c.getContext('2d')!;
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
      const ct = new THREE.CanvasTexture(c);
      ct.colorSpace = THREE.SRGBColorSpace;
      tex = this.tex(ct);
      const img = new Image();
      img.onload = () => {
        const w = c.width * 0.86, h = (w * img.naturalHeight) / img.naturalWidth;
        g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
        ct.needsUpdate = true;
      };
      img.src = `${this.opts.baseUrl}logo.jpg`;
    } else if (name === 'rug') tex = this.tex(T.rug());
    else if (name === 'welcome') tex = this.tex(T.welcomeSign());
    else if (name === 'exit') tex = this.tex(T.exitSign());
    else if (name === 'clock') { this.clock = T.clockFace(); tex = this.tex(this.clock.tex); }
    else if (name in NAMED_TEX) tex = this.namedTex(name, NAMED_TEX[name]);
    else if (name === 'lvts') tex = this.namedTex(name, () => this.lvtsPlaque());
    else tex = this.tex(T.ceiling());
    if (solid && !prim.emissive) push(solid, prim.color, boxGeo(x0, y0, z0, x1, y1, z1));
    else this.scene.add(new THREE.Mesh(boxGeo(x0, y0, z0, x1, y1, z1), prim.emissive ? new THREE.MeshBasicMaterial({ color: prim.color }) : paint(prim.color)));
    const w = face.endsWith('x') ? z1 - z0 : x1 - x0;
    const h = face.endsWith('y') ? z1 - z0 : y1 - y0;
    const inset = name === 'tv' ? 0.92 : 1;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(w * inset, h * (name === 'tv' ? 0.9 : 1)),
      name === 'tv' || prim.emissive ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex }),
    );
    const e = 0.004;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    if (face === '+x') { plane.rotation.y = Math.PI / 2; plane.position.set(x1 + e, cy, cz); }
    if (face === '-x') { plane.rotation.y = -Math.PI / 2; plane.position.set(x0 - e, cy, cz); }
    if (face === '+z') { plane.position.set(cx, cy, z1 + e); }
    if (face === '-z') { plane.rotation.y = Math.PI; plane.position.set(cx, cy, z0 - e); }
    if (face === '+y') { plane.rotation.x = -Math.PI / 2; plane.position.set(cx, y1 + e, cz); }
    this.scene.add(plane);
  }

  private buildWindows(solid: Buckets) {
    const glassMat = new THREE.MeshStandardMaterial({ color: C.glass, transparent: true, opacity: 0.16, roughness: 0.08, envMapIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    const sashMat = paint(C.trim);
    const curtainTex: Partial<Record<NonNullable<WindowSpec['curtain']>, THREE.Texture>> = {};
    for (const spec of WINDOWS) {
      const wall = WALLS.find((w) => w.at === spec.at && w.line === spec.line && w.exterior)!;
      const out = spec.outward;
      const width = spec.to - spec.from, height = spec.top - spec.sill;
      const outerFace = out * (wall.t / 2 - 0.03);
      const sashCount = width > 0.8 ? 2 : 1;
      const sw = width / sashCount;
      const rig: WindowRig = { spec, sashes: [], open: 0, target: 0 };
      for (let s = 0; s < sashCount; s++) {
        const hingeAlong = s === 0 ? spec.from : spec.to;
        const dirAlong = s === 0 ? 1 : -1;
        const pivot = new THREE.Group();
        if (spec.at === 'x') pivot.position.set(spec.line + outerFace, spec.sill, hingeAlong);
        else pivot.position.set(hingeAlong, spec.sill, spec.line + outerFace);
        const sash = new THREE.Group();
        const bar = 0.04;
        const frameParts: THREE.BufferGeometry[] = [];
        const along = (a0: number, a1: number, y0: number, y1: number, depth = 0.035) => {
          const g = new THREE.BoxGeometry(Math.abs(a1 - a0), y1 - y0, depth);
          g.translate((a0 + a1) / 2, (y0 + y1) / 2, 0);
          return g;
        };
        const a0 = 0, a1 = dirAlong * sw;
        frameParts.push(
          along(a0, a1, 0, bar),
          along(a0, a1, height - bar, height),
          along(a0, a0 + dirAlong * bar, 0, height),
          along(a1 - dirAlong * bar, a1, 0, height),
          along(a0, a1, height * 0.55, height * 0.55 + 0.025),
        );
        sash.add(new THREE.Mesh(mergeGeometries(frameParts), sashMat));
        sash.add(new THREE.Mesh(along(a0, a1, 0, height, 0.006), glassMat));
        // the sash lives in the wall plane: its local x runs along the wall
        if (spec.at === 'x') sash.rotation.y = -Math.PI / 2;
        pivot.add(sash);
        this.scene.add(pivot);
        rig.sashes.push({ pivot, dir: dirAlong });
      }
      this.windows.push(rig);

      // scroll grille on the inside, as in the photos (static, merged)
      const inside = -out;
      const gz = inside * (wall.t / 2 - 0.035);
      const add = (geo: THREE.BufferGeometry) => push(solid, C.grille, geo);
      const bars = 3;
      for (let i = 1; i <= bars; i++) {
        const a = spec.from + (width * i) / (bars + 1);
        add(onWall(wall, a - 0.008, a + 0.008, spec.sill + 0.03, spec.top - 0.03, gz - 0.008, gz + 0.008));
      }
      for (const y of [spec.sill + height * 0.2, spec.sill + height * 0.8]) add(onWall(wall, spec.from + 0.03, spec.to - 0.03, y - 0.008, y + 0.008, gz - 0.008, gz + 0.008));
      for (let i = 0; i <= bars; i++) {
        const a = spec.from + (width * (i + 0.5)) / (bars + 1);
        if (a > spec.to - 0.08) continue;
        for (const y of [spec.sill + height * 0.5]) {
          const ring = new THREE.TorusGeometry(Math.min(0.08, width / (bars + 1) / 2.4), 0.008, 4, 14);
          if (spec.at === 'x') ring.rotateY(Math.PI / 2);
          if (spec.at === 'x') ring.translate(spec.line + gz, y, a); else ring.translate(a, y, spec.line + gz);
          add(ring);
        }
      }

      // curtains and rod on the room side
      if (spec.curtain) {
        const tex = curtainTex[spec.curtain] ?? (curtainTex[spec.curtain] = this.tex(T.curtain(spec.curtain)));
        const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: spec.curtain === 'sheer', opacity: spec.curtain === 'sheer' ? 0.75 : 1, side: THREE.DoubleSide });
        const face = inside * (wall.t / 2 + 0.07);
        const rodY = spec.top + 0.1;
        const rod = new THREE.CylinderGeometry(0.014, 0.014, width + 0.5, 6);
        rod.rotateZ(Math.PI / 2);
        if (spec.at === 'x') rod.rotateY(Math.PI / 2);
        if (spec.at === 'x') rod.translate(spec.line + face, rodY, (spec.from + spec.to) / 2); else rod.translate((spec.from + spec.to) / 2, rodY, spec.line + face);
        push(solid, '#6e3a20', rod);
        const panelW = spec.curtain === 'towel' ? width * 0.5 : Math.min(0.42, width * 0.35);
        const bottom = Math.max(0.05, spec.sill - 0.15);
        const panels = spec.curtain === 'towel' ? [[spec.from + 0.05, spec.from + 0.05 + panelW]] : [[spec.from - 0.2, spec.from - 0.2 + panelW], [spec.to + 0.2 - panelW, spec.to + 0.2]];
        const cloth = panels.map(([p0, p1]) => {
          const geo = new THREE.PlaneGeometry(p1 - p0, rodY - bottom);
          if (spec.at === 'x') { geo.rotateY(Math.PI / 2); geo.translate(spec.line + face, (rodY + bottom) / 2, (p0 + p1) / 2); }
          else geo.translate((p0 + p1) / 2, (rodY + bottom) / 2, spec.line + face);
          return geo;
        });
        this.scene.add(new THREE.Mesh(mergeGeometries(cloth), mat));
      }
    }
  }

  private buildDoors(solid: Buckets) {
    const handle = paint('#c9cdd1');
    for (const door of DOORS) {
      if (door.kind === 'slide') {
        const alu = '#c9ccce';
        const z = door.line;
        push(solid, alu, boxGeo(door.from, 0, z - 0.09, door.to, 0.04, z + 0.09));
        push(solid, alu, boxGeo(door.from, 2.06, z - 0.09, door.to, 2.1, z + 0.09));
        push(solid, alu, boxGeo(door.from, 0, z - 0.09, door.from + 0.04, 2.1, z + 0.09));
        push(solid, alu, boxGeo(door.to - 0.04, 0, z - 0.09, door.to, 2.1, z + 0.09));
        const mid = (door.from + door.to) / 2;
        const glass = new THREE.MeshStandardMaterial({ color: C.glass, transparent: true, opacity: 0.15, roughness: 0.08, envMapIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide });
        // fixed half
        push(solid, alu, boxGeo(mid - 0.04, 0, z + 0.01, mid, 2.06, z + 0.05));
        const fixed = new THREE.Mesh(boxGeo(door.from, 0.04, z + 0.025, mid, 2.06, z + 0.035), glass);
        this.scene.add(fixed);
        // sliding half
        const pivot = new THREE.Group();
        const hw = (door.to - door.from) / 4;
        const panel = new THREE.Group();
        const frame = paint(alu);
        for (const [x0, y0, x1, y1] of [[-hw, 0.04, hw, 0.08], [-hw, 2.02, hw, 2.06], [-hw, 0.04, -hw + 0.05, 2.06], [hw - 0.05, 0.04, hw, 2.06]]) {
          const m = new THREE.Mesh(boxGeo(x0, y0, -0.02, x1, y1, 0.02), frame);
          panel.add(m);
        }
        panel.add(new THREE.Mesh(boxGeo(-hw, 0.08, -0.005, hw, 2.02, 0.005), glass));
        const knob = new THREE.Mesh(boxGeo(-hw + 0.07, 0.95, -0.04, -hw + 0.1, 1.15, 0.04), handle);
        panel.add(knob);
        pivot.add(panel);
        pivot.position.set(0, 0, z - 0.05);
        this.scene.add(pivot);
        this.doors.push({ door, pivot, open: 0, target: 0 });
        continue;
      }
      const pivot = new THREE.Group();
      pivot.position.set(door.hinge[0], door.base ?? 0, door.hinge[1]);
      const top = door.height ?? DOOR_TOP;
      if (door.style === 'grille' || door.style === 'bars') {
        pivot.add(new THREE.Mesh(gateGeo(door.width, top, door.style), paint(door.color)));
      } else if (door.style === 'glass') {
        // a shop door: a dark frame round a pane of glass, a push bar on each face
        const fw = 0.06, frame = [
          boxGeo(0.01, 0.01, -0.025, door.width - 0.01, 0.12, 0.025), boxGeo(0.01, top - 0.08, -0.025, door.width - 0.01, top - 0.01, 0.025),
          boxGeo(0.01, 0.01, -0.025, 0.01 + fw, top - 0.01, 0.025), boxGeo(door.width - 0.01 - fw, 0.01, -0.025, door.width - 0.01, top - 0.01, 0.025),
          ...[-1, 1].map((side) => boxGeo(0.12, 1.0, side * 0.045 - 0.012, door.width - 0.12, 1.04, side * 0.045 + 0.012)),
        ];
        pivot.add(new THREE.Mesh(mergeGeometries(frame), paint(door.color)));
        const pane = new THREE.MeshStandardMaterial({ color: C.glass, transparent: true, opacity: 0.22, roughness: 0.08, envMapIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide });
        pivot.add(new THREE.Mesh(boxGeo(0.01 + fw, 0.12, -0.006, door.width - 0.01 - fw, top - 0.08, 0.006), pane));
      } else {
        pivot.add(new THREE.Mesh(boxGeo(0.02, 0.01, -0.02, door.width - 0.02, top - 0.02, 0.02), paint(door.color, surfaceFor(door.color))));
        const knobs = [-1, 1].map((side) => new THREE.SphereGeometry(0.03, 8, 6).translate(door.width - 0.09, 1.0, side * 0.045));
        pivot.add(new THREE.Mesh(mergeGeometries(knobs), handle));
        // a recessed panel on each face, for a bit of detail
        const insets = [-1, 1].map((side) => boxGeo(0.12, 0.25, side * 0.021 - 0.002, door.width - 0.12, top - 0.3, side * 0.021 + 0.002));
        const panelColor = door.color === C.doorWood ? '#a65726' : door.color === '#e9e6de' ? '#d9d5cb' : '#7a3f1f';
        pivot.add(new THREE.Mesh(mergeGeometries(insets), paint(panelColor)));
      }
      this.scene.add(pivot);
      // gates that can swing either way get their own copy, so the swing can flip at run time
      this.doors.push({ door: door.bothWays ? { ...door } : door, pivot, open: 0, target: 0 });
    }
    this.applyDoors();
  }

  private buildPoster(solid: Buckets) {
    const { x, y, z, w, h } = POSTER;
    push(solid, '#2b2f33', boxGeo(x - 0.02, y - h / 2 - 0.04, z - w / 2 - 0.04, x + 0.02, y + h / 2 + 0.04, z + w / 2 + 0.04));
    const tex = this.tex(new THREE.TextureLoader().load(`${this.opts.baseUrl}house-hunt/db-index-poster.jpg`));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: '#ffffff' }));
    plane.rotation.y = Math.PI / 2;
    plane.position.set(x + 0.025, y, z);
    this.scene.add(plane);
  }

  private buildCompound() {
    this.scene.add(new THREE.Mesh(terrain(), new THREE.MeshStandardMaterial({ map: this.lawn = this.tex(T.grass()), roughness: 0.5, side: THREE.DoubleSide })));
    const out: Buckets = new Map();
    const deep = (z0: number, z1: number) => Math.min(groundY(z0), groundY(z1)) - 0.35;

    // what holds the raised floors up: the house's plinth with a pebble-dash band, the veranda's lower wall, the balcony and landings
    push(out, C.plaster, boxGeo(-0.12, deep(-7.72, 13.12), -7.72, 11.12, -0.001, 13.12));
    push(out, C.pebble, boxGeo(-0.14, -0.55, -7.74, 11.14, -0.06, 13.14));
    push(out, C.plaster, boxGeo(0.05, deep(13.1, 15.4), 13.1, 12.25, -0.001, 15.4));
    push(out, C.plaster, boxGeo(-0.1, -0.16, 13.0, 12.3, -0.001, 15.45));
    for (const [x0, x1] of [[1.0, 3.6], [5.0, 7.6], [8.8, 11.4]]) push(out, '#2b2f33', boxGeo(x0, groundY(15.4) + 0.35, 15.4, x1, -0.55, 15.43));
    push(out, C.plaster, boxGeo(-1.5, deep(2.3, 6.3), 2.32, -0.02, -0.001, 6.28));
    push(out, C.plaster, boxGeo(-2.63, deep(2.35, 3.25), 2.37, -1.54, -0.001, 3.25));
    push(out, C.concrete, boxGeo(-2.65, -0.02, 2.35, -1.52, 0.002, 3.25));
    push(out, C.plaster, boxGeo(0.67, BACK_Y - 0.3, -8.6, 2.23, -0.001, -7.62));

    // stairs: one box per step, from below the ground up to the step's mid height
    for (const r of RAMPS) {
      if (r.style === 'drawn') continue;            // its builder draws these steps (the masjid's)
      const n = Math.max(2, Math.round(Math.abs(r.y1 - r.y0) / 0.17));
      for (let k = 0; k < n; k++) {
        const za = r.z0 + ((r.z1 - r.z0) * k) / n, zb = r.z0 + ((r.z1 - r.z0) * (k + 1)) / n;
        const z0 = Math.min(za, zb), z1 = Math.max(za, zb);
        const top = r.y0 + ((r.y1 - r.y0) * (k + 0.5)) / n;
        push(out, r.style === 'tile' ? C.stepTile : r.style === 'wood' ? '#8b5e34' : C.concrete, boxGeo(r.x0, Math.min(deep(z0, z1), top - (r.style === 'wood' ? 0.12 : 0.4)), z0, r.x1, top, z1));
        if (r.style === 'tile') {
          const nose = r.y1 > r.y0 ? z0 : z1;
          push(out, '#3b2a22', boxGeo(r.x0, top - 0.025, nose - 0.025, r.x1, top + 0.004, nose + 0.025));
        }
      }
    }

    // walls, railings and fences
    const chain: THREE.BufferGeometry[] = [];
    for (const b of BARRIERS) this.addBarrier(b, out, chain);
    if (chain.length) {
      const mat = new THREE.MeshStandardMaterial({ map: this.tex(T.chainLink()), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
      this.scene.add(new THREE.Mesh(mergeGeometries(chain), mat));
    }

    // carport: timber beams under a corrugated roof; the Ranger
    for (const z of [-6.2, -3.6, -1.0, 1.6]) push(out, '#5b4532', boxGeo(11.1, BACK_Y + 2.38, z - 0.06, 15.6, BACK_Y + 2.52, z + 0.06));
    const roofTex = this.tex(T.corrugated());
    roofTex.repeat.set(30, 1);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 10.2), new THREE.MeshStandardMaterial({ map: roofTex, side: THREE.DoubleSide }));
    roof.rotation.set(-Math.PI / 2, -0.05, 0);
    roof.position.set(13.35, BACK_Y + 2.62, -2.5);
    this.scene.add(roof);
    // the Ranger's place under the carport is the LvTS pickup now (vehicles.ts): you can drive it

    // trees
    for (const t of TREES) {
      const tree = t.kind === 'palm' ? palm(t.s, 0.3) : t.kind === 'banana' ? banana(t.s) : t.kind === 'breadfruit' ? breadfruit(t.s) : bushTree(t.s);
      tree.position.set(t.x, groundY(t.z), t.z);
      tree.rotation.y = t.x * 1.7 + t.z;
      bake(tree, out, this.scene, false);
    }

    // the neighbours: Raiwai houses on the same plots (made up, not copies of anyone's home)
    NEIGHBOURS.forEach((n, i) => {
      const w = n.x1 - n.x0, d = n.z1 - n.z0;
      const spec = { ...houseSpec(300 + i), w, d, wall: n.wall, roof: n.roof, storeys: (n.h > 5 ? 2 : 1) as 1 | 2 };
      const item: PlanItem = { kind: 'house', x: (n.x0 + n.x1) / 2, z: (n.z0 + n.z1) / 2, face: n.z0 > 0 ? 's' : 'n', w, d, spec };
      bake(this.placeRaiwai(item), out, this.scene);
    });
    // the shops across the road, and the centre line all along McFarlane Road
    this.buildShops(out);
    for (let x = -68; x < AVENUE.x1 - 1; x += 3) push(out, '#f1f1ec', boxGeo(x, ROAD_Y + 0.006, 25.7, x + 1.5, ROAD_Y + 0.012, 25.8));
    const v = van();
    v.position.set(5.5, ROAD_Y, 28.07);
    bake(v, out, this.scene, false);

    this.flush(out);
  }

  /** One thing from the Raiwai plan, built, turned to face its way and set on the ground (houses get a base on the slope). */
  private placeRaiwai(it: PlanItem): THREE.Group {
    const fp = footprint(it);
    const corners = [heightAt(fp.x0, fp.z0), heightAt(fp.x1, fp.z0), heightAt(fp.x0, fp.z1), heightAt(fp.x1, fp.z1), heightAt(it.x, it.z)];
    const lo = Math.min(...corners), hi = Math.max(...corners);
    let g: THREE.Group;
    switch (it.kind) {
      case 'house': g = R.house({ ...it.spec!, base: (it.spec!.base ?? 0.3) + (hi - lo) }); break;
      case 'flats': g = R.flats({ floors: it.floors ?? 3, w: it.w, d: it.d }); break;
      case 'campus': g = R.flats({ floors: it.floors ?? 3, w: it.w, d: it.d, wall: '#f4f3ef', trim: '#1aa0a8', roof: '#c9cdd0' }); break;
      case 'tower': g = R.tower(it.floors ?? 6); break;
      case 'church': g = R.aFrameChurch(); break;
      case 'pool': g = R.publicPool(); break;
      case 'teal': g = R.tealBuilding(); break;
      case 'field': g = R.sportsField(it.w, it.d); break;
      case 'masjid': g = R.jameMasjid(); break;
      case 'temple': g = R.hinduTemple(hi - lo, it.d, this.diwali); break;
      case 'shed': g = R.shed(it.w, it.d, it.roof); break;
      case 'arena': g = R.arena(); break;
      default: g = R.floodlight();
    }
    // blocks on the slope stand on a concrete base down to the lowest ground under them
    if ((it.kind === 'flats' || it.kind === 'campus' || it.kind === 'tower') && hi - lo > 0.05) {
      const h = hi - lo + 0.3;
      const base = new THREE.Mesh(new THREE.BoxGeometry(it.w + 0.2, h, it.d + 0.2), paint('#bdb9b0'));
      base.position.y = -h / 2;
      g.add(base);
    }
    // houses, the temple and the masjid stand at the low (road) side and build up the slope themselves (the masjid draws its
    // own raised yard and steps; standing it on the yard's height floated it 1.2 m up)
    g.position.set(it.x, it.kind === 'house' || it.kind === 'temple' || it.kind === 'masjid' ? lo : hi, it.z);
    g.rotation.y = FACE_ANGLE[it.face];
    return g;
  }

  /**
   * Raiwai around the house: McFarlane Road's houses, the side road, the
   * Methodist Church, the pool, the teal building, the Lomaiviti Training
   * Ground, flats, sheds, trees, power poles, parked cars and the Nasese bus;
   * further out the hills and the sea. See raiwaiPlan.ts for where things go.
   */
  private buildRaiwai() {
    const near: Buckets = new Map();
    // the streets further off are built a little each frame once the game is open, the nearest first (buildLater)
    const blocks = new Map<string, { at: [number, number][]; put: ((b: Buckets) => void)[] }>();
    const later = (x: number, z: number, put: (b: Buckets) => void) => {
      const k = `${Math.floor(x / PATCH / 3)}|${Math.floor(z / PATCH / 3)}`;
      const b = blocks.get(k) ?? blocks.set(k, { at: [], put: [] }).get(k)!;
      b.at.push([x, z]);
      b.put.push(put);
    };
    for (const it of PLAN) {
      if (it.far) later(it.x, it.z, (b) => bake(this.placeRaiwai(it), b, this.raiwaiFar));
      else bake(this.placeRaiwai(it), near, this.raiwaiNear);
    }

    const plant = (t: (typeof RAIWAI_TREES)[number], b: Buckets) => {
      const tree = t.kind === 'mango' ? R.mangoTree(t.s, Math.round(t.x * 13 + t.z)) : t.kind === 'palm' ? palm(t.s, 0.25) : t.kind === 'breadfruit' ? breadfruit(t.s) : R.bougainvillea(t.s, Math.round(t.x + t.z * 7));
      tree.position.set(t.x, heightAt(t.x, t.z), t.z);
      tree.rotation.y = t.x * 1.3 + t.z;
      bake(tree, b, t.far ? this.raiwaiFar : this.raiwaiNear, false);
    };
    for (const t of RAIWAI_TREES) { if (t.far) later(t.x, t.z, (b) => plant(t, b)); else plant(t, near); }

    // power poles, wired along each run
    const runs: THREE.Vector3[][][] = [];
    for (const run of POLE_RUNS) {
      const tops: THREE.Vector3[][] = [];
      for (const [x, z] of run) {
        const p = R.powerPole();
        const y = heightAt(x, z);
        p.group.position.set(x, y, z);
        // the light over the road: McFarlane Road is south (+z) of its poles, the side road west (-x) of its
        p.group.rotation.y = run[0][0] === run[run.length - 1][0] ? Math.PI / 2 : Math.PI;
        p.group.updateMatrixWorld(true);
        tops.push(p.tops.map((v) => v.clone().applyMatrix4(p.group.matrixWorld)));
        bake(p.group, near, this.raiwaiNear, false);
      }
      runs.push([0, 1, 2].map((k) => tops.map((t) => t[k])));
    }
    for (const r of runs) this.raiwaiNear.add(R.wires(r));

    // parked cars (the Nasese bus is a vehicle you can drive: buildCars)
    for (const c of PARKED) {
      const v = R.car(c.kind, c.color);
      v.position.set(c.x, ROAD_Y, c.z);
      // built along +x; nosed into a bay along z in Garden City's car park
      v.rotation.y = c.across ? (c.facing > 0 ? -Math.PI / 2 : Math.PI / 2) : c.facing > 0 ? 0 : Math.PI;
      bake(v, near, this.raiwaiNear, false);
    }

    // signs by the road: the Methodist Church, the Lomaiviti Training Ground
    for (const sg of SIGNS) {
      if (sg.logo) {
        // a big entrance sign on a plinth, the logo on it (USP)
        const y = heightAt(sg.x, sg.z);
        const g = new THREE.Group();
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 0.9), paint('#d9d5cb'));
        plinth.position.y = 0.45;
        g.add(plinth);
        for (const sx of [-2.3, 2.3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.2, 0.25), paint('#d9d5cb')); post.position.set(sx, 1.9, 0); g.add(post); }
        const board = this.logoBoard(sg.logo, sg.bg ?? '#ffffff', sg.color, 4.8, 2.4);
        board.position.set(0, 2.6, 0);
        g.add(board);
        g.position.set(sg.x, y, sg.z);
        g.rotation.y = FACE_ANGLE[sg.face];
        this.raiwaiNear.add(g);
        continue;
      }
      const g = new THREE.Group();
      const y = heightAt(sg.x, sg.z);
      for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.1), paint('#3b3f44')); post.position.set(s * 1.35, 0.8, 0); g.add(post); }
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.62, 0.08), paint(sg.color));
      board.position.y = 1.75;
      g.add(board);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.52), new THREE.MeshBasicMaterial({ map: this.tex(T.shopSign(sg.title, sg.sub, sg.color)) }));
      face.position.set(0, 1.75, -0.045);
      face.rotation.y = Math.PI;
      g.add(face);
      g.position.set(sg.x, y, sg.z);
      g.rotation.y = FACE_ANGLE[sg.face];
      bake(g, near, this.raiwaiNear);
    }

    if (this.diwali) this.decorateDiwali(near);
    this.buildRoadOut();
    const scn: Buckets = new Map(), back: Buckets = new Map();
    this.buildScenery(scn, back);
    this.flush(scn, this.scenery, PATCH * 3);
    this.flush(back, this.backdrop, PATCH * 3);
    this.scenery.add(this.backdrop);
    this.scenery.visible = this.mode === 'explore';
    this.scene.add(this.scenery);
    this.flush(near, this.raiwaiNear);
    for (const { at, put } of blocks.values()) {
      const b: Buckets = new Map();
      this.later.add(at, [...put.map((p) => () => p(b)), () => { this.flush(b, this.raiwaiFar, PATCH * 3); this.shadeNew(at); }]);
    }
    this.raiwaiFar.visible = this.mode === 'explore';
    this.scene.add(this.raiwaiNear, this.raiwaiFar);
  }

  /** Diwali only: string lights round every building, and lights, diyas and a rangoli on your own house. */
  private decorateDiwali(near: Buckets) {
    // string lights along the eaves of each neighbourhood building (height estimated per kind)
    const EAVE: Record<string, number> = { house: 2.7, church: 3.6, teal: 5.2, masjid: 4.6, shed: 2.5 };
    for (const it of PLAN) {
      if (it.far) continue;
      let h: number | undefined;
      if (it.kind === 'flats' || it.kind === 'campus') h = (it.floors ?? 3) * 2.85;
      else if (it.kind === 'tower') h = (it.floors ?? 6) * 2.85;
      else h = EAVE[it.kind];
      if (!h) continue;
      const fp = footprint(it);
      const y = heightAt((fp.x0 + fp.x1) / 2, (fp.z0 + fp.z1) / 2) + h;
      bake(D.eaveLights(fp.x0 + 0.1, fp.z0 + 0.1, fp.x1 - 0.1, fp.z1 - 0.1, y), near, this.raiwaiNear);
    }
    // your house: fairy lights along the veranda and the front roof, diyas on the veranda, a rangoli at the steps
    const vFront = 15.3, vY = 2.5;
    const house = new THREE.Group();
    house.add(D.lightString(new THREE.Vector3(0.2, vY, vFront), new THREE.Vector3(12.2, vY, vFront), 18, 0.22));
    house.add(D.lightString(new THREE.Vector3(0.2, vY, vFront), new THREE.Vector3(0.2, vY, 13.1), 6, 0.15));
    house.add(D.lightString(new THREE.Vector3(12.2, vY, vFront), new THREE.Vector3(12.2, vY, 13.1), 6, 0.15));
    house.add(D.lightString(new THREE.Vector3(0.2, 2.75, 13.0), new THREE.Vector3(11, 2.75, 13.0), 16, 0.2));
    house.add(D.diyaRow(1, vFront - 0.1, 11.6, vFront - 0.1, 0.02, 8));
    const vr = D.rangoli(0.9); vr.position.set(6.1, 0.02, 14.2); house.add(vr);
    bake(house, near, this.raiwaiNear);
    // and a welcome at the front gate, down by the road
    const gate = new THREE.Group();
    const gr = D.rangoli(0.8); gr.position.set(13.97, ROAD_Y + 0.02, 21.1); gate.add(gr);
    gate.add(D.diyaRow(12.6, 20.9, 15.4, 20.9, ROAD_Y + 0.02, 5));
    bake(gate, near, this.raiwaiNear);
  }

  /** The beach and the lagoon; and, until the real Suva has loaded, hills to the north and west and the open sea to the south. */
  private buildScenery(beach: Buckets, far: Buckets) {
    const r = rng(9);
    const hills: [number, number, number, number][] = [
      [40, -520, 330, 85], [-380, -420, 280, 70], [-560, -60, 260, 55], [420, -480, 300, 80], [640, -120, 240, 50],
    ];
    hills.forEach(([cx, cz, rad, h], i) => {
      const geo = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      geo.scale(rad, h, rad);
      geo.translate(cx, BACK_Y - 1, cz);
      push(far, i % 2 ? '#4c8a3c' : '#55943f', geo);
      // houses dotted up the side facing the town
      const toTown = Math.atan2(0 - cz, 60 - cx);
      for (let k = 0; k < 46; k++) {
        const a = toTown + (r() - 0.5) * 2.2, d = rad * (0.3 + r() * 0.6);
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const y = BACK_Y - 1 + h * Math.sqrt(Math.max(0, 1 - (d / rad) ** 2));
        const w = 6 + r() * 6, dd = 5 + r() * 4;
        push(far, ['#f4f2ec', '#cfe3f3', '#efe7d3', '#e9e9e4', '#5fc6c9'][k % 5], boxGeo(x - w / 2, y - 1, z - dd / 2, x + w / 2, y + 3, z + dd / 2));
        push(far, ['#c3c8cb', '#9c3d30', '#3f73bf', '#b4babd'][k % 4], boxGeo(x - w / 2 - 0.4, y + 3, z - dd / 2 - 0.4, x + w / 2 + 0.4, y + 3.4, z + dd / 2 + 0.4));
      }
    });
    // the sea, with the reef's line of surf
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(3200, 1400), paint('#2e6da4'));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(60, ROAD_Y - 0.3, SHORE + 700);
    this.backdrop.add(sea);
    push(far, '#d9eef2', boxGeo(-1500, ROAD_Y - 0.28, 352, 1600, ROAD_Y - 0.26, 358));
    // Raiwai Beach: sand, then the lagoon you can swim in (swim.ts) and across, with dry land where the real roads cross it
    push(beach, '#e9d9aa', boxGeo(WORLD_EDGE.x0, ROAD_Y + 0.004, BEACH.z0, SEA.x1 + 2, ROAD_Y + 0.03, SEA.z0 + 0.2));
    const water = new THREE.MeshStandardMaterial({ color: '#2fa3c4', transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.05, depthWrite: false });
    this.sky.water(water);
    for (const l of LAGOONS) {
      push(beach, '#d8c48f', boxGeo(l.x0, ROAD_Y + 0.006, SEA.z0, l.x1, ROAD_Y + 0.012, SEA.z1));
      const lagoon = new THREE.Mesh(new THREE.PlaneGeometry(l.x1 - l.x0, SEA.z1 - SEA.z0), water);
      lagoon.rotation.x = -Math.PI / 2;
      lagoon.position.set((l.x0 + l.x1) / 2, SEA.y, (SEA.z0 + SEA.z1) / 2);
      this.scenery.add(lagoon);
      // a low rim of sand round the far bank, so the water has an edge
      push(beach, '#e9d9aa', boxGeo(l.x0 - 0.6, ROAD_Y, SEA.z1 - 0.5, l.x1 + 0.6, SEA.y + 0.03, SEA.z1 + 1.2));
    }
    for (const c of SEA_CROSSINGS) for (const x of [c.x0, c.x1]) push(beach, '#e9d9aa', boxGeo(x - 0.5, ROAD_Y, SEA.z0, x + 0.5, SEA.y + 0.03, SEA.z1));
  }

  /**
   * The shops across the road (shops.ts): a building per shop, the logo on a
   * sign board above the front, a striped awning, and the front itself: glass
   * for the supermarkets, a tall blank front for the cinema, two storeys for
   * Sardaar Complex, a window and a door for the rest (or a photo of the real
   * shopfront if there is one).
   */
  private buildShops(out: Buckets) {
    for (const sp of SHOP_SPOTS) {
      if (sp.kind === 'mall') continue;          // Garden City is built from its props (gardenCity.ts)
      const b = shopBox(sp);
      const mid = (b.x0 + b.x1) / 2, w = b.x1 - b.x0;
      // the walls, windows, doors and insides are shopInsides.ts's props; here the parapet, awning and sign
      const tall = shopTall(sp.kind);
      push(out, '#e5e7eb', boxGeo(b.x0 - 0.05, b.y + tall, b.z0, b.x1 + 0.05, b.y + tall + 0.25, b.z1 + 0.05));     // parapet
      if (sp.kind === 'complex') { this.buildComplex(sp, out); continue; }
      // awning in stripes
      for (let i = 0; i < 8; i++) {
        const x0 = b.x0 + (w * i) / 8, x1 = b.x0 + (w * (i + 1)) / 8;
        push(out, i % 2 ? '#ffffff' : sp.sign, boxGeo(x0, b.y + 2.55, b.z0 - 1.1, x1, b.y + 2.62, b.z0 + 0.06));
      }
      // the sign board: the logo if there is one, otherwise the name in letters
      const signY = b.y + Math.min(tall - 0.85, 3.6);
      const bw = Math.min(w - 0.6, 8), bh = 1.4;
      if (sp.logo) {
        const board = this.logoBoard(sp.logo, sp.logoBg ?? '#ffffff', sp.sign, bw, bh);
        board.position.set(mid, signY, b.z0 - 0.04);
        this.scene.add(board);
      } else {
        const sign = this.tex(T.shopSign(sp.name, sp.kind === 'empty' ? 'COMING SOON' : sp.sub ?? (sp.offers.length ? 'Offers inside!' : ''), sp.sign));
        const board = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - 0.6, 6.4), 1.1), new THREE.MeshBasicMaterial({ map: sign }));
        board.rotation.y = Math.PI;
        board.position.set(mid, signY, b.z0 - 0.002);
        this.scene.add(board);
      }
    }
  }

  /** A sign board with a business's logo on it, fitted without stretching. Faces -z from its origin (the board's middle). */
  private logoBoard(file: string, bg: string, edge: string, bw: number, bh: number): THREE.Group {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.16, bh + 0.16, 0.08), paint(edge));
    frame.position.z = 0.02;
    g.add(frame);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ color: bg }));
    panel.rotation.y = Math.PI;
    panel.position.z = -0.025;
    g.add(panel);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true }));
    logo.rotation.y = Math.PI;
    logo.position.z = -0.03;
    logo.visible = false;
    g.add(logo);
    // the picture is fetched when you come near enough to read it (fetchLogos)
    this.logosToCome.push({ g, load: () => new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}neighbourhood/logos/${file}`, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.tex(tex);
      const img = tex.image as { width: number; height: number };
      const aspect = img.width / Math.max(1, img.height);
      const lw = Math.min(bw * 0.94, bh * 0.88 * aspect), lh = lw / aspect;
      logo.scale.set(lw, lh, 1);
      (logo.material as THREE.MeshBasicMaterial).map = tex;
      (logo.material as THREE.MeshBasicMaterial).needsUpdate = true;
      logo.visible = true;
      this.kick();
    }) });
    return g;
  }

  private logosToCome: { g: THREE.Object3D; load: () => void }[] = [];
  private logoAt = 0;
  /** Fetch the shop logos within sight, a look round twice a second. */
  private fetchLogos(now: number) {
    if (!this.logosToCome.length || now - this.logoAt < 500) return;
    this.logoAt = now;
    const at = new THREE.Vector3();
    this.logosToCome = this.logosToCome.filter((l) => {
      l.g.getWorldPosition(at);
      if (Math.hypot(at.x - this.pos[0], at.z - this.pos[1]) > LOGO_NEAR) return true;
      l.load();
      return false;
    });
  }

  /** Sardaar Complex's upper storey: red sign bands, barred windows between pillars, its name on a white panel. */
  private buildComplex(sp: ShopSpot, out: Buckets) {
    const b = shopBox(sp);
    const w = b.x1 - b.x0, z = b.z0;
    const red = sp.sign;
    // the ground floor's four shops (glass fronts, doors, insides) are shopInsides.ts's props
    push(out, red, boxGeo(b.x0 - 0.1, b.y + 2.9, z - 0.25, b.x1 + 0.1, b.y + 3.8, z + 0.06));      // the first sign band
    // upstairs: three barred windows between pillars
    for (let i = 0; i < 3; i++) {
      const cx = b.x0 + (w * (i + 0.5)) / 3;
      push(out, '#2f3a42', boxGeo(cx - 1.2, b.y + 4.4, z - 0.02, cx + 1.2, b.y + 5.8, z + 0.04));
      for (let k = -2; k <= 2; k++) push(out, '#d9d6cf', boxGeo(cx + k * 0.45 - 0.02, b.y + 4.4, z - 0.05, cx + k * 0.45 + 0.02, b.y + 5.8, z - 0.02));
    }
    for (let i = 0; i <= 3; i++) push(out, '#e9e3cf', boxGeo(b.x0 + (w * i) / 3 - 0.2, b.y + 3.8, z - 0.15, b.x0 + (w * i) / 3 + 0.2, b.y + 6.4, z + 0.05));
    push(out, red, boxGeo(b.x0 + 3.4, b.y + 6.4, z - 0.25, b.x1 + 0.1, b.y + 7.5, z + 0.06));        // the top band
    // the name: a white panel at the top left
    const name = this.tex(T.canvasTexture(256, 84, (g, cw, ch) => {
      g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, cw, ch);
      g.fillStyle = '#3a3d42'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 30px "Space Grotesk", Arial, sans-serif';
      g.fillText('SARDAAR', cw / 2, ch * 0.3); g.fillText('COMPLEX', cw / 2, ch * 0.72);
    }));
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.1), new THREE.MeshBasicMaterial({ map: name }));
    panel.rotation.y = Math.PI;
    panel.position.set(b.x0 + 1.7, b.y + 6.95, z - 0.27);
    this.scene.add(panel);
  }

  /** Draw one wall, railing or fence, sitting on whatever floor is on each side of it. */
  private addBarrier(b: Barrier, out: Buckets, chain: THREE.BufferGeometry[]) {
    if (b.kind === 'invisible' || b.kind === 'facade') return;
    const alongZ = b.a[0] === b.b[0];
    const len = alongZ ? Math.abs(b.b[1] - b.a[1]) : Math.abs(b.b[0] - b.a[0]);
    const at = (t: number): [number, number] => [b.a[0] + (b.b[0] - b.a[0]) * t, b.a[1] + (b.b[1] - b.a[1]) * t];
    const sides = (t: number) => {
      const [x, z] = at(t);
      const o = 0.12;
      return alongZ ? [heightAt(x - o, z), heightAt(x + o, z)] : [heightAt(x, z - o), heightAt(x, z + o)];
    };
    const high = (t: number) => Math.max(...sides(t));
    const low = (t: number) => Math.min(...sides(t));
    const box3 = (t0: number, t1: number, y0: number, y1: number, thick: number) => {
      const [xa, za] = at(t0), [xb, zb] = at(t1);
      const h = thick / 2;
      return alongZ ? boxGeo(xa - h, y0, Math.min(za, zb), xa + h, y1, Math.max(za, zb)) : boxGeo(Math.min(xa, xb), y0, za - h, Math.max(xa, xb), y1, za + h);
    };
    const v3 = (t: number, y: number) => { const [x, z] = at(t); return new THREE.Vector3(x, y, z); };

    if (b.kind === 'wall' || b.kind === 'block') {
      let y0 = Infinity, y1 = -Infinity;
      for (let t = 0; t <= 1.0001; t += 0.25) { y0 = Math.min(y0, low(t) - 0.35); y1 = Math.max(y1, high(t) + b.h); }
      push(out, b.kind === 'wall' ? C.plaster : '#d4d1c9', box3(0, 1, y0, y1, b.t ?? 0.2));
      return;
    }
    const sloped = Math.abs(high(0) - high(1)) > 0.05 || Math.abs(low(0) - low(1)) > 0.05;
    const n = Math.max(1, Math.ceil(len / (sloped ? 1.0 : 2.5)));
    if (b.kind === 'woven') {
      // the bure's walls: woven panels between timber posts
      push(out, '#b08850', box3(0, 1, low(0.5) - 0.05, high(0.5) + b.h, b.t ?? 0.12));
      for (let i = 0; i <= Math.max(1, Math.round(len / 1.1)); i++) {
        const t = i / Math.max(1, Math.round(len / 1.1));
        push(out, '#5b3a22', box3(Math.max(0, t - 0.06 / len), Math.min(1, t + 0.06 / len), low(t) - 0.05, high(t) + b.h + 0.05, (b.t ?? 0.12) + 0.06));
      }
      for (const y of [0.4, 0.8, 1.2]) push(out, '#8f6a3c', box3(0, 1, high(0.5) + y, high(0.5) + y + 0.04, (b.t ?? 0.12) + 0.02));
      return;
    }
    if (b.kind === 'picket') {
      // a white picket fence round the vegetable garden
      const count = Math.max(2, Math.round(len / 0.14));
      for (let i = 0; i <= count; i++) {
        const t = i / count, g = high(t);
        push(out, '#f4f1ea', box3(Math.max(0, t - 0.03 / len), Math.min(1, t + 0.03 / len), g - 0.05, g + b.h - (i % 2 ? 0.06 : 0), 0.025));
      }
      for (const y of [0.25, 0.65]) push(out, '#e7e2d6', box3(0, 1, high(0.5) + y, high(0.5) + y + 0.06, 0.04));
      return;
    }
    if (b.kind === 'low') {
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, g = high((t0 + t1) / 2);
        push(out, '#f2f0ea', box3(t0, t1, low((t0 + t1) / 2) - 0.35, g + b.h, b.t ?? 0.2));
      }
      return;
    }
    if (b.kind === 'fence') {
      const curb = b.curb ?? 0.25;
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, gm = high((t0 + t1) / 2);
        push(out, curb > 0.4 ? '#f2f0ea' : '#cfcac0', box3(t0, t1, low((t0 + t1) / 2) - 0.35, gm + curb, curb > 0.4 ? 0.2 : 0.16));
        // chain-link above the curb, a sheared quad following the ground
        const ga = high(t0), gb = high(t1);
        const p0 = v3(t0, ga + curb), p1 = v3(t1, gb + curb), p2 = v3(t1, gb + b.h - 0.05), p3 = v3(t0, ga + b.h - 0.05);
        const seg = len / n, tall = b.h - curb;
        const q = new THREE.BufferGeometry();
        q.setAttribute('position', new THREE.Float32BufferAttribute([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z], 3));
        q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, seg / 0.1, 0, seg / 0.1, tall / 0.1, 0, tall / 0.1], 2));
        q.setIndex([0, 1, 2, 0, 2, 3]);
        q.computeVertexNormals();
        chain.push(q);
        push(out, C.rail, tubeGeo(p3, p2, 0.022));
      }
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        push(out, '#c8c3b8', box3(Math.max(0, t - 0.09 / len), Math.min(1, t + 0.09 / len), low(t) - 0.3, high(t) + b.h, 0.18));
      }
      return;
    }
    // rails and grilles: posts, a top rail and a bottom rail following the floor, and balusters
    const color = b.kind === 'grille' ? C.grille : C.rail;
    const top = (t: number) => high(t) + b.h;
    const bars = Math.max(2, Math.round(len / (b.kind === 'grille' ? 0.14 : 0.13)));
    for (let i = 0; i <= n; i++) push(out, color, tubeGeo(v3(i / n, high(i / n)), v3(i / n, top(i / n)), 0.03));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      push(out, color, tubeGeo(v3(t0, top(t0)), v3(t1, top(t1)), 0.028));
      push(out, color, tubeGeo(v3(t0, high(t0) + 0.08), v3(t1, high(t1) + 0.08), 0.015));
    }
    for (let i = 1; i < bars; i++) {
      const t = i / bars;
      push(out, color, tubeGeo(v3(t, high(t) + 0.08), v3(t, top(t)), 0.009, 4));
    }
    if (b.kind === 'grille') {
      const rings = Math.max(1, Math.round(len / 0.55));
      for (let i = 0; i < rings; i++) {
        const t = (i + 0.5) / rings;
        const ring = new THREE.TorusGeometry(0.11, 0.009, 4, 16);
        if (alongZ) ring.rotateY(Math.PI / 2);
        const p = v3(t, high(t) + b.h * 0.62);
        ring.translate(p.x, p.y, p.z);
        push(out, color, ring);
      }
    }
  }

  /** The family members you are not playing, sitting where the photos have them, and the cat. */
  private buildFamily() {
    for (const c of CHARACTERS) {
      const spot = NPC_SPOTS[c.id];
      // the ones standing about stroll round near their spot now and then (the kids, Dec 2026), so they keep their arms and legs
      const { rig, strolls } = this.familyRig(c, spot);
      rig.root.position.set(spot.pos[0], spot.pos[1], spot.pos[2]);
      rig.root.rotation.y = spot.yaw;
      this.scene.add(rig.root);
      const room = roomAtLevel(spot.pos[0], spot.pos[2], spot.pos[1])?.id ?? null;
      this.npcs.push({
        id: c.id, char: c, rig, spot, obb: spot.collide ? bodyOBB(spot.pos[0], spot.pos[2]) : undefined, baseQuat: rig.head.quaternion.clone(),
        at: [...spot.pos] as XYZ, yaw: spot.yaw, walk: strolls ? { to: null, wait: 2 + Math.random() * 8, phase: 0, room } : undefined,
      });
    }
    this.setCharacter(this.char.id);
  }

  /**
   * The family strolling (the kids, Dec 2026): each one standing about now and then walks a few steps to somewhere
   * nearby in the same room or yard, waits a while, and goes on. They stop for you when you come close or talk to them.
   */
  private stepStrolls(dt: number) {
    const R = 0.28, HOME = 3.5, SPEED = 0.75;
    const doors = this.shutDoorBodies();
    this.npcs.forEach((n, i) => {
      const w = n.walk;
      if (!w || !n.rig.root.visible || n.visitor) return;
      const near = Math.hypot(this.pos[0] - n.at[0], this.pos[1] - n.at[2]) < 1.8;
      let moving = 0;
      if (this.talkingTo === i || near || this.state !== 'playing') {
        w.to = null;
      } else if (w.wait > 0) {
        w.wait -= dt;
      } else if (!w.to) {
        // somewhere close by that's clear, on the same floor, in the same room or yard
        for (let k = 0; k < 6 && !w.to; k++) {
          const a = Math.random() * Math.PI * 2, d = 1 + Math.random() * (HOME - 1);
          const x = n.spot.pos[0] + Math.cos(a) * d, z = n.spot.pos[2] + Math.sin(a) * d, y = n.spot.pos[1];
          if ((roomAtLevel(x, z, y)?.id ?? null) !== w.room || Math.abs(floorAt(x, z, y) - y) > 0.05) continue;
          if (blocked([x, z], R + 0.1, this.solid, doors, y)) continue;
          w.to = [x, z];
        }
        if (!w.to) w.wait = 3;
      } else {
        const dx = w.to[0] - n.at[0], dz = w.to[1] - n.at[2], d = Math.hypot(dx, dz);
        if (d < 0.15) { w.to = null; w.wait = 4 + Math.random() * 9; }
        else {
          const step = Math.min(d, SPEED * dt), to = moveAndSlide([n.at[0], n.at[2]], (dx / d) * step, (dz / d) * step, R, this.solid, doors, n.at[1]);
          if (Math.hypot(to[0] - n.at[0], to[1] - n.at[2]) < step * 0.3) { w.to = null; w.wait = 2; }
          else {
            n.at = [to[0], n.at[1], to[1]];
            n.yaw = Math.atan2(-dx, -dz);
            moving = 1;
          }
        }
      }
      if (moving) w.phase += dt * 6;
      n.rig.root.position.set(n.at[0], n.at[1], n.at[2]);
      n.rig.root.rotation.y = n.yaw;
      animate(n.rig, w.phase, moving);
      if (n.obb) n.obb = bodyOBB(n.at[0], n.at[2]);
    });
  }

  /** The doors that are shut (the family don't stroll through them). */
  private shutDoorBodies(): OBB[] { return this.doors.filter((d) => d.open < 0.4).map((d) => doorOBB(d.door, d.open)); }

  /** Who you play. Only takes effect between runs. */
  /** Loma Castle's swings: two ropes and a seat on a pivot under the beam, swung by whoever's on it. */
  private buildSwings() {
    const rope = paint('#2f343a'), seat = paint('#e02424');
    for (const sw of SWINGS) {
      const pivot = new THREE.Group();
      pivot.position.set(sw.x, sw.pivot, sw.z);
      for (const dx of [-0.26, 0.26]) pivot.add(new THREE.Mesh(boxGeo(dx - 0.012, -sw.rope + 0.04, -0.012, dx + 0.012, 0, 0.012), rope));
      const board = new THREE.Mesh(boxGeo(-0.32, -sw.rope - 0.03, -0.13, 0.32, -sw.rope + 0.03, 0.13), seat);
      board.castShadow = true;
      pivot.add(board);
      this.scene.add(pivot);
      this.swingRigs.push({ pivot, angle: 0, rider: null });
    }
  }

  /** How you're posed now (Pose). */
  private poseNow(): number {
    if (this.driving >= 0) return poseForVehicle(this.driving);
    if (this.riding) return RIDING;
    if (this.seat?.kind === 'pew') return worshipPoseNumber('pray');
    if (this.seat?.kind === 'salah') return this.salah?.phase === 'pray' ? worshipPoseNumber(SALAH[salahAt(this.salah.t).i].pose) : Pose.stand;
    if (this.seat?.kind === 'swing') return Pose.swing;
    if (this.seat?.kind === 'bench') return Pose.seat;
    if (this.seat?.kind === 'floor' || this.sliding) return Pose.floor;
    return Pose.stand;
  }

  /** Your figure in its pose (sitting, or standing to walk). */
  private applyMyPose() {
    const p = this.poseNow();
    if (p === this.posed) return;
    this.posed = p;
    if (!this.player) return;
    if (this.driving >= 0) applyPose(this.player, 'sit', DIMS[this.cars[this.driving].spec.kind].sit);
    else if (this.riding) applyPose(this.player, 'sit', DIMS[this.riding.kind].sit);
    else if (this.seat?.kind === 'pew') applyPose(this.player, 'pray', PEWS[this.seat.i].seat);
    else if (this.seat?.kind === 'salah' && this.salah?.phase === 'pray') return;   // the prayer moves the figure every frame (stepSalah)
    else if (p === Pose.seat) applyPose(this.player, 'sit', SEATS[this.seat!.i].seat);
    else if (p === Pose.swing) applyPose(this.player, 'sit', SWING_SEAT);
    else if (p === Pose.floor) applyPose(this.player, 'floor');
    else applyPose(this.player, this.char.crawl ? 'crawl' : 'stand');
  }

  /** Your eyes' height above your feet: lower when you sit. */
  private eyeNow(): number {
    const p = this.poseNow();
    if (p === Pose.stand) return this.char.eye;
    const hip = this.player?.hip ?? this.char.eye * 0.55;
    if (this.driving >= 0) { const d = DIMS[this.cars[this.driving].spec.kind]; return this.char.eye - hip + d.sit + d.seat[1]; }
    if (this.riding) return this.char.eye - hip + DIMS[this.riding.kind].sit + RIDE_SEATS[this.riding.kind][this.riding.s][1];
    if (this.seat?.kind === 'pew') return this.char.eye - hip + PEWS[this.seat.i].seat;
    if (this.seat?.kind === 'salah') return this.char.eye * this.salahEye();
    const seat = p === Pose.floor ? 0.1 : p === Pose.seat ? SEATS[this.seat!.i].seat : SWING_SEAT;
    return this.char.eye - hip + seat;
  }

  /** On the bouncy castle (its floor, or bouncing over it)? */
  private onBouncy(): boolean { return !!roomAtLevel(this.pos[0], this.pos[1], this.floorY)?.bouncy; }

  /** Sit down where you are (Z, or 🪑 on a phone), or get up again. */
  toggleSit() {
    if (this.state !== 'playing' || this.riding) return;
    if (this.seat) { this.standUp(); return; }
    if (this.air || this.sliding || this.char.crawl) return;
    this.seat = { kind: 'floor', i: -1, yaw: this.yaw };
    this.vel = [0, 0];
    this.started = true;
    this.applyMyPose();
    this.sfx.sit();
  }

  /** Sit on a bench or a swing (SEATS). */
  private sitOn(i: number) {
    const s = SEATS[i];
    if (s.swing !== undefined) {
      const rig = this.swingRigs[s.swing];
      if (rig.rider && rig.rider !== 'me') { this.cb.onHint?.('Someone is already on that swing. Try another one!'); return; }
      rig.rider = 'me';
      this.seat = { kind: 'swing', i, yaw: s.yaw };
      this.swingAmp = 0.3;
      this.swingT = 0;
      this.cb.onHint?.('🎠 On the swing! Hold W (or push forward) to swing higher, S to slow down, E to get off.');
    } else {
      this.seat = { kind: 'bench', i, yaw: s.yaw };
      this.pos = [s.x, s.z];
      this.floorY = s.y ?? heightAt(s.x, s.z);
    }
    this.yaw = s.yaw;
    this.vel = [0, 0];
    this.air = false;
    this.vy = 0;
    this.started = true;
    this.applyMyPose();
    this.sfx.sit();
  }

  /** Get up from wherever you're sitting (off the bench or swing, onto your feet beside it). */
  private standUp() {
    const st = this.seat;
    if (!st) return;
    this.seat = null;
    if (st.kind === 'pew' || st.kind === 'salah') {
      if (st.kind === 'pew') { const pw = PEWS[st.i]; this.pos = [pw.stand[0], pw.stand[1]]; this.floorY = heightAt(pw.stand[0], pw.stand[1]); }
      this.salah = null;
      this.posed = -1;        // the prayer posed the figure frame by frame: pose it afresh
      if (!this.thirdBeforePray && this.third) this.toggleView();
      this.pitch = 0;
    } else if (st.kind !== 'floor') {
      const s = SEATS[st.i];
      if (s.swing !== undefined) { this.swingRigs[s.swing].rider = null; }
      this.pos = [s.stand[0], s.stand[1]];
      this.floorY = s.y ?? heightAt(s.stand[0], s.stand[1]);
    }
    this.applyMyPose();
  }

  /** The camera stands back to show you praying (first person comes back when you get up). */
  private prayCamera() {
    this.thirdBeforePray = this.third;
    if (!this.third) this.toggleView();
  }

  /** Sit in a pew in the church, head bowed, hands together (PEWS). */
  private sitInPew(i: number) {
    if (this.seat) this.standUp();
    const pw = PEWS[i];
    this.prayCamera();
    this.seat = { kind: 'pew', i, yaw: pw.yaw };
    this.pos = [pw.x, pw.z];
    this.floorY = heightAt(pw.x, pw.z);
    this.vel = [0, 0]; this.air = false; this.vy = 0; this.started = true;
    this.yaw = pw.yaw + 2.3;     // the camera in front of you and to one side, looking back: you, praying
    this.pitch = -0.32;
    this.applyMyPose();
    this.sfx.sit();
    this.cb.onHint?.('🙏 Head bowed, hands together: a quiet prayer. Drag to look around; move or press E to stand up.');
  }

  /** Stand on a row in the masjid's prayer hall (PRAYER_MATS) and line up to the Qibla with the compass. */
  private lineUp(i: number) {
    if (this.seat) this.standUp();
    const m = PRAYER_MATS[i];
    this.prayCamera();
    this.seat = { kind: 'salah', i, yaw: this.yaw };
    this.salah = { phase: 'lineup', held: 0, t: 0 };
    this.pos = [m.x, m.z];
    this.floorY = heightAt(m.x, m.z);
    this.vel = [0, 0]; this.air = false; this.vy = 0; this.started = true;
    this.pitch = -0.2;
    this.applyMyPose();
    // (the compass panel says the rest: which way, how far to turn)
  }

  /** Lined up: the prayer begins, facing the Qibla exactly, the camera round to your side to show each movement. */
  private startSalah() {
    if (!this.salah || this.seat?.kind !== 'salah') return;
    this.salah.phase = 'pray';
    this.salah.t = 0;
    this.seat.yaw = QIBLA_YAW;
    this.yaw = QIBLA_YAW + 1.2;
    this.pitch = -0.24;
    this.sfx.unlock();
    this.notice(`✅ Facing the Qibla, ${Math.round(QIBLA_BEARING)}° ${compassPoint(QIBLA_BEARING)}. Allāhu Akbar!`);
  }

  /** On a prayer mat: lining up (A and D or the stick turn you, slowly near the Qibla; W or S gets you up), then the prayer, which moving stops. */
  private stepSalah(dt: number, fwd: number, side: number) {
    const s = this.salah, st = this.seat;
    if (!s || !st) return;
    if (s.phase === 'lineup') {
      if (Math.abs(fwd) > 0.5) { this.standUp(); return; }
      if (Math.abs(side) > 0.1) {
        const rate = Math.abs(turnToQibla(this.yaw)) < 10 ? LINE_UP.fine : LINE_UP.turn;
        this.yaw -= side * rate * (Math.PI / 180) * dt;
      }
      st.yaw = this.yaw;
      s.held = Math.abs(turnToQibla(this.yaw)) <= LINE_UP.within ? s.held + dt : 0;
      if (s.held >= LINE_UP.hold) this.startSalah();
      return;
    }
    if (Math.hypot(fwd, side) > 0.5) { this.notice('🕋 Salah stopped.'); this.standUp(); return; }
    s.t += dt;
    if (salahAt(s.t).done) {
      this.notice('🤲 Salah complete. Muslims pray five times a day: Fajr, Dhuhr, Asr, Maghrib and Isha.');
      this.standUp();
    }
  }

  /** Eye height while praying, as a share of standing: moving with the figure from one position to the next. */
  private salahEye(): number {
    const s = this.salah;
    if (!s || s.phase !== 'pray') return 1;
    const at = salahAt(s.t), k = at.k * at.k * (3 - 2 * at.k);
    const a = at.i > 0 ? PRAY_EYE[SALAH[at.i - 1].pose] : 1, b = PRAY_EYE[SALAH[at.i].pose];
    return a + (b - a) * k;
  }

  /** The compass (lining up) and the words of each position (praying), over the game. */
  private makePrayPanel() {
    const NS = 'http://www.w3.org/2000/svg';
    const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      return e;
    };
    const root = document.createElement('div');
    root.className = 'hh-qibla';
    root.setAttribute('aria-live', 'polite');
    // where it sits, and how big it is, is in HouseGame's CSS (.hh-qibla): to one side, never over the one who's praying
    const touch = !!this.opts.touch;
    Object.assign(root.style, { display: 'none', alignItems: 'center', borderRadius: '16px', background: 'rgba(15,23,42,0.86)', color: '#fff', pointerEvents: 'none', zIndex: '6', boxShadow: '0 6px 20px rgba(0,0,0,0.25)' });
    const svg = el('svg', { width: touch ? 46 : 78, height: touch ? 46 : 78, viewBox: '-50 -50 100 100' });
    svg.style.flex = '0 0 auto';
    const ring = el('circle', { r: 46, fill: '#f8fafc', stroke: '#64748b', 'stroke-width': 4 });
    const dial = el('g', {});
    for (let a = 0; a < 360; a += 30) {
      const r = (a * Math.PI) / 180;
      dial.append(el('line', { x1: Math.sin(r) * 37, y1: -Math.cos(r) * 37, x2: Math.sin(r) * 43, y2: -Math.cos(r) * 43, stroke: '#94a3b8', 'stroke-width': a % 90 ? 2 : 3 }));
    }
    for (const [t, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const) {
      const r = (a * Math.PI) / 180, txt = el('text', { x: Math.sin(r) * 28, y: -Math.cos(r) * 28 + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 800, fill: t === 'N' ? '#dc2626' : '#334155' });
      txt.textContent = t;
      dial.append(txt);
    }
    // the Kaaba on the dial, at the Qibla's bearing: a black cube with a gold band
    const q = (QIBLA_BEARING * Math.PI) / 180, kx = Math.sin(q) * 33, ky = -Math.cos(q) * 33;
    const kaaba = el('g', { transform: `translate(${kx.toFixed(2)} ${ky.toFixed(2)})` });
    kaaba.append(el('rect', { x: -7, y: -7, width: 14, height: 14, rx: 1.5, fill: '#111827' }), el('rect', { x: -7, y: -3.5, width: 14, height: 2.6, fill: '#d4a537' }));
    dial.append(kaaba);
    svg.append(ring, dial, el('path', { d: 'M0,-49 L-7,-35 L7,-35 Z', fill: '#ef4444' }), el('circle', { r: 3, fill: '#334155' }));
    const text = document.createElement('div');
    root.append(svg, text);
    this.container.appendChild(root);
    return { root, dial, ring, text, shown: '' };
  }

  private updatePrayPanel() {
    const s = this.salah;
    if (!s) {
      if (this.prayPanel?.shown) { this.prayPanel.root.style.display = 'none'; this.prayPanel.shown = ''; }
      return;
    }
    const pp = this.prayPanel ?? (this.prayPanel = this.makePrayPanel());
    pp.root.style.display = 'flex';
    const yaw = this.seat?.yaw ?? this.yaw, heading = bearingOfYaw(yaw), off = turnToQibla(yaw), on = s.phase === 'pray' || Math.abs(off) <= LINE_UP.within;
    pp.dial.setAttribute('transform', `rotate(${(-heading).toFixed(1)})`);
    pp.ring.setAttribute('stroke', on ? '#22c55e' : '#64748b');
    let html: string;
    if (s.phase === 'lineup') {
      html = `<b>🕋 Line up to the Qibla</b><br>Qibla ${Math.round(QIBLA_BEARING)}° ${compassPoint(QIBLA_BEARING)} · you face ${Math.round(heading)}° ${compassPoint(heading)}<br>`
        + (on ? '✓ Facing the Qibla. Hold still…' : `Turn ${off > 0 ? 'right' : 'left'} ${Math.round(Math.abs(off))}°`);
    } else {
      const at = salahAt(s.t), step = SALAH[at.i];
      html = `<b>${step.name}</b> · rakʿah ${step.rakah} of 2 · ${Math.ceil(SALAH_SECS - s.t)} s<br>${step.say ? `<i>${step.say}</i><br>` : ''}<span style="opacity:0.85">${step.does}</span>`;
    }
    if (html !== pp.shown) { pp.text.innerHTML = html; pp.shown = html; }
  }

  /** On a swing: W swings you higher, S slows you down; you go where the seat goes. */
  private ride(dt: number, push: number) {
    const s = SEATS[this.seat!.i], sw = SWINGS[s.swing!], rig = this.swingRigs[s.swing!];
    if (push > 0.1) this.swingAmp = Math.min(SWING_MAX, this.swingAmp + dt * 0.35);
    else if (push < -0.1) this.swingAmp = Math.max(0.04, this.swingAmp - dt * 0.6);
    else this.swingAmp = Math.max(0.12, this.swingAmp - dt * 0.03);
    this.swingT += dt;
    const a = this.swingAmp * Math.sin(swingRate(sw.rope) * this.swingT);
    rig.angle = a;
    this.pos = [sw.x, sw.z - sw.rope * Math.sin(a)];
    this.floorY = sw.pivot - sw.rope * Math.cos(a) + 0.03 - SWING_SEAT;
    this.vel = [0, 0];
  }

  /** Swings nobody is on settle; each one is drawn at its angle. */
  private stepSwings(dt: number) {
    for (const rig of this.swingRigs) {
      if (!rig.rider) rig.angle *= Math.exp(-dt * 1.2);
      rig.pivot.rotation.x = rig.angle;
    }
  }

  setCharacter(id: string) {
    this.standUp();
    this.sliding = false;
    this.posed = Pose.stand;
    this.char = characterById(id);
    for (const n of this.npcs) n.rig.root.visible = n.id !== this.char.id;
    if (this.player) {
      this.scene.remove(this.player.root);
      this.player.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    }
    this.player = buildFigure(wearing(this.char.look, this.outfits[this.char.id]), this.char.crawl ? 'crawl' : 'stand');
    dressFigure(this.player, this.worn);
    this.player.root.visible = this.third;
    this.scene.add(this.player.root);
    this.markPlayerShadow();
    this.refreshShadows();
    this.perkKey = undefined;
    this.minimap.exitKnown = !!this.char.knowsWay;
    this.chores?.setBaby(!!this.char.crawl);
    this.kick();
  }

  /** A perk's live readout: warmer/colder, or the Golden Chip's room. */
  private updatePerk() {
    let pill: PerkPill | null = null;
    if (!this.golden && (this.state === 'playing' || this.state === 'paused')) {
      const spot = GOLDEN_SPOTS[this.goldenIndex];
      if (this.char.sense) {
        const d = Math.hypot(spot.pos[0] - this.pos[0], spot.pos[2] - this.pos[1]);
        const level = d < 3.5 ? 3 : d < 7 ? 2 : d < 12 ? 1 : 0;
        pill = { text: SENSE[level], tone: `sense-${level}`, title: 'How close the Golden Chip is' };
      } else if (this.char.chipRoom) {
        pill = { text: `📍 ${ROOMS.find((r) => r.id === spot.room)?.name ?? 'Somewhere'}`, tone: 'hint', title: 'The family group chat says the Golden Chip is in this room' };
      }
    }
    const key = pill ? pill.tone + pill.text : '';
    if (key !== this.perkKey) { this.perkKey = key; this.cb.onPerk?.(pill); }
  }

  /** Nothing tall (a wall, a shut door) between you and the point (x, z). */
  private clearLine(x: number, z: number): boolean {
    const [px, pz] = this.pos;
    const n = Math.ceil(Math.hypot(x - px, z - pz) / 0.1);
    const panels = this.doorPanels();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (blocked([px + (x - px) * t, pz + (z - pz) * t], 0.02, this.worldCam, panels)) return false;
    }
    return true;
  }

  get character(): Character { return this.char; }

  /** Hunt or explore. Only between runs (call reset() after). */
  setMode(mode: GameMode) {
    this.mode = mode;
    // exploring opens up the view: the whole of Raiwai, the hills and the sea
    const explore = mode === 'explore';
    this.raiwaiFar.visible = explore;
    this.scenery.visible = explore && this.sceneryShown;
    if (this.suva) this.suva.world.root.visible = explore;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = explore ? 70 : 34;
    this.applyQuality();
    this.followSun();
    this.refreshShadows();
    this.minimap.showExit = mode === 'hunt';
    this.minimap.setMode(mode);
    this.leaveCar();
    this.parkCars();
    this.games.visible = explore;
    this.avenue.visible = explore;
    this.xmas.visible = explore;
    this.zone.visible = explore;
    this.site.root.visible = explore;
    if (!explore && this.craneOn) this.leaveCrane();
    if (!explore && this.flying) this.landDrone();
  }
  get gameMode(): GameMode { return this.mode; }

  /** Other visitors' approved characters, standing along the footpath across the road. */
  setNeighbours(list: VisitorCharacter[]) {
    for (const n of this.npcs.filter((x) => x.visitor)) {
      this.scene.remove(n.rig.root);
      n.rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    }
    this.npcs = this.npcs.filter((x) => !x.visitor);
    if (this.talkingTo !== null && this.talkingTo >= this.npcs.length) this.endTalk();
    list.slice(0, VISITOR_SPOTS.length).forEach((v, i) => {
      const c = visitorCharacter(v.name, v.look, v.id, false);
      const pos = VISITOR_SPOTS[i];
      const spot: NpcSpot = { pos, yaw: visitorYaw(i), pose: 'stand', collide: true };
      const rig = buildFigure(c.look, 'stand');
      bakeStatic(rig);
      rig.root.position.set(pos[0], pos[1], pos[2]);
      rig.root.rotation.y = spot.yaw;
      this.scene.add(rig.root);
      rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.npcs.push({ id: c.id, char: c, rig, spot, obb: bodyOBB(pos[0], pos[2]), baseQuat: rig.head.quaternion.clone(), visitor: true, at: [pos[0], pos[1], pos[2]], yaw: spot.yaw });
    });
    this.refreshShadows();
    this.kick();
  }

  // ── other players (the shared world) ─────────────────────────────────────
  /** Where you are, for the shared world: [x, feet height, z, facing]. */
  netPos(): number[] {
    if (this.driving >= 0) { const c = this.cars[this.driving]; return [c.x, c.y, c.z, c.yaw, poseForVehicle(this.driving)]; }
    if (this.flying) return [this.flying.from[0], this.floorY, this.flying.from[1], this.flying.yaw0, 0];   // friends see you standing at the controls
    if (this.riding) return [...this.riding.at];   // the world keeps a passenger where the vehicle is
    const p = this.poseNow();
    return [this.pos[0], this.floorY, this.pos[1], this.seat ? this.seat.yaw : this.yaw, ...(p ? [p] : [])];
  }

  /** A passenger has nothing to tell the shared world about where they are: the world keeps them with the vehicle. */
  netQuiet(): boolean { return !!this.riding; }

  /** What you've put on from the star shops (starShop.ts): on your figure, and on every car and pickup. */
  setWorn(worn: string[]) {
    this.worn = [...worn];
    if (!this.flying) this.parkDrone();
    if (this.player) dressFigure(this.player, this.worn);
    for (const c of this.cars) if (c.spec.kind !== 'bus') {
      dressCar(c.model, this.worn);
      // its simple copy is made again, in the new colours
      if (c.far) { c.far.removeFromParent(); for (const m of c.far.children) (m as THREE.Mesh).geometry.dispose(); c.far = undefined; }
    }
  }

  /** A chat box or panel is open (keys go to it, and freeing the mouse doesn't pause the game). */
  setUiOpen(on: boolean) {
    this.uiOpen = on;
    if (on) { this.keys.clear(); this.touchMove = [0, 0]; }
  }

  /** Someone else joined (or was already there): their figure, with their name over their head. */
  remoteAdd(id: string, look: Look, name: string, sub: string | undefined, p: number[], crawl = false, ride?: [string, number]) {
    this.remoteRemove(id);
    const rig = buildFigure(look, crawl ? 'crawl' : 'stand');
    bakeMoving(rig);
    rig.root.position.set(p[0], p[1], p[2]);
    rig.root.rotation.y = p[3];
    rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
    const tag = labelSprite(name, sub);
    tag.position.set(0, (crawl ? 0.55 : look.height) + 0.32, 0);
    rig.root.add(tag);
    this.scene.add(rig.root);
    this.remotes.set(id, { look, rig, tag, target: [...p], crawl, pose: Pose.stand, swingT: Math.random() * 3, phase: 0, speed: 0, vx: 0, vz: 0, height: crawl ? 0.55 : look.height, bubbleUntil: 0, name, ride: ride ? { d: ride[0], s: ride[1] } : undefined, lastDrive: vehicleForPose(p[4] ?? 0) >= 0 ? [p[0], p[1], p[2], p[3]] : undefined });
    this.kick();
  }

  remoteMove(id: string, p: number[]) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.target = p;
    if (vehicleForPose(p[4] ?? 0) >= 0) r.lastDrive = [p[0], p[1], p[2], p[3]];
  }

  remoteRemove(id: string) {
    const r = this.remotes.get(id);
    if (!r) return;
    if (r.swing !== undefined && this.swingRigs[r.swing]?.rider === id) this.swingRigs[r.swing].rider = null;
    // driving when they went: the vehicle stays where they left it
    const v = vehicleForPose(r.pose);
    if (v >= 0) this.carFree(v, r.lastDrive);
    this.remoteCar(r, -1);
    r.rig.root.removeFromParent();
    r.rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((o as THREE.Sprite).isSprite) { const mat = (o as THREE.Sprite).material; mat.map?.dispose(); mat.dispose(); }
      else if (m.isMesh) m.geometry.dispose();
    });
    this.remotes.delete(id);
  }

  remoteClear() { for (const id of [...this.remotes.keys()]) this.remoteRemove(id); }

  /** A speech bubble over their head for a few seconds. */
  remoteSay(id: string, text: string) {
    const r = this.remotes.get(id);
    if (!r) return;
    if (r.bubble) { r.rig.root.remove(r.bubble); r.bubble.material.map?.dispose(); r.bubble.material.dispose(); }
    r.bubble = bubbleSprite(text);
    r.bubble.position.set(0, r.height + 0.85, 0);
    r.rig.root.add(r.bubble);
    r.bubbleUntil = performance.now() + 7000;
  }

  /** Ease everyone towards where they last were, walk their legs, and only draw the nearest few. */
  private stepRemotes(dt: number, now: number) {
    const k = 1 - Math.exp(-dt * 9);
    for (const [id, r] of this.remotes) {
      const root = r.rig.root;
      // a passenger is part of the vehicle they're in: no walking, no easing
      if (r.ride) {
        this.stepRider(r);
        if (r.bubble && now > r.bubbleUntil) { root.remove(r.bubble); r.bubble.material.map?.dispose(); r.bubble.material.dispose(); r.bubble = undefined; }
        continue;
      }
      if (r.host) this.detachRider(r);
      const [tx, ty, tz, tr] = r.target;
      // how they're posed: sitting on a seat or a swing, on the ground, or standing
      const pose = r.target[4] ?? Pose.stand;
      if (pose !== r.pose) {
        const was = vehicleForPose(r.pose), now2 = vehicleForPose(pose);
        r.pose = pose;
        this.remoteCar(r, now2);
        // one vehicle, one copy: while they drive it yours stays out of the way, and where they get out is where it stays
        if (was >= 0 && was !== now2) this.carFree(was, r.lastDrive);
        if (now2 >= 0) this.carBusy(now2);
        // getting into or out of a vehicle is a jump, not a glide: gliding would drag a bus-sized body through whoever is standing between
        if (was !== now2 && (was >= 0 || now2 >= 0)) {
          root.position.set(tx, ty, tz);
          root.rotation.y = tr;
          r.vx = 0; r.vz = 0; r.speed = 0;
        }
        if (r.car) { r.pose = pose; }
        else if (worshipPoseOf(pose)) applyPose(r.rig, worshipPoseOf(pose)!, CHURCH_PEWS.seatTop);   // praying: in a pew, or a position of the salah
        else applyPose(r.rig, pose === Pose.floor ? 'floor' : pose === Pose.seat || pose === Pose.swing ? 'sit' : r.crawl ? 'crawl' : 'stand', pose === Pose.seat ? 0.46 : SWING_SEAT);
        if (r.swing !== undefined && this.swingRigs[r.swing]?.rider === id) this.swingRigs[r.swing].rider = null;
        r.swing = pose === Pose.swing ? SWINGS.findIndex((sw) => Math.abs(sw.x - tx) < 0.8 && Math.abs(sw.z - tz) < 2.6) : undefined;
        if (r.swing === -1) r.swing = undefined;
      }
      // on a swing: it swings them (here, from its own clock: near enough to theirs)
      if (r.swing !== undefined) {
        const sw = SWINGS[r.swing], rig = this.swingRigs[r.swing];
        if (!rig.rider || rig.rider === id) {
          rig.rider = id;
          r.swingT += dt;
          const a = 0.5 * Math.sin(swingRate(sw.rope) * r.swingT);
          rig.angle = a;
          root.position.set(sw.x, sw.pivot - sw.rope * Math.cos(a) + 0.03 - SWING_SEAT, sw.z - sw.rope * Math.sin(a));
          root.rotation.y = tr;
          if (r.bubble && now > r.bubbleUntil) { root.remove(r.bubble); r.bubble.material.map?.dispose(); r.bubble.material.dispose(); r.bubble = undefined; }
          continue;
        }
      }
      const dx = tx - root.position.x, dz = tz - root.position.z;
      const far = Math.hypot(dx, dz);
      if (far > 12) root.position.set(tx, ty, tz);   // a jump across the map (a gap in the updates): no sliding
      else { root.position.x += dx * k; root.position.z += dz * k; root.position.y += (ty - root.position.y) * k; }
      const turn = Math.atan2(Math.sin(tr - root.rotation.y), Math.cos(tr - root.rotation.y));
      root.rotation.y += turn * k;
      const moved = far > 12 ? 0 : Math.hypot(dx * k, dz * k);
      const ease = Math.min(1, dt * 6);
      r.vx += ((far > 12 ? 0 : (dx * k) / Math.max(dt, 1e-3)) - r.vx) * ease;
      r.vz += ((far > 12 ? 0 : (dz * k) / Math.max(dt, 1e-3)) - r.vz) * ease;
      r.speed += (moved / Math.max(dt, 1e-3) - r.speed) * Math.min(1, dt * 8);
      r.phase += moved * 3.4;
      if (!r.car) animate(r.rig, r.phase, Math.min(1, r.speed / 2.4));
      if (r.bubble && now > r.bubbleUntil) { root.remove(r.bubble); r.bubble.material.map?.dispose(); r.bubble.material.dispose(); r.bubble = undefined; }
    }
    // the nearest 16 within 90 m are drawn (figures aren't cheap on a phone)
    if ((this.remoteSort -= dt) <= 0) {
      this.remoteSort = 0.5;
      const list = [...this.remotes.values()].filter((r) => !r.ride).map((r) => ({ r, d: Math.hypot(r.rig.root.position.x - this.pos[0], r.rig.root.position.z - this.pos[1]) })).sort((a, b) => a.d - b.d);
      let made = false;   // one new copy at a time
      list.forEach(({ r, d }, i) => { r.rig.root.visible = i < LEVELS[this.level].people && d < 90;
        // a long way off they're drawn as one piece (the walk can't be seen from there), not a dozen
        const plain = d > 22 && !r.car && !r.crawl && r.pose === Pose.stand;
        if (plain && !r.plain && !made) { made = true; r.plain = onePiece(r.look) ?? undefined; if (r.plain) { r.plain.receiveShadow = true; r.rig.root.add(r.plain); } }
        if (r.plain) { r.plain.visible = plain; r.rig.body.visible = !plain; }
      });
    }
  }

  // ── Hop & Climb and the Riddle Hunt (hopClimb.ts) ───────────────────────
  private buildGames() {
    const g = this.course;
    const b: Buckets = new Map(), posts: Buckets = new Map();
    const pw = POOL.x1 - POOL.x0, pd = POOL.z1 - POOL.z0, cx = (POOL.x0 + POOL.x1) / 2, cz = (POOL.z0 + POOL.z1) / 2;
    const water = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.04, pd), new THREE.MeshStandardMaterial({ color: '#2a86d6', roughness: 0.12, metalness: 0.05 }));
    this.sky.water(water.material);
    water.position.set(cx, GROUND + 0.03, cz);
    water.receiveShadow = true;
    const sand = new THREE.Mesh(new THREE.BoxGeometry(pw + 1.6, 0.03, pd + 1.6), paint('#e9d9a6', { finish: 'cloth' }));
    sand.position.set(cx, GROUND + 0.012, cz);
    sand.receiveShadow = true;
    g.add(water, sand);
    // the blocks: brick seams and studs come from the brick look (bricks.ts)
    for (const c of COLUMNS) {
      const r = columnRect(c);
      push(b, c.color, boxGeo(r.x0, GROUND - 0.05, r.z0, r.x1, columnTop(c), r.z1));
      if (c.kind === 'gold') {
        // a gold trophy on the HARD course's last block
        const t = columnTop(c), cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        push(b, '#1f2937', boxGeo(cx - 0.3, t, cz - 0.3, cx + 0.3, t + 0.2, cz + 0.3), false);
        push(b, '#d4a72c', boxGeo(cx - 0.06, t + 0.2, cz - 0.06, cx + 0.06, t + 0.5, cz + 0.06), false);
        push(b, '#d4a72c', boxGeo(cx - 0.28, t + 0.5, cz - 0.28, cx + 0.28, t + 1.0, cz + 0.28), false);
        for (const sx of [-1, 1]) push(b, '#d4a72c', boxGeo(cx + sx * 0.28, t + 0.65, cz - 0.04, cx + sx * 0.42, t + 0.9, cz + 0.04), false);
      }
      if (c.kind === 'check') {
        // a white pole with a green flag on the checkpoints
        push(b, '#f4f4f2', boxGeo(r.x0 + 0.05, columnTop(c), r.z0 + 0.05, r.x0 + 0.17, columnTop(c) + 1.9, r.z0 + 0.17), false);
        push(b, '#22c55e', boxGeo(r.x0 + 0.17, columnTop(c) + 1.35, r.z0 + 0.09, r.x0 + 0.95, columnTop(c) + 1.85, r.z0 + 0.13), false);
      }
    }
    // the arch over the way in
    const archTop = Math.ceil(GROUND / 0.48) * 0.48 + ARCH.bricks * 0.48;
    for (const x of ARCH.x) push(b, '#13254a', boxGeo(x - 0.2, GROUND, ARCH.z - 0.2, x + 0.2, archTop, ARCH.z + 0.2), false);
    const archTex = this.tex(T.canvasTexture(512, 96, (c, w, h) => {
      c.fillStyle = '#ffd23f'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#13254a'; c.font = 'bold 60px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('Hop & Climb', w / 2, h / 2 + 3);
    }));
    const navy = paint('#13254a', { finish: 'gloss' }), archFace = new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.35 });
    const arch = new THREE.Mesh(new THREE.BoxGeometry(ARCH.x[1] - ARCH.x[0] + 0.6, 0.62, 0.14), [navy, navy, navy, navy, archFace, archFace]);
    arch.position.set((ARCH.x[0] + ARCH.x[1]) / 2, archTop + 0.31, ARCH.z);
    arch.castShadow = true;
    g.add(arch);
    // the spinning bar on its hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.62, 16), paint('#5b6068', { finish: 'metal' }));
    hub.position.set(SPINNER.x, SPINNER.top + 0.31, SPINNER.z);
    hub.castShadow = true;
    const bar = new THREE.Mesh(new RoundedBoxGeometry(SPINNER.half * 2, 0.26, 0.26, 2, 0.06), paint('#e8322b', { finish: 'gloss' }));
    bar.castShadow = true;
    this.spinBar.add(bar);
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.06), paint('#ffffff', { finish: 'gloss' }));
      cap.position.x = sx * SPINNER.half;
      this.spinBar.add(cap);
    }
    this.spinBar.position.set(SPINNER.x, SPINNER.top + 0.32, SPINNER.z);
    g.add(hub, this.spinBar);
    // the gold star over the finish
    const fin = COLUMNS.find((c) => c.kind === 'finish')!;
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.27 : 0.6;
      if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
    starGeo.center();
    const star = new THREE.Mesh(starGeo, paint('#ffc61a', { finish: 'metal', emissive: '#6a4700' }));
    star.position.set(fin.x, columnTop(fin) + 1.3, fin.z);
    star.castShadow = true;
    this.hopStar = star;
    g.add(star);
    // the riddle posts: a purple brick post with a turning "?" sign on top
    const sign = (txt: string, bg: string, fg: string) => new THREE.MeshStandardMaterial({ map: this.tex(T.canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h);
      c.fillStyle = fg; c.font = 'bold 190px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(txt, w / 2, h / 2 + 10);
    })), roughness: 0.3 });
    const purple = paint('#6a35a0', { finish: 'gloss' });
    const ask = sign('?', '#ffd23f', '#5b2a86'), done = sign('★', '#ffd23f', '#d98a00');
    this.askMat = [ask, ask, purple, purple, ask, ask];
    this.solvedMat = [done, done, purple, purple, done, done];
    for (const p of RIDDLE_POSTS) {
      const ground = heightAt(p.x, p.z), top = Math.ceil(ground / 0.48) * 0.48 + POST_BRICKS * 0.48;
      push(posts, '#6a35a0', boxGeo(p.x - 0.4, ground - 0.05, p.z - 0.4, p.x + 0.4, top, p.z + 0.4));
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), this.askMat);
      m.position.set(p.x, top + 0.55, p.z);
      m.castShadow = true;
      this.games.add(m);
      this.riddleSigns.push(m);
    }
    this.flush(b, g);
    this.flush(posts, this.games);
    this.games.add(g);
    this.games.visible = this.mode === 'explore';
    this.scene.add(this.games);
  }

  private resetGames() {
    this.hop.check = [START.x, columnTop(START), START.z];
    this.hop.onStart = false;
    this.hop.time = -1;
    this.hop.told = -1;
    try { const v = Number(localStorage.getItem(HOP_BEST)); this.hop.best = v > 0 ? v : null; } catch { this.hop.best = null; }
    this.loadRiddleDay(fijiDay(new Date()));
    this.cb.onHop?.({ time: null, best: this.hop.best });
  }

  /** Today's riddles for the posts, and what you've already done at them today (a new day starts afresh). */
  private loadRiddleDay(day: string) {
    if (day !== this.riddleDay) this.riddleFresh = [];
    this.riddleDay = day;
    this.riddleList = riddlesForDay(day, this.riddleFresh, RIDDLES);
    let saved: string | null = null;
    try { saved = localStorage.getItem(RIDDLES_TODAY); } catch { /* none kept */ }
    const p = readProgress(saved, day, RIDDLE_POSTS.length);
    this.riddleDone = RIDDLE_POSTS.map((_, i) => p.done.includes(i));
    this.riddleTries = p.tries;
    this.riddleNow = RIDDLE_POSTS.map(() => null);
    this.riddleWait = RIDDLE_POSTS.map(() => -1);
    this.riddleSigns.forEach((m, i) => { m.material = this.riddleDone[i] ? this.solvedMat : this.askMat; });
    this.cb.onRiddles?.(this.riddleDone.filter(Boolean).length, RIDDLE_POSTS.length);
  }
  private saveRiddleDay() {
    const p = { day: this.riddleDay, done: this.riddleDone.flatMap((d, i) => (d ? [i] : [])), tries: this.riddleTries };
    try { localStorage.setItem(RIDDLES_TODAY, JSON.stringify(p)); } catch { /* fine */ }
  }

  /** Today's new riddles from Loma's riddle brain (the Neighbourhood server), checked again here; [] keeps the built-in ones. */
  setRiddles(day: string, fresh: unknown) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    this.riddleFresh = cleanRiddles(fresh);
    this.riddleDay = day;
    // a riddle someone is reading now stays as it is
    const open = this.riddleNow;
    this.loadRiddleDay(day);
    this.riddleNow = this.riddleNow.map((_, i) => (this.riddleDone[i] ? null : open[i] ?? null));
  }

  /**
   * Answer the riddle at post i with option `choice`. Right: the post turns into a star and you earn a star. Wrong: the
   * post shows the answer and thinks up a new riddle (RIDDLE_WAIT seconds). Null if there's no riddle there to answer.
   */
  answerRiddle(i: number, choice: number): { ok: boolean; answer: string } | null {
    const now = this.riddleNow[i];
    if (i < 0 || i >= RIDDLE_POSTS.length || this.riddleDone[i] || !now) return null;
    const answer = now.options[now.answer];
    this.riddleNow[i] = null;
    this.riddleTries[i]++;
    if (choice !== now.answer) {
      this.riddleWait[i] = this.time + RIDDLE_WAIT;
      this.saveRiddleDay();
      this.sfx.boing();
      return { ok: false, answer };
    }
    this.riddleDone[i] = true;
    this.saveRiddleDay();
    this.chores.award(1, `riddle:${i}`);
    this.riddleSigns[i].material = this.solvedMat;
    this.sfx.golden();
    const n = this.riddleDone.filter(Boolean).length;
    this.cb.onRiddles?.(n, RIDDLE_POSTS.length);
    return { ok: true, answer };
  }

  /** Back to the last checkpoint (fell in, or the bar got you). */
  private hopRespawn(msg: string) {
    const [x, y, z] = this.hop.check;
    this.pos = [x, z];
    this.floorY = y;
    this.air = false;
    this.vy = 0;
    this.vel = [0, 0];
    this.sfx.boing();
    this.cb.onHint?.(msg);
  }

  private stepGames(dt: number) {
    const [x, z] = this.pos, h = this.hop;
    // the block you're standing on, if any
    let on: Column | null = null;
    if (!this.air) for (const c of COLUMNS) {
      const r = columnRect(c);
      if (x > r.x0 - 0.05 && x < r.x1 + 0.05 && z > r.z0 - 0.05 && z < r.z1 + 0.05 && Math.abs(this.floorY - columnTop(c)) < 0.08) { on = c; break; }
    }
    if (!this.air && !on && inPool(x, z) && this.floorY < GROUND + 0.2) { this.hopRespawn('💦 Splash! Back to the checkpoint.'); return; }
    if (on?.kind === 'start') {
      h.onStart = true;
      h.check = [START.x, columnTop(START), START.z];
    } else if (h.onStart && !this.air) {
      h.onStart = false;
      if (on) h.time = 0;                       // first stone: the clock starts
    }
    if (on?.kind === 'check' && (h.check[0] !== on.x || h.check[2] !== on.z)) {
      h.check = [on.x, columnTop(on), on.z];
      this.sfx.pickup();
      this.cb.onHint?.('✅ Checkpoint! Fall in now and you start from here.');
    }
    if (on?.kind === 'finish' && h.time >= 0) {
      const t = Math.round(h.time * 10) / 10;
      const best = h.best === null || t < h.best;
      if (best) { h.best = t; try { localStorage.setItem(HOP_BEST, String(t)); } catch { /* storage unavailable */ } }
      h.time = -1;
      h.check = [START.x, columnTop(START), START.z];
      this.sfx.golden();
      this.cb.onHint?.(`⭐ You made it to the top! ${t.toFixed(1)} s${best ? ' · your best yet!' : ` · best ${h.best!.toFixed(1)} s`}`);
      this.cb.onHop?.({ time: null, best: h.best });
    }
    if (on?.kind === 'gold') {
      if (!this.hardDone) {
        this.hardDone = true;
        this.chores.award(HARD_STARS, 'hard');
        this.sfx.golden();
        this.cb.onHint?.(`🏆 You beat the HARD course! +${HARD_STARS} ⭐`);
      } else if (!this.hardSaid) { this.hardSaid = true; this.cb.onHint?.('🏆 The top of the HARD course again! (its stars are once a visit)'); }
    } else if (on) this.hardSaid = false;
    if (!this.air && Math.abs(this.floorY - SPINNER.top) < 0.08 && spinnerHits(x, z, this.char.radius, spinnerAngle(this.time))) {
      this.hopRespawn('💥 Bonk! Jump over the spinning bar.');
      return;
    }
    if (h.time >= 0) {
      h.time += dt;
      // wandered off the course: the run's over
      if (x < POOL.x0 - 4 || x > POOL.x1 + 4 || z < POOL.z0 - 4 || z > POOL.z1 + 6) { h.time = -1; this.cb.onHop?.({ time: null, best: h.best }); }
      else if (Math.floor(h.time * 10) !== h.told) { h.told = Math.floor(h.time * 10); this.cb.onHop?.({ time: h.time, best: h.best }); }
    }
  }

  // ── the USP Room Finder kiosk on the avenue (avenue.ts) ────────────────
  private buildKiosk() {
    const g = this.avenue;
    const sign = (text: string, w: number, h: number, bg: string, fg: string, font: string) => new THREE.MeshStandardMaterial({
      map: this.tex(T.canvasTexture(w, h, (c, cw, ch) => { c.fillStyle = bg; c.fillRect(0, 0, cw, ch); c.fillStyle = fg; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = fg; c.shadowBlur = 18; c.fillText(text, cw / 2, ch / 2 + 2); })),
      emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.3,
    });
    // the USP Room Finder kiosk (it opens Samuel Ganey Tubuna's 3D map)
    const ky = heightAt(KIOSK.x, KIOSK.z);
    const teal = paint('#0b6e69', { finish: 'gloss' });
    const screen = sign('USP Room Finder', 512, 256, '#0b2a28', '#5ff0e0', 'bold 64px system-ui, sans-serif');
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.6), [teal, teal, teal, teal, teal, screen]);
    kiosk.position.set(KIOSK.x, ky + 1.1, KIOSK.z);
    kiosk.castShadow = true;
    g.add(kiosk);
    g.visible = this.mode === 'explore';
    this.scene.add(g);
  }

  // ── Christmas (christmas.ts): only from 1 December to 6 January ─────────
  private buildChristmas() {
    const g = this.xmas;
    const b: Buckets = new Map();
    const edges: [number, number, number][] = [];
    if (treeUp(new Date())) this.buildTreeAndArch(g, b, edges);
    // lights wound round Damodar City's palms, and an arc of them over the family's front gate
    for (const p of XMAS_PALMS) {
      const py = heightAt(p.x, p.z);
      for (let k = 0; k < 34; k++) { const a = k * 0.9, h = 0.6 + (k / 34) * p.s * 0.72; edges.push([p.x + Math.cos(a) * 0.32, py + h, p.z + Math.sin(a) * 0.32]); }
    }
    const gy = heightAt((GATE_LIGHTS.x0 + GATE_LIGHTS.x1) / 2, GATE_LIGHTS.z - 0.3);
    for (let k = 0; k <= 18; k++) { const t = k / 18; edges.push([GATE_LIGHTS.x0 + (GATE_LIGHTS.x1 - GATE_LIGHTS.x0) * t, gy + 1.65 + Math.sin(t * Math.PI) * 0.8, GATE_LIGHTS.z]); }
    this.flush(b, g);
    // the lights: red, gold, green and blue, in four groups that twinkle in turn
    const bulb = new THREE.SphereGeometry(0.075, 8, 6);
    const cols = ['#ff3b30', '#ffd23f', '#34c759', '#3d8bff'];
    this.xmasLights = cols.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1, roughness: 0.3 }));
    cols.forEach((_, ci) => {
      const mine = edges.filter((_, k) => k % cols.length === ci);
      const m = new THREE.InstancedMesh(bulb, this.xmasLights[ci], mine.length);
      mine.forEach(([ex, ey, ez], k) => m.setMatrixAt(k, new THREE.Matrix4().makeTranslation(ex, ey, ez)));
      g.add(m);
    });
    g.visible = this.mode === 'explore';
    this.scene.add(g);
  }

  /** The tree and the Merry Christmas arch at Damodar City (treeUp in christmas.ts); their lights go in `edges`. */
  private buildTreeAndArch(g: THREE.Group, b: Buckets, edges: [number, number, number][]) {
    const y0 = heightAt(TREE.x, TREE.z), { x, z } = TREE;
    // a brick tree: a trunk, then green tiers stepping in, like a stack of bricks
    push(b, '#6b4226', boxGeo(x - 0.45, y0, z - 0.45, x + 0.45, y0 + 1.1, z + 0.45));
    const tiers = 6, tierH = (TREE_H - 1.8) / tiers;
    for (let i = 0; i < tiers; i++) {
      const r = TREE_R * (1 - i / (tiers + 0.6)), ya = y0 + 1.1 + i * tierH;
      push(b, i % 2 ? '#2f8f46' : '#1f7a3a', boxGeo(x - r, ya, z - r, x + r, ya + tierH, z + r));
      // lights and baubles hang round each tier's bottom edge
      const n = Math.max(6, Math.round(r * 7));
      for (let k = 0; k < n; k++) {
        const t = k / n, side = Math.floor(t * 4), u = (t * 4) % 1;
        const px = side === 0 ? -r + 2 * r * u : side === 1 ? r : side === 2 ? r - 2 * r * u : -r;
        const pz = side === 0 ? -r : side === 1 ? -r + 2 * r * u : side === 2 ? r : r - 2 * r * u;
        edges.push([x + px * 1.02, ya + 0.12, z + pz * 1.02]);
      }
    }
    // presents round the bottom
    const gifts: [number, number, string, number][] = [[1.9, 0.6, '#d0312d', 0.7], [-1.7, 1.2, '#1f5fbf', 0.6], [0.4, -2.0, '#f6c90e', 0.55], [-1.2, -1.6, '#7a3fb0', 0.5], [2.1, -1.0, '#f4f4f2', 0.6]];
    for (const [gx, gz, c, s0] of gifts) {
      push(b, c, boxGeo(x + gx - s0 / 2, y0, z + gz - s0 / 2, x + gx + s0 / 2, y0 + s0 * 0.8, z + gz + s0 / 2));
      push(b, '#f4f4f2', boxGeo(x + gx - 0.06, y0, z + gz - s0 / 2 - 0.01, x + gx + 0.06, y0 + s0 * 0.8 + 0.01, z + gz + s0 / 2 + 0.01));
    }
    // the arch over Damodar City's way in: two posts and a sign
    if (XMAS_ARCH) {
      const ay = heightAt(XMAS_ARCH.x0, XMAS_ARCH.z);
      for (const ax of [XMAS_ARCH.x0, XMAS_ARCH.x1]) { push(b, '#d0312d', boxGeo(ax - 0.18, ay, XMAS_ARCH.z - 0.18, ax + 0.18, ay + 4.4, XMAS_ARCH.z + 0.18)); }
      const w = XMAS_ARCH.x1 - XMAS_ARCH.x0;
      const tex = this.tex(T.canvasTexture(1024, 128, (c, cw, ch) => {
        c.fillStyle = '#b3121a'; c.fillRect(0, 0, cw, ch);
        c.fillStyle = '#ffffff'; c.font = '900 84px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffe9a8'; c.shadowBlur = 14;
        c.fillText('🎄 MERRY CHRISTMAS 🎄', cw / 2, ch / 2 + 4);
      }));
      const face = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35, roughness: 0.4 });
      const red = paint('#b3121a', { finish: 'gloss' });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.16), [red, red, red, red, face, face]);
      sign.position.set((XMAS_ARCH.x0 + XMAS_ARCH.x1) / 2, ay + 3.9, XMAS_ARCH.z);
      g.add(sign);
      for (let k = 0; k <= 24; k++) edges.push([XMAS_ARCH.x0 + (w * k) / 24, ay + 3.35 - Math.sin((k / 24) * Math.PI) * 0.25, XMAS_ARCH.z - 0.12]);
    }
    // baubles on the tree, and the star on top
    const bauble = new THREE.SphereGeometry(0.17, 12, 8);
    const bcols = ['#d0312d', '#f2c230', '#f4f4f2', '#1f5fbf'];
    bcols.forEach((c, ci) => {
      const spots: [number, number, number][] = [];
      for (let i = 0; i < 5; i++) {
        const r = TREE_R * (1 - i / 6.6), ya = y0 + 1.1 + i * tierH + tierH * 0.45;
        const a = ci * 1.57 + i * 0.8;
        spots.push([x + Math.cos(a) * r * 1.05, ya, z + Math.sin(a) * r * 1.05]);
      }
      const m = new THREE.InstancedMesh(bauble, paint(c, { finish: 'gloss' }), spots.length);
      spots.forEach(([sx, sy, sz], k) => m.setMatrixAt(k, new THREE.Matrix4().makeTranslation(sx, sy, sz)));
      g.add(m);
    });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffc400', emissiveIntensity: 1.2, roughness: 0.25 }));
    star.position.set(x, y0 + TREE_H + 0.2, z);
    star.scale.set(1, 1.25, 0.45);
    g.add(star);
    this.xmasStar = star;
  }

  /** The lights twinkle (each colour in turn) and the star turns. */
  private stepChristmas() {
    const t = this.time;
    this.xmasLights.forEach((m, i) => { m.emissiveIntensity = 0.35 + 0.95 * (0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.6)); });
    if (this.xmasStar) this.xmasStar.rotation.y = t * 0.8;
  }

  // ── the Build Zone (buildZone.ts) ───────────────────────────────────────
  private buildZone() {
    const g = this.zone;
    PLOTS.forEach((p, i) => this.plotMarker(p, i, g));
    bigPlots(ROAD_Y).forEach((p, k) => this.plotMarker(p, BIG_PLOT_FROM + k, g));
    g.visible = this.mode === 'explore';
    this.scene.add(g);
  }

  /** A plot's grey baseplate and its sign (what to do, in big friendly letters), in the plot's own frame. */
  private plotMarker(p: Plot, i: number, parent: THREE.Object3D) {
    const g = new THREE.Group();
    g.position.set(p.x0, p.y ?? ZONE_Y, p.z0);
    g.rotation.y = p.rot ?? 0;
    const b: Buckets = new Map(), side = plotSize(p);
    const post = paint('#13254a', { finish: 'gloss' });
    // a grey baseplate (the brick look puts the studs on it)
    push(b, '#c9ccd0', boxGeo(0, -0.05, 0, side, PLATE, side));
    const big = isBigPlot(i), up = big ? 2 : 1;   // a giant plot's sign is twice the size
    const tex = this.tex(T.canvasTexture(256, 160, (c, w, h) => {
      c.fillStyle = '#ffd23f'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#13254a'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = 'bold 34px system-ui, sans-serif'; c.fillText(plotName(i), w / 2, 44);
      c.font = '600 22px system-ui, sans-serif'; c.fillText('Type it or send a', w / 2, 92);
      c.fillText(big ? 'photo: we go MASSIVE!' : 'photo: we build it!', w / 2, 122);
    }));
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.078), post);
    const back = new THREE.PlaneGeometry(1.3, 0.8), front = new THREE.PlaneGeometry(1.3, 0.8);
    back.rotateY(Math.PI).translate(0, 0, -0.041); front.translate(0, 0, 0.041);
    const face = new THREE.Mesh(mergeGeometries([front, back]), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
    for (const m of [face, board]) { m.scale.setScalar(up); m.position.set(side / 2, 1.0 + 0.35 * up, side + 0.55); }
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), post);
    pole.position.set(side / 2, 0.5, side + 0.55);
    board.castShadow = pole.castShadow = true;
    g.add(board, pole, face);
    joinColours(g);
    this.flush(b, g);
    parent.add(g);
  }

  /** The plot you're standing on, if it has a build on it (−1 if not). */
  private plotHere(): number {
    const [x, z] = this.pos;
    return this.plots.findIndex((p, i) => !!this.plotBuilds[i] && onPlot(p, x, z));
  }

  /** The approved builds (one per plot) from the server. */
  setBuilds(list: Build[]) {
    this.approvedBuilds = list;
    // once LvTS approves one of yours, it's an ordinary build
    this.myBuilds = this.myBuilds.filter((m) => !list.some((a) => a.id === m.id));
    this.refreshPlots();
  }

  /** Your own builds that are waiting for LvTS: you see them on their plots; nobody else does yet. */
  setMyBuilds(list: Build[]) {
    this.myBuilds = list.filter((m) => !this.approvedBuilds.some((a) => a.id === m.id));
    this.refreshPlots();
  }

  private refreshPlots() {
    this.plots.forEach((p, i) => {
      // your newest waiting build on a plot wins over the approved one (for you)
      const mine = [...this.myBuilds].reverse().find((m) => m.plot === i);
      const want = mine ?? this.approvedBuilds.find((a) => a.plot === i) ?? null;
      const cur = this.plotBuilds[i];
      if (cur?.build.id === want?.id) return;
      if (cur) { this.zone.remove(cur.group); cur.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
      if (!want) { this.plotBuilds[i] = null; return; }
      // in the plot's own frame (the plots out in Suva are turned to face their road)
      const group = new THREE.Group();
      group.position.set(p.x0, p.y ?? ZONE_Y, p.z0);
      group.rotation.y = p.rot ?? 0;
      group.scale.setScalar(p.scale ?? 1);
      const b: Buckets = new Map();
      const gap = 0.004;
      for (const brick of want.bricks) {
        const r = localBrickBox(brick);
        // a faint glow of their own colour keeps bricks readable inside a house and at night
        const hex = brickColor(brick[5]);
        const glow = new THREE.Color(hex).multiplyScalar(0.2).getHexString();
        push(b, `${hex}|e${glow}|fgloss`, boxGeo(r.x0 + gap, r.y0, r.z0 + gap, r.x1 - gap, r.y1 - gap, r.z1 - gap));
      }
      this.flush(b, group);
      // builds cast shadows on the ground but don't take them, so the inside of a house stays bright enough to furnish
      group.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = false; } });
      this.zone.add(group);
      this.plotBuilds[i] = { build: want, mine: !!mine, group, obbs: buildObstacles(p, want.bricks) };
    });
  }


  // ── the Noqu Tower site (towerSite.ts) ─────────────────────────────────
  /** How far Noqu Tower has got, from the server (or this device's own count offline). */
  setTower(t: TowerState) {
    this.towerState = t;
    this.cb.onTower?.(t);
    this.site.setTower(t, this.craneS.carrying);
    if (!this.craneS.move) this.craneS.hookY = Math.min(this.craneS.hookY, hookRest(t.floors));
    this.site.setCrane(this.craneS.slew, this.craneS.reach, this.craneS.hookY, t.floors);
  }
  get tower(): TowerState { return this.towerState; }

  private hint(text: string) { this.cb.onHint?.(text); }

  /** The work button (Q): dig, scoop or tip in a site machine, or hook and let go of a pallet with the tower crane. */
  work() {
    if (this.state !== 'playing' || this.mode !== 'explore') return;
    if (this.craneOn) { this.craneHook(); return; }
    if (this.flying) { this.flying.birdsEye = !this.flying.birdsEye; this.hint(this.flying.birdsEye ? "🦅 Bird's-eye view: straight down. Q to look ahead again." : '🛸 Looking ahead.'); return; }
    if (this.driving < 0 || this.job) return;
    const i = this.driving, c = this.cars[i], kind = c.spec.kind;
    if (kind !== 'excavator' && kind !== 'backhoe' && kind !== 'dumper') return;
    if (Math.abs(c.speed) > 0.6) { this.hint('Stop first, then press Q.'); return; }
    if (this.towerState.floors >= FLOORS_MAX) { this.hint('🎉 Noqu Tower is finished: all 50 floors! Thanks for building it.'); return; }
    if (kind === 'dumper') {
      if (!inRect(TIP_BAY, c.x, c.z, 1.5)) { this.hint('⬆️ Drive into the tipping bay by the tower (the yellow lines), then press Q to tip.'); return; }
      if (this.truckLoad < SCOOPS) { this.hint(`🚚 The truck has ${this.truckLoad} of ${SCOOPS} scoops. Fill it with the excavator or the loader first.`); return; }
      const room = Math.min(TOWER.maxPallets, FLOORS_MAX - this.towerState.floors) - this.towerState.pallets;
      if (room <= 0) { this.hint('📦 Three pallets are waiting already. Lift them up with the tower crane first!'); return; }
      this.sfx.door(true);
      this.job = { car: i, kind, t0: this.time, dur: 3.6, swing: 0, done: () => {
        const had = this.truckLoad;
        this.truckLoad = 0;
        void this.towerWork('deliver').then((ok) => { if (!ok) this.truckLoad = had; });
      } };
      return;
    }
    const heap = kind === 'excavator' ? SOIL : GRAVEL, verb = kind === 'excavator' ? 'dig' : 'scoop';
    if (!nearHeap(heap, c.x, c.z)) { this.hint(kind === 'excavator' ? '⛏️ Drive up to the brown soil heap, then press Q to dig.' : '🪣 Drive up to the grey gravel heap, then press Q to scoop.'); return; }
    const t = this.cars.find((o) => o.spec.kind === 'dumper');
    if (!t || t.hidden || Math.hypot(t.x - c.x, t.z - c.z) > LOAD_REACH) { this.hint(`🚚 Park the dump truck right next to the ${c.spec.name} first, then ${verb}.`); return; }
    if (this.truckLoad >= SCOOPS) { this.hint('🚚 The truck is full! Drive it to the tipping bay by the tower and press Q.'); return; }
    this.job = { car: i, kind, t0: this.time, dur: kind === 'excavator' ? 3.4 : 3.0, swing: kind === 'excavator' ? swingTo(c.x, c.z, c.yaw, t.x, t.z) : 0, done: () => {
      this.truckLoad = Math.min(SCOOPS, this.truckLoad + 1);
      this.sfx.pickup();
      this.hint(this.truckLoad >= SCOOPS ? '🚚 The truck is full! Drive it to the tipping bay by the tower and press Q to tip.' : `🚚 ${this.truckLoad} of ${SCOOPS} scoops in the truck. Again!`);
    } };
  }

  /** Tell the site office (the server) about a truckload or a pallet, and show what happened. */
  private async towerWork(what: 'deliver' | 'lift'): Promise<boolean> {
    const r = this.cb.onTowerWork ? await this.cb.onTowerWork(what).catch(() => null) : null;
    if (!r) { this.hint("The site office can't be reached right now. Try again in a moment."); return false; }
    if (r.tower) this.setTower(r.tower);
    if (!r.ok) { this.hint(r.error ?? 'That didn\'t work. Try again.'); return false; }
    const t = this.towerState;
    if (r.made === 'finished') { this.sfx.golden(); this.hint('🎉 The last floor! Noqu Tower is finished: 50 floors, built by everyone!'); }
    else if (r.made === 'floor') { this.sfx.golden(); this.hint(`🏗️ Floor ${t.floors} is up! ${FLOORS_MAX - t.floors} to go.`); }
    else if (r.made === 'pallet') { this.sfx.golden(); this.hint('📦 A pallet of materials is ready by the crane! Work the tower crane (its control box at the foot) to lift it up.'); }
    else this.hint(`🚚 Delivered! ${t.loads} of ${TOWER.loadsPerFloor} loads for the next pallet.`);
    return true;
  }

  private enterCrane() {
    if (this.seat) this.standUp();
    this.craneOn = true;
    this.vel = [0, 0];
    this.cb.onMachine?.('crane');
    this.hint('🏗️ Tower crane: A and D (or the stick) turn it, W and S move the hook in and out, Q hooks a pallet or sets it down on the tower. E to step away.');
  }

  // ── your drone (droneField.ts) ──────────────────────────────────────────
  private buildDrones() {
    this.drone = droneModel();
    this.avenue.add(this.drone.root);
    const sign = new THREE.MeshStandardMaterial({ map: this.tex(T.canvasTexture(1024, 128, (c, w, h) => { c.fillStyle = '#2f6fed'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.font = '900 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NOQU DRONES', w / 2, h / 2 + 4); })), roughness: 0.4, emissive: '#2f6fed', emissiveIntensity: 0.12 });
    for (const [z, turn] of [[FACTORY.z1 + 0.06, 0], [FACTORY.z0 - 0.06, Math.PI]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(DOORWAY.x1 - DOORWAY.x0, (DOORWAY.x1 - DOORWAY.x0) / 8), sign);
      m.position.set((DOORWAY.x0 + DOORWAY.x1) / 2, ROAD_Y + 6, z);
      m.rotation.y = turn;
      this.avenue.add(m);
    }
    this.parkDrone();
  }
  /** On the workbench while you're building it; out on the pad once every part is on. */
  private parkDrone() {
    const d = this.drone;
    if (!d) return;
    showParts(d, this.worn);
    d.root.rotation.set(0, 0, 0);
    if (missing(this.worn).length) d.root.position.set(BENCH.x - 0.7, ROAD_Y + 1.05, BENCH.z); else d.root.position.set(PAD.x, ROAD_Y + 0.08, PAD.z);
  }
  private launchDrone() {
    const need = missing(this.worn);
    if (need.length) { this.hint(`🔧 Your drone still needs: ${need.map((p) => p.name.toLowerCase()).join(', ')}. Get them and fit them at the workbench in the Noqu Drones factory.`); return; }
    if (this.seat) this.standUp();
    this.flying = { x: PAD.x, y: ROAD_Y + 1.5, z: PAD.z, vx: 0, vy: 4, vz: 0, t: 0, from: [...this.pos], yaw0: this.yaw, birdsEye: false, hop: 0, bumpAt: -9 };
    this.vel = [0, 0];
    this.cb.onMachine?.('drone');
    this.sfx.golden();
    this.hint(this.opts.touch ? '🛸 You\'re flying! Left thumb flies, right thumb looks. Look up or down and push forward to climb or dive, ⬆️ to rise. ✋ brings it home.' : "🛸 You're flying! W A S D to fly where you look, Space up, Shift down, Q for the bird's-eye view, E to bring it home.");
  }
  private landDrone(say?: string) {
    const f = this.flying;
    if (!f) return;
    this.flying = null;
    this.pos = [...f.from];
    this.yaw = f.yaw0; this.pitch = 0;
    this.vel = [0, 0];
    this.cb.onMachine?.(null);
    this.parkDrone();
    if (say) this.hint(say);
  }
  /** Is there something solid where the drone is? Players' builds by their bricks; other buildings up to about their height. */
  private droneHits(x: number, y: number, z: number): boolean {
    for (const [i, p] of this.plots.entries()) {
      const b = this.plotBuilds[i];
      if (!b || !onPlot(p, x, z, 0.5)) continue;
      const s = p.scale ?? 1, [u, v] = toPlot(p, x, z), pad = 0.4 / s, h = (y - (p.y ?? ZONE_Y)) / s;
      if (b.build.bricks.some((k) => { const r = localBrickBox(k); return u > r.x0 - pad && u < r.x1 + pad && v > r.z0 - pad && v < r.z1 + pad && h > r.y0 - pad && h < r.y1 + pad; })) return true;
    }
    const up = y - heightAt(x, z);
    if (up < 7.5 && !beyondEdge(x, z) && blocked([x, z], 0.45, this.solid, [], y)) return true;
    return up < 9 && !!this.suvaPush(x, z, 0.45);
  }
  private stepDrone(dt: number, fwd: number, side: number) {
    const f = this.flying!, k = this.keys;
    f.hop = Math.max(0, f.hop - dt);
    const up = (k.has('Space') || f.hop > 0 ? 1 : 0) - (k.has('ShiftLeft') || k.has('ShiftRight') ? 1 : 0);
    const n = flyStep(f, { fwd: Math.max(-1, Math.min(1, fwd)), side: Math.max(-1, Math.min(1, side)), up, yaw: this.yaw, pitch: f.birdsEye ? 0 : this.pitch }, heightAt(f.x, f.z), PAD, dt);
    if (this.droneHits(n.x, n.y, n.z)) {
      const hard = Math.hypot(f.vx, f.vy, f.vz) > FLY.crash;
      // bounce off it; hard enough and a propeller works loose
      Object.assign(f, { vx: -f.vx * 0.5, vy: Math.max(2, -f.vy * 0.5), vz: -f.vz * 0.5, t: n.t });
      if (this.time - f.bumpAt > 1) this.sfx.boing();
      f.bumpAt = this.time;
      if (hard) { this.landDrone('💥 Bump! The propellers came loose, and your drone is back on the workbench. Fit them again to fix it (no stars needed).'); this.cb.onDroneBump?.(); return; }
    } else Object.assign(f, n);
    this.pos = [f.x, f.z];
    this.vel = [0, 0];
    if (batteryLeft(f) <= 0) this.landDrone('🔋 Battery empty: your drone flew itself home. It is charged and ready to go again.');
  }
  /** Where the drone is drawn, leaning into its flight, and the camera: behind it, or looking straight down from it. */
  private placeDroneCam(dt: number) {
    const f = this.flying!, d = this.drone!.root;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), ahead = (-f.vx * sin - f.vz * cos) / FLY.speed, across = (f.vx * cos - f.vz * sin) / FLY.speed;
    d.position.set(f.x, f.y, f.z);
    d.rotation.set(-ahead * 0.35, this.yaw, -across * 0.35, 'YXZ');
    for (const [i, s] of this.drone!.spin.entries()) s.rotation.y += dt * 45 * (i === 0 || i === 3 ? 1 : -1);
    if (f.birdsEye) { this.camera.position.set(f.x, f.y - 0.1, f.z); this.camera.rotation.set(-Math.PI / 2 + 0.001, this.yaw, 0); d.visible = false; return; }
    d.visible = true;
    const back = 4.6, flat = Math.cos(this.pitch);
    this.camera.position.set(f.x + sin * back * flat, Math.max(heightAt(f.x, f.z) + 0.3, f.y + 1.5 - Math.sin(this.pitch) * back), f.z + cos * back * flat);
  }
  private leaveCrane() {
    this.craneOn = false;
    this.cb.onMachine?.(null);
  }

  /** Move the hook down to `to`, then do `then` and bring it back up to where it hangs. */
  private craneLower(to: number, then: () => void) {
    const s = this.craneS;
    const up = () => { s.move = { t0: this.time, dur: Math.max(1.2, Math.abs(hookRest(this.towerState.floors) - s.hookY) / 22), from: s.hookY, to: hookRest(this.towerState.floors), then: () => {} }; };
    s.move = { t0: this.time, dur: Math.max(1.2, Math.abs(s.hookY - to) / 22), from: s.hookY, to, then: () => { then(); up(); } };
  }

  /** Q at the crane: hook the pallet under the hook, or set the one it carries down on top of the tower. */
  private craneHook() {
    const s = this.craneS;
    if (s.move) return;
    const h = hookSpot(s.slew, s.reach);
    if (!s.carrying) {
      const p = palletUnder(h, this.towerState.pallets);
      if (p < 0) { this.hint(this.towerState.pallets ? '🪝 Move the hook over a pallet first (the stacks of blocks by the crane).' : 'No pallet yet: tip three truckloads at the tower to make one.'); return; }
      this.craneLower(SITE_Y + 2.6, () => { s.carrying = true; this.site.setTower(this.towerState, true); this.sfx.pickup(); this.hint('🪝 Got it! Now swing it over the tower and press Q to set it down.'); });
      return;
    }
    if (!overTower(h)) { this.hint('🪝 Swing the pallet over the top of the tower, then press Q to set it down.'); return; }
    this.craneLower(towerTop(this.towerState.floors) + 3.2, () => {
      s.carrying = false;
      this.site.setTower(this.towerState, false);
      void this.towerWork('lift');
    });
  }

  private stepCrane(dt: number, fwd: number, side: number) {
    const s = this.craneS;
    if (!s.move) {
      s.slew += Math.max(-1, Math.min(1, side)) * dt * 0.5;
      s.reach = Math.max(CRANE.reachMin, Math.min(CRANE.reachMax, s.reach + Math.max(-1, Math.min(1, fwd)) * dt * 6));
    }
    this.vel = [0, 0];
  }

  /** Every frame: the machines' moving parts, the job they're doing, and the crane's hook. */
  private stepSite() {
    const j = this.job;
    for (const [i, c] of this.cars.entries()) {
      const k = c.spec.kind;
      if (k !== 'excavator' && k !== 'backhoe' && k !== 'dumper') continue;
      const t = j && j.car === i ? (this.time - j.t0) / j.dur : -1;
      applyRig(c.model, k, rigPose(k, t), j && j.car === i ? j.swing : 0, k === 'dumper' ? this.truckLoad / SCOOPS : 0);
    }
    if (j && this.time - j.t0 >= j.dur) { this.job = null; j.done(); }
    const s = this.craneS, m = s.move;
    if (m) {
      const u = Math.min(1, (this.time - m.t0) / m.dur), e = u * u * (3 - 2 * u);
      s.hookY = m.from + (m.to - m.from) * e;
      if (u >= 1) { s.move = null; m.then(); }
    }
    if (this.mode === 'explore' && (this.craneOn || m || Math.hypot(this.pos[0] - CRANE.x, this.pos[1] - CRANE.z) < 400)) this.site.setCrane(s.slew, s.reach, s.hookY, this.towerState.floors);
  }

  /** Working the crane: look at the hook from beside the jib (so the jib and its counterweights don't get in the way), a little above it. */
  private placeCraneCam() {
    const s = this.craneS, h = hookSpot(s.slew, s.reach);
    const dx = Math.cos(s.slew), dz = Math.sin(s.slew);
    const y = Math.max(s.hookY, SITE_Y + 1);
    this.camera.position.set(h.x - dx * 9 - dz * 13, y + 9, h.z - dz * 9 + dx * 13);
    this.camera.lookAt(h.x, y - 2.5, h.z);
  }

  /** What's solid at the site (the fence, the tower, the crane), when (x, z) is near it. */
  private siteSolids(x: number, z: number): OBB[] {
    return this.mode === 'explore' && inRect(SITE, x, z, 20) ? this.site.solids : [];
  }

  // ── vehicles ────────────────────────────────────────────────────────────
  /** A vehicle seen from down the road: the whole of it as one piece, without the small print (made when first needed). */
  private farCar(c: Car): THREE.Group {
    if (c.far) return c.far;
    const g = c.model.group, was = g.parent, b: Buckets = new Map(), rest = new THREE.Group(), all: Buckets = new Map();
    // built where it stands, then moved back to its own middle, so it can be put wherever the vehicle is
    bake(g, b, rest, false);
    const inv = g.matrixWorld.clone().invert();
    for (const [key, list] of b) {
      // one finish for all of it; only the lights keep their glow
      const [color, em] = [key.split('|')[0], key.split('|').find((k) => k.startsWith('e'))];
      const to = em ? `${color}|${em}` : `${color}|fgloss`;
      for (const p of list) { p.applyMatrix4(inv); (all.get(to) ?? all.set(to, []).get(to)!).push(p); }
    }
    // the glass, dark
    for (const o of rest.children) {
      const m = o as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial;
      if (mat.transparent && !mat.map) push(all, '#2b3a44|fgloss', m.geometry.clone().applyMatrix4(m.matrix).applyMatrix4(inv), false);
    }
    const far = c.far = new THREE.Group();
    this.flush(all, far, 1000);
    far.matrixAutoUpdate = false;
    far.visible = false;
    (was ?? this.scene).add(far);
    return far;
  }

  private buildCars() {
    for (const spec of VEHICLES) {
      const model = vehicleModel(spec);
      if (spec.kind !== 'bus') dressCar(model, this.worn);
      this.scene.add(model.group);
      this.cars.push({ spec, model, x: spec.x, z: spec.z, y: 0, yaw: spec.yaw, speed: 0, steer: 0 });
    }
    this.parkCars();
  }

  /** Every vehicle back where it starts. */
  private parkCars() {
    for (const c of this.cars) this.parkCar(c);
  }

  private parkCar(c: Car) {
    c.x = c.spec.x; c.z = c.spec.z; c.yaw = c.spec.yaw; c.speed = 0; c.steer = 0;
    c.y = floorAt(c.x, c.z, heightAt(c.x, c.z) + 0.3);
    this.placeCar(c, 0);
  }

  /**
   * You drove in from the separate Drive Suva screen by its green RAIWAI gate (suva/raiwaiLink.ts): into the vehicle with this id (the
   * brick car or the Nasese bus), a few metres inside the matching end of the hand-built McFarlane Road in your lane, still going at
   * `speed` (m/s). Any other vehicle in the way goes back to where it parks.
   */
  arrive(vehicleId: string, side: Side, speed: number) {
    const i = this.cars.findIndex((c) => c.spec.id === vehicleId);
    if (i < 0) return;
    this.endTalk();
    this.leaveCar();
    const a = raiwaiArrival(side);
    this.cars.forEach((o, j) => { if (j !== i && Math.hypot(o.x - a.x, o.z - a.z) < 18) this.parkCar(o); });
    const c = this.cars[i];
    c.x = a.x; c.z = a.z; c.yaw = a.yaw; c.steer = 0; c.speed = 0;
    c.y = floorAt(c.x, c.z, heightAt(c.x, c.z) + 0.3);
    this.placeCar(c, 0);
    this.pos = [c.x, c.z];
    this.floorY = c.y;
    this.enterCar(i);
    c.speed = Math.min(Math.max(speed, 0), DIMS[c.spec.kind].maxSpeed);
  }

  /** The model on the ground: tilted to the slope, wheels turning and steering, leaning a little in corners. */
  private placeCar(c: Car, dt: number) {
    const d = DIMS[c.spec.kind];
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), o = d.base / 2;
    const yf = floorAt(c.x + fx * o, c.z + fz * o, c.y), yb = floorAt(c.x - fx * o, c.z - fz * o, c.y);
    const g = c.model.group;
    g.position.set(c.x, Math.max(c.y, (yf + yb) / 2), c.z);
    g.rotation.set(Math.atan2(yf - yb, d.base), c.yaw, 0);
    for (const w of c.model.wheels) w.rotation.x += (c.speed * dt) / d.wheelR;
    for (const s of c.model.steer) s.rotation.y = c.steer;
    const lean = Math.max(-0.05, Math.min(0.05, c.steer * c.speed * 0.01));
    c.model.body.rotation.z += (lean - c.model.body.rotation.z) * Math.min(1, dt * 6);
  }

  /** Would vehicle i bump into something at (x, z) facing yaw? Walls, fences, trees, doors, people and the other vehicles; indoors is off limits. */
  private carHits(i: number, x: number, z: number, yaw: number): boolean {
    const c = this.cars[i], d = DIMS[c.spec.kind];
    const others: OBB[] = this.doorPanels();
    for (const n of this.npcs) if (n.obb && n.rig.root.visible) others.push(n.obb);
    others.push(...this.chores.obstacles());
    this.cars.forEach((o, j) => { if (j !== i && !o.hidden) others.push(outline(o.x, o.z, o.yaw, DIMS[o.spec.kind])); });
    others.push(...this.siteSolids(x, z));
    // other players (on foot or driving) stop you, a little early when they're coming at speed; you can always back out of one you're already in
    if (this.remotes.size && runsInto(bumpers(c.x, c.z, c.yaw, d), bumpers(x, z, yaw, d), d.halfW * 0.9, this.remoteBodies(true))) return true;
    for (const [px, pz] of bumpers(x, z, yaw, d)) {
      // over the edge of the hand-built map anywhere, once the real Suva is there to drive into
      if (!this.suva && beyondEdge(px, pz)) return true;
      if (this.suvaPush(px, pz, d.halfW * 0.9)) return true;
      if (inSea(px, pz)) return true;   // no driving into the sea
      if (blocked([px, pz], d.halfW * 0.9, this.solid, others, c.y + 0.25)) return true;
      const room = roomAtLevel(px, pz, c.y);
      if (room && !room.outside) return true;
      // no driving up walls or off a drop
      if (Math.abs(floorAt(px, pz, c.y) - c.y) > 0.6) return true;
    }
    return false;
  }

  private stepDrive(dt: number, fwd: number, side: number) {
    const c = this.cars[this.driving], d = DIMS[c.spec.kind];
    c.speed = nextSpeed(c.speed, Math.max(-1, Math.min(1, fwd)), d, dt);
    c.steer += (steerFor(Math.max(-1, Math.min(1, side)), c.speed, d) - c.steer) * (1 - Math.exp(-dt * 8));
    const [nx, nz, ny] = drive(c.x, c.z, c.yaw, c.speed, c.steer, d, dt);
    // a vehicle that's already wedged in something (a building it slid into) can always drive out of it
    if (this.carHits(this.driving, nx, nz, ny) && !this.carHits(this.driving, c.x, c.z, c.yaw)) {
      const past = glance(c.x, c.z, c.yaw, nx, nz, (x, z, yaw) => this.carHits(this.driving, x, z, yaw));
      if (past) {
        // only brushing it: slide on past
        const k = Math.hypot(past[0] - c.x, past[1] - c.z) / Math.hypot(nx - c.x, nz - c.z);
        [c.x, c.z] = past;
        c.y = floorAt(c.x, c.z, c.y);
        c.speed *= 1 - (1 - k) * 0.2;
      } else {
        if (Math.abs(c.speed) > 3) this.sfx.boing();
        c.speed *= -0.25;
      }
    } else {
      c.x = nx; c.z = nz; c.yaw = ny;
      c.y = floorAt(c.x, c.z, c.y);
    }
    this.placeCar(c, dt);
    this.pos = [c.x, c.z];
    this.floorY = c.y;
    this.vel = [-Math.sin(c.yaw) * c.speed, -Math.cos(c.yaw) * c.speed];
    this.air = false;
    this.vy = 0;
    this.started = true;
    // the camera swings round behind you as you drive
    if (Math.abs(c.speed) > 0.5) this.yaw += Math.atan2(Math.sin(c.yaw - this.yaw), Math.cos(c.yaw - this.yaw)) * (1 - Math.exp(-dt * 2.5));
  }

  private enterCar(i: number) {
    if (this.seat) this.standUp();
    const c = this.cars[i];
    this.driving = i;
    c.speed = 0;
    c.steer = 0;
    this.air = false;
    this.vy = 0;
    this.vel = [0, 0];
    this.thirdBeforeDrive = this.third;
    if (!this.third) this.toggleView();
    this.yaw = c.yaw;
    this.pitch = -0.12;
    this.applyMyPose();
    this.sfx.door(true);
    this.net?.nudge();     // so the world can settle it at once if someone else got in first
    const k = c.spec.kind;
    if (MACHINE_KINDS.includes(k)) {
      this.cb.onMachine?.(k as 'excavator' | 'backhoe' | 'dumper');
      this.hint(k === 'excavator' ? '⛏️ Excavator: drive to the brown soil heap, park the dump truck beside you, then press Q to dig.' : k === 'backhoe' ? '🪣 Backhoe loader: drive to the grey gravel heap, park the dump truck beside you, then press Q to scoop.' : `🚚 Dump truck (${this.truckLoad} of ${SCOOPS} scoops). Full? Drive into the tipping bay by the tower and press Q to tip.`);
    }
  }

  /** Out on the driver's side, or the other side, the front or the back: wherever there's room. */
  private exitCar(): boolean {
    const i = this.driving;
    const c = this.cars[i], d = DIMS[c.spec.kind];
    if (Math.abs(c.speed) > 2) return false;
    const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const side = d.halfW + 0.65, end = d.halfL + 0.75;
    const spots: [number, number][] = [[c.x + rx * side, c.z + rz * side], [c.x - rx * side, c.z - rz * side], [c.x + fx * end, c.z + fz * end], [c.x - fx * end, c.z - fz * end]];
    this.driving = -1;     // the vehicle is in the way now, like any other
    for (const [x, z] of spots) {
      const y = floorAt(x, z, c.y);
      if (Math.abs(y - c.y) > 0.6 || blocked([x, z], this.char.radius, this.solid, this.obstacles(), y) || this.suvaPush(x, z, this.char.radius)) continue;
      c.speed = 0;
      this.pos = [x, z];
      this.floorY = y;
      this.vel = [0, 0];
      this.applyMyPose();
      if (!this.thirdBeforeDrive && this.third) this.toggleView();
      this.sfx.door(false);
      this.net?.nudge();
      if (MACHINE_KINDS.includes(c.spec.kind)) this.cb.onMachine?.(null);
      return true;
    }
    this.driving = i;
    this.cb.onHint?.('🚗 No room to get out here. Drive somewhere with a bit more space.');
    return false;
  }

  /**
   * "Get me out": stuck in a building, a wall or a corner? Puts you (and the vehicle you're driving) on the
   * nearest clear spot, searching outward ring by ring, the vehicle turned whichever way fits. True if it found one.
   */
  unstick(): boolean {
    if (this.state !== 'playing' || this.riding) return false;
    const [x0, z0] = this.pos;
    for (let r = 0; r <= 60; r += r < 6 ? 1 : 2) {
      const n = r === 0 ? 1 : Math.max(8, Math.round(r * 3));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (this.driving >= 0) {
          const i = this.driving, c = this.cars[i];
          const y = floorAt(x, z, heightAt(x, z) + 0.3);
          if (Math.abs(y - c.y) > 3) continue;
          for (const yaw of [c.yaw, c.yaw + Math.PI / 2, c.yaw + Math.PI, c.yaw - Math.PI / 2]) {
            const oy = c.y;
            c.y = y;
            if (this.carHits(i, x, z, yaw)) { c.y = oy; continue; }
            c.x = x; c.z = z; c.yaw = yaw; c.speed = 0;
            this.placeCar(c, 0);
            this.pos = [x, z];
            this.cb.onHint?.('🆘 Out you come! Off you go.');
            this.net?.nudge();
            return true;
          }
        } else {
          const y = floorAt(x, z, heightAt(x, z) + 0.3);
          const room = roomAtLevel(x, z, y);
          if (r > 0 && room && !room.outside) continue;   // out into the open, not into someone's room
          if (blocked([x, z], this.char.radius + 0.1, this.solid, this.obstacles(), y) || this.suvaPush(x, z, this.char.radius + 0.1)) continue;
          if (r === 0) continue;    // you're stuck here: somewhere else
          this.pos = [x, z];
          this.floorY = y;
          this.vel = [0, 0];
          this.cb.onHint?.('🆘 Out you come!');
          this.net?.nudge();
          return true;
        }
      }
    }
    this.cb.onHint?.("🆘 Couldn't find a clear spot nearby. Try reloading the page.");
    return false;
  }

  /** Out of any vehicle at once (a reset or a change of mode). */
  private leaveCar() {
    if (this.riding) this.endRide(true);
    if (this.driving < 0) return;
    this.driving = -1;
    this.applyMyPose();
    if (!this.thirdBeforeDrive && this.third) this.toggleView();
  }

  /** Show (vehicle index) or take away (-1) the vehicle another player is driving, and seat them in it. */
  private remoteCar(r: Remote, vi: number) {
    if (r.car) {
      r.rig.root.remove(r.car.group);
      if (r.car.dispose) r.car.dispose();     // the bus has paint textures of its own to give back
      else r.car.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      r.car = undefined;
      r.carKind = undefined;
    }
    if (vi < 0) return;
    const spec = VEHICLES[vi], d = DIMS[spec.kind];
    r.car = vehicleModel(spec);
    r.carKind = spec.kind;
    r.car.group.rotation.set(0, 0, 0);     // the root already faces their way
    r.rig.root.add(r.car.group);
    applyPose(r.rig, 'sit', d.sit);
    r.rig.body.position.set(d.seat[0], d.seat[1] + d.sit, d.seat[2]);
  }

  // ── one vehicle, one copy; other players as solid things; riding along ─────
  /** Another player is driving vehicle `v`: yours is theirs now, so it's put away (it comes back where they leave it). */
  private carBusy(v: number) {
    const c = this.cars[v];
    if (!c) return;
    c.hidden = true;
    c.model.group.visible = false;
  }

  /** Vehicle `v` is free again, where its driver left it (x, y, z, facing), if we know. */
  private carFree(v: number, at?: [number, number, number, number]) {
    const c = this.cars[v];
    if (!c) return;
    c.hidden = false;
    c.model.group.visible = true;
    if (at && this.driving !== v) {
      this.sharedParked.set(v, at);
      c.x = at[0]; c.y = at[1]; c.z = at[2]; c.yaw = at[3]; c.speed = 0; c.steer = 0;
      this.placeCar(c, 0);
    }
  }

  /** Where the world says the vehicles were left (on joining): put them there. */
  vehiclesParked(list: number[][]) {
    for (const [v, x, y, z, yaw] of list) {
      if (!this.cars[v] || this.driving === v || ![x, y, z, yaw].every(Number.isFinite)) continue;
      this.sharedParked.set(v, [x, y, z, yaw]);
      if (!this.cars[v].hidden) this.carFree(v, [x, y, z, yaw]);
    }
  }

  /** The world says someone else got there first: you're out of vehicle `v`. */
  vehicleBusy(v: number) {
    if (this.driving !== v) return;
    this.cars[v].speed = 0;
    if (!this.exitCar()) this.leaveCar();
    this.cb.onHint?.('🚗 Someone else is already driving that one.');
  }

  /** Other players, as things that are in the way: the ones walking about or sitting, and the vehicles being driven (with their passengers inside). */
  private remoteBodies(ahead = false): OBB[] {
    const out: OBB[] = [];
    for (const r of this.remotes.values()) {
      if (r.ride || !r.rig.root.visible) continue;
      const root = r.rig.root;
      if (r.car && r.carKind) out.push(vehicleBody(r.carKind, root.position.x, root.position.z, root.rotation.y, r.vx, r.vz, ahead));
      else if (r.pose === Pose.stand || r.pose === Pose.seat) out.push(walkerBody(root.position.x, root.position.z, r.vx, r.vz, ahead));
    }
    return out;
  }

  /** A passenger in someone's vehicle: their figure fixed to it, in their seat (whether it's another player's or yours). */
  private stepRider(r: Remote) {
    const ride = r.ride!;
    let parent: THREE.Object3D | null = null, kind: VehicleKind | null = null;
    if (ride.d === this.net?.me()) {
      if (this.driving >= 0) { const c = this.cars[this.driving]; parent = c.model.group; kind = c.spec.kind; }
    } else {
      const h = this.remotes.get(ride.d);
      if (h?.car && h.carKind) { parent = h.rig.root; kind = h.carKind; }
    }
    const root = r.rig.root;
    if (!parent || !kind) { root.visible = false; return; }   // their vehicle isn't here (yet)
    root.visible = true;
    if (root.parent === parent) return;
    if (r.swing !== undefined && this.swingRigs[r.swing]?.rider) this.swingRigs[r.swing].rider = null;
    r.swing = undefined;
    parent.add(root);
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    const seat = RIDE_SEATS[kind][ride.s] ?? RIDE_SEATS[kind][0], d = DIMS[kind];
    applyPose(r.rig, 'sit', d.sit);
    r.rig.body.position.set(seat[0], seat[1] + d.sit, seat[2]);
    r.host = parent;
    r.pose = -1;
  }

  /** A passenger got out: back in the world, where the vehicle is, standing. */
  private detachRider(r: Remote) {
    const root = r.rig.root, parent = r.host;
    r.host = undefined;
    r.pose = -1;     // their pose is worked out again from their next move
    if (!parent) return;
    const at = new THREE.Vector3(), q = new THREE.Quaternion();
    parent.getWorldPosition(at);
    parent.getWorldQuaternion(q);
    const yaw = new THREE.Euler().setFromQuaternion(q, 'YXZ').y;
    this.scene.add(root);
    root.position.copy(at);
    root.rotation.set(0, yaw, 0);
    r.target = [at.x, at.y, at.z, yaw];
    applyPose(r.rig, r.crawl ? 'crawl' : 'stand');
  }

  /** The world says who is riding where: a passenger gets in (d, s) or out (neither). Not you: see rideConfirmed. */
  remoteRide(id: string, d?: string, s?: number) {
    const r = this.remotes.get(id);
    if (r) r.ride = d !== undefined && s !== undefined ? { d, s } : undefined;
  }

  /** The world says you're in seat `s` of player `d`'s vehicle (or, with neither, that you're out: you got out, or the driver did). */
  rideConfirmed(d?: string, s?: number) {
    if (d === undefined || s === undefined) { if (this.riding) this.endRide(false); return; }
    const host = this.remotes.get(d);
    if (!host?.car || !host.carKind) { this.net?.alight(); return; }   // it has gone since: out again
    if (this.riding || this.driving >= 0) return;
    if (this.seat) this.standUp();
    this.endTalk();
    const root = host.rig.root;
    this.riding = { d, s, kind: host.carKind, at: [root.position.x, root.position.y, root.position.z, root.rotation.y], name: host.name };
    this.air = false; this.vy = 0; this.vel = [0, 0];
    this.thirdBeforeDrive = this.third;
    if (!this.third) this.toggleView();
    this.yaw = root.rotation.y;
    this.pitch = -0.1;
    this.applyMyPose();
    this.sfx.door(true);
  }

  /** Ask for a seat in the vehicle another player is driving. */
  private boardRemote(id: string) {
    const r = this.remotes.get(id);
    if (!r?.car || !r.carKind || !this.net) return;
    const taken = new Set<number>();
    for (const o of this.remotes.values()) if (o.ride?.d === id) taken.add(o.ride.s);
    const root = r.rig.root;
    const s = pickSeat(r.carKind, taken, { x: root.position.x, z: root.position.z, yaw: root.rotation.y }, this.pos);
    if (s < 0) { this.cb.onHint?.(`🚗 ${r.name}'s ${VEHICLES[vehicleForPose(r.pose)]?.name ?? 'vehicle'} is full.`); return; }
    // tell the world where you are first: it checks you're next to the vehicle, and your last move may not have gone yet
    this.net.nudge();
    this.net.ride(id, s);
    this.cb.onHint?.(s >= 3 && r.carKind === 'pickup' ? '🛻 Hopping in the back…' : '🚗 Getting in…');
  }

  /** Something the shared world said that needs seeing now (it couldn't seat you, say): shown as a hint, not only in the chat. */
  notice(text: string) { this.cb.onHint?.(text); }

  /** Get out of the vehicle you're riding in, beside your seat if there's room (the world is told too). */
  alight() { if (this.riding) this.endRide(true); }

  private endRide(tell: boolean) {
    const rd = this.riding;
    if (!rd) return;
    this.riding = null;
    if (tell) this.net?.alight();
    const [x, y, z, yaw] = rd.at;
    const r = this.char.radius;
    const spot = alightSpot(rd.kind, rd.s, { x, z, yaw }, (sx, sz) => {
      const fy = floorAt(sx, sz, y);
      return Math.abs(fy - y) <= 0.6 && !blocked([sx, sz], r, this.solid, this.obstacles(), fy) && !this.suvaPush(sx, sz, r);
    });
    const [px, pz] = spot ?? [x, z];
    this.pos = [px, pz];
    this.floorY = spot ? floorAt(px, pz, y) : y;
    this.vel = [0, 0];
    this.applyMyPose();
    if (!this.thirdBeforeDrive && this.third) this.toggleView();
    this.sfx.door(false);
    this.net?.nudge();
  }

  /** Every frame as a passenger: you're wherever the vehicle is (as it's drawn), in your seat. */
  private stepRide() {
    const rd = this.riding!;
    const host = this.remotes.get(rd.d);
    if (!host?.car) { this.endRide(true); return; }
    const root = host.rig.root;
    rd.at = [root.position.x, root.position.y, root.position.z, root.rotation.y];
    this.pos = inVehicle(rd.at[0], rd.at[2], rd.at[3], RIDE_SEATS[rd.kind][rd.s]);
    this.floorY = rd.at[1];
    this.vel = [0, 0];
    this.air = false;
    this.vy = 0;
    this.started = true;
  }

  toggleView(): boolean {
    this.third = !this.third;
    if (this.player) this.player.root.visible = this.third;
    this.cb.onView?.(this.third);
    return this.third;
  }

  /** Areas you can explore: the locked places only count once they're open. */
  private get areaTotal(): number {
    const open = this.chores.unlocked;
    return AREAS.filter((r) => (this.mode === 'explore' || !r.explore) && !PLACES.some((p) => p.id === r.id && !open.includes(p.id))).length;
  }

  private get solid(): StaticWorld { const w = this.worlds[this.mode]; return this.char.crawl ? w.crawl : w.walk; }

  /** Door panels plus anyone standing in the way. */
  private obstacles(): OBB[] {
    const list = this.doorPanels();
    for (const n of this.npcs) if (n.obb && n.rig.root.visible) list.push(n.obb);
    list.push(...this.chores.obstacles());
    this.cars.forEach((c, i) => { if (i !== this.driving && !c.hidden) list.push(outline(c.x, c.z, c.yaw, DIMS[c.spec.kind])); });
    if (this.remotes.size) list.push(...this.remoteBodies());
    // builds in the Build Zone, only when you're near it
    const [x, z] = this.pos;
    if (this.mode === 'explore') this.plotBuilds.forEach((b, i) => { if (b && this.plots[i] && onPlot(this.plots[i], x, z, 3)) list.push(...b.obbs); });
    list.push(...this.siteSolids(x, z));
    return list;
  }

  private buildItems() {
    const ringGeo = new THREE.RingGeometry(0.2, 0.28, 28);
    ringGeo.rotateX(-Math.PI / 2);
    for (const c of COLLECTIBLES) {
      const model = partModel(c.kind);
      const ringMat = new THREE.MeshBasicMaterial({ color: '#60a5fa', transparent: true, opacity: 0.55, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      this.scene.add(model.group, ring);
      this.items.push({ id: c.id, name: c.name, pos: c.pos, group: model.group, ring, spin: model.spin, golden: false, taken: false, seen: false, phase: Math.random() * 6, base: model.group.scale.x });
    }
    const chip = goldenChip();
    const sparkles = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: '#fff2a8' }));
      s.position.set(Math.cos((i / 4) * Math.PI * 2) * 0.32, 0, Math.sin((i / 4) * Math.PI * 2) * 0.32);
      sparkles.add(s);
    }
    chip.add(sparkles);
    chip.userData.sparkles = sparkles;
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.65, depthWrite: false }));
    this.scene.add(chip, ring);
    this.items.push({ id: 'golden', name: 'Golden Chip', pos: GOLDEN_SPOTS[0].pos, group: chip, ring, golden: true, taken: false, seen: false, phase: 0, base: 1 });
  }

  // ── run lifecycle ────────────────────────────────────────────────────────
  reset() {
    this.endTalk();
    this.closePet();
    this.pals?.allHome();
    this.leaveCar();
    this.parkCars();
    for (const [v, at] of this.sharedParked) if (!this.cars[v]?.hidden) this.carFree(v, at);
    this.resetGames();
    this.chores.reset(!!this.char.crawl);
    this.lookedOut = false;
    this.lookedOutTower = false;
    this.standUp();
    this.sliding = false;
    this.applyMyPose();
    for (const rig of this.swingRigs) if (rig.rider === 'me') rig.rider = null;
    // the hunt starts on the veranda; exploring, you arrive in the compound like a visitor (the family are all inside)
    const start = this.mode === 'explore' ? EXPLORE_SPAWN : SPAWN;
    this.pos = [start.pos[0], start.pos[2]];
    this.floorY = heightAt(this.pos[0], this.pos[1]);
    this.air = false;
    this.vy = 0;
    this.vel = [0, 0];
    this.yaw = start.yaw;
    this.pitch = -0.05;
    this.elapsed = 0;
    this.started = false;
    this.collected = 0;
    this.golden = false;
    this.visited.clear();
    this.goldenIndex = Math.floor(Math.random() * GOLDEN_SPOTS.length);
    for (const it of this.items) {
      it.taken = false;
      it.seen = false;
      if (it.golden) it.pos = GOLDEN_SPOTS[this.goldenIndex].pos;
      it.group.visible = true;
      it.ring.visible = true;
      it.group.scale.setScalar(it.base);
      it.group.position.set(it.pos[0], it.pos[1], it.pos[2]);
      it.ring.position.set(it.pos[0], this.floorUnder(it.pos), it.pos[2]);
      // exploring is just for walking about: no parts, no Golden Chip, no clock
      if (this.mode === 'explore') { it.taken = true; it.group.visible = false; it.ring.visible = false; }
    }
    for (const d of this.doors) d.open = d.target = d.door.kind === 'hinged' && d.door.startOpen ? 1 : 0;
    for (const w of this.windows) { w.open = 0; w.target = 0; }
    this.applyDoors();
    this.applyWindows();
    this.minimap.reset();
    this.seenFrom = '';
    if (this.minimap.expanded) { this.minimap.expanded = false; this.cb.onMap?.(false); }
    this.hud.timer.textContent = '00:00.0';
    this.setPrompt('');
    this.cb.onRooms?.(0, this.areaTotal);
    this.kick();
  }

  /** The height of the surface an item floats over (its glow ring sits there). */
  private floorUnder(p: XYZ) {
    let top = heightAt(p[0], p[2]) + 0.012;
    for (const prim of PROPS) {
      if (prim.kind !== 'box' || prim.color === 'transparent' || prim.max[1] > p[1] - 0.05) continue;
      if (p[0] >= prim.min[0] && p[0] <= prim.max[0] && p[2] >= prim.min[2] && p[2] <= prim.max[2]) top = Math.max(top, prim.max[1] + 0.006);
    }
    return top;
  }

  start() {
    this.sfx.unlock();
    if (this.state === 'intro') { this.yaw = SPAWN.yaw; this.pitch = 0; }
    this.state = 'playing';
    this.radio.setRunning(true);
    if (this.mouseLook) this.requestLock();
    else if (!this.opts.touch && !this.toldDrag) { this.toldDrag = true; this.cb.onHint?.('🖱 Hold a mouse button and drag to look around. The mouse stays free for the buttons (🖱 locks it instead).'); }
    this.last = 0;
    this.updateCursor();
    this.kick();
  }
  private toldDrag = false;

  pause(reason: 'lock-lost' | 'poster' | 'manual' = 'manual') {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.radio.setRunning(false);
    this.endTalk();
    this.chores.stopWork();
    this.keys.clear();
    this.touchMove = [0, 0];
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.dragging = null;
    this.updateCursor();
    this.cb.onPause(reason);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.sfx.unlock();
    this.state = 'playing';
    this.radio.setRunning(true);
    if (this.mouseLook) this.requestLock();
    this.last = 0;
    this.kick();
  }

  /** Lock the mouse to the game (only when you chose mouse look). Raw mouse moves where the browser allows them (no pointer speed-up), else the usual. */
  requestLock() {
    if (this.opts.touch || !this.mouseLook) return;
    const el = this.renderer.domElement as HTMLCanvasElement & { requestPointerLock?: (o?: { unadjustedMovement?: boolean }) => Promise<void> | void };
    const plain = () => { try { const r = el.requestPointerLock?.(); if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => { /* dragging still works */ }); } catch { /* dragging still works */ } };
    try {
      const r = el.requestPointerLock?.({ unadjustedMovement: true });
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(plain);
    } catch { plain(); }
  }

  /** The mouse settings (the pause card and the 🖱 button): locked mouse look or a free mouse, and the look speed. Kept on this device. */
  get mouse() { return { lock: this.mouseLook, speed: this.lookSpeed }; }
  setMouse(o: { lock?: boolean; speed?: LookSpeed }) {
    if (o.speed && o.speed in SPEEDS) this.lookSpeed = o.speed;
    if (o.lock !== undefined && o.lock !== this.mouseLook) {
      this.mouseLook = o.lock;
      if (!o.lock && document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
      this.updateCursor();
    }
    try { localStorage.setItem(MOUSE_PREFS, JSON.stringify({ lock: this.mouseLook, speed: this.lookSpeed })); } catch { /* fine */ }
  }
  private updateCursor() {
    if (this.opts.touch) return;
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.renderer.domElement.style.cursor = locked ? 'none' : this.dragging ? 'grabbing' : this.state === 'playing' && !this.mouseLook ? 'grab' : '';
  }

  setTouchMove(x: number, y: number) { this.touchMove = [x, y]; }
  /** Turn the view (mouse, touch, the touch look pad). Eased in over a few frames (easeLook), so it moves smoothly. */
  look(dx: number, dy: number) {
    this.lookPending[0] += dx;
    this.lookPending[1] += dy;
    this.kick();
  }
  /** Show some of the turning not shown yet: about LOOK_EASE seconds to catch up, the same at any frame rate. */
  private easeLook(dt: number) {
    const [px, py] = this.lookPending;
    if (px === 0 && py === 0) return;
    const k = 1 - Math.exp(-dt / (this.opts.touch ? TOUCH_EASE : LOOK_EASE));
    const ax = Math.abs(px) < 1e-5 ? px : px * k, ay = Math.abs(py) < 1e-5 ? py : py * k;
    this.yaw -= ax;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - ay));
    this.lookPending = [px - ax, py - ay];
  }
  setRun(on: boolean) { this.running = on; }

  /** Jump (Space, or the jump button). Not in the air already, and not the baby (she crawls). Exploring, you jump higher: over fences and walls. */
  jump() {
    if (this.flying) { this.flying.hop = 0.7; return; }
    if (this.state !== 'playing' || this.driving >= 0 || this.riding) return;
    if (this.seat) { this.standUp(); return; }
    if (this.air || this.char.crawl || this.swimming) return;
    this.air = true;
    const j = this.mode === 'explore' ? JUMP_ROAM : JUMP;
    this.vy = jumpSpeed((this.char.look.kind === 'kid' ? j.kid : j.up) * (this.onBouncy() ? BOUNCE.jump : 1));
    this.started = true;
    this.sfx.jump();
  }

  /** The highest your feet can go here: under a ceiling, low enough that your head stays below it. */
  private ceilingCap(): number {
    const [x, z] = this.pos;
    const room = roomAtLevel(x, z, this.floorY);
    if (room?.cap !== undefined) return room.cap - this.char.eye - 0.18;
    const roofed = room ? room.ceiling : x > HOUSE.x0 - 0.2 && x < HOUSE.x1 + 0.2 && z > HOUSE.z0 - 0.2 && z < HOUSE.z1 + 0.2;   // a doorway in the house
    return roofed ? (room?.y ?? 0) + CEIL_H - this.char.eye - 0.18 : Infinity;
  }
  toggleMap(): boolean {
    this.minimap.expanded = !this.minimap.expanded;
    this.mapAt = 0;
    this.cb.onMap?.(this.minimap.expanded);
    return this.minimap.expanded;
  }
  setMuted(m: boolean) { this.sfx.muted = m; this.radio.setMuted(m); }

  /** Fix-it jobs: breakdowns and blackouts come along now and then; a fix runs while you stand still. */
  private stepFixIt(dt: number) {
    const parked = this.cars.map((_, i) => i).filter((i) => i !== this.driving && this.cars[i].spec.kind !== 'bus');
    const home = this.pos[0] > HOUSE.x0 - 6 && this.pos[0] < HOUSE.x1 + 6 && this.pos[1] > HOUSE.z0 - 8 && this.pos[1] < HOUSE.z1 + 4;
    for (const e of this.fixit.step(dt, { parked, night: isNight(this.hourNow), home })) {
      if (e.t === 'broke') this.notice(`🚗💨 The ${this.cars[e.car].spec.name} has broken down! Fix its engine for ${FIX_STARS} ⭐`);
      if (e.t === 'blackout') { this.notice('💡 Blackout! The power is off at home. Start the generator in the back yard.'); this.updateDayNight(); }
    }
    const done = this.fixit.work(dt, Math.hypot(this.pos[0] - this.fixAt[0], this.pos[1] - this.fixAt[1]) < 0.5);
    if (done) {
      this.chores.award(FIX_STARS, 'fix');
      this.sfx.win();
      this.notice(done.job === 'car' ? `✅ Fixed! The engine runs again. +${FIX_STARS} ⭐` : `✅ The generator's running and the lights are back on! +${FIX_STARS} ⭐`);
      if (done.job === 'power') this.updateDayNight();
    }
    if (this.lampGlow) this.lampGlow.visible = !this.fixit.blackout;
    this.applyLights();
    // smoke from the broken-down car's bonnet
    const b = this.fixit.broken;
    if (b >= 0 && !this.smoke.length) {
      const mat = new THREE.MeshBasicMaterial({ color: '#6b7280', transparent: true, opacity: 0.5, depthWrite: false });
      for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat); this.scene.add(m); this.smoke.push(m); }
    }
    if (b < 0 && this.smoke.length) { for (const m of this.smoke) { this.scene.remove(m); m.geometry.dispose(); } this.smoke = []; }
    if (b >= 0) {
      const c = this.cars[b], [fx, fz] = inVehicle(c.x, c.z, c.yaw, [0, 0, -DIMS[c.spec.kind].halfL * 0.6]);
      this.smoke.forEach((m, i) => {
        const k = ((this.time * 0.45 + i / this.smoke.length) % 1);
        m.position.set(fx + Math.sin(i * 2.3 + this.time) * 0.15 * k, c.y + 1.0 + k * 1.8, fz + Math.cos(i * 1.7) * 0.15 * k);
        m.scale.setScalar(0.6 + k * 1.6);
      });
    }
  }

  /** Turn the radio to the next station (or off), with a word on screen. */
  radioNext() { this.radioSay(this.radio.next()); }
  /** Pick a station from the list (index into radio.ts's LIVE), or -1 for off. */
  radioTune(i: number) { this.radioSay(this.radio.tune(i)); }
  private radioSay(st: ReturnType<CarRadio['next']>) {
    this.radio.onLive = (s, ok) => { if (!ok) this.notice(`📻 ${s.name} isn't answering. Try another station.`); };
    this.cb.onRadio?.(st ? st.name : null);
    this.notice(!st ? '📻 Radio off' : `📻 ${st.name} · live`);
  }

  /** Home life (homeThings.ts): what happened when you used something, or when a job finished: heard, said, a menu, stars. */
  private homeOutcome(o: Outcome) {
    if (o.sound === 'door') this.sfx.door(true);
    else if (o.sound) this.sfx[o.sound]();
    if (o.say) this.notice(o.say);
    if (o.stars) this.chores.award(o.stars, 'cook');
    if (o.menu) { this.menuOpen = o.menu; this.cb.onMenu?.(MENUS[o.menu]); }
    if (o.clothes) {
      if (this.char.id === 'me') this.notice('👕 To change your own character\'s clothes, use "Change your character" on the start card.');
      else this.cb.onClothes?.();
    }
    this.applyLights();
  }

  // ── the pets (pets.ts, petPals.ts) ───────────────────────────────────────
  private stepPets(dt: number) {
    if (!this.pals) return;
    const away = this.driving >= 0 || !!this.riding || this.craneOn || !!this.flying;
    const speed = dt > 0 ? Math.min(45, Math.hypot(this.pos[0] - this.petFrom[0], this.pos[1] - this.petFrom[1]) / dt) : 0;
    this.petFrom = [this.pos[0], this.pos[1]];
    this.pals.step(dt, { pos: this.pos, floor: this.floorY, yaw: this.yaw, speed, away, swimming: this.swimming, world: this.solid, bodies: () => this.shutDoorBodies() });
    // every minute out together, you're a little better friends
    const out = this.pals.pals.flatMap((p, i) => (p.mode === 'follow' ? [i] : []));
    this.petWalk = out.length ? this.petWalk + dt : 0;
    if (this.petWalk > 60) { this.petWalk = 0; for (const i of out) this.petGrow(i); }
  }

  /** P, or the 🐶 button: talk to the nearest pet that's out with you, or be told where they are. */
  callPets() {
    if (this.state !== 'playing' || !this.pals || this.talkingTo !== null) return;
    if (this.pals.talking >= 0) { this.closePet(); return; }
    if (this.driving >= 0 || this.riding || this.craneOn || this.flying) { this.notice('🐾 Your pets are riding along. Get out to talk to them.'); return; }
    const far = (i: number) => Math.hypot(this.pals!.pals[i].at[0] - this.pos[0], this.pals!.pals[i].at[2] - this.pos[1]);
    const near = this.pals.pals.map((_, i) => i).filter((i) => this.pals!.pals[i].mode !== 'home' || far(i) < 6).sort((a, b) => far(a) - far(b))[0];
    if (near === undefined) { this.notice('🐾 No pets with you yet. Loma is on her perch by the driveway, and Bingo, Snowy and Kitty are behind the house. Walk up and say hello!'); return; }
    this.openPet(near);
  }

  private openPet(i: number) {
    if (!this.pals) return;
    this.endTalk();
    this.pals.talking = i;
    this.petSays(i, 'hello');
    this.petCard(i);
  }
  closePet() {
    if (!this.pals || this.pals.talking < 0) return;
    this.pals.talking = -1;
    this.cb.onPet?.(null);
  }

  private petLine = '';
  private petSays(i: number, word: PetWord | 'lost') {
    if (!this.pals) return;
    const p = PALS[i];
    this.petLine = reply(p.id, word, firstName(this.char), this.petLines++);
    this.sfx.pet(p.kind);
  }
  private petCard(i: number) {
    if (!this.pals) return;
    const p = PALS[i], key = (o: PetInfo) => this.petMemory.pals.includes(pairKey(p.id, o.id));
    this.cb.onPet?.({ index: i, info: p, line: this.petLine, hearts: heartsFor(this.petMemory.points[p.id] ?? 0), mode: this.pals.pals[i].mode, friends: PALS.filter((o) => o !== p && key(o)).map((o) => o.name), out: this.pals.pals.filter((q) => q.mode === 'follow').length });
  }

  /** You typed to the pet you're talking to. */
  petTell(text: string) {
    const got = understand(text);
    if (got) this.petWord(got.word, got.all);
    else if (this.pals && this.pals.talking >= 0) { const i = this.pals.talking; this.petSays(i, 'lost'); this.petCard(i); }
  }
  /** You said (or tapped) something to the pet you're talking to. `all`: to every pet nearby or out with you. */
  petWord(word: PetWord, all = false) {
    if (!this.pals || this.pals.talking < 0) return;
    const i = this.pals.talking, mode = modeAfter(word);
    const who = all ? this.pals.pals.flatMap((p, k) => (k === i || p.mode !== 'home' || Math.hypot(p.at[0] - this.pos[0], p.at[2] - this.pos[1]) < 14 ? [k] : [])) : [i];
    for (const k of who) {
      if (mode) this.pals.setMode(k, mode);
      if (word === 'trick') this.pals.trick(k);
      if (word === 'cuddle' || word === 'love' || word === 'friend') this.pals.love(k);
    }
    this.petSays(i, word);
    if (this.time - this.petGrew > 3) { this.petGrew = this.time; this.petGrow(i); }
    if (isOrder(word)) { this.pals.say(i, this.petLine); this.closePet(); }   // off you go: its answer in a bubble
    else this.petCard(i);
  }

  private petGrow(i: number) {
    const p = PALS[i], g = befriend(this.petMemory, p.id);
    this.petMemory = g.memory;
    savePets(g.memory);
    if (!g.became) return;
    this.pals?.love(i, 7);
    this.sfx.golden();
    if (g.became === 'best') this.chores.award(BEST_STARS, `pet:${p.id}`);
    this.notice(g.became === 'best' ? `💖 ${p.name} is your best friend! +${BEST_STARS} ⭐` : `❤️ ${p.name} is your friend now!`);
  }
  private petsMadeFriends(a: PetInfo['id'], b: PetInfo['id']) {
    const key = pairKey(a, b);
    if (!this.pals || this.petMemory.pals.includes(key)) return;
    this.petMemory = { ...this.petMemory, pals: [...this.petMemory.pals, key] };
    savePets(this.petMemory);
    for (const id of [a, b]) this.pals.love(PALS.findIndex((p) => p.id === id), 5);
    this.sfx.golden();
    this.notice(`🐾 ${petInfo(a).name} and ${petInfo(b).name} are friends now!`);
  }

  /** The menu's answer (HouseGame closes its card): the dish to cook or what to order, or -1 for none. */
  pickMenu(choice: number) {
    const m = this.menuOpen;
    this.menuOpen = null;
    if (m && choice >= 0) this.homeOutcome(this.home.state.pick(m, choice, this.time));
  }

  /** Each switched room's ceiling lights: on when its switch is on and the power's on. */
  private applyLights() {
    for (const [room, m] of this.roomGlow) m.visible = !this.fixit.blackout && this.home.state.lights[room] !== false;
  }

  /** The New Year countdown sign over the front gate, above the Christmas lights (both sides read it). */
  private buildNewYearSign() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 220;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.45, roughness: 0.4 });
    const navy = paint('#13254a', { finish: 'gloss' });
    const gy = heightAt(13.975, 21.65), group = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.72, 0.1), [navy, navy, navy, navy, face, face]);
    board.position.set(13.975, gy + 3.0, 21.9);
    group.add(board);
    // on two poles from the gate's pillars
    for (const x of [12.35, 15.6]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 8), paint('#9aa1aa', { finish: 'metal' }));
      pole.position.set(x, gy + 2.2, 21.9);
      group.add(pole);
    }
    this.scene.add(group);
    this.buildElectionSigns();
    this.buildElectionHouse();
    this.nySign = { group, g: canvas.getContext('2d')!, tex, drawn: '' };
    this.refreshNewYear();
  }

  /** The Election House's panels, one design for every party (parties.ts), and the sign over its front. */
  private buildElectionHouse() {
    const y = EHOUSE.y + 1.75, logos = showLogos(), photos = showPhotos();
    const frame: Buckets = new Map(), group = new THREE.Group();
    PARTIES.forEach((p, i) => {
      const s = PANEL_SPOTS[i], canvas = document.createElement('canvas'), W = 640, Hh = 512;
      canvas.width = W; canvas.height = Hh;
      const g = canvas.getContext('2d')!, tex = this.tex(new THREE.CanvasTexture(canvas));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const pics: [HTMLImageElement, number][] = [];
      /** The biggest size (down from `size`) that fits these words in the panel, over at most two lines. */
      const words = (text: string, size: number, weight: number, at: number, room: number) => {
        for (let px = size; px > 18; px -= 2) {
          g.font = `${weight} ${px}px system-ui, sans-serif`;
          const lines: string[] = [''];
          for (const w of text.split(' ')) { const t = `${lines[lines.length - 1]} ${w}`.trim(); if (g.measureText(t).width <= W - 70) lines[lines.length - 1] = t; else lines.push(w); }
          if (lines.length * px * 1.15 > room || lines.length > 2 || lines.some((l) => g.measureText(l).width > W - 70)) continue;
          lines.forEach((l, k) => g.fillText(l, W / 2, at + (k - (lines.length - 1) / 2) * px * 1.15));
          return;
        }
      };
      const draw = () => {
        g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, W, Hh);
        g.strokeStyle = '#3f4a5a'; g.lineWidth = 12; g.strokeRect(6, 6, W - 12, Hh - 12);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1f2937';
        const high = logos || photos;
        for (const [img, cx] of pics) if (img.complete && img.naturalWidth) { const k = Math.min(230 / img.naturalWidth, 220 / img.naturalHeight); g.drawImage(img, cx - (img.naturalWidth * k) / 2, 140 - (img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k); }
        words(p.name, high ? 48 : 64, 800, high ? 302 : 130, high ? 96 : 160);
        if (!high && p.short) { g.fillStyle = '#4b5563'; words(p.short, 40, 700, 236, 50); }
        g.fillStyle = '#3f4a5a'; g.fillRect(W / 2 - 60, high ? 358 : 280, 120, 4);
        g.fillStyle = '#4b5563'; words(p.role, 28, 600, high ? 384 : 318, 36);
        g.fillStyle = '#1f2937'; words(p.leader, 44, 700, high ? 432 : 385, high ? 64 : 100);
        g.fillStyle = '#6b7280'; words(`Registered ${p.registered}`, 22, 500, 482, 30);
        tex.needsUpdate = true;
      };
      const pic = (file: string, cx: number) => { const img = new Image(); img.onload = draw; img.src = `${this.opts.baseUrl}game/parties/${file}`; pics.push([img, cx]); };
      if (logos) pic(p.logo!, photos ? W * 0.28 : W / 2);
      if (photos) pic(p.photo!, logos ? W * 0.72 : W / 2);
      draw();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25, roughness: 0.6 }));
      m.position.set(s.x, y, s.z);
      m.rotation.y = s.yaw;
      group.add(m);
    });
    // the sign over the front, facing the road
    const H = ELECTION_HOUSE, mz = (H.z0 + H.z1) / 2, sy = EHOUSE.y + EH_H + 0.55;
    push(frame, '#3f4a5a', boxGeo(H.x0 - 0.72, sy - 0.62, mz - 3.3, H.x0 - 0.62, sy + 0.62, mz + 3.3), false);
    this.flush(frame, group);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.1), new THREE.MeshBasicMaterial({ map: this.tex(T.shopSign('ELECTION HOUSE', 'All registered parties · LvTS supports none', '#3f4a5a')) }));
    sign.position.set(H.x0 - 0.73, sy, mz);
    sign.rotation.y = -Math.PI / 2;
    group.add(sign);
    this.scene.add(group);
  }

  /** The countdown to Election Day: the board over the polling place, and a sign on the lawn of each house along McFarlane Road (one drawing for all). */
  private buildElectionSigns() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 220;
    const tex = new THREE.CanvasTexture(canvas);
    this.tex(tex);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.4, roughness: 0.4, side: THREE.DoubleSide });
    const group = new THREE.Group(), parts: Buckets = new Map(), faces: THREE.BufferGeometry[] = [];
    // over the polling place's front
    const b = HALL_BOARD;
    push(parts, '#2b2154', boxGeo(b.x - b.w / 2, b.y - b.h / 2, b.z - 0.08, b.x + b.w / 2, b.y + b.h / 2, b.z), false);
    const plane = (w: number, h: number, x: number, y: number, z: number, yaw: number) => { const g = new THREE.PlaneGeometry(w, h); g.rotateY(yaw); g.translate(x, y, z); faces.push(g.toNonIndexed()); };
    plane(b.w - 0.16, b.h - 0.12, b.x, b.y, b.z + 0.01, 0);
    // and under the roof's edge, what this place is: a vote in a game
    const fun = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.75), new THREE.MeshBasicMaterial({ map: this.tex(T.shopSign('NOQUBLOX VOTE', 'A game vote, just for fun', '#0f8f8c')) }));
    fun.position.set(b.x, HALL_Y + HALL_H - 0.3, HALL.z1 + 0.37);
    push(parts, '#0f8f8c', boxGeo(b.x - 2.85, HALL_Y + HALL_H - 0.7, HALL.z1 + 0.28, b.x + 2.85, HALL_Y + HALL_H + 0.1, HALL.z1 + 0.36), false);
    group.add(fun);
    // on the lawns: both sides, on two pegs
    for (const s of YARD_SIGNS) {
      const y = heightAt(s.x, s.z);
      for (const dx of [-0.6, 0.6]) push(parts, '#e5e7eb', boxGeo(s.x + dx - 0.03, y, s.z - 0.03, s.x + dx + 0.03, y + 1.0, s.z + 0.03), false);
      push(parts, '#2b2154', boxGeo(s.x - 0.95, y + 0.75, s.z - 0.02, s.x + 0.95, y + 1.18, s.z + 0.02), false);
      plane(1.84, 0.395, s.x, y + 0.965, s.z + 0.028, 0);
      plane(1.84, 0.395, s.x, y + 0.965, s.z - 0.028, Math.PI);
    }
    this.flush(parts, group);
    group.add(new THREE.Mesh(mergeGeometries(faces), face));
    group.visible = false;
    this.scene.add(group);
    this.elSign = { group, g: canvas.getContext('2d')!, tex, drawn: '' };
  }

  /** Show the countdowns for today (Fiji's date), drawing the signs again when a number changes. The gate's sign is New Year's first, then the election's. */
  private refreshNewYear() {
    const now = new Date(), c = countdown(now), days = electionDays(now);
    const ny = c && { title: `NEW YEAR ${c.year}`, line: c.days === 0 ? 'HAPPY NEW YEAR!' : c.days === 1 ? '1 DAY TO GO!' : `${c.days} DAYS TO GO`, bg: '#13254a' };
    const el = days === null ? null : { title: 'ELECTION DAY · 3 FEBRUARY 2027', line: days === 0 ? 'IT IS TODAY!' : days === 1 ? '1 DAY TO GO!' : `${days} DAYS TO GO`, bg: '#2b2154' };
    for (const [s, what] of [[this.nySign, ny ?? el], [this.elSign, el]] as const) {
      if (!s) continue;
      s.group.visible = !!what;
      const key = what ? what.title + what.line : '';
      if (!what || key === s.drawn) continue;
      s.drawn = key;
      drawCountdown(s.g, 1024, 220, what);
      s.tex.needsUpdate = true;
    }
  }

  /** Home life on a frame: doors and drawers, flames, the TV, steam, the meals; the jobs that finish; the pot bubbling. */
  private stepHome(dt: number) {
    if (this.time > this.nyCheck) { this.nyCheck = this.time + 10; this.refreshNewYear(); }
    this.home.step(dt, this.time, this.camera.position);
    for (const o of this.home.state.step(this.time)) this.homeOutcome(o);
    if (this.home.state.cooking && this.time > this.nextBubble) {
      this.nextBubble = this.time + 1.8;
      if (roomAt(this.pos[0], this.pos[1])?.id === 'kitchen') this.sfx.bubble();
    }
  }

  /** What the character you're playing wears (outfits.ts), or null for their own clothes: on you, and on them as family on this device. */
  setOutfit(o: Outfit | null) {
    const id = this.char.id;
    if (o) this.outfits[id] = o; else delete this.outfits[id];
    const n = this.npcs.find((x) => x.id === id && !x.visitor);
    if (n) {
      const { rig } = this.familyRig(n.char, n.spot);
      rig.root.position.copy(n.rig.root.position);
      rig.root.rotation.y = n.rig.root.rotation.y;
      rig.root.visible = n.rig.root.visible;
      this.scene.remove(n.rig.root);
      n.rig.root.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      this.scene.add(rig.root);
      n.rig = rig;
      n.baseQuat = rig.head.quaternion.clone();
    }
    const at = [this.pos[0], this.pos[1]] as const, yaw = this.yaw;
    this.setCharacter(id);
    this.pos[0] = at[0]; this.pos[1] = at[1]; this.yaw = yaw;
  }

  /** A family member's figure for their spot, in what they wear on this device. Those who stroll keep their arms and legs. */
  private familyRig(c: Character, spot: NpcSpot) {
    const rig = buildFigure(wearing(c.look, this.outfits[c.id]), spot.pose, spot.seat ?? 0.45);
    const strolls = spot.pose === 'stand' && spot.seat === undefined;
    if (strolls) bakeMoving(rig); else bakeStatic(rig);
    rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return { rig, strolls };
  }

  /** Use whatever you are looking at: a door, a window or the poster. */
  interact() {
    if (this.state === 'playing' && this.craneOn) { this.leaveCrane(); return; }
    if (this.state === 'playing' && this.flying) { const on = overPad(this.flying.x, this.flying.z); this.sfx.pickup(); this.landDrone(on ? '🛬 Perfect landing, right on the pad!' : '🏠 Your drone flew itself home to the pad.'); return; }
    if (this.state !== 'playing' || !this.focus) return;
    const f = this.focus;
    if (f.kind === 'crane') { this.enterCrane(); this.sfx.pickup(); return; }
    if (f.kind === 'bench') { this.cb.onDroneBench?.(); this.sfx.pickup(); return; }
    if (f.kind === 'controls') { this.launchDrone(); return; }
    if (this.riding) { this.alight(); return; }
    if (f.kind === 'home') { this.homeOutcome(this.home.state.use(f.index, this.time)); return; }
    if (f.kind === 'vehicle' && f.index === this.fixit.broken) { this.notice("It won't start! Fix the engine first: stand by the bonnet. 🔧"); return; }
    if (f.kind === 'vehicle') {
      if (this.driving >= 0) this.exitCar(); else this.enterCar(f.index);
      return;
    }
    if (f.kind === 'ride') { const id = this.rideTargets[f.index]; if (id) this.boardRemote(id); return; }
    if (f.kind === 'parties') { this.cb.onParties?.(); this.sfx.pickup(); return; }
    if (f.kind === 'vote') { this.cb.onVote?.(); this.sfx.pickup(); return; }
    if (f.kind === 'kiosk') { this.cb.onKiosk?.(); this.sfx.pickup(); return; }
    if (f.kind === 'fix' || f.kind === 'generator') {
      if (this.fixit.start(f.kind === 'fix' ? 'car' : 'power', f.index)) {
        this.fixAt = [this.pos[0], this.pos[1]];
        this.sfx.unlock();
        this.notice(f.kind === 'fix' ? `🔧 Fixing the engine… stay still for ${FIX_SECS} seconds` : `⚡ Pulling the cord… stay still for ${FIX_SECS} seconds`);
      }
      return;
    }
    if (f.kind === 'bed') {
      if (this.seat) this.standUp();
      this.sleepUntil = this.time + 2.6;
      this.cb.onSleep?.(true);
      return;
    }
    if (f.kind === 'plot') { this.cb.onBuildPlot?.(f.index); this.sfx.pickup(); return; }
    if (f.kind === 'buildhere') {
      const b = this.plotBuilds[f.index], p = this.plots[f.index];
      if (!b || !p) return;
      const [u, v] = toPlot(p, this.pos[0], this.pos[1]), cell = CELL * (p.scale ?? 1);
      const at: [number, number] = [Math.min(GRID - 1, Math.max(0, Math.floor(u / cell))), Math.min(GRID - 1, Math.max(0, Math.floor(v / cell)))];
      this.cb.onBuildHere?.(f.index, b.build, at);
      this.sfx.pickup();
      return;
    }
    if (f.kind === 'riddle') {
      const i = f.index;
      if (this.time < this.riddleWait[i]) { this.cb.onHint?.(`🤔 This post is thinking of a new riddle… back in ${Math.ceil(this.riddleWait[i] - this.time)} s`); return; }
      // past midnight in Fiji: a new day's riddles
      if (fijiDay(new Date()) !== this.riddleDay) { this.loadRiddleDay(fijiDay(new Date())); if (this.riddleDone[i]) return; }
      // today's riddle for this post (the same for everyone), the answers in a new order
      if (!this.riddleNow[i]) {
        const r = postRiddle(this.riddleList, i, this.riddleTries[i], RIDDLE_POSTS.length);
        this.riddleNow[i] = { r, ...shuffleAnswers(r) };
      }
      const now = this.riddleNow[i]!;
      this.cb.onRiddle?.({ index: i, q: now.r.q, options: [...now.options] });
      this.sfx.pickup();
      return;
    }
    if (f.kind === 'seat') {
      if (this.seat) this.standUp(); else this.sitOn(f.index);
      return;
    }
    if (f.kind === 'pew') { if (this.seat) this.standUp(); else this.sitInPew(f.index); return; }
    if (f.kind === 'pray') { if (this.seat) this.standUp(); else this.lineUp(f.index); return; }
    if (f.kind === 'door') {
      const d = this.doors[f.index];
      d.target = d.target > 0.5 ? 0 : 1;
      const pair = d.door.kind === 'hinged' ? (d.door as HingedDoor).pair : undefined;
      const other = pair ? this.doors.find((o) => o.door.id === pair) : undefined;
      if (other) other.target = d.target;
      if (d.target === 1) this.swingAway(other ? [d, other] : [d]);
      this.sfx.door(d.target > 0.5);
    } else if (f.kind === 'npc') {
      // E next to someone starts a conversation; E again (or walking away) ends it
      const n = this.npcs[f.index];
      if (this.talkingTo === f.index) { this.endTalk(); return; }
      const room = this.golden ? null : (ROOMS.find((r) => r.id === GOLDEN_SPOTS[this.goldenIndex].room)?.name ?? 'house').toLowerCase();
      this.talkingTo = f.index;
      this.cb.onTalk?.({ player: this.char, npc: n.char, room, turn: this.talkTurn++ });
      this.sfx.pickup();
    } else if (f.kind === 'shop') {
      this.cb.onShop?.(SHOP_SPOTS[f.index]);
    } else if (f.kind === 'promo') {
      this.cb.onPromo?.(PROMO_SPOTS[f.index].id);
      this.sfx.pickup();
    } else if (f.kind === 'chore' || f.kind === 'tool' || f.kind === 'lock') {
      this.chores.interact(f.kind, f.index);
    } else if (f.kind === 'pet') {
      this.openPet(f.index);
    } else if (f.kind === 'window') {
      const w = this.windows[f.index];
      w.target = w.target > 0.5 ? 0 : 1;
      this.sfx.window();
    } else if (f.kind === 'poster') {
      this.pause('poster');
    }
  }

  // ── input ────────────────────────────────────────────────────────────────
  private onKeyDown = (e: KeyboardEvent) => {
    if (this.state !== 'playing' || this.uiOpen) return;
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    const code = e.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'].includes(code)) e.preventDefault();
    if (code === 'Escape') {
      if (!e.repeat && document.pointerLockElement !== this.renderer.domElement && performance.now() - this.unlockedAt > 400) this.pause('manual');
      return;
    }
    if (code === 'KeyE' || code === 'Enter' || code === 'KeyF') { e.preventDefault(); if (!e.repeat) this.interact(); return; }
    if (code === 'KeyM' && !e.repeat) { this.toggleMap(); return; }
    if (code === 'KeyQ' && !e.repeat) { this.work(); return; }
    if (code === 'KeyR' && !e.repeat) { this.radioNext(); return; }
    if (code === 'KeyP' && !e.repeat) { this.callPets(); return; }
    if (code === 'KeyV' && !e.repeat) { this.toggleView(); return; }
    if (code === 'Space') { if (!e.repeat) this.jump(); return; }
    if (code === 'KeyZ') { if (!e.repeat) this.toggleSit(); return; }
    this.keys.add(code);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onMouseMove = (e: MouseEvent) => {
    if (this.state !== 'playing') return;
    const clip = (v: number) => Math.max(-LOOK_SPIKE, Math.min(LOOK_SPIKE, v));
    const k = LOOK * SPEEDS[this.lookSpeed];
    if (document.pointerLockElement === this.renderer.domElement) {
      if (this.skipMove) { this.skipMove = false; return; }
      this.look(clip(e.movementX) * k, clip(e.movementY) * k);
    } else if (this.dragging) {
      // dragging with the mouse free: a little faster, as you only move it while a button is down
      this.look(clip(e.clientX - this.dragging[0]) * k * 1.4, clip(e.clientY - this.dragging[1]) * k * 1.4);
      this.dragging = [e.clientX, e.clientY];
    }
  };
  private dragging: [number, number] | null = null;
  /** A button down in the game: with mouse look on, lock the mouse; with it free, hold and drag to look (either button). */
  private onMouseDown = (e: MouseEvent) => {
    if (this.opts.touch || this.state !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement) return;
    if (this.mouseLook) { this.requestLock(); return; }
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    this.dragging = [e.clientX, e.clientY];
    this.updateCursor();
  };
  private onMouseUp = () => { if (this.dragging) { this.dragging = null; this.updateCursor(); } };
  /** No right-click menu over the game (the right button drags the view). */
  private onContextMenu = (e: MouseEvent) => { if (!this.opts.touch) e.preventDefault(); };
  private lockWasHeld = false;
  /** The mouse was freed (Esc, or another window took it): the game goes on, with the mouse free; click the game to lock it again. */
  private onLockChange = () => {
    const held = document.pointerLockElement === this.renderer.domElement;
    if (held && !this.lockWasHeld) this.skipMove = true;
    if (this.lockWasHeld && !held) {
      this.unlockedAt = performance.now();
      if (this.state === 'playing' && !this.uiOpen) this.cb.onHint?.('🖱 Mouse free: click the buttons, or hold a mouse button and drag to look. Click the game to lock it again. Esc again to pause.');
    }
    this.lockWasHeld = held;
    this.updateCursor();
  };
  private onBlur = () => { this.keys.clear(); };

  private bindInput() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onLockChange);
  }

  // ── simulation ───────────────────────────────────────────────────────────
  private doorPanels(): OBB[] { return this.doors.map((d) => doorOBB(d.door, d.open)); }

  /** A gate shut in front of you opens away from you rather than waiting for you to step back. */
  private swingAway(leaves: DoorRig[]) {
    const gates = leaves.filter((l) => l.open === 0 && l.door.kind === 'hinged' && l.door.bothWays) as (DoorRig & { door: HingedDoor })[];
    if (gates.length !== leaves.length) return;
    const r = this.char.radius + 0.05;
    const hits = (sign: number) => gates.some((g) => [0.25, 0.5, 0.75, 1].some((t) =>
      circleHitsOBB(this.pos, r, doorOBB({ ...g.door, swing: g.door.swing * sign }, t))));
    if (hits(1) && !hits(-1)) for (const g of gates) g.door.swing = -g.door.swing;
  }

  /** Close the conversation (you said goodbye, walked off, or the run stopped). */
  endTalk(onlyWith?: string) {
    if (this.talkingTo === null) return;
    if (onlyWith && this.npcs[this.talkingTo].id !== onlyWith) return;
    this.talkingTo = null;
    this.cb.onTalk?.(null);
  }

  /** Everything solid casts and catches shadows, except the moving bits (the player, the spinning parts). */
  private shadeNew(at: [number, number][]) {
    for (const o of this.raiwaiFar.children) o.traverse((c) => {
      const m = c as THREE.Mesh, mat = m.material as THREE.Material;
      if (m.isMesh && !m.castShadow && mat instanceof THREE.MeshStandardMaterial && !mat.transparent) { m.castShadow = true; m.receiveShadow = true; }
    });
    if (at.some(([x, z]) => Math.hypot(x - this.sunAt[0], z - this.sunAt[1]) < 60)) this.refreshShadows();
  }

  /** The far streets, a little each frame: from the start card on, and while exploring (a hunt never shows them). */
  private buildLater() {
    if (this.later.left && (this.mode === 'explore' || this.state === 'intro')) this.later.step(this.pos[0], this.pos[1], 4, 60);
  }

  /** From a room: is a window or an outside door in view, and not behind a wall? */
  private seesOut(x: number, z: number) {
    const open = this.lookouts.filter((l) => seenPast(this.partitions, l.span, x, z));
    return anyInView(open.map((l) => l.box), this.camera);
  }

  /** Leave out what can't be seen from here, for this one picture; the answer puts it back. */
  private hideUnseen(): () => void {
    const [x, z] = [this.camera.position.x, this.camera.position.z], hid: THREE.Object3D[] = [];
    const near = awayFrom(HOUSE, x, z) < FURNITURE_FAR;
    if (!near) for (const o of this.home?.group.children ?? []) if (o.visible && inHouse(o.position.x, o.position.z)) { o.visible = false; hid.push(o); }
    if (near !== this.indoors.visible) { this.indoors.visible = near; if (near) this.refreshShadows(); }
    this.camera.updateMatrixWorld();
    if (inHouse(x, z) && this.camera.position.y < CEIL_H && !this.renderer.shadowMap.needsUpdate && !this.seesOut(x, z)) {
      const out = [this.yard, this.raiwaiNear, this.raiwaiFar, this.scenery, this.site.root, this.games, this.avenue, this.xmas, this.zone, ...(this.animals ? [this.animals.group] : []), ...this.cars.map((c) => c.model.group)];
      if (this.suva) out.push(this.suva.world.root);
      for (const n of this.npcs) if (!inHouse(n.at[0], n.at[2])) out.push(n.rig.root);
      for (const o of out) if (o.visible) { o.visible = false; hid.push(o); }
    }
    // vehicles down the road: their simple copies
    const copies: THREE.Group[] = [];
    let made = 0;
    for (const c of this.cars) {
      const g = c.model.group;
      if (!g.visible || Math.hypot(g.position.x - x, g.position.z - z) < CAR_FAR) continue;
      if (!c.far && made++) continue;   // one new copy a frame
      const far = this.farCar(c);
      g.updateMatrixWorld();
      far.matrix.copy(g.matrixWorld);
      far.matrixWorldNeedsUpdate = true;
      g.visible = false; far.visible = true;
      hid.push(g); copies.push(far);
    }
    return () => { for (const o of hid) o.visible = true; for (const o of copies) o.visible = false; };
  }

  private setupShadows() {
    const skip = new Set<THREE.Object3D>();
    for (const it of this.items) it.group.traverse((o) => skip.add(o));
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || skip.has(m)) return;
      const mat = m.material as THREE.Material;
      const solid = mat instanceof THREE.MeshStandardMaterial && !mat.transparent;
      m.castShadow = solid;
      m.receiveShadow = solid;
    });
    this.markPlayerShadow();
    for (const p of this.pals?.pals ?? []) p.g.traverse((o) => { o.castShadow = false; });   // they move, and the shadows are only drawn now and then
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** The player's figure never casts (it moves every frame), but catches shadows. */
  private markPlayerShadow() {
    this.player?.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  }

  /**
   * Ambient occlusion: corners, the floor under furniture and the ground round
   * people's feet get the soft shade they have in real life. Glass and other
   * see-through things are left out.
   */
  private setupAO() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const ao = new GTAOPass(this.scene, this.camera, Math.max(1, size.x), Math.max(1, size.y));
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 1;
    ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.3, thickness: 1.2, scale: 1.1, samples: 16 });
    // smoothing that stops at edges (otherwise corners get a fuzzy fringe)
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 10, normalPhi: 8, radius: 6, rings: 2, samples: 16 });
    // leave see-through things (glass, the item rings, floating labels) out of the depth the shading is worked out from
    const pass = ao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] };
    const hideBase = pass._overrideVisibility.bind(pass);
    pass._overrideVisibility = () => {
      hideBase();
      this.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        const seeThrough = o.userData.sky || (m.isMesh && (m.material as THREE.Material).transparent) || (o as THREE.Sprite).isSprite;
        if (seeThrough && o.visible) { o.visible = false; pass._visibilityCache.push(o); }
      });
    };
    composer.addPass(ao);
    // lamps, neon and the sun's glints glow; then the film look on the finished picture (sky.ts)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 1.05);
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(FILM));
    this.composer = composer;
    this.ao = ao;
    this.sizeAO();
  }

  private sizeAO() {
    if (!this.composer || !this.ao) return;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  /** The level the game is drawn at now. */
  private get level(): Level { return this.quality === 'auto' ? this.auto.level : this.quality; }
  private get shade() { return this.aoPinned || LEVELS[this.level].shade; }
  get picture(): Quality { return this.quality; }
  setPicture(q: Quality) {
    this.quality = q;
    saveQuality(q);
    this.auto = new AutoQuality();
    this.applyQuality();
    this.kick();
  }
  /** Sharpness and how far you see, for the level and the kind of game. */
  private applyQuality() {
    const L = LEVELS[this.level], explore = this.mode === 'explore';
    const best = Math.min(window.devicePixelRatio || 1, this.opts.touch ? 1.25 : 1.5), ratio = best * L.sharp;
    if (Math.abs(this.renderer.getPixelRatio() - ratio) > 0.01) { this.renderer.setPixelRatio(ratio); this.sizeAO(); }
    // everything fades into the sky's colour before the edge of what's drawn
    (this.scene.fog as THREE.Fog).far = explore ? Math.min(700, L.far * 0.92) : 110;
    this.camera.far = explore ? L.far : 160;
    this.camera.updateProjectionMatrix();
  }
  /** On Auto: if frames stay slow, draw less (quality.ts). */
  private watchFrameRate(dt: number) {
    if (this.state !== 'playing' || this.quality !== 'auto' || this.aoPinned) return;
    if (this.auto.frame(dt)) { saveAuto(this.auto.level); this.applyQuality(); }
  }

  /** Redraw the sun's shadows on the next frame (after a door moves or someone appears). */
  private refreshShadows() { this.renderer.shadowMap.needsUpdate = true; }

  /** Point the sky, sun, fill light and fog at the current local time (or the ?time= preview). */
  private updateDayNight(force = false) {
    // the game's own clock (15 min of day, 5 of night, daynight.ts); after a night's sleep your day runs on from the morning
    const raw = this.timeOverride ?? gameHour(Date.now() + this.clockShift);
    this.hourNow = raw;
    const hour = raw;
    const sky: Sky = skyAt(hour);
    this.sun.color.copy(sky.sun);
    this.sun.intensity = sky.sunI;
    this.hemi.color.copy(sky.hemiSky);
    this.hemi.groundColor.copy(sky.hemiGround);
    // a blackout at home: the lamps and the indoor light go
    // indoors the ceiling lights count (homeThings.ts): on, a room is bright even at night; switched off it's dim (a
    // little dim by day), and darker still in a blackout; lit candles help a little
    let hemiI = sky.hemiI, env = sky.env;
    const atHome = this.pos[0] > HOUSE.x0 - 1 && this.pos[0] < HOUSE.x1 + 1 && this.pos[1] > HOUSE.z0 - 1 && this.pos[1] < HOUSE.z1 + 1;
    if (atHome) {
      const room = roomAt(this.pos[0], this.pos[1])?.id;
      const switched = room !== undefined && room !== 'veranda' && this.home?.state.lights[room] !== undefined;
      if (this.fixit.blackout || (switched && this.home.state.lights[room] === false)) {
        hemiI = hemiI * (this.fixit.blackout ? 0.35 : isNight(this.hourNow) ? 0.6 : 0.8) + (this.home?.state.candlesIn(room) ?? 0) * 0.1;
      } else if (switched) { hemiI = Math.max(hemiI, 0.62); env = Math.max(env, 0.28); }
    }
    // outdoors the sky's own light fills the shade, and the moon is bright enough to find your way home by
    if (!atHome) {
      const dark = sky.stars;
      env *= 1.25 + dark * 3.2; hemiI += 0.15 + dark * 0.75; this.sun.intensity += dark * 2.6;
      this.hemi.color.lerp(MOONLIT, dark * 0.5); this.hemi.groundColor.lerp(MOONLIT, dark * 0.25);
    }
    this.hemi.intensity = hemiI;
    this.scene.environmentIntensity = env;
    this.renderer.toneMappingExposure = sky.exposure;
    (this.scene.fog as THREE.Fog).color.copy(sky.fog);
    this.lightHour = hour;
    const hills = !this.backdrop.visible;
    if (force || hills !== this.skyEnvAt.hills || !(Math.abs(hour - this.skyHourApplied) < 0.01)) { this.sky.set(hour, sky, hills); this.skyHourApplied = hour; }
    // everything shiny outdoors mirrors the real sky; indoors the soft room light stays. Worked out again only when the sky has changed enough to see
    if (!this.skyEnv || hills !== this.skyEnvAt.hills || Math.abs(hour - this.skyEnvAt.hour) > (this.opts.touch ? 0.6 : 0.3)) {
      this.skyEnv = this.sky.light(this.renderer);
      this.skyEnvAt = { hour, hills };
    }
    this.scene.environment = atHome ? this.roomEnv! : this.skyEnv;
    // lamps glow after dark; by day only the sun's own glints do
    if (this.bloom) this.bloom.threshold = 0.3 + 2.2 * Math.min(1, sky.sunI / 2.4);
  }

  /** Centre the sun's shadow area (about 68 m across) on a spot. */
  private aimSun(x: number, z: number) {
    const centre = new THREE.Vector3(x, 0, z);
    lightDir(this.lightHour, this.aimed.dir);
    this.aimed.at = this.time;
    this.sun.position.copy(centre).addScaledVector(this.aimed.dir, 45);
    this.sun.target.position.copy(centre);
    this.sun.target.updateMatrixWorld();
    this.sunAt = [x, z];
  }

  /** Exploring: when you've walked well away from where the shadows are drawn, draw them round you instead. */
  private followSun() {
    const [x, z] = this.mode === 'explore' ? this.pos : [10, 11];
    const walked = Math.hypot(x - this.sunAt[0], z - this.sunAt[1]) >= (this.mode === 'explore' ? 18 : 0.5);
    // or the sun has moved on: small steps, and never more than two a second (a night's sleep turns the clock on)
    const turned = Math.abs(this.time - this.aimed.at) > 0.5 && lightDir(this.lightHour).angleTo(this.aimed.dir) > (this.opts.touch ? 0.06 : 0.028);
    if (!walked && !turned) return;
    this.aimSun(x, z);
    this.refreshShadows();
  }

  private applyDoors() {
    for (const d of this.doors) {
      if (d.door.kind === 'slide') {
        const b = doorOBB(d.door, d.open);
        d.pivot.position.x = b.cx;
      } else {
        d.pivot.rotation.y = -(d.door.closed + d.door.swing * d.open);
      }
    }
  }

  private applyWindows() {
    for (const w of this.windows) {
      for (const s of w.sashes) {
        const swing = w.open * 1.25 * s.dir * w.spec.outward;
        s.pivot.rotation.y = w.spec.at === 'x' ? swing : -swing;
      }
    }
  }

  private step(dt: number) {
    const inCar = this.driving >= 0 || !!this.riding;
    if (inCar !== this.wasInCar) { this.wasInCar = inCar; this.cb.onInCar?.(inCar); }
    if (this.mode === 'explore') this.stepFixIt(dt);
    this.stepSite();
    this.animals?.update(dt, this.time, this.pos);
    this.stepPets(dt);
    if (this.film && CINEMA_SCREEN && this.time - this.film.last > 1 / 12 && Math.hypot(this.pos[0] - (CINEMA_SCREEN.x0 + CINEMA_SCREEN.x1) / 2, this.pos[1] - CINEMA_SCREEN.z) < 30) {
      this.film.last = this.time;
      drawFilm(this.film.ctx, 512, 256, this.time);
      this.film.tex.needsUpdate = true;
    }
    // walk off mid-conversation and it ends
    if (this.talkingTo !== null) {
      const s = this.npcs[this.talkingTo].spot.pos;
      if (Math.hypot(s[0] - this.pos[0], s[2] - this.pos[1]) > 2.8) this.endTalk();
    }
    this.time += dt;
    // doors and windows ease toward their targets; a door that would swing into you waits
    const me: [number, number] = this.pos;
    const r = this.char.radius;
    let doorMoved = false;
    for (const d of this.doors) {
      if (d.open === d.target) continue;
      const dir = Math.sign(d.target - d.open);
      const next = Math.max(0, Math.min(1, d.open + dir * dt * (d.door.kind === 'slide' ? 1.6 : 2.0)));
      const blockedNow = circleHitsOBB(me, r, doorOBB(d.door, d.open));
      const blockedNext = circleHitsOBB(me, r, doorOBB(d.door, next));
      if (blockedNext && !blockedNow) continue;
      d.open = next;
      doorMoved = true;
    }
    this.applyDoors();
    if (doorMoved) this.refreshShadows();
    for (const w of this.windows) {
      if (w.open === w.target) continue;
      w.open = Math.max(0, Math.min(1, w.open + Math.sign(w.target - w.open) * dt * 2.2));
    }
    this.applyWindows();

    if (this.state === 'playing') {
      let fx = 0, fz = 0;
      const k = this.keys;
      const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.touchMove[1];
      const side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.touchMove[0];
      const run = this.running || k.has('ShiftLeft') || k.has('ShiftRight');
      if (this.craneOn || this.flying || this.driving >= 0 || this.riding) this.turning = 0;
      if (this.craneOn) this.stepCrane(dt, fwd, side);
      else if (this.flying) this.stepDrone(dt, fwd, side);
      else if (this.driving >= 0) this.stepDrive(dt, this.job?.car === this.driving ? 0 : fwd, this.job?.car === this.driving ? 0 : side);
      else if (this.riding) this.stepRide();
      else {
      // on your feet, the thumb's sideways push and ← → turn you gradually; A and D still sidestep
      const step = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      const turn = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0) + this.touchMove[0];
      this.turning = this.seat ? 0 : easeTurn(this.turning, turnWanted(turn), dt);
      this.yaw -= this.turning * dt;
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      fx = -sin * fwd + cos * step;
      fz = -cos * fwd - sin * step;
      const len = Math.hypot(fx, fz);
      if (len > 1) { fx /= len; fz /= len; }
      // swimming is slower than walking
      const speed = (run ? this.char.run : this.char.walk) * (this.swimming ? SWIM_SPEED : 1);
      // sitting: on a swing W and S swing you; on a bench or the ground, moving gets you up
      if (this.seat?.kind === 'swing') this.ride(dt, fwd);
      else if (this.seat?.kind === 'salah') this.stepSalah(dt, fwd, side);
      else if (this.seat && Math.hypot(fwd, side) > 0.1) this.standUp();
      const seated = !!this.seat;
      if (seated) { fx = 0; fz = 0; this.vel = [0, 0]; }
      const blend = 1 - Math.exp(-dt * 12);
      this.vel[0] += (fx * speed - this.vel[0]) * blend;
      this.vel[1] += (fz * speed - this.vel[1]) * blend;
      // on the slide: down it you go, sitting, steering only a little
      const down = !seated && !this.air ? slideAt(this.pos[0], this.pos[1], this.floorY) : null;
      if (down) {
        const along = this.vel[0] * down[0] + this.vel[1] * down[1];
        const sx = this.vel[0] - along * down[0], sz = this.vel[1] - along * down[1];
        const v = Math.max(along, SLIDE_SPEED);
        this.vel = [down[0] * v + sx * 0.4, down[1] * v + sz * 0.4];
      }
      if (this.sliding !== !!down) { this.sliding = !!down; this.applyMyPose(); }
      if (!this.started && len > 0.05) this.started = true;
      if (!seated && Math.hypot(this.vel[0], this.vel[1]) > 0.01) {
        // in the air or up on something you pass over whatever is below your feet; upstairs, over the walls below
        this.pos = moveAndSlide(this.pos, this.vel[0] * dt, this.vel[1] * dt, r, this.solid, this.obstacles(), this.floorY);
        // the real Suva hasn't loaded (or can't): nothing to walk on past the edge yet
        if (!this.suva && this.mode === 'explore') this.pos = [Math.max(WORLD_EDGE.x0 + r, Math.min(WORLD_EDGE.x1 - r, this.pos[0])), Math.max(WORLD_EDGE.z0 + r, Math.min(WORLD_EDGE.z1 - r, this.pos[1]))];
        // out in the real Suva: its buildings are solid too
        for (let k = 0; k < 3; k++) {
          const push = this.suvaPush(this.pos[0], this.pos[1], r);
          if (!push) break;
          this.pos = [this.pos[0] + push[0], this.pos[1] + push[1]];
        }
      } else if (this.remotes.size) {
        // standing still, someone (or something being driven) can still walk into you: out of the way, gently
        const into = resolve(this.pos, r, { rects: [], circles: [] }, this.remoteBodies(), 2, this.floorY);
        if (into[0] !== this.pos[0] || into[1] !== this.pos[1]) this.pos = into;
      }
      const sp = Math.hypot(this.vel[0], this.vel[1]);
      this.bob += sp * dt * 2.4;
      }
      if (this.started && this.mode === 'hunt') this.elapsed += dt;

      const room = this.flying ? null : roomAtLevel(this.pos[0], this.pos[1], this.floorY);
      if (room?.area && !this.visited.has(room.id)) {
        this.visited.add(room.id);
        this.cb.onRooms?.(this.visited.size, this.areaTotal);
      }

      if (!this.flying) this.checkPickups();
      if (this.mode === 'explore' && this.driving < 0 && !this.riding && !this.flying) this.stepGames(dt);
      if (this.sleepUntil >= 0 && this.time > this.sleepUntil) {
        this.sleepUntil = -1;
        this.clockShift += shiftTo(Date.now() + this.clockShift, WAKE_HOUR);
        this.updateDayNight(true);
        this.cb.onSleep?.(false);
        this.cb.onHint?.('☀️ Good morning! Time for chores?');
      }
      // night falls every 20 minutes (15 of day, 5 of night): say so once a night
      const night = isNight(this.hourNow);
      if (night && !this.nightTold && this.timeOverride === undefined && this.sleepUntil < 0) this.notice('🌙 Night time! Sleep in a bed at home to skip it, or stay up: morning comes in 5 minutes.');
      this.nightTold = night;
      if (this.mode === 'explore' && this.xmasLights.length) this.stepChristmas();
      this.chores.update(dt, this.flying ? this.flying.from : this.pos);
      this.stepHome(dt);
      if (room?.id === 'treehouse' && !this.lookedOut) {
        // the treehouse's reward: from up here you can see the whole compound
        this.lookedOut = true;
        this.minimap.revealAll();
        for (const it of this.items) if (!it.golden) it.seen = true;
        this.cb.onHint?.('🌳 From up here you can see everything! The whole map is clear.');
      }
      if (room?.id === 'lookout-top' && !this.lookedOutTower) {
        // the top of the Raiwai Lookout: all of Raiwai below you
        this.lookedOutTower = true;
        this.minimap.revealAll();
        this.cb.onHint?.('🗼 The top of the Raiwai Lookout! All of Raiwai is below you, and the whole map is clear.');
      }
      this.updateFocus();
      this.updatePrayPanel();

      if (this.mode === 'hunt' && this.pos[0] >= EXIT_ZONE.x0 && this.pos[0] <= EXIT_ZONE.x1 && this.pos[1] >= EXIT_ZONE.z0 && this.pos[1] <= EXIT_ZONE.z1) this.win();
    }

    // the floor under you (or what you're standing on): ease toward it so stairs and slopes feel smooth;
    // in the air, gravity until you land; walk off the edge of something and you drop
    // (on a swing, the swing holds you up)
    if (this.driving < 0 && !this.riding && !this.flying) {
    // in the pool or the sea (swim.ts): you sink to your shoulders, your head above the water
    const water = this.mode === 'explore' ? waterAt(this.pos[0], this.pos[1]) : null;
    if ((water !== null) !== this.swimming) {
      this.swimming = water !== null;
      this.sfx.boing();
      if (this.swimming && !this.toldSwim) { this.toldSwim = true; this.cb.onHint?.('🏊 Splash! You\'re swimming. Swim back to the edge to climb out.'); }
    }
    const ground = water !== null ? water - sinkAt(this.pos[0], this.pos[1]) : floorAt(this.pos[0], this.pos[1], this.floorY);
    const lifted = this.air || this.floorY > ground + LIFTED;
    const floor = lifted ? Math.max(ground, supportAt(this.pos, r, this.solid, this.floorY)) : ground;
    if (this.seat?.kind === 'swing') {
      // nothing: ride() put you where the seat is
    } else if (this.air) {
      const falling = this.vy;
      const s = airStep({ feet: this.floorY, vy: this.vy, air: true }, floor, this.ceilingCap(), dt);
      this.floorY = s.feet; this.vy = s.vy; this.air = s.air;
      // the bouncy castle throws you back up
      const up = !s.air && this.onBouncy() ? rebound(falling) : 0;
      if (up) { this.air = true; this.vy = up; this.sfx.boing(); }
    } else if (this.sliding) {
      this.floorY = floor;   // down the slide: right on it, however fast
    } else if (floor < this.floorY - 0.25) {
      this.air = true; this.vy = 0;
    } else {
      this.floorY = Math.abs(floor - this.floorY) > 1.2 ? floor : this.floorY + (floor - this.floorY) * (1 - Math.exp(-dt * 16));
      // walking on the bouncy castle bounces you
      if (this.state === 'playing' && !this.seat && Math.hypot(this.vel[0], this.vel[1]) > 0.6 && this.onBouncy()) { this.air = true; this.vy = jumpSpeed(BOUNCE.hop); }
    }
    }
    this.stepSwings(dt);
    // Hop & Climb's spinning bar and gold star, and the riddle signs, turn
    if (this.games.visible) {
      // the course is only drawn within sight of it
      this.course.visible = Math.hypot(this.pos[0] - (POOL.x0 + POOL.x1) / 2, this.pos[1] - (POOL.z0 + POOL.z1) / 2) < 120;
      // builds can be big (up to 1,200 bricks a plot): drawn only when you're near the Build Zone
      this.plotBuilds.forEach((b, i) => { if (b && this.plots[i]) { const [mx, mz] = plotMiddle(this.plots[i]); b.group.visible = Math.hypot(this.pos[0] - mx, this.pos[1] - mz) < 110 * (this.plots[i].scale ?? 1); } });
      this.spinBar.rotation.y = spinnerAngle(this.time);
      if (this.hopStar) this.hopStar.rotation.y += dt * 1.5;
      this.riddleSigns.forEach((m, i) => { m.rotation.y += dt * (this.riddleDone[i] ? 1.6 : 0.5); });
    }

    // items bob and turn
    for (const it of this.items) {
      if (!it.group.visible) continue;
      if (it.taken) {
        const s = it.group.scale.x * (1 - dt * 6);
        it.group.scale.setScalar(Math.max(0, s));
        it.group.position.y += dt * 1.5;
        if (s < 0.05) { it.group.visible = false; it.ring.visible = false; }
        continue;
      }
      it.group.rotation.y += dt * (it.golden ? 1.6 : 1.1);
      it.group.rotation.x = it.golden ? 0 : -0.35;
      it.group.position.y = it.pos[1] + Math.sin(this.time * 2 + it.phase) * 0.05;
      if (it.spin) it.spin.rotation.z += dt * 9;
      const sparkles = it.group.userData.sparkles as THREE.Group | undefined;
      if (sparkles) sparkles.rotation.y -= dt * 3.2;
      const m = it.ring.material as THREE.MeshBasicMaterial;
      m.opacity = 0.35 + 0.25 * Math.sin(this.time * 3 + it.phase);
    }
    // bursts
    for (const b of this.bursts) {
      b.t += dt;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < b.vel.length; i++) {
        b.mesh.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        b.vel[i].y -= dt * 3;
        dummy.position.addScaledVector(b.vel[i], dt);
        dummy.scale.setScalar(Math.max(0.001, 1 - b.t / 0.7));
        dummy.updateMatrix();
        b.mesh.setMatrixAt(i, dummy.matrix);
      }
      b.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const b of this.bursts.filter((x) => x.t > 0.7)) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); (b.mesh.material as THREE.Material).dispose(); }
    this.bursts = this.bursts.filter((x) => x.t <= 0.7);

    // the fan oscillates and spins
    if (this.fanHead && this.home.state.fan) {
      // (switched off at the fan, homeThings.ts, it stops where it is)
      this.fanSwing += dt * 0.6;
      this.fanHead.rotation.y = Math.PI * 0.75 + Math.sin(this.fanSwing) * 0.7;
      (this.fanHead.userData.blades as THREE.Object3D).rotation.z += dt * 22;
    }
  }

  private checkPickups() {
    for (const it of this.items) {
      if (it.taken) continue;
      const d = Math.hypot(it.pos[0] - this.pos[0], it.pos[2] - this.pos[1]);
      const reach = Math.max(PICKUP, this.char.magnet ?? 0);
      if (d > reach || Math.abs(it.pos[1] - (this.floorY + 0.9)) > 1.4) continue;
      if (d > PICKUP && !this.clearLine(it.pos[0], it.pos[2])) continue;
      it.taken = true;
      this.spawnBurst(it.pos, it.golden ? '#fbbf24' : '#60a5fa');
      if (it.golden) { this.golden = true; this.sfx.golden(); }
      else { this.collected++; this.sfx.pickup(); }
      this.cb.onPickup({ name: it.name, count: this.collected, total: COLLECTIBLES.length, golden: it.golden });
    }
  }

  private spawnBurst(p: XYZ, color: string) {
    const n = 16;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), new THREE.MeshBasicMaterial({ color }), n);
    const vel: THREE.Vector3[] = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const a = (i / n) * Math.PI * 2;
      vel.push(new THREE.Vector3(Math.cos(a) * 1.4, 1.2 + Math.random() * 1.4, Math.sin(a) * 1.4));
    }
    this.scene.add(mesh);
    this.bursts.push({ mesh, vel, t: 0 });
  }

  private updateFocus() {
    const key = this.opts.touch ? 'Tap ✋' : 'E';
    if (this.driving >= 0) {
      const c = this.cars[this.driving];
      this.focus = { kind: 'vehicle', index: this.driving };
      const slow = Math.abs(c.speed) < 2;
      this.setPrompt(`${c.spec.kind === 'bus' ? '🚌' : '🚗'} ${Math.round(Math.abs(c.speed) * 3.6)} km/h${slow ? ` · ${key} to get out` : ''}`);
      return;
    }
    if (this.riding) {
      // a passenger: the only thing to do is get out
      this.focus = { kind: 'ride', index: -1 };
      this.setPrompt(`${this.riding.kind === 'bus' ? '🚌' : '🚗'} Riding with ${this.riding.name} · ${key} to get out`);
      return;
    }
    if (this.seat?.kind === 'pew' || this.seat?.kind === 'salah') {
      // praying: get up (or, lining up, turn to the Qibla)
      this.focus = { kind: this.seat.kind === 'pew' ? 'pew' : 'pray', index: this.seat.i };
      const turn = this.opts.touch ? 'Stick left or right' : 'A D';
      this.setPrompt(this.seat.kind === 'pew' ? `🙏 Praying · ${key} or move to stand up` : this.salah?.phase === 'lineup' ? `🧭 ${turn} to turn · ${key} to stop` : `🕋 ${key} or move to stop`);
      return;
    }
    if (this.seat) {
      // sitting: the only thing to do is get up (or swing)
      this.focus = this.seat.kind === 'floor' ? null : { kind: 'seat', index: this.seat.i };
      const up = this.opts.touch ? 'Tap 🪑 or move to get up' : 'Z or move to get up';
      // on a bean bag in the treehouse, the TV is yours to change without getting up
      if (this.seat.kind === 'bench' && SEATS[this.seat.i].y !== undefined) {
        const tv = thingIndex('tree-tv');
        this.focus = { kind: 'home', index: tv };
        this.setPrompt(`${this.home.state.prompt(tv, key)} · ${up}`);
        return;
      }
      this.setPrompt(this.seat.kind === 'swing' ? `${this.opts.touch ? 'Push forward' : 'Hold W'} to swing higher · ${key} to get off` : this.seat.kind === 'bench' ? `${key} or move to get up` : up);
      return;
    }
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let best: { kind: FocusKind; index: number; score: number } | null = null;
    const consider = (kind: FocusKind, index: number, x: number, z: number, maxDist = REACH, bonus = 0) => {
      const dx = x - this.pos[0], dz = z - this.pos[1];
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist) return;
      const facing = dist < 0.05 ? 1 : (dx * fx + dz * fz) / dist;
      if (facing < 0.55) return;
      const score = dist - facing - bonus;
      if (!best || score < best.score) best = { kind, index, score };
    };
    this.doors.forEach((d, i) => {
      if (d.door.kind === 'slide') consider('door', i, (d.door.from + d.door.to) / 2 + 0.6, d.door.line);
      else {
        if (Math.abs((d.door.base ?? 0) - this.floorY) > 1.6) return;
        const a = d.door.closed;
        consider('door', i, d.door.hinge[0] + Math.cos(a) * d.door.width / 2, d.door.hinge[1] + Math.sin(a) * d.door.width / 2);
      }
    });
    this.npcs.forEach((n, i) => { if (n.rig.root.visible) consider('npc', i, n.at[0], n.at[2], 2.0); });
    // the pets: one that's with you never gets in the way of a door or a person (P talks to it from anywhere)
    if (this.pals && this.driving < 0) this.pals.pals.forEach((p, i) => { if (p.g.visible && Math.abs(p.at[1] - this.floorY) < 2.2) consider('pet', i, p.at[0], p.at[2], p.mode === 'follow' ? 3.8 : 2, p.mode === 'follow' ? -3 : 0.2); });
    const inside = roomAt(this.pos[0], this.pos[1]);
    if (inside && !inside.outside) this.windows.forEach((w, i) => {
      const mid = (w.spec.from + w.spec.to) / 2;
      if (w.spec.at === 'x') consider('window', i, w.spec.line, mid, 1.8); else consider('window', i, mid, w.spec.line, 1.8);
    });
    consider('poster', 0, POSTER.x, POSTER.z, 2.2);
    if (this.mode === 'explore') SHOP_SPOTS.forEach((sp, i) => {
      // the nearest point of the shopfront
      const x = Math.max(sp.x0 + 0.5, Math.min(this.pos[0], sp.x1 - 0.5));
      consider('shop', i, x, SHOP_LINE, 3.6);
    });
    // the playground's benches and swings (not for a crawling baby)
    if (this.mode === 'explore' && !this.char.crawl) SEATS.forEach((st, i) => {
      if (Math.abs((st.y ?? heightAt(st.x, st.z)) - this.floorY) > 1) return;
      const sw = st.swing !== undefined ? this.swingRigs[st.swing] : null;
      if (sw?.rider && sw.rider !== 'me') return;
      consider('seat', i, st.x, st.z, 1.7);
    });
    // the church's pews: sit and pray (only looked at inside the church)
    if (this.mode === 'explore' && !this.char.crawl && Math.abs(this.pos[0] - CHURCH_AREA.x) < CHURCH_AREA.half && Math.abs(this.pos[1] - CHURCH_AREA.z) < CHURCH_AREA.half) {
      PEWS.forEach((pw, i) => consider('pew', i, pw.x, pw.z, 1.4));
    }
    // the masjid's rows: standing on one, line up for the salah
    if (this.mode === 'explore' && !this.char.crawl && roomAtLevel(this.pos[0], this.pos[1], this.floorY)?.id === 'masjidhall') {
      let near = -1, nd = 0.8;
      PRAYER_MATS.forEach((m, i) => { const dd = Math.hypot(m.x - this.pos[0], m.z - this.pos[1]); if (dd < nd) { nd = dd; near = i; } });
      if (near >= 0) consider('pray', near, this.pos[0], this.pos[1], 1, 0.6);
    }
    // the hidden reward cards: you have to be inside the shop and come close for the prompt (never through the window)
    if (this.mode === 'explore') {
      const here = roomAtLevel(this.pos[0], this.pos[1], this.floorY)?.id;
      PROMO_SPOTS.forEach((p, i) => { if (here === p.room) consider('promo', i, p.x, p.z, PROMO_REACH, 0.5); });
    }
    // the brick cars and the pickup (not for a crawling baby, and not in the Golden Chip hunt)
    if (this.mode === 'explore' && !this.char.crawl) this.cars.forEach((c, i) => { if (!c.hidden && i !== this.fixit.broken) consider('vehicle', i, c.x, c.z, DIMS[c.spec.kind].halfL + 1.3, 0.4); });
    // a vehicle another player is driving: ride along
    this.rideTargets = [];
    if (this.mode === 'explore' && !this.char.crawl && this.net) {
      for (const [id, r] of this.remotes) {
        if (!r.car || !r.carKind || r.ride || !r.rig.root.visible) continue;
        consider('ride', this.rideTargets.push(id) - 1, r.rig.root.position.x, r.rig.root.position.z, DIMS[r.carKind].halfL + 1.3, 0.4);
      }
    }
    if (this.mode === 'explore' && this.driving < 0 && votingSeason(new Date()) && this.pos[0] > HALL.x0 && this.pos[0] < HALL.x1 && this.pos[1] > HALL.z0 && this.pos[1] < HALL.z1 + 0.6) consider('vote', 0, VOTE_SPOT.x, VOTE_SPOT.z, VOTE_SPOT.reach + 1.5, 0.4);
    if (this.mode === 'explore' && this.driving < 0 && roomAtLevel(this.pos[0], this.pos[1], this.floorY)?.id === 'electionhouse') PANEL_SPOTS.forEach((p, i) => consider('parties', i, p.x, p.z, 3.4));
    if (this.mode === 'explore') consider('kiosk', 0, KIOSK.x, KIOSK.z, 2.4, 0.4);
    // fix-it jobs: the broken-down car's bonnet, and the generator in a blackout
    if (this.mode === 'explore' && this.driving < 0 && !this.riding && !this.fixit.job) {
      const b = this.fixit.broken;
      // anywhere round the broken-down car: it won't drive, so the bonnet's the thing
      if (b >= 0) { const c = this.cars[b]; consider('fix', b, c.x, c.z, DIMS[c.spec.kind].halfL + 1.3, 1.0); }
      if (this.fixit.blackout) consider('generator', 0, GEN_USE.x, GEN_USE.z, 1.8, 1.0);
    }
    // the beds at home, at night: sleep till morning
    if (this.driving < 0 && !this.riding && isNight(this.hourNow) && this.sleepUntil < 0) BEDS.forEach(([bx, bz, by], i) => { if (Math.abs(by - this.floorY) < 1) consider('bed', i, bx, bz, 2.1, 1.2); });   // at night sleeping comes before making the bed
    if (this.mode === 'explore' && this.driving < 0) this.plots.forEach((p, i) => consider('plot', i, p.sign.x, p.sign.z, 2.4, 0.4));
    if (this.mode === 'explore' && this.driving < 0 && !this.riding && !this.flying) { consider('bench', 0, BENCH.x + 1.2, BENCH.z, 2.6, 0.5); consider('controls', 0, CONTROLS.x, CONTROLS.z, 2.4, 0.5); }
    if (this.mode === 'explore' && this.driving < 0 && !this.riding && !this.craneOn) consider('crane', 0, CRANE_BOX.x, CRANE_BOX.z, 2.2, 0.4);
    // standing on a plot with a build (inside a house…): add something right here
    const onPlot = this.mode === 'explore' && this.driving < 0 ? this.plotHere() : -1;
    if (onPlot >= 0) consider('buildhere', onPlot, this.pos[0], this.pos[1], 1, 0);
    if (this.mode === 'explore') RIDDLE_POSTS.forEach((p, i) => { if (!this.riddleDone[i]) consider('riddle', i, p.x, p.z, 2.4, 0.5); });
    this.chores.candidates(consider);
    // home life: switches, candles, cupboards, the TV and devices, the stove, the plates, Noqu Burger (homeThings.ts)
    if (this.driving < 0 && !this.riding) {
      const here = { room: roomAtLevel(this.pos[0], this.pos[1], this.floorY)?.id, explore: this.mode === 'explore', crawl: !!this.char.crawl };
      this.home.state.things.forEach((t, i) => { if (this.home.state.available(i, here)) consider('home', i, t.x, t.z, t.reach, t.kind === 'cupboard' || t.kind === 'drawer' ? -0.15 : 0.1); });
    }
    const b = best as { kind: FocusKind; index: number; score: number } | null;
    this.focus = b ? { kind: b.kind, index: b.index } : null;
    let text = '';
    if (b?.kind === 'door') { const d = this.doors[b.index]; text = `${key} · ${d.target > 0.5 ? 'Close' : 'Open'} the ${d.door.label}`; }
    if (b?.kind === 'window') { const w = this.windows[b.index]; text = `${key} · ${w.target > 0.5 ? 'Close' : 'Open'} the window`; }
    if (b?.kind === 'poster') text = `${key} · Read the poster: how a database index works`;
    if (b?.kind === 'npc') text = this.talkingTo === b.index ? `${key} · Say goodbye` : `${key} · Talk to ${firstName(this.npcs[b.index].char)}`;
    if (b?.kind === 'pet') text = `${key} · Talk to ${PALS[b.index].name} ${PALS[b.index].emoji}`;
    if (b?.kind === 'vehicle') text = `${key} · Drive the ${this.cars[b.index].spec.name}`;
    if (b?.kind === 'ride') {
      const id = this.rideTargets[b.index], r = id ? this.remotes.get(id) : undefined;
      if (r?.carKind) {
        let used = 0;
        for (const o of this.remotes.values()) if (o.ride?.d === id) used++;
        const free = RIDE_SEATS[r.carKind].length - used;
        text = `${key} · ${free > 0 ? 'Ride along in' : 'No free seat in'} ${r.name}'s ${VEHICLES[vehicleForPose(r.pose)]?.name ?? 'vehicle'}`;
      }
    }
    if (b?.kind === 'riddle') text = `${key} · Read the riddle`;
    if (b?.kind === 'home') text = this.home.state.prompt(b.index, key);
    if (b?.kind === 'bench') text = `${key} · Build your drone`;
    if (b?.kind === 'controls') text = missing(this.worn).length ? `${key} · Drone controls` : `${key} · Fly your drone 🛸`;
    if (b?.kind === 'kiosk') text = `${key} · USP Room Finder (3D campus map)`;
    if (b?.kind === 'bed') text = `${key} · Sleep till morning 💤`;
    if (b?.kind === 'fix') text = `${key} · Fix the ${this.cars[b.index]?.spec.name ?? 'car'}'s engine 🔧 (+${FIX_STARS} ⭐)`;
    if (b?.kind === 'generator') text = `${key} · Pull-start the generator ⚡ (+${FIX_STARS} ⭐)`;
    if (b?.kind === 'plot') text = `${key} · Build on ${plotName(b.index).toLowerCase()}`;
    if (b?.kind === 'parties') text = `${key} · See all the registered parties`;
    if (b?.kind === 'vote') text = `${key} · Vote here 🗳️`;
    if (b?.kind === 'crane') text = `${key} · Work the tower crane 🏗️`;
    if (this.flying) text = `🛸 ${Math.round(this.flying.y - heightAt(this.flying.x, this.flying.z))} m up · 🔋 ${Math.ceil(batteryLeft(this.flying) * 100)}% · ${key} ${overPad(this.flying.x, this.flying.z) ? 'land' : 'bring it home'}`;
    if (this.craneOn) text = `Tower crane · ${this.opts.touch ? 'stick' : 'A D'} turn · ${this.opts.touch ? 'stick' : 'W S'} hook in and out · Q hook · ${key} step away`;
    if (b?.kind === 'buildhere') text = `${key} · Build something here (a bed, a table…)`;
    if (b?.kind === 'promo') text = `${key} · You found a hidden reward card! Pick it up`;
    if (b?.kind === 'pew') text = `${key} · Sit in the pew and pray 🙏`;
    if (b?.kind === 'pray') { const m = PRAYER_MATS[b.index]; text = `${key} · Line up here for salah 🕋 (${m.row < 0 ? "the imam's place" : `row ${m.row + 1}`})`; }
    if (b?.kind === 'seat') { const st = SEATS[b.index]; text = `${key} · Sit on ${st.label}${st.swing !== undefined ? ' (then hold W to swing)' : ''}`; }
    if (b?.kind === 'shop') { const sp = SHOP_SPOTS[b.index]; text = `${key} · ${sp.kind === 'empty' ? `Look at ${sp.name}` : `Visit ${sp.name}`}${sp.offers.length ? ' · offers inside' : ''}`; }
    if (b?.kind === 'chore' || b?.kind === 'tool' || b?.kind === 'lock') text = this.chores.prompt(b.kind, b.index, key);
    this.setPrompt(text);
  }

  private setPrompt(text: string) {
    if (text === this.promptText) return;
    this.promptText = text;
    this.hud.prompt.textContent = text;
    this.hud.prompt.style.opacity = text ? '1' : '0';
  }

  private win() {
    this.state = 'won';
    this.radio.setRunning(false);
    this.keys.clear();
    this.touchMove = [0, 0];
    this.setPrompt('');
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.sfx.win();
    this.cb.onWin({ timeMs: Math.round(this.elapsed * 1000), items: this.collected, total: COLLECTIBLES.length, golden: this.golden, rooms: this.visited.size, totalRooms: this.areaTotal, stars: this.chores.snapshot().runStars });
  }

  /** The real McFarlane Road past the hand-built road's west end (suva/raiwaiPlace.ts ROAD_OUT), laid over the grass up to the edge of the map, where the real map's own road carries on. */
  private buildRoadOut() {
    const pts = ROAD_OUT, half = ROAD_OUT_WIDTH / 2;
    const pos: number[] = [], uv: number[] = [];
    const L: [number, number][] = [], Rr: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l, nz = dx / l;
      L.push([pts[i][0] + nx * half, pts[i][1] + nz * half]);
      Rr.push([pts[i][0] - nx * half, pts[i][1] - nz * half]);
    }
    const put = (q: [number, number]) => { pos.push(q[0], groundAt(...q) + 0.004, q[1]); uv.push(q[0] / 3, -q[1] / 3); };
    for (let i = 0; i < pts.length - 1; i++) for (const q of [L[i], Rr[i], L[i + 1], Rr[i], Rr[i + 1], L[i + 1]]) put(q);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    // the same tarmac as the hand-built road, whichever way the triangles face
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.tex(T.asphalt()), side: THREE.DoubleSide }));
    this.sky.road(mesh.material);
    mesh.receiveShadow = true;
    this.raiwaiFar.add(mesh);
  }

  // ── the real Suva, all round ─────────────────────────────────────────────
  /**
   * Put the real Suva (OpenStreetMap, suva/world.ts) all round the hand-built map, once its data has loaded: the same scene, so
   * you walk or drive out of Raiwai's west end and on down the real McFarlane Road, as the same person in the same vehicle.
   * suva/raiwaiPlace.ts says how the two are laid on each other; nothing from OpenStreetMap is drawn or solid inside the
   * hand-built map's edge.
   */
  attachSuva(data: SuvaData) {
    if (this.suva || this.disposed) return;
    const f = frame(data.index.origin);
    const world = new SuvaWorld(data, this.opts.touch ? { loadR: 700, dropR: 1100, lawn: this.lawn, shine: this.sky } : { loadR: 900, dropR: 1400, lawn: this.lawn, shine: this.sky });
    world.exclude.push(worldRing(f, 2));
    // most of the map's buildings made way for build plots (Dec 2026): only the ones OpenStreetMap names stay (the landmarks),
    // and every house near Raiwai, so the town carries on past the edge (but never on a build plot)
    const lots = placeSuvaPlots(f).map((p) => fromPlot(p, PLOT_SIZE / 2, PLOT_SIZE / 2));
    world.keep = (b) => {
      if (b.n) return true;
      const [x, z] = toRaiwai(f, b.p[0], b.p[1]);
      return insideEdge(x, z, NEAR_HOUSES) && !lots.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < PLOT_SIZE + 14);
    };
    // nothing from the map on the Noqu Tower site
    world.exclude.push([SITE.x0, SITE.z0, SITE.x1, SITE.z0, SITE.x1, SITE.z1, SITE.x0, SITE.z1].flatMap((v, k, a) => (k % 2 ? [] : toMap(f, v, a[k + 1]))));
    // the sister's house on Ratu Sukuna Road (number 123): nothing from the map on its lot
    const hx0 = SISTER_HOUSE.x - SISTER_HOUSE.w / 2 - 1, hx1 = SISTER_HOUSE.x + SISTER_HOUSE.w / 2 + 5, hz0 = SISTER_HOUSE.z - SISTER_HOUSE.d / 2 - 1.5, hz1 = SISTER_HOUSE.z + SISTER_HOUSE.d / 2 + 1.5;
    world.exclude.push([hx0, hz0, hx1, hz0, hx1, hz1, hx0, hz1]);
    world.root.add(sisterHouseModel());
    world.mask = (x, z) => { const [rx, rz] = toRaiwai(f, x, z); return insideEdge(rx, rz, 2); };
    const at = groupPlacement(f);
    world.root.rotation.y = at.rotY;
    world.root.position.set(at.x, ROAD_Y, at.z);
    world.root.visible = this.mode === 'explore';
    this.scene.add(world.root);
    this.backdrop.visible = false;
    this.suva = { world, data, f, since: 9, streetAt: 0, street: undefined };
    // the build plots out in Suva: their baseplates and signs, any builds on them, and pins on the map
    const out = placeSuvaPlots(f);
    const giant = bigPlots(ROAD_Y);
    this.plots = [...PLOTS, ...out, ...giant];
    out.forEach((p, k) => this.plotMarker(p, ZONE_PLOT_COUNT + k, this.zone));
    this.plotSpots = SUVA_PLOTS.map((sp, k) => {
      const h = PLOT_SIZE / 2;
      return { id: `plot${ZONE_PLOT_COUNT + k}`, name: `Build plot ${ZONE_PLOT_COUNT + k + 1}`, emoji: '🧱', x: sp.x + h * (Math.cos(sp.rot) + Math.sin(sp.rot)), z: sp.z + h * (Math.cos(sp.rot) - Math.sin(sp.rot)) };
    });
    giant.forEach((p, k) => { const [gx, gz] = toMap(f, ...plotMiddle(p)); this.plotSpots.push({ id: `plot${BIG_PLOT_FROM + k}`, name: plotName(BIG_PLOT_FROM + k), emoji: '🏙️', x: gx, z: gz }); });
    { const [dx, dz] = toMap(f, (FIELD.x0 + FIELD.x1) / 2, (FIELD.z0 + FIELD.z1) / 2); this.plotSpots.push({ id: 'drones', name: 'Noqu Drones airfield', emoji: '🛸', x: dx, z: dz }); }
    const [sx, sz] = toMap(f, (SITE.x0 + SITE.x1) / 2, (SITE.z0 + SITE.z1) / 2);
    this.plotSpots.push({ id: 'tower', name: 'Noqu Tower site', emoji: '🏗️', x: sx, z: sz });
    this.refreshPlots();
    void this.buildRoadsIn(data, f);
    this.kick();
  }

  /** The real roads that cross the edge of the hand-built map, carried on a little way into Raiwai (suva/raiwaiPlace.ts roadsIn), down its slope. */
  private async buildRoadsIn(data: SuvaData, f: Frame) {
    const e = WORLD_EDGE, mid = toMap(f, (e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2);
    const tiles = await Promise.all(data.tilesNear(mid[0], mid[1], Math.hypot(e.x1 - e.x0, e.z1 - e.z0) / 2).map(([i, j]) => data.tile(i, j).catch(() => undefined)));
    if (this.disposed) return;
    const roads = tiles.flatMap((t) => (t ? t.roads.filter((r) => r.c <= SERVICE && !(r.f & TUNNEL)) : []));
    const clear = (x: number, z: number, r: number) => !inSea(x, z) && !blocked([x, z], r, this.solid, [], heightAt(x, z)) && !(z > MCFARLANE.z0 - 4 && z < MCFARLANE.z1 + 2 && x > MCFARLANE.x0 - 90);
    const pos: number[] = [], uv: number[] = [];
    for (const road of roadsIn(roads, f, clear)) {
      const side = road.p.map(([x, z], i) => {
        const a = road.p[Math.max(0, i - 1)], b = road.p[Math.min(road.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = (-(b[1] - a[1]) / l) * (road.w / 2), nz = ((b[0] - a[0]) / l) * (road.w / 2);
        return [[x + nx, z + nz], [x - nx, z - nz]] as const;
      });
      for (let i = 0; i + 1 < side.length; i++) for (const q of [side[i][0], side[i][1], side[i + 1][0], side[i][1], side[i + 1][1], side[i + 1][0]]) { pos.push(q[0], heightAt(q[0], q[1]) + 0.02, q[1]); uv.push(q[0] / 3, -q[1] / 3); }
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.tex(T.asphalt()), side: THREE.DoubleSide }));
    this.sky.road(mesh.material);
    mesh.receiveShadow = true;
    this.raiwaiFar.add(mesh);
    this.kick();
  }

  /** Push out of the real Suva's buildings: how far to move a circle at (x, z), in the hand-built world's metres, or null if it is clear. */
  private suvaPush(x: number, z: number, r: number): [number, number] | null {
    const s = this.suva;
    if (!s || this.mode !== 'explore' || !beyondEdge(x, z)) return null;
    const [mx, mz] = toMap(s.f, x, z);
    const p = s.world.collider.push(mx, mz, r) ?? sisterHousePush(mx, mz, r);
    return p ? vecToRaiwai(s.f, p[0], p[1]) : null;
  }

  /** Out in the real Suva the corner map (and the big one) is the map of Suva, from the same OpenStreetMap files, centred on you. */
  private drawSuvaMap() {
    const s = this.suva;
    const c = this.hud.minimap;
    const g = c.getContext('2d');
    if (!s || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = c.clientWidth || 180, cssH = c.clientHeight || 180;
    if (c.width !== Math.round(cssW * dpr) || c.height !== Math.round(cssH * dpr)) { c.width = Math.round(cssW * dpr); c.height = Math.round(cssH * dpr); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const [mx, mz] = toMap(s.f, this.pos[0], this.pos[1]);
    // which way you face on the map: the hand-built world's forward vector turned into map metres
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const yaw = Math.atan2(-(fx * s.f.c - fz * s.f.s), -(fx * s.f.s + fz * s.f.c));
    const big = this.minimap.expanded;
    drawMap(g, c.width, c.height, { cx: mx, cz: mz, mpp: (big ? 2.2 : 1.1) / dpr, rot: 0 }, s.data, null, { car: { x: mx, z: mz, yaw }, spots: this.plotSpots, stays: [], names: big, tiles: true, small: !big });
  }

  /** Every frame: load the streets round you, show their signs, and say which street you're on. */
  private stepSuva(dt: number, now: number) {
    const s = this.suva;
    if (!s) return;
    const explore = this.mode === 'explore';
    // the beach is too small to see from far out in the real Suva
    const near = insideEdge(this.pos[0], this.pos[1], this.sceneryShown ? 700 : 600);
    if (near !== this.sceneryShown) this.sceneryShown = near;
    this.scenery.visible = explore && this.sceneryShown;
    if (!explore) return;
    s.since += dt;
    const [mx, mz] = toMap(s.f, this.pos[0], this.pos[1]);
    if (s.since > 0.4) { s.since = 0; s.world.stream(mx, mz); }
    s.world.tick(mx, mz, now / 1000);
    if (now - s.streetAt > 350) {
      s.streetAt = now;
      let street: string | null = null, suburb: string | null = null;
      if (beyondEdge(this.pos[0], this.pos[1])) {
        street = s.data.roadAt(mx, mz, 22, true)?.road.n ?? null;
        suburb = s.data.nearestPlace(mx, mz)?.n ?? null;
      }
      const key = beyondEdge(this.pos[0], this.pos[1]) ? `${street ?? ''}|${suburb ?? ''}` : null;
      if (key !== s.street) { s.street = key; this.cb.onStreet?.(key === null ? null : { street, suburb }); }
    }
  }

  // ── frame loop ───────────────────────────────────────────────────────────
  private kick() {
    if (!this.raf && !this.disposed) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    const took = this.last ? (now - this.last) / 1000 : 1 / 60;   // really, however slow: Auto has to see it (quality.ts)
    const dt = Math.min(0.05, took);
    this.last = now;
    const t0 = performance.now();
    if (this.state === 'playing') this.easeLook(dt); else this.lookPending = [0, 0];
    // other players first: a passenger is wherever the vehicle they ride is drawn this frame, and what you bump into is where it's drawn
    if (this.remotes.size) this.stepRemotes(dt, now);
    this.step(dt);
    this.stepSuva(dt, now);
    const t1 = performance.now();

    if (this.state === 'intro') {
      // a slow look around while the start card is up
      this.yaw = SPAWN.yaw + Math.sin(now / 4000) * 0.35;
      this.pitch = 0.02 + Math.sin(now / 5200) * 0.04;
    }
    const moving = this.state === 'playing' ? Math.min(1, Math.hypot(this.vel[0], this.vel[1]) / this.char.walk) : 0;
    const bobY = this.third ? 0 : Math.sin(this.bob * 2) * (this.char.crawl ? 0.015 : 0.03) * moving;
    const headY = this.floorY + this.eyeNow() + bobY;
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    if (this.third) this.placeThirdPerson(headY);
    else this.camera.position.set(this.pos[0], headY, this.pos[1]);
    if (this.craneOn) this.placeCraneCam();
    if (this.flying) this.placeDroneCam(dt);
    if (this.player && this.flying) {
      // you stand at the controls while it flies
      this.player.root.visible = true;
      this.player.root.position.set(this.flying.from[0], this.floorY, this.flying.from[1]);
      this.player.root.rotation.y = this.flying.yaw0;
      animate(this.player, 0, 0);
    } else if (this.player && this.driving >= 0) {
      // in the driver's seat (on the right: Fiji drives on the left)
      const c = this.cars[this.driving];
      c.model.group.updateMatrixWorld(true);
      this.player.root.position.set(...DIMS[c.spec.kind].seat).applyMatrix4(c.model.group.matrixWorld);
      this.player.root.rotation.y = c.yaw;
    } else if (this.player && this.riding) {
      // in your seat in someone else's vehicle
      const rd = this.riding, seat = RIDE_SEATS[rd.kind][rd.s];
      this.player.root.position.set(this.pos[0], this.floorY + seat[1], this.pos[1]);
      this.player.root.rotation.y = rd.at[3];
    } else if (this.player) {
      this.player.root.position.set(this.pos[0], this.floorY, this.pos[1]);
      this.player.root.rotation.y = this.seat ? this.seat.yaw : this.yaw;
      if (this.salah?.phase === 'pray') {
        // the salah: from one position to the next
        const at = salahAt(this.salah.t);
        blendPose(this.player, at.i > 0 ? SALAH[at.i - 1].pose : 'stand', SALAH[at.i].pose, at.k);
      } else animate(this.player, this.bob * (this.char.crawl ? 2.2 : 1.6), this.air ? moving * 0.3 : moving);
    }
    this.followSun();
    this.updateDayNight();
    // the family turn their heads to look at you when you come close
    this.stepStrolls(dt);
    for (const n of this.npcs) {
      const dx = this.pos[0] - n.at[0], dz = this.pos[1] - n.at[2];
      // (the ones baked in one piece keep their head and body right under the root)
      const seen = Math.hypot(dx, dz) < (inHouse(n.at[0], n.at[2]) && !inHouse(this.pos[0], this.pos[1]) ? INDOORS_FAR : PEOPLE_FAR);
      if (n.rig.root.userData.seen !== seen) { n.rig.root.userData.seen = seen; for (const c of n.rig.root.children) c.visible = seen; }
      if (!n.rig.root.visible || !seen || n.spot.pose === 'lie') continue;
      const near = Math.hypot(dx, dz) < 3.5;
      let turn = 0;
      if (near) {
        const want = Math.atan2(-dx, -dz) - n.yaw;
        turn = Math.max(-1.0, Math.min(1.0, Math.atan2(Math.sin(want), Math.cos(want))));
      }
      const cur = (n.rig.head.userData.turn as number | undefined) ?? 0;
      const next = cur + (turn - cur) * (1 - Math.exp(-dt * 5));
      n.rig.head.userData.turn = next;
      n.rig.head.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), next)).multiply(n.baseQuat);
    }

    if (this.state === 'playing' || this.state === 'intro') {
      this.revealClock -= dt;
      if (this.revealClock <= 0) {
        this.revealClock = 0.12;
        const shut = this.doors.filter((d) => d.open < 0.4).map((d) => doorOBB(d.door, d.open));
        // standing still with the doors as they were, there's nothing new to see
        const from = `${this.pos[0].toFixed(1)}|${this.pos[1].toFixed(1)}|${this.doors.map((d) => (d.open < 0.4 ? 0 : 1)).join('')}|${this.char.id}|${this.mode}`;
        if (from !== this.seenFrom) { this.seenFrom = from; this.minimap.reveal(this.pos[0], this.pos[1], shut, this.char.sight ?? DEFAULT_SIGHT); }
        const radar = this.char.radar ?? 0;
        for (const it of this.items) {
          if (it.golden || it.taken || it.seen) continue;
          if (this.minimap.isRevealed(it.pos[0], it.pos[2]) || Math.hypot(it.pos[0] - this.pos[0], it.pos[2] - this.pos[1]) < radar) it.seen = true;
        }
      }
    }
    if (now - this.mapAt > (this.minimap.expanded ? 45 : 65)) {
      this.mapAt = now;
      if (this.mode === 'explore' && this.suva && beyondEdge(this.pos[0], this.pos[1])) this.drawSuvaMap();
      else {
      const spotted = this.items.filter((it) => !it.golden && it.seen && !it.taken).map((it) => [it.pos[0], it.pos[2]] as [number, number]);
      const ipad = this.char.ipadAfter !== undefined && this.collected >= this.char.ipadAfter && !this.golden;
      const g = this.items.find((it) => it.golden);
      this.minimap.draw(this.pos[0], this.pos[1], this.yaw, spotted, ipad && g ? [g.pos[0], g.pos[2]] : null);
      }
    }
    if (this.clock && Math.floor(now / 60000) !== Math.floor((now - dt * 1000) / 60000)) this.clock.redraw();

    const t = this.elapsed;
    const mm = Math.floor(t / 60), ss = Math.floor(t % 60), ds = Math.floor((t * 10) % 10);
    const txt = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${ds}`;
    if (this.hud.timer.textContent !== txt) this.hud.timer.textContent = txt;

    this.updatePerk();
    if (this.state === 'playing') this.fetchLogos(now);
    this.buildLater();
    // before drawing: changing the sharpness wipes the canvas, so after it you'd see an empty frame
    this.watchFrameRate(took);
    const t2 = performance.now();
    this.tiny.step(this.scene, this.camera);
    const back = this.unseen ? this.hideUnseen() : null;
    this.sky.uniforms.uTime.value = this.time;
    if (this.composer && this.shade) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
    back?.();
    const t3 = performance.now();
    this.perf = { step: t1 - t0, hud: t2 - t1, render: t3 - t2, calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles };
    if (this.visible) this.kick();
  };

  /** Put the camera behind and a little above you, pulled in so it never goes through a wall, floor or ceiling. */
  private placeThirdPerson(headY: number) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const fx = -Math.sin(this.yaw) * cp, fy = sp, fz = -Math.cos(this.yaw) * cp;
    // praying, the camera looks at the middle of you (steady while you bow and prostrate), from further back
    const praying = this.seat?.kind === 'pew' || this.seat?.kind === 'salah';
    const tx = this.pos[0], ty = this.salah?.phase === 'pray' ? this.floorY + this.char.eye * 0.62 : headY + 0.1, tz = this.pos[1];
    const full = this.driving >= 0 ? DIMS[this.cars[this.driving].spec.kind].cam : this.riding ? DIMS[this.riding.kind].cam : praying ? PRAY_CAM : this.char.thirdDist;
    const panels = this.doorPanels();
    let best = 0.25;
    for (let d = 0.25; d <= full + 1e-6; d += 0.08) {
      const x = tx - fx * d, z = tz - fz * d, y = ty - fy * d + 0.3 * (d / full);
      if (blocked([x, z], 0.14, this.worldCam, panels, this.floorY)) break;
      if (y < floorAt(x, z, this.floorY) + 0.15) break;
      const room = roomAtLevel(x, z, this.floorY);
      if (room?.ceiling && y > CEIL_H - 0.12) break;
      if (room?.cap !== undefined && y > room.cap - 0.12) break;
      best = d;
    }
    this.camera.position.set(tx - fx * best, ty - fy * best + 0.3 * (best / full), tz - fz * best);
    // squeezed right up behind your own head (a tight corridor): hide yourself rather than fill the screen
    if (this.player) this.player.root.visible = best > Math.min(0.8, full * 0.45);
  }

  private resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.sizeAO();
    this.kick();
  }

  /** For the dev-only debug hook in HouseGame. */
  debug() {
    return {
      /** The pets: where each one is and what it's doing; talk to one; say something to it. */
      pets: () => ({ talking: this.pals?.talking, memory: this.petMemory, list: this.pals?.pals.map((p) => ({ id: p.info.id, at: p.at.map((n) => +n.toFixed(2)), mode: p.mode, air: +p.air.toFixed(2), going: +p.going.toFixed(2) })) }),
      openPet: (i: number) => this.openPet(i),
      petTell: (t: string) => this.petTell(t),
      /** `feet`: land on the floor at that height where floors overlap (upstairs at Garden City). */
      teleport: (x: number, z: number, yaw?: number, feet?: number) => { this.pos = [x, z]; this.floorY = feet === undefined ? heightAt(x, z) : floorAt(x, z, feet); this.air = false; this.vy = 0; if (yaw !== undefined) this.yaw = yaw; },
      jump: () => this.jump(),
      /** Fix-it jobs: break a car down, or cut the power (night only), now. */
      breakCar: (i: number) => { this.fixit.broken = i; },
      blackout: () => { this.fixit.blackout = true; this.updateDayNight(); },
      fixState: () => ({ broken: this.fixit.broken, blackout: this.fixit.blackout, job: this.fixit.job }),
      radio: () => this.radio.station,
      /** Where to stand in front of the sister's house (number 123), in this map's metres, once the real Suva has loaded. */
      sister: () => (this.suva ? toRaiwai(this.suva.f, SISTER_HOUSE.x + SISTER_HOUSE.w / 2 + 7, SISTER_HOUSE.z) : null),
      /** Drop in from `feet` (tests: land on whatever is below, like a block in Hop & Climb). */
      drop: (x: number, z: number, feet: number) => { this.pos = [x, z]; this.floorY = feet; this.air = true; this.vy = 0; },
      /** Run the simulation `n` steps of `dt` seconds (tests: the same every time, however slow the browser is). */
      tick: (dt: number, n = 1) => { for (let i = 0; i < n; i++) this.step(dt); },
      /** Praying: line up on a row in the masjid, sit in a pew, see how it's going; face the Qibla at once. */
      pray: (i = 0) => this.lineUp(i),
      pew: (i = 0) => this.sitInPew(i),
      salah: () => ({ seat: this.seat ? { ...this.seat } : null, salah: this.salah ? { ...this.salah } : null, off: turnToQibla(this.seat?.yaw ?? this.yaw), pose: this.poseNow(), third: this.third, feet: this.floorY, pos: [...this.pos], cam: this.camera.position.toArray(), shown: !!this.player?.root.visible }),
      faceQibla: () => { this.yaw = QIBLA_YAW; },
      /** Home life (homeThings.ts): its state, and the game clock its jobs run on. */
      home: () => this.home.state,
      now: () => this.time,
      air: () => ({ air: this.air, feet: this.floorY, vy: this.vy }),
      character: (id: string) => this.setCharacter(id),
      view: () => this.toggleView(),
      floor: () => this.floorY,
      openAll: () => { for (const d of this.doors) { d.open = 1; d.target = 1; } this.applyDoors(); this.refreshShadows(); },
      state: () => ({ pos: this.pos, yaw: this.yaw, pitch: this.pitch, state: this.state, items: this.collected, golden: this.golden, goldenSpot: this.goldenIndex, goldenPos: GOLDEN_SPOTS[this.goldenIndex].pos, elapsed: this.elapsed, focus: this.focus, prompt: this.promptText, doors: this.doors.map((d) => [d.door.id, d.open]) }),
      setLook: (yaw: number, pitch: number) => { this.yaw = yaw; this.pitch = pitch; },
      press: (code: string, down: boolean) => { if (down) this.keys.add(code); else this.keys.delete(code); },
      perf: () => this.perf,
      quality: () => ({ picked: this.quality, level: this.level, ratio: this.renderer.getPixelRatio(), far: this.camera.far }),
      scene: () => this.scene,
      unseen: (on: boolean) => { this.unseen = on; },
      later: () => this.later.left,
      frustum: () => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)),
      /** Meshes in view, by what they belong to (tests: where the draw calls go). */
      inView: () => {
        const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
        const out: Record<string, number> = {};
        this.scene.traverseVisible((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          if (!f.intersectsSphere(m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld))) return;
          let top: THREE.Object3D = m;
          while (top.parent && top.parent !== this.scene) top = top.parent;
          const k = top === this.games ? 'games' : this.cars.some((c) => c.model.group === top) ? 'cars' : top === this.raiwaiNear ? 'near' : top === this.raiwaiFar ? 'far' : m.castShadow ? 'other+shadow' : 'other';
          out[k] = (out[k] ?? 0) + 1;
        });
        return out;
      },
      stars: (n: number) => this.chores.debugStars(n),
      finish: (stepId: string) => this.chores.debugFinish(stepId),
      chores: () => this.chores.snapshot(),
      neighbours: (list: VisitorCharacter[]) => this.setNeighbours(list),
      remotes: () => [...this.remotes.entries()].map(([id, r]) => ({ id, pos: [r.rig.root.position.x, r.rig.root.position.y, r.rig.root.position.z], visible: r.rig.root.visible, bubble: !!r.bubble, pose: r.pose, swing: r.swing, target: r.target, car: !!r.car, ride: r.ride, attached: !!r.host })),
      /** A pretend friend in the shared world (tests): one of the family, at p ([x, y, z, facing, pose?]). */
      friend: (id: string, who: string, p: number[]) => { const c = characterById(who); if (this.remotes.has(id)) this.remoteMove(id, p); else this.remoteAdd(id, c.look, c.name.split(' ')[0], 'friend', p, !!c.crawl); },
      /** Your position as friends get it: [x, y, z, facing, pose?]. */
      net: () => this.netPos(),
      /** Move the other players toward where they last were (tests: without waiting for frames). */
      stepRemotes: (dt: number) => this.stepRemotes(dt, performance.now()),
      sitDown: () => this.toggleSit(),
      /** Press E: use whatever is in focus (get in or out of a vehicle, open a door…). */
      use: () => this.interact(),
      moveCar: (i: number, x: number, z: number, yaw: number) => { const c = this.cars[i]; c.x = x; c.z = z; c.yaw = yaw; c.y = floorAt(x, z, heightAt(x, z) + 0.3); this.placeCar(c, 0); },
      /** The Noqu Tower site (tests): the machines' job, the truck's load, the crane. */
      site: () => ({ tower: { ...this.towerState }, truckLoad: this.truckLoad, job: this.job ? this.job.kind : null, crane: { on: this.craneOn, ...this.craneS, move: !!this.craneS.move } }),
      crane: (slew: number, reach: number) => { this.craneS.slew = slew; this.craneS.reach = reach; },
      /** Get into vehicle i, or put it somewhere (tests). */
      enter: (i: number) => this.enterCar(i),
      leave: () => this.exitCar(),
      work: () => this.work(),
      /** Where each build plot's sign stands and how the plot is turned (tests: walk up to a plot out in Suva). */
      drone: () => ({ flying: this.flying ? { ...this.flying } : null, pos: [...this.pos], worn: [...this.worn] }),
      plotSigns: () => this.plots.map((p) => ({ x: p.sign.x, z: p.sign.z, rot: p.rot ?? 0, road: p.road ?? null })),
      plots: () => this.plotBuilds.map((b) => (b ? { id: b.build.id, name: b.build.name, mine: b.mine, bricks: b.build.bricks.length } : null)),
      games: () => ({ hop: { ...this.hop }, riddles: [...this.riddleDone], spinner: spinnerAngle(this.time) }),
      riding: () => (this.riding ? { ...this.riding } : null),
      board: (id: string) => this.boardRemote(id),
      bodies: () => this.remoteBodies().length,
      cars: () => ({ driving: this.driving, hidden: this.cars.map((c) => !!c.hidden), list: this.cars.map((c) => ({ id: c.spec.id, x: c.x, z: c.z, y: c.y, yaw: c.yaw, speed: c.speed })) }),
      mode: () => this.mode,
      /** Drive in from the separate Drive Suva screen by a gate (what HouseGame does when it hands over). */
      arrive: (id: string, side: Side, speed: number) => this.arrive(id, side, speed),
      /** Where the real Suva is laid on Raiwai, and what is built (tests). */
      suva: () => (this.suva ? { tiles: this.suva.world.tilesBuilt, solids: this.suva.world.collider.count, scenery: this.scenery.visible } : null),
      /** Would vehicle i bump into something (walls, people, other vehicles…) at this spot? */
      carHits: (i: number, x: number, z: number, yaw: number) => this.carHits(i, x, z, yaw),
      raiwaiLayers: (near: boolean, far: boolean) => { this.raiwaiNear.visible = near; this.raiwaiFar.visible = far; },
      refreshShadows: () => this.refreshShadows(),
      ao: () => !!this.composer,
      keepAO: () => { this.aoPinned = true; },
      shadows: () => {
        let casters = 0, receivers = 0;
        this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.castShadow) casters++; if (m.receiveShadow) receivers++; } });
        const sun = this.scene.children.find((c) => (c as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight | undefined;
        return { enabled: this.renderer.shadowMap.enabled, casters, receivers, map: sun?.shadow.map?.width ?? null, cast: sun?.castShadow };
      },
    };
  }

  dispose() {
    this.disposed = true;
    this.later.clear();
    this.radio.dispose();
    this.remoteClear();
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.io?.disconnect();
    this.ro?.disconnect();
    this.suva?.world.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
    for (const t of this.textures) t.dispose();
    this.sky.dispose();
    this.roomEnv?.dispose();
    this.bloom?.dispose();
    this.composer?.dispose();
    this.ao?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** A countdown sign: what it's to in gold, the days to go in white, a few sparkles. */
function drawCountdown(g: CanvasRenderingContext2D, w: number, h: number, c: { title: string; line: string; bg: string }) {
  g.fillStyle = c.bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2c230';
  g.lineWidth = 10;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#f2c230';
  for (const [x, y, r] of [[70, 62, 16], [954, 62, 16], [92, 168, 10], [932, 166, 10], [190, 44, 8], [836, 182, 8]]) {
    g.beginPath();
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, rr = k % 2 ? r * 0.3 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.fill();
  }
  g.textAlign = 'center';
  g.font = 'bold 54px system-ui, sans-serif';
  g.fillText(c.title, w / 2, 82, w - 250);
  g.fillStyle = '#ffffff';
  g.font = 'bold 72px system-ui, sans-serif';
  g.fillText(c.line, w / 2, 172);
}
