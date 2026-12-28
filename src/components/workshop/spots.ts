// The things you can tap in the 3D LvTS Workshop on the Home page, and where
// each one goes. The same list is also shown as plain text links under the
// scene, so Google (and phones that can't show 3D) still see every link.
// Tested in tests/site/workshop.test.ts.

export type SpotAction =
  /** One of the site's pages (an id from src/data/routes.ts), optionally a section on it. */
  | { kind: 'page'; page: string; section?: string }
  /** Opens WhatsApp with this message typed in. */
  | { kind: 'whatsapp'; message: string }
  /** WhatsApp and call buttons. */
  | { kind: 'contact'; message: string };

export type SpotId =
  | 'ps5' | 'laptop' | 'website' | 'cctv' | 'loma' | 'noqublox' | 'kids' | 'neuron' | 'tools' | 'ranger';

export interface WorkshopSpot {
  id: SpotId;
  emoji: string;
  /** Short name, used on the hotspot and in the text links. */
  label: string;
  /** One line shown on the card after a tap. */
  blurb: string;
  /** The card's button. */
  cta: string;
  action: SpotAction;
}

export const SPOTS: readonly WorkshopSpot[] = [
  { id: 'ps5', emoji: '🎮', label: 'PS5 cleaning', blurb: 'Overheating, loud or shutting down? Full teardown, deep dust clean and fresh liquid metal.', cta: 'See the PS5 service', action: { kind: 'page', page: 'services' } },
  { id: 'laptop', emoji: '💻', label: 'PC & laptop repair', blurb: 'Any brand: screens, hardware faults, Windows installs and virus removal. Repairs from FJD $25.', cta: 'See repair services', action: { kind: 'page', page: 'services' } },
  { id: 'website', emoji: '🌐', label: 'Website design', blurb: 'Websites for Fiji businesses, built in Raiwai and made to be found on Google.', cta: 'See website design', action: { kind: 'page', page: 'services', section: 'website-design' } },
  { id: 'cctv', emoji: '📹', label: 'CCTV & networking', blurb: 'Cameras, Wi-Fi and small-office networks, set up and looked after.', cta: 'Ask on WhatsApp', action: { kind: 'whatsapp', message: "Hi LvTS, I'd like a quote for CCTV or networking." } },
  { id: 'loma', emoji: '💬', label: 'Loma AI assistant', blurb: 'Ask Loma about repairs, websites and anything tech, any time.', cta: 'Chat with Loma', action: { kind: 'page', page: 'ask' } },
  { id: 'noqublox', emoji: '🧱', label: 'Noqublox', blurb: 'Explore Raiwai in 3D, drive brick cars and play with others online.', cta: 'Play Noqublox', action: { kind: 'page', page: 'house-play' } },
  { id: 'kids', emoji: '📚', label: 'Noqu Vuli for kids', blurb: 'Play and learn in English and iTaukei, made for young children in Fiji.', cta: 'Open Kids', action: { kind: 'page', page: 'kids' } },
  { id: 'neuron', emoji: '🧠', label: 'Neuron Lab', blurb: 'Teach one artificial neuron by hand and see how AI learns.', cta: 'Try Neuron Lab', action: { kind: 'page', page: 'neuron-lab' } },
  { id: 'tools', emoji: '🧰', label: 'Free tools', blurb: 'Image to PDF, PDF merge, photo sketch and the LvTS YouTube Downloader.', cta: 'Open Free Tools', action: { kind: 'page', page: 'tools' } },
  { id: 'ranger', emoji: '🛻', label: 'Book a repair', blurb: 'Message or call LvTS in Raiwai, Suva.', cta: 'WhatsApp LvTS', action: { kind: 'contact', message: "Hi LvTS, I'd like to book a repair." } },
];

export const spotById = (id: string) => SPOTS.find((s) => s.id === id);
