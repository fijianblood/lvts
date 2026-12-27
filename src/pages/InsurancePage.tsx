import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FileText, Mail, Phone, RotateCcw, SendHorizontal, ShieldCheck } from 'lucide-react';
import { MessageRow, TypingDots } from '../components/ChatBits';
import LomaAvatar from '../components/LomaAvatar';
import { askInsurance, type InsuranceSource, type Turn } from '../lib/insuranceApi';
import { type ChatMessage, uid } from '../lib/lvtsChat';
import { limitMessage } from '../lib/workerError';
import { BROCHURES } from '../../workers/loma/src/brochures';
import '../components/loma-chat.css';

// Insurance Loma: BSP Life's products in simple words, only from its brochures. Its own chat,
// separate from Loma's: nothing is kept when the page closes.

type Message = ChatMessage & { sources?: InsuranceSource[] };

const WELCOME = "Bula! I'm **Loma**. I can explain BSP Life's life and health insurance in simple words, using only what's in its 2026 brochures. If something isn't there, I'll say so. What would you like to know?";
const QUESTIONS = ['What life insurance products are there?', 'How do Premier Care and Premier Plus differ?', 'What is a waiting period?', "What doesn't health insurance cover?", 'How does Bula Scholar pay out?'];
const greeting = (): Message => ({ id: 'welcome', role: 'bot', text: WELCOME, at: Date.now() });

export default function InsurancePage() {
  const [messages, setMessages] = useState<Message[]>(() => [greeting()]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const asking = useRef<AbortController | null>(null);

  useEffect(() => () => asking.current?.abort(), []);
  useEffect(() => {
    const el = logRef.current;
    if (el && messages.length > 1) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  async function send(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    const next: Message[] = [...messages, { id: uid(), role: 'user', text, at: Date.now() }];
    setMessages(next);
    setInput('');
    setBusy(true);
    const control = new AbortController();
    asking.current = control;
    const turns: Turn[] = next.filter((m) => m.id !== 'welcome' && m.role !== 'note').map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
    try {
      const reply = await askInsurance(turns, control.signal);
      setMessages((prev) => [...prev, { id: uid(), role: 'bot', text: reply.text, sources: reply.sources, at: Date.now() }]);
    } catch (err) {
      if (control.signal.aborted) return;
      // No answer is better than one that isn't from the brochures. The question goes back in the box.
      setMessages((prev) => [...prev.slice(0, -1), { id: uid(), role: 'note', text: `${limitMessage(err) ?? "Loma can't answer just now"}. For BSP Life insurance, call 132 700.`, at: Date.now() }]);
      setInput(text);
    }
    setBusy(false);
  }
  function submit(e: FormEvent) { e.preventDefault(); void send(input); }
  function reset() { asking.current?.abort(); setBusy(false); setInput(''); setMessages([greeting()]); }

  return (
    <section style={{ padding: '120px 1.5rem 80px' }}>
      <div style={{ maxWidth: 700, margin: '0 auto 1.5rem', textAlign: 'center' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#0f766e', marginBottom: '0.75rem' }}>
          <ShieldCheck size={16} /> Life and health insurance
        </div>
        <h1 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 'clamp(1.9rem,5vw,3rem)', color: '#0f172a', lineHeight: 1.12, margin: '0 0 0.5rem' }}>Loma Insurance</h1>
        <p style={{ color: '#0f766e', fontWeight: 700, fontSize: '1.1rem', margin: '0 0 0.9rem' }}>BSP Life’s products, explained simply</p>
        <p style={{ color: '#475569', fontSize: '1rem', lineHeight: 1.75, margin: 0 }}>
          Ask Loma what each product covers, its limits, waiting periods and how to apply. Answers come only from BSP Life’s brochures, with a link so you can check.
        </p>
      </div>

      <div className="lc lc-page" role="region" aria-label="Chat with Loma about insurance">
        <div className="lc-head">
          <LomaAvatar />
          <div className="lc-head-name"><b>Loma Insurance</b><span className="lc-online">AI · Information only</span></div>
          {messages.length > 1 && <button type="button" className="lc-hbtn" onClick={reset} aria-label="New chat" title="New chat"><RotateCcw size={18} /></button>}
        </div>
        <div ref={logRef} className="lc-log" role="log" aria-label="Messages">
          {messages.map((m) => (
            <MessageRow key={m.id} message={m} mine={m.role === 'user'}>
              {m.sources && m.sources.length > 0 && (
                <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '0.6rem', paddingTop: '0.5rem', fontSize: '0.82rem', color: '#475569' }}>
                  {m.sources.map((s) => (
                    <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#0f766e', fontWeight: 600, padding: '0.2rem 0' }}>
                      <FileText size={14} aria-hidden /> {s.name} brochure, {s.edition}
                    </a>
                  ))}
                </div>
              )}
            </MessageRow>
          ))}
          {busy && <TypingDots who="Loma" />}
          {messages.length === 1 && !busy && <div className="lc-chips">{QUESTIONS.map((q) => <button key={q} type="button" onClick={() => void send(q)}>{q}</button>)}</div>}
        </div>
        <div className="lc-foot">
          <form className="lc-form" onSubmit={submit}>
            <input className="lc-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about BSP Life insurance…" aria-label="Your question" maxLength={1500} />
            <button type="submit" className="lc-ibtn" disabled={busy || !input.trim()} aria-label="Send"><SendHorizontal size={20} /></button>
          </form>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.78rem', color: '#475569', textAlign: 'center' }}>Please don’t share health details, policy numbers or ID here. AI can make mistakes: check the brochure.</p>
        </div>
      </div>

      <div style={{ maxWidth: 700, margin: '1.75rem auto 0', color: '#334155', fontSize: '0.92rem', lineHeight: 1.7 }}>
        <p style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 12, padding: '1rem 1.1rem', margin: '0 0 1.5rem' }}>
          <b>General information, not advice.</b> LomaVata Tech Services is not BSP Life. This page puts BSP Life’s brochures in simple words, without knowing your situation. The policy document has the full terms, and BSP Life decides on applications and claims.
        </p>
        <h2 style={{ fontFamily: "'Syne',sans-serif", fontSize: '1.25rem', color: '#0f172a', margin: '0 0 0.6rem' }}>Talk to BSP Life</h2>
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.5rem', margin: '0 0 1.5rem' }}>
          <a href="tel:132700" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#0f766e', fontWeight: 700 }}><Phone size={16} aria-hidden /> 132 700</a>
          <a href="mailto:bula@bsplife.com.fj" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#0f766e', fontWeight: 700 }}><Mail size={16} aria-hidden /> bula@bsplife.com.fj</a>
        </p>
        <h2 style={{ fontFamily: "'Syne',sans-serif", fontSize: '1.25rem', color: '#0f172a', margin: '0 0 0.6rem' }}>The brochures Loma uses</h2>
        {(['Life', 'Health'] as const).map((kind) => (
          <div key={kind} style={{ marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '0.95rem', margin: '0 0 0.25rem', color: '#0f172a' }}>{kind} insurance</h3>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: '0.1rem 1rem' }}>
              {BROCHURES.filter((b) => b.kind === kind).map((b) => (
                <li key={b.id}><a href={b.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0f766e', fontWeight: 600, display: 'inline-block', padding: '0.25rem 0' }}>{b.name}</a> <span style={{ color: '#64748b' }}>{b.edition}</span></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
