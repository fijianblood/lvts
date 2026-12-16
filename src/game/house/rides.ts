// Riding along: the passenger seats of each vehicle, where they are in the world, which one to take, and where to get out.
// Pure maths (no three.js), so the tests run all of it. The shared world's server counts the seats too
// (workers/neighbourhood/src/world.ts PASSENGER_SEATS); a test checks the two agree.
import { DIMS, type VehicleKind } from './vehicles.ts';

/** A seat in the vehicle's own frame, like `DIMS[kind].seat` (the driver's): x to the right, y up from the ground to the seat, z toward the back. */
export type RideSeat = readonly [number, number, number];

/**
 * The passenger seats, besides the driver's. The blue and red car and the two supercars are open two-seaters (the seat to the left of the driver's), the pickup
 * is a twin cab (the front seat beside the driver and two behind, and four more sitting in the tray) and the Nasese bus has one by the driver and five rows of two, either
 * side of the aisle.
 */
export const RIDE_SEATS: Record<VehicleKind, readonly RideSeat[]> = {
  car: [[-0.42, 0.58, 0.32]],
  super: [[-0.42, 0.46, 0.15]],
  // the twin cab (front and two behind), then four in the open tray at the back (the kids, Dec 2026: "hop into the back of the truck")
  pickup: [[-0.42, 0.76, -0.38], [0.42, 0.76, 0.5], [-0.42, 0.76, 0.5], [-0.45, 0.8, 1.35], [0.45, 0.8, 1.35], [-0.45, 0.8, 2.2], [0.45, 0.8, 2.2]],
  bus: [[-0.6, 1.0, -3.6], ...[-2.2, -0.9, 0.4, 1.7, 3.0].flatMap((z): RideSeat[] => [[0.72, 1.0, z], [-0.72, 1.0, z]])],
  // the site machines: one seat in the excavator and the loader; the dump truck has one beside the driver
  excavator: [],
  backhoe: [],
  dumper: [[-0.45, 1.75, -2.5]],
};

/** A spot in a vehicle's own frame as a spot in the world, for a vehicle at (x, z) facing yaw (forward is -z at yaw 0, right is +x). */
export function inVehicle(x: number, z: number, yaw: number, s: RideSeat): [number, number] {
  const c = Math.cos(yaw), n = Math.sin(yaw);
  return [x + s[0] * c + s[2] * n, z - s[0] * n + s[2] * c];
}

/** The nearest free seat to `from` (x, z), or -1 if they are all taken. `taken` is the seats someone is in already. */
export function pickSeat(kind: VehicleKind, taken: ReadonlySet<number>, at: { x: number; z: number; yaw: number }, from: readonly [number, number]): number {
  let best = -1, bestD = Infinity;
  RIDE_SEATS[kind].forEach((s, i) => {
    if (taken.has(i)) return;
    const [sx, sz] = inVehicle(at.x, at.z, at.yaw, s);
    const d = Math.hypot(sx - from[0], sz - from[1]);
    if (d < bestD) { best = i; bestD = d; }
  });
  return best;
}

/**
 * Where to put a passenger who gets out: beside their seat, then the other side, then the front and the back, as far out as the
 * vehicle is wide (or long) and a step more. `fits` says whether a spot is free (not in a wall, a person or another vehicle).
 * Null if none is.
 */
export function alightSpot(kind: VehicleKind, seat: number, at: { x: number; z: number; yaw: number }, fits: (x: number, z: number) => boolean): [number, number] | null {
  const d = DIMS[kind];
  const left = (RIDE_SEATS[kind][seat]?.[0] ?? -1) < 0 ? -1 : 1;     // the side their seat is on
  const side = d.halfW + 0.75, end = d.halfL + 0.85;
  const rx = Math.cos(at.yaw), rz = -Math.sin(at.yaw), fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw);
  const s = RIDE_SEATS[kind][seat];
  const along = s ? s[2] : 0;                                         // level with their seat, so a bus's rear passengers get out at the back of it
  const spots: [number, number][] = [];
  for (const k of [0, 1.3, -1.3]) for (const sd of [left, -left]) spots.push([at.x + rx * side * sd - fx * (along + k), at.z + rz * side * sd - fz * (along + k)]);
  spots.push([at.x + fx * end, at.z + fz * end], [at.x - fx * end, at.z - fz * end]);
  return spots.find(([x, z]) => fits(x, z)) ?? null;
}
