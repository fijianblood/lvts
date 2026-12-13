// The shops that have opened in Damodar City and Garden City (the kids asked for them finished, Dec 2026): our own
// made-up names (no real shop's name or logo), each with its colours. Pure data: the engine draws the signs
// (`tex: 'ns-<id>'`), damodarCity.ts and gardenCity.ts put them in the units that said "coming soon".
export interface NewShop { id: string; name: string; sub: string; bg: string; fg: string; shelf: string }

const S = (id: string, name: string, sub: string, bg: string, fg: string, shelf: string): NewShop => ({ id, name, sub, bg, fg, shelf });

/** Damodar City: the main block's four free units (west to east), then the west wing's three (south to north). */
export const DC_SHOPS: NewShop[] = [
  S('toy-lagoon', 'Toy Lagoon', 'Toys · games · kites', '#0ea5e9', '#ffffff', '#f59e0b'),
  S('coral-shoes', 'Coral Shoes', 'Shoes & slippers', '#f43f5e', '#ffffff', '#fecdd3'),
  S('bula-books', 'Bula Books', 'Books · school things', '#14532d', '#fde68a', '#a16207'),
  S('reef-sports', 'Reef Sports', 'Rugby balls · boots · jerseys', '#1e3a8a', '#ffffff', '#60a5fa'),
  S('sweet-treats', 'Sweet Treats', 'Ice cream · cakes · lollies', '#db2777', '#fff7ed', '#fbcfe8'),
  S('lvts-corner', 'LvTS Tech Corner', 'Phones · laptops · repairs', '#13254a', '#7dd3fc', '#94a3b8'),
  S('island-threads', 'Island Threads', 'Bula shirts · sulu · dresses', '#7c3aed', '#ffffff', '#c4b5fd'),
];
/** Garden City's units, in order (downstairs, then upstairs); a unit takes the next one round. */
export const GC_SHOPS: NewShop[] = [
  S('noqu-pharmacy', 'Noqu Pharmacy', 'Medicines · first aid', '#16a34a', '#ffffff', '#bbf7d0'),
  S('mango-tree-cafe', 'Mango Tree Café', 'Coffee · juice · roti', '#ea580c', '#fff7ed', '#fed7aa'),
  S('pacific-fabrics', 'Pacific Fabrics', 'Cloth · thread · sewing', '#be185d', '#ffffff', '#f9a8d4'),
  S('kids-corner', 'Kids Corner', 'Clothes for little ones', '#facc15', '#1e293b', '#fde68a'),
  S('raiwai-optics', 'Raiwai Optics', 'Glasses · eye tests', '#0f766e', '#ffffff', '#99f6e4'),
  S('island-music', 'Island Music', 'Ukuleles · guitars · lessons', '#4338ca', '#fde68a', '#a5b4fc'),
  S('fresh-flowers', 'Bula Blooms', 'Flowers · garlands', '#65a30d', '#ffffff', '#d9f99d'),
  S('art-and-craft', 'Art & Craft Fiji', 'Paints · masi · carvings', '#92400e', '#fef3c7', '#fcd34d'),
  S('game-zone', 'Game Zone', 'Board games · puzzles', '#0891b2', '#ffffff', '#67e8f9'),
  S('travel-desk', 'Islands Travel Desk', 'Boat trips · tours', '#0369a1', '#ffffff', '#7dd3fc'),
];
export const ALL_NEW_SHOPS = [...DC_SHOPS, ...GC_SHOPS];
