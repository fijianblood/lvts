// Other players as things that are in the way (shared world): a walker is a small box, a driven vehicle its outline.
// What you see of another player is a little behind where they really are (their moves go out five times a second, then
// across the internet), so a vehicle that has to stop for them is stopped a little early: their box is stretched ahead of
// them by the distance they'd cover in `LAG` seconds. Pure maths, so the tests run all of it.
import { bodyOBB, type OBB } from './collision.ts';
import { DIMS, outline, type VehicleKind } from './vehicles.ts';

/** About how far behind real time another player is drawn (s): the send gap, the network, and the easing. */
export const LAG = 0.4;
/** The most a body is stretched (m), so nobody throws up a wall at speed. */
export const MAX_PAD = 6;

/** How far to stretch a body that moves at (vx, vz) m/s. */
export const padFor = (vx: number, vz: number) => Math.min(MAX_PAD, Math.hypot(vx, vz) * LAG);

/** Stretch an oriented box ahead of itself along the direction (dx, dz) (a unit vector) by `pad`. */
function stretch(b: OBB, dx: number, dz: number, pad: number): OBB {
  if (pad < 0.05) return b;
  // the box's own long axis is local z (angle turns local into world, as in collision.ts): stretch along it, to the side they're heading
  const lz = [Math.sin(b.angle), Math.cos(b.angle)];      // local +z in world
  const dir = dx * lz[0] + dz * lz[1] >= 0 ? 1 : -1;
  return { ...b, cx: b.cx + lz[0] * dir * pad / 2, cz: b.cz + lz[1] * dir * pad / 2, hz: b.hz + pad / 2 };
}

/** A vehicle someone else is driving, as drawn at (x, z) facing yaw and going (vx, vz); `pad`: stretch it ahead for the lag. */
export function vehicleBody(kind: VehicleKind, x: number, z: number, yaw: number, vx = 0, vz = 0, pad = false): OBB {
  const o = outline(x, z, yaw, DIMS[kind]);
  const sp = Math.hypot(vx, vz);
  return pad && sp > 0.05 ? stretch(o, vx / sp, vz / sp, padFor(vx, vz)) : o;
}

/** A player on foot (or sitting), as drawn at (x, z) and going (vx, vz). */
export function walkerBody(x: number, z: number, vx = 0, vz = 0, pad = false): OBB {
  const o = bodyOBB(x, z, 0.22);
  const sp = Math.hypot(vx, vz);
  return pad && sp > 0.05 ? { ...o, cx: x + (vx / sp) * padFor(vx, vz) / 2, cz: z + (vz / sp) * padFor(vx, vz) / 2, hx: 0.22 + Math.abs(vx / sp) * padFor(vx, vz) / 2, hz: 0.22 + Math.abs(vz / sp) * padFor(vx, vz) / 2 } : o;
}
