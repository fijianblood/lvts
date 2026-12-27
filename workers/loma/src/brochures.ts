// The BSP Life brochures insurance Loma uses. Shared with the website (src/pages/InsurancePage.tsx),
// so only the list is here: what they say is in insuranceFacts.ts, on the server.

export interface Brochure { id: string; name: string; kind: 'Life' | 'Health'; edition: string; url: string }

const UPLOADS = 'https://www.bsplife.com.fj/wp-content/uploads/';

export const BROCHURES: Brochure[] = [
  { id: 'bula-secure', name: 'Bula Secure', kind: 'Life', edition: 'May 2026', url: `${UPLOADS}2026/05/Bula-Secure.pdf` },
  { id: 'bula-secure-plus', name: 'Bula Secure Plus', kind: 'Life', edition: 'May 2026', url: `${UPLOADS}2026/05/Bula-Secure-Plus.pdf` },
  { id: 'bula-delite', name: 'Bula Delite', kind: 'Life', edition: 'May 2026', url: `${UPLOADS}2026/05/Bula-Delite.pdf` },
  { id: 'bula-scholar', name: 'Bula Scholar', kind: 'Life', edition: 'May 2026', url: `${UPLOADS}2026/05/Bula-Scholar-Brochure.pdf` },
  { id: 'bula-prime', name: 'Bula Prime', kind: 'Life', edition: 'May 2026', url: `${UPLOADS}2026/05/Bula-Prime.pdf` },
  { id: 'bula-elite', name: 'Bula Elite', kind: 'Life', edition: 'May 2026', url: `${UPLOADS}2026/05/Bula-Elite.pdf` },
  { id: 'bula-saver-flexi', name: 'Bula Saver Flexi', kind: 'Life', edition: 'May 2026', url: `${UPLOADS}2026/05/Bula-Saver-Flexi.pdf` },
  { id: 'value-health-care', name: 'Value Health Care', kind: 'Health', edition: 'September 2026', url: `${UPLOADS}2026/09/Value-Health-Care-2026-low.pdf` },
  { id: 'premier-care', name: 'Premier Care', kind: 'Health', edition: 'September 2026', url: `${UPLOADS}2026/09/Premier-Care-2026-lowres.pdf` },
  { id: 'premier-plus', name: 'Premier Plus', kind: 'Health', edition: 'September 2026', url: `${UPLOADS}2026/09/Premier-Plus-2026-lowres.pdf` },
];
