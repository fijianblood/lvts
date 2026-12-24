import loma from '../assets/loma-avatar.webp';
import josese from '../assets/josese.webp';

// The chat's pictures, chosen by the owner. To change one, replace the file (square, 192 px).

/** Loma's picture, or the picture of the person who has joined (`person` is the name they use at the desk). */
export default function LomaAvatar({ size = 44, person }: { size?: number; person?: string }) {
  // Only Josese's own name shows his face; anyone else at the desk gets their initials.
  if (person && !/^jo(sese|e)\b/i.test(person)) {
    return <span className="lc-face" aria-hidden style={{ width: size, height: size, margin: 0 }}>{person.slice(0, 2).toUpperCase()}</span>;
  }
  return <img src={person ? josese : loma} width={size} height={size} alt="" style={{ display: 'block', flexShrink: 0, borderRadius: '50%', objectFit: 'cover' }} />;
}
