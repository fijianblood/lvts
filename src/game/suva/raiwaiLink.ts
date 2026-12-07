// How the hand-built Raiwai (the Noqublox neighbourhood) and the OpenStreetMap map of Suva join up: you
// can drive out of one and into the other without stopping. Pure maths, no three.js, so the tests run all of it.
//
// What is true, and what is chosen:
//  - Raiwai is a suburb of Suva, and McFarlane Road is in it (OpenStreetMap's own place and street names agree).
//  - The hand-built Raiwai was modelled from drone photos, not surveyed: it has no latitude and longitude, and
//    its McFarlane Road runs east-west for 280 m while the real one is about 730 m long and runs north-west to
//    south-east. So the two cannot be laid over each other. They are joined like two pieces of one road instead.
//  - JOIN is where the hand-built Raiwai is "inserted" into the real McFarlane Road: the part of it nearest to
//    OpenStreetMap's Raiwai marker (about 115 m away), 40 m in from the road's south end so you can drive through
//    it both ways. It is a choice, not a survey: change JOIN and everything else follows.
//  - The hand-built road's east end is the real road's south-east direction (towards USP and the bay, as in the
//    hand-built world) and its west end is the north-west direction (towards the city).
import { toXZ, type Origin } from './geo.ts';

/** Where the two worlds join, on McFarlane Road (checked against the real road by the tests), and the road's direction there (towards the south-east, a unit vector in map metres: x east, z south). */
export const JOIN = { lat: -18.141452, lon: 178.446716, dir: [0.754, 0.6569] as const };

/** How close you drive to the join (m) before Suva hands you over, and how far from it you arrive (m): outside that, so you aren't handed straight back. */
export const PORTAL_RADIUS = 14;
export const ARRIVE_DIST = 28;

/** The two ends of the hand-built McFarlane Road. `west` is the end towards the temple, `east` the end towards USP. */
export type Side = 'west' | 'east';

/** The hand-built road (layout.ts MCFARLANE: a test keeps these the same) and where its gates are: a few metres in from each end. */
export const RAIWAI_ROAD = { x0: -62, x1: 216, z0: 22.3, z1: 31.6 };
export const GATE_X: Record<Side, number> = { west: RAIWAI_ROAD.x0 + 6, east: RAIWAI_ROAD.x1 - 6 };
/** The lanes through the gates: Fiji drives on the left, so eastbound keeps to the north side (small z). Both are clear for a bus the whole way (vehicles.test.ts). */
export const LANE: Record<Side, number> = { west: 25.4, east: 27.4 };

/** The yaw of a vehicle heading along a direction (forward is (-sin yaw, -cos yaw), as everywhere in the game). */
export const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);

// ── out of Raiwai, into Suva ────────────────────────────────────────────────
/** Has a vehicle at (x, z) heading `yaw` driven out through one of Raiwai's gates? */
export function gateReached(x: number, z: number, yaw: number, speed: number): Side | null {
  if (z < RAIWAI_ROAD.z0 - 1 || z > RAIWAI_ROAD.z1 + 1 || speed < 1) return null;
  const fx = -Math.sin(yaw);
  if (x <= GATE_X.west && fx < -0.5) return 'west';
  if (x >= GATE_X.east && fx > 0.5) return 'east';
  return null;
}

export interface Pose { x: number; z: number; yaw: number }

/** The map's metres for the join. */
export const joinXZ = (origin: Origin): [number, number] => toXZ(origin, JOIN.lat, JOIN.lon);

/** Where you come out on the real road after leaving Raiwai by a gate: past the join, still going the way you were. */
export function suvaArrival(origin: Origin, side: Side): Pose {
  const [px, pz] = joinXZ(origin);
  const s = side === 'east' ? 1 : -1;
  return { x: px + JOIN.dir[0] * ARRIVE_DIST * s, z: pz + JOIN.dir[1] * ARRIVE_DIST * s, yaw: yawOf(JOIN.dir[0] * s, JOIN.dir[1] * s) };
}

// ── out of Suva, into Raiwai ────────────────────────────────────────────────
/** Which of Raiwai's gates does a vehicle at (x, z) heading `yaw` in Suva go in by, if it is driving into the join? */
export function portalHit(origin: Origin, x: number, z: number, yaw: number, speed: number): Side | null {
  const [px, pz] = joinXZ(origin);
  if (speed < 1 || Math.hypot(x - px, z - pz) > PORTAL_RADIUS) return null;
  const along = (x - px) * JOIN.dir[0] + (z - pz) * JOIN.dir[1];
  const fwd = -Math.sin(yaw) * JOIN.dir[0] - Math.cos(yaw) * JOIN.dir[1];
  if (along < 0 && fwd > 0.5) return 'west';     // coming from the north-west, heading south-east: in at the west end, heading east
  if (along > 0 && fwd < -0.5) return 'east';    // coming from the south-east, heading north-west: in at the east end, heading west
  return null;
}

/** Where you start in Raiwai when you drive in by a gate: a few metres inside it, in your lane, heading along the road. */
export function raiwaiArrival(side: Side): Pose {
  return side === 'west'
    ? { x: GATE_X.west + 8, z: LANE.west, yaw: -Math.PI / 2 }
    : { x: GATE_X.east - 8, z: LANE.east, yaw: Math.PI / 2 };
}

// ── what you drive ─────────────────────────────────────────────────────────
/** The blue brick car (the same car as in Drive Suva), or any bus: Raiwai has one bus (the Nasese bus), because the shared world has one slot for each vehicle. */
export const raiwaiVehicleFor = (rideId: string): string => (rideId === 'car' ? 'blue-car' : 'nasese-bus');
/** The other way: the Nasese bus is the Nasese bus; the cars and the LvTS pickup come out as the brick car. */
export const rideForVehicle = (vehicleId: string): string => (vehicleId === 'nasese-bus' ? 'nasese' : 'car');
