// Where the hand-built Raiwai sits on the real map and which way it is turned: the two numbers raiwaiPlace.ts places it
// with, on their own (no imports), so the game's layout can use the real compass without importing the map's code.

/** Where the hand-built road's west end is on the real McFarlane Road (checked against the real road by the tests). A choice, not a survey. */
export const ANCHOR = { lat: -18.1390488, lon: 178.4455831 };
/** The way the hand-built road's east (+x) points on the real map: degrees clockwise from east (so 90 is south). */
export const ANGLE_DEG = 67.019;
