import { pageLink } from '../links';
import HouseGame from '../game/house/HouseGame';
import { AccountGate } from '../game/house/AccountCard.tsx';

/**
 * Noqublox on a page of its own (/noqublox/play/): the game fills the whole window, with no menu, footer or chat bubble
 * round it (App.tsx SOLO_PAGES). What the game is and how to play it stays on /noqublox/ (HouseHuntPage), one tap away.
 */
export default function NoqubloxPlayPage({ onNav }: { onNav: (p: string) => void }) {
  return (
    <div className="hh-solo-page">
      <h1 className="hh-solo-h1">Play Noqublox</h1>
      <AccountGate><HouseGame info={pageLink('house', onNav)} /></AccountGate>
    </div>
  );
}
