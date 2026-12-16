// Noqu Tower: the 50-storey building every Noqublox player builds together at the
// construction site just past Raiwai (the game's towerSite.ts). The excavator and
// the backhoe loader fill the dump truck; every truckload tipped at the tower is a
// delivery; LOADS_PER_FLOOR deliveries make a pallet of materials; the tower crane
// lifts a pallet to the top and that's a new floor, for everyone. Shared by the
// server (which keeps the count) and the game (which keeps its own when it's offline).

export const TOWER = {
  /** Floors when it's finished. */
  floors: 50,
  /** Truckloads tipped at the tower for one pallet (one floor). */
  loadsPerFloor: 3,
  /** Pallets that can wait at the crane at once. */
  maxPallets: 3,
  /** One player: at least this long between two deliveries, and between two lifts (ms)… */
  deliverGapMs: 30_000,
  liftGapMs: 15_000,
  /** …and at most this many of each a day. */
  perDay: 60,
} as const;

export interface TowerState { floors: number; loads: number; pallets: number }
export const EMPTY_TOWER: TowerState = { floors: 0, loads: 0, pallets: 0 };

/** A state with every number in range (from storage, the network or LvTS). */
export function cleanTower(raw: unknown): TowerState {
  const r = (raw ?? {}) as Record<string, unknown>;
  const n = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  const floors = n(r.floors, TOWER.floors);
  return { floors, loads: floors >= TOWER.floors ? 0 : n(r.loads, TOWER.loadsPerFloor - 1), pallets: n(r.pallets, Math.min(TOWER.maxPallets, TOWER.floors - floors)) };
}

export type TowerStep = { ok: true; state: TowerState; made?: 'pallet' | 'floor' | 'finished' } | { ok: false; why: 'finished' | 'full' | 'none' };

/** A truckload tipped at the tower. Every LOADS_PER_FLOOR of them is a pallet for the crane (while there's room for one). */
export function deliver(s: TowerState): TowerStep {
  if (s.floors >= TOWER.floors) return { ok: false, why: 'finished' };
  // no more pallets than floors left, nor than wait at the crane at once
  const room = Math.min(TOWER.maxPallets, TOWER.floors - s.floors) - s.pallets;
  if (room <= 0) return { ok: false, why: 'full' };
  const loads = s.loads + 1;
  if (loads < TOWER.loadsPerFloor) return { ok: true, state: { ...s, loads } };
  return { ok: true, state: { ...s, loads: 0, pallets: s.pallets + 1 }, made: 'pallet' };
}

/** The crane put a pallet on top: a new floor. */
export function lift(s: TowerState): TowerStep {
  if (s.floors >= TOWER.floors) return { ok: false, why: 'finished' };
  if (s.pallets <= 0) return { ok: false, why: 'none' };
  const floors = s.floors + 1;
  return { ok: true, state: { floors, loads: floors >= TOWER.floors ? 0 : s.loads, pallets: s.pallets - 1 }, made: floors >= TOWER.floors ? 'finished' : 'floor' };
}

/** What a player is told when a step can't be done. */
export const TOWER_WHY: Record<'finished' | 'full' | 'none' | 'soon' | 'today', string> = {
  finished: '🎉 Noqu Tower is finished: all 50 floors!',
  full: 'The crane has three pallets waiting. Lift them up with the tower crane first!',
  none: 'No pallet to lift yet: tip three truckloads at the tower to make one.',
  soon: 'Easy there! Give it a few seconds before the next one.',
  today: "That's a lot of building for one day. Come back tomorrow!",
};
