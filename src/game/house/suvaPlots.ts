// The build plots out in the real Suva (Noqublox's explore world), numbered after the six in the Build Zone
// behind the house. Made by tools/osm/suva-plots.ts from OpenStreetMap (© OpenStreetMap contributors): don't
// edit by hand, and don't reorder (builds are kept by plot number on the Neighbourhood server).
// Map metres (x east, z south from the map's origin): (x, z) is the plot's back-left corner, `rot` its turn
// about y (three.js), so its front (local +z) faces `road`.

export interface SuvaPlot { x: number; z: number; rot: number; road: string }

export const SUVA_PLOTS: SuvaPlot[] = [
  { x: -6.43, z: -236.96, rot: -1.2735, road: "McFarlane Road" },
  { x: 585.52, z: -705.51, rot: 1.383, road: "Grantham Road" },
  { x: -63.23, z: 838.01, rot: 1.0449, road: "Sunderland" },
  { x: -1040.8, z: -744.39, rot: -0.1941, road: "Sawani Street" },
  { x: -1227.82, z: 534.9, rot: 1.833, road: "Short Street" },
  { x: 1039.31, z: 919.6, rot: -2.15, road: "Beach Road" },
  { x: 578.62, z: -1498.39, rot: 1.4548, road: "Lagilagi Housing Road" },
  { x: -442.14, z: -1614.19, rot: -1.3542, road: "Ono Street" },
  { x: -1553.18, z: -146.45, rot: 2.9496, road: "Toorak Road" },
  { x: 1331.89, z: -1121.78, rot: 3.0995, road: "Taramati Street" },
  { x: 1698.79, z: -262.92, rot: -2.1833, road: "Millet Street" },
  { x: -840.44, z: 1423.41, rot: 3.071, road: "Milne Road" },
  { x: 54.75, z: 1831.5, rot: -2.3139, road: "Queen Elizabeth Drive" },
  { x: 115.9, z: -2124.29, rot: -0.7979, road: "Fulaga Street" },
  { x: 1159.51, z: -1977.13, rot: 2.8, road: "Ratu Mara Road" },
  { x: -2182.2, z: -582.27, rot: 1.1928, road: "Harris Road" },
  { x: -1510.88, z: -1788.85, rot: 1.6746, road: "Foster Road" },
  { x: 2151.02, z: -1064.14, rot: -0.762, road: "Vinod Karsanji Bhindi Street" },
  { x: -2312.44, z: 542.04, rot: 1.5596, road: "Victoria Parade" },
  { x: -781.24, z: 2179.9, rot: 1.6675, road: "Nukulau Road" },
  { x: 765.96, z: -2630.01, rot: -1.8089, road: "Paul Sloan Street" },
  { x: 1906.42, z: -1939.19, rot: 0.7035, road: "Jerusalem Road" },
  { x: -1676.85, z: 1798.2, rot: -0.1534, road: "Ratu Sukuna Road" },
  { x: -441.46, z: -2699.11, rot: 2.7619, road: "Bureta Street" },
];
