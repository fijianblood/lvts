// The Noqublox polling place: an open-fronted brick hall by McFarlane Road, just east of the family's front gate, with a
// welcome table, three voting booths and a ballot box. Press E in there to vote (VoteCard.tsx; workers/neighbourhood/src/vote.ts).
// LvTS's own design and colours, and it says it's just for fun: it must never pass for a real polling station.
import type { Barrier, Platform, Prim, Room } from './layout.ts';

export const HALL = { x0: 21, x1: 29, z0: 13, z1: 21.2 };
/** The hall's floor, a small step up from the ground at its open front (the ground behind it is higher: it's cut into the bank). */
export const HALL_Y = -3.4;
export const HALL_H = 3.1;
/** Where you stand to vote (the middle of the hall, before the booths). */
export const VOTE_SPOT = { x: 25, z: 17.4, reach: 3.2 };
/** The board over the front: its middle, and its size. */
export const HALL_BOARD = { x: 25, y: HALL_Y + HALL_H + 0.98, z: HALL.z1 + 0.3, w: 7.2, h: 1.5 };

const PURPLE = '#4c3a8c', GOLD = '#c9923e', CREAM = '#f4efe2', TEAL = '#0f8f8c', WOOD = '#8a5a34';

export function pollingPlace(): { props: Prim[]; barriers: Barrier[]; platform: Platform; room: Room } {
  const H = HALL, y = HALL_Y, top = y + HALL_H;
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, solid = false): Prim => ({ kind: 'box', min: [x0, y0, z0], max: [x1, y1, z1], color, solid, plain: true });
  const props: Prim[] = [
    box(H.x0, y - 0.6, H.z0, H.x1, y, H.z1, CREAM),
    // the walls: back and sides, a gold band along the top; the front is open
    box(H.x0, y, H.z0 - 0.1, H.x1, top, H.z0 + 0.1, PURPLE),
    box(H.x0 - 0.1, y, H.z0, H.x0 + 0.1, top, H.z1, PURPLE),
    box(H.x1 - 0.1, y, H.z0, H.x1 + 0.1, top, H.z1, PURPLE),
    box(H.x0 - 0.35, top, H.z0 - 0.35, H.x1 + 0.35, top + 0.18, H.z1 + 0.35, GOLD),
    // the welcome table on the left as you come in
    box(21.7, y, 18.6, 22.5, y + 0.8, 20.4, WOOD, true),
    box(21.6, y + 0.8, 18.5, 22.6, y + 0.88, 20.5, CREAM),
    box(21.9, y + 0.88, 18.9, 22.25, y + 0.95, 19.4, '#ffffff'),
    box(21.9, y + 0.88, 19.6, 22.25, y + 0.95, 20.1, '#fde68a'),
    // the ballot box on its stand, on the right: a clear-sided box with a teal lid and a slot
    box(27.3, y, 18.7, 28.3, y + 0.6, 19.7, WOOD, true),
    box(27.4, y + 0.6, 18.8, 28.2, y + 1.3, 19.6, '#eef4f7'),
    box(27.32, y + 1.3, 18.72, 28.28, y + 1.42, 19.68, TEAL),
    box(27.6, y + 1.42, 19.15, 28.0, y + 1.44, 19.25, '#1f2937'),
  ];
  // three booths along the back: a shelf with a screen each side, so nobody sees your ballot
  for (const x of [22.6, 25, 27.4]) {
    props.push(
      box(x - 0.75, y + 0.9, 13.4, x + 0.75, y + 0.98, 14.2, CREAM),
      box(x - 0.75, y, 13.4, x + 0.75, y + 0.9, 13.5, WOOD, true),
      box(x - 0.8, y, 13.3, x - 0.72, y + 1.75, 14.4, TEAL, true),
      box(x + 0.72, y, 13.3, x + 0.8, y + 1.75, 14.4, TEAL, true),
      box(x - 0.18, y + 0.98, 13.75, x + 0.18, y + 0.99, 14.1, '#ffffff'),
    );
  }
  const wall = (a: [number, number], b: [number, number]): Barrier => ({ a, b, kind: 'facade', h: HALL_H, t: 0.2 });
  return {
    props,
    barriers: [wall([H.x0, H.z0], [H.x1, H.z0]), wall([H.x0, H.z0], [H.x0, H.z1]), wall([H.x1, H.z0], [H.x1, H.z1])],
    platform: { ...H, y },
    room: { id: 'polling', name: 'Noqublox polling place', ...H, y, floor: 'grass', ceiling: false, outside: true, explore: true, cap: top - 0.05 },
  };
}
