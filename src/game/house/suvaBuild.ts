// The build plots out in the real Suva (suvaPlots.ts, in map metres) placed in the
// hand-built world's frame, once the real Suva has loaded: the same turn and shift
// as the map itself (raiwaiPlace.ts groupPlacement), so a plot sits on its lot,
// facing its road. Their numbers follow the Build Zone's six.
import { PLOT_SIZE, fromPlot, type Plot } from './buildZone.ts';
import { SUVA_PLOTS } from './suvaPlots.ts';
import { ROAD_Y } from './layout.ts';
import { toRaiwai, groupPlacement, type Frame } from '../suva/raiwaiPlace.ts';

export function placeSuvaPlots(f: Frame): Plot[] {
  const turn = groupPlacement(f).rotY;
  return SUVA_PLOTS.map((sp) => {
    const [x0, z0] = toRaiwai(f, sp.x, sp.z);
    const p: Plot = { x0, z0, rot: sp.rot + turn, y: ROAD_Y, road: sp.road, sign: { x: 0, z: 0 } };
    // the sign stands at the front, by the road, like the Build Zone's
    const [sx, sz] = fromPlot(p, PLOT_SIZE / 2, PLOT_SIZE + 0.55);
    p.sign = { x: sx, z: sz };
    return p;
  });
}
