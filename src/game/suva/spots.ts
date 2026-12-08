// The hand-picked places and the pictures and videos shown on the Suva map. This is
// the file to edit when there's something new to show: add a line to MEDIA (the file
// goes in public/suva/media/) and, if it's a new place, to SPOTS. Nothing else changes.
//
// Everything that is a street name, a road or a place to stay comes from OpenStreetMap
// (public/osm/suva/). The spots here are the few things OpenStreetMap doesn't have or
// that LvTS wants to show off. A spot marked `approx` was placed by eye, not surveyed.
import type { ServiceId } from './carWash.ts';

export interface MediaItem {
  id: string;
  kind: 'photo' | 'video';
  /** A file under public/suva/media/ (no folder), e.g. "monsta-yard.jpg". */
  file: string;
  /** A still shown before a video plays (a file in the same folder). */
  poster?: string;
  title: string;
  caption: string;
  /** The spot it belongs to. */
  spot: string;
  /** When it was taken, if known (YYYY-MM-DD). Newest first in the gallery when given. */
  taken?: string;
}

export interface Spot {
  id: string;
  name: string;
  emoji: string;
  lat: number;
  lon: number;
  /** The pin was placed by eye. The map says so, and the owner can correct it here. */
  approx?: boolean;
  blurb: string;
  /** The way a car points when it arrives (radians, 0 = north, π/2 = east, clockwise). For the car wash it is the way cars drive into the bays, so the shed is that way from the yard. Optional. */
  facing?: number;
  /** Something to do there. */
  action?: 'carwash';
}

export const SPOTS: Spot[] = [
  {
    id: 'monsta-autocare', name: 'Monsta Autocare', emoji: '🧽', lat: -18.144165, lon: 178.448544, approx: true,
    blurb: 'Car wash & detailing behind Sardar Complex, off Burerua Street: general washing, body polishing, interior cleaning and engine cleaning. Drive your brick car into the free bay and start a wash, or bring a bus to the bus bay and give it a new paint job.',
    facing: Math.PI / 2, action: 'carwash',
  },
  {
    id: 'sardar-complex', name: 'Sardar Complex', emoji: '🏬', lat: -18.143993, lon: 178.448449, approx: true,
    blurb: 'The shopping complex at the Grantham Road and Burerua Street corner. OpenStreetMap does not have it by name yet, so this pin is placed by hand (checked against Google Maps).',
  },
  {
    id: 'damodar-city', name: 'Damodar City', emoji: '🛍️', lat: -18.145691, lon: 178.447667,
    blurb: 'The shopping centre in Raiwai. The pin is the middle of the car park that OpenStreetMap calls "Damodar Car Park", beside the building it calls "Damodar City".',
  },
];
export const spotById = (id: string) => SPOTS.find((s) => s.id === id);

/** Newest on top. Add new photos and videos here. */
export const MEDIA: MediaItem[] = [
  { id: 'monsta-shed', kind: 'photo', file: 'monsta-shed.jpg', spot: 'monsta-autocare', title: 'The shed and the three bays', caption: 'Monsta Autocare from the yard: the long shed, the big sign board, the blue cabin at the end.' },
  { id: 'monsta-yard', kind: 'photo', file: 'monsta-yard.jpg', spot: 'monsta-autocare', title: 'Yard, shed and side street', caption: 'The gravel yard in front, the shed at the back, the side street on the right and the red CARWASH tent at the corner.' },
  { id: 'sardar-corner', kind: 'photo', file: 'sardar-corner.jpg', spot: 'sardar-complex', title: 'Sardar Complex and the car wash behind it', caption: 'Sardar Complex on the corner, with Monsta Autocare’s shed and tent just behind it.' },
  { id: 'main-road-junction', kind: 'photo', file: 'main-road-junction.jpg', spot: 'sardar-complex', title: 'The junction', caption: 'Looking up the main road at the junction beside Sardar Complex.' },
  { id: 'side-street-north', kind: 'photo', file: 'side-street-north.jpg', spot: 'monsta-autocare', title: 'The side street, towards the sea', caption: 'Looking up the side street from behind Sardar Complex, with the mangroves on the left and the sea beyond.' },
  { id: 'shopping-centre', kind: 'photo', file: 'shopping-centre.jpg', spot: 'damodar-city', title: 'Damodar City car park', caption: 'The car park with its Christmas tree, from the air, with the sea and tall light poles behind it.' },
];

export const mediaFor = (spot: string) => MEDIA.filter((m) => m.spot === spot);

/** The four jobs on Monsta Autocare's sign, in the shop's own words (see carWash.ts SERVICES for how each runs). */
export const MONSTA_JOBS: { id: ServiceId; text: string }[] = [
  { id: 'wash', text: 'General Washing' },
  { id: 'polish', text: 'Body Polishing' },
  { id: 'interior', text: 'Interior Cleaning' },
  { id: 'engine', text: 'Engine Cleaning' },
];

/** Where the files are served from (the Vite base, so it works at /lvts/ on GitHub Pages too). */
export const mediaUrl = (base: string, file: string) => `${base}suva/media/${file}`;
