import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, X } from 'lucide-react';
import { AI_GLOSSARY } from '../../data/aiGlossary';

// Glossary words on the AI learning pages. A dotted word (<Term>) opens a small
// card at the bottom of the screen (<GlossarySheet>, one per page), so it never
// runs off the side of a phone screen.

const EVENT = 'lvts-glossary';

/** A word with a dotted underline; tap it to see what it means. */
export function Term({ k, children }: { k: string; children: ReactNode }) {
  const entry = AI_GLOSSARY[k];
  if (!entry) return <>{children}</>;
  return (
    <button type="button" className="lvts-term" aria-haspopup="dialog"
      onClick={() => window.dispatchEvent(new CustomEvent(EVENT, { detail: k }))}>
      {children}
    </button>
  );
}

/** The card that shows a word's meaning. Put one on each page that uses <Term>. */
export function GlossarySheet() {
  const [key, setKey] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    const open = (e: Event) => {
      opener.current = document.activeElement;
      setKey((e as CustomEvent<string>).detail);
    };
    window.addEventListener(EVENT, open);
    return () => window.removeEventListener(EVENT, open);
  }, []);

  useEffect(() => {
    if (!key) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setKey(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [key]);

  const close = () => {
    setKey(null);
    if (opener.current instanceof HTMLElement) opener.current.focus();
  };

  const entry = key ? AI_GLOSSARY[key] : null;
  return (
    <>
      <style>{GLOSSARY_CSS}</style>
      {entry && (
        <div className="lvts-sheet" role="dialog" aria-modal="false" aria-labelledby="lvts-sheet-title">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
            <BookOpen size={20} color="#0d9488" style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <div id="lvts-sheet-title" style={{ fontWeight: 800, color: '#0f172a', marginBottom: '0.2rem' }}>{entry.word}</div>
              <div style={{ color: '#334155', lineHeight: 1.55, fontSize: '0.95rem' }}>{entry.meaning}</div>
            </div>
            <button ref={closeRef} type="button" onClick={close} aria-label="Close" className="lvts-sheet-close"><X size={18} /></button>
          </div>
        </div>
      )}
    </>
  );
}

/** Every word in the glossary, as a list (for the "Words to know" section). */
export function GlossaryList() {
  const entries = Object.values(AI_GLOSSARY).sort((a, b) => a.word.localeCompare(b.word));
  return (
    <dl className="lvts-glossary-list">
      {entries.map((e) => (
        <div key={e.word}>
          <dt>{e.word}</dt>
          <dd>{e.meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

const GLOSSARY_CSS = `
.lvts-term { all: unset; cursor: help; color: inherit; font: inherit; border-bottom: 2px dotted #0d9488; line-height: inherit; }
.lvts-term:hover { border-bottom-style: solid; }
.lvts-term:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; border-radius: 3px; }
.lvts-sheet { position: fixed; left: 50%; transform: translateX(-50%); bottom: 96px; z-index: 70; width: min(560px, calc(100vw - 24px));
  background: #fff; border: 1px solid #99f6e4; border-radius: 16px; padding: 1rem 1.1rem; box-shadow: 0 18px 50px rgba(15,23,42,0.25); }
.lvts-sheet-close { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 10px; border: 1px solid #e2e8f0; background: #fff; color: #334155; cursor: pointer; flex-shrink: 0; }
.lvts-sheet-close:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; }
.lvts-glossary-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr)); gap: 0.75rem; margin: 0.5rem 0 1rem; }
.lvts-glossary-list > div { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 0.8rem 0.95rem; }
.lvts-glossary-list dt { font-weight: 800; color: #0f172a; margin-bottom: 0.2rem; }
.lvts-glossary-list dd { margin: 0; color: #334155; font-size: 0.9rem; line-height: 1.55; }
`;
