import { useEffect, useRef } from 'react';
import { Sparkles } from 'lucide-react';
import { useLomaChat } from '../lib/lomaChatContext';
import LomaChatPanel from '../components/LomaChatPanel';
import LomaRoadmap from '../components/LomaRoadmap';

export default function AskLvtsPage() {
  const { start } = useLomaChat();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    start();
    if (window.matchMedia('(min-width: 601px)').matches) inputRef.current?.focus({ preventScroll: true });
  }, [start]);

  return (
    <section style={{ padding: '120px 1.5rem 80px', position: 'relative', overflow: 'hidden' }}>
      <div className="orb" style={{ width: 400, height: 400, background: 'rgba(124,58,237,0.07)', top: '-8%', left: '-5%' }} />
      <div className="orb" style={{ width: 300, height: 300, background: 'rgba(6,182,212,0.06)', bottom: '5%', right: '0%', animationDelay: '2s' }} />

      <div style={{ maxWidth: 700, margin: '0 auto', textAlign: 'center', marginBottom: '2rem', position: 'relative' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#7c3aed', marginBottom: '0.75rem' }}>
          <Sparkles size={14} /> LvTS AI assistant
        </div>
        <h1 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 'clamp(2rem,5vw,3.2rem)', color: '#0f172a', lineHeight: 1.1, marginBottom: '1rem' }}>
          <span className="grad-text">Loma</span>
        </h1>
        <p style={{ color: '#64748b', fontSize: '1rem', lineHeight: 1.75 }}>
          Ask about PC and laptop problems, Windows, websites or our store, send a link, ask Loma to look something up, or attach a photo, screenshot, PDF or document and ask about it. Need a person? Tap the headset and LvTS can join the chat.
        </p>
      </div>

      <LomaChatPanel variant="page" inputRef={inputRef} />

      <p style={{ maxWidth: 700, margin: '0.9rem auto 0', textAlign: 'center', fontSize: '0.72rem', color: '#94a3b8' }}>
        Loma answers instantly, day and night — for anything else, WhatsApp <a href="https://wa.me/6797466941" target="_blank" rel="noopener noreferrer" style={{ color: '#7c3aed', fontWeight: 600 }}>746 6941</a> or call 833 1088.
      </p>

      <LomaRoadmap />
    </section>
  );
}
