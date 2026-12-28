// The Election House's list (press E in there): every registered party and its leader, all the same, and where to check.
import { PARTIES, PARTIES_CHECKED, PARTIES_SOURCE } from './parties.ts';

export function PartyCard({ onClose }: { onClose: () => void }) {
  return (
    <div className="hh-shop hh-riddle hh-vote" role="dialog" aria-label="Fiji's registered political parties">
      <div className="hh-chores-head">
        <b>🏠 Registered political parties</b>
        <button type="button" className="hh-talk-x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <p className="hh-kiosk-note">All {PARTIES.length} parties registered with the Fijian Elections Office, in alphabetical order.</p>
      <ul className="hh-parties">
        {PARTIES.map((p) => <li key={p.id}><b>{p.name}{p.short && ` (${p.short})`}</b><span>{p.role}: {p.leader}</span></li>)}
      </ul>
      <div className="hh-vote-real">
        <p>LvTS supports no party. This is information only, checked on {PARTIES_CHECKED}.</p>
        <a href={PARTIES_SOURCE} target="_blank" rel="noopener noreferrer">Official register: feo.org.fj ↗</a>
      </div>
    </div>
  );
}
