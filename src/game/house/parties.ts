// The parties shown in the Election House (electionHouse.ts): every party registered with the Fijian Elections Office,
// all shown the same way, in alphabetical order, with no policies, no opinions and no links to any one of them
// (Josese, 28 Dec 2026). Names and dates are from feo.org.fj/feo-registered-parties; leaders from news reports, checked
// the same day. If a party is registered or removed, or changes its leader, change it here.
export interface Party {
  id: string;
  /** Its registered name. */
  name: string;
  short?: string;
  /** What the person is called in the party, and who it is. */
  role: 'Leader' | 'Co-leaders' | 'President';
  leader: string;
  registered: string;
  /** Pictures the owner has been given to use, in public/game/parties/. */
  logo?: string;
  photo?: string;
}

export const PARTIES: Party[] = [
  { id: 'flp', name: 'Fiji Labour Party', short: 'FLP', role: 'Leader', leader: 'Mahendra Chaudhry', registered: '2 May 2013' },
  { id: 'kuapp', name: 'Kingdom Unite All Peoples Party', short: 'KUAPP', role: 'Leader', leader: 'Sefanaia Manoa', registered: '19 September 2022' },
  { id: 'lfp', name: 'Liberation of Fiji Party', short: 'LFP', role: 'Co-leaders', leader: 'Manoa Malani and Veronica Malani', registered: '14 August 2026' },
  { id: 'nfp', name: 'National Federation Party', short: 'NFP', role: 'Leader', leader: 'Biman Prasad', registered: '2 May 2013' },
  { id: 'ngap', name: 'NeXTGEN Alliance Party', short: 'NGAP', role: 'Leader', leader: 'Apisai Moce', registered: '25 June 2026' },
  { id: 'one-nation', name: 'One Nation', role: 'Leader', leader: 'Aiyaz Sayed-Khaiyum', registered: '29 June 2026' },
  { id: 'people-first', name: 'People First', role: 'Leader', leader: 'Inia Seruiratu', registered: '19 January 2026' },
  { id: 'pap', name: "The People's Alliance", short: 'PAP', role: 'Leader', leader: 'Sitiveni Rabuka', registered: '8 September 2021' },
  { id: 'sodelpa', name: 'Social Democratic Liberal Party', short: 'SODELPA', role: 'Leader', leader: 'Aseri Radrodro', registered: '2 May 2013' },
  { id: 'unity', name: 'Unity Fiji', role: 'Leader', leader: 'Savenaca Narube', registered: '6 July 2017' },
  { id: 'we-unite', name: 'We Unite Fiji Party', role: 'President', leader: 'Ruveni Nadalo', registered: '7 April 2022' },
];
export const PARTIES_CHECKED = '28 December 2026';
export const PARTIES_SOURCE = 'https://www.feo.org.fj/feo-registered-parties/';
/** Fair to all: logos show only once every party has one, and photos the same. */
export const showLogos = (list = PARTIES) => list.every((p) => !!p.logo);
export const showPhotos = (list = PARTIES) => list.every((p) => !!p.photo);
