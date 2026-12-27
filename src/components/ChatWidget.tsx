import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ChatMessage } from '../lib/lvtsChat';
import { useLomaChat } from '../lib/lomaChatContext';
import LomaChatPanel from './LomaChatPanel';
import LomaAvatar from './LomaAvatar';
import './loma-chat.css';

// Loma's chat window on every page (the Loma page shows the same chat in the page).
// Three states: closed (the round button), open (the full chat), and minimized
// (a small bar that keeps the conversation and shows the latest reply).
type Mode = 'closed' | 'open' | 'minimized';

// Where the window was, kept in this browser tab so it's the same after a page load.
const MODE_KEY = 'lvts_loma_window_v1';
const onPhone = () => window.matchMedia('(max-width: 600px)').matches;
function savedMode(): Mode {
  let m: string | null = null;
  try { m = sessionStorage.getItem(MODE_KEY); } catch { /* private window */ }
  // On a phone the open chat covers the whole page, so a new page starts with the small bar.
  if (m === 'open') return onPhone() ? 'minimized' : 'open';
  return m === 'minimized' ? 'minimized' : 'closed';
}

const isReply = (m: ChatMessage) => (m.role === 'bot' && !m.streaming) || m.role === 'human' || m.role === 'note';

/** The last reply as one plain line, for the minimized bar. */
function preview(messages: ChatMessage[]): string {
  const last = messages.findLast((m) => m.role !== 'user' && m.text);
  if (!last) return 'Chat minimized';
  return last.text.replace(/[*_`#>[\]()]/g, '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
}

export default function ChatWidget({ page }: { page: string }) {
  const { messages, isTyping, agentTyping, desk, agent, start } = useLomaChat();
  const [mode, setMode] = useState<Mode>(savedMode);
  const isOpen = mode === 'open';
  const [seen, setSeen] = useState(() => messages.filter(isReply).length);
  const [lastPage, setLastPage] = useState(page);
  const inputRef = useRef<HTMLInputElement>(null);
  const replies = messages.filter(isReply).length;
  const unread = !isOpen && replies > seen;
  // (The insurance page has its own chat, which answers only from the brochures.)
  const hidden = page === 'ask' || page === 'loma-desk' || page === 'insurance';
  const person = desk === 'live' ? agent : undefined;
  const name = desk === 'live' ? agent : 'Loma';

  // Moving to another page: the chat comes along. From the Loma page it becomes the small bar.
  if (page !== lastPage) {
    setLastPage(page);
    if (lastPage === 'ask') setSeen(replies);
    if ((isOpen && onPhone()) || (lastPage === 'ask' && mode === 'closed' && messages.some((m) => m.role === 'user'))) setMode('minimized');
  }

  function open() { start(); setMode('open'); }
  function away(to: Mode) { setSeen(replies); setMode(to); }

  // An open or minimized window with nothing in it yet (after a page load) still greets.
  useEffect(() => {
    if (mode !== 'closed') start();
    try { sessionStorage.setItem(MODE_KEY, mode); } catch { /* private window */ }
  }, [mode, start]);

  useEffect(() => {
    if (!isOpen) return;
    // Not on phones: the keyboard would cover the chat before it has been read.
    const t = window.setTimeout(() => { if (window.matchMedia('(min-width: 601px)').matches) inputRef.current?.focus(); }, 200);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  // Esc minimizes the open chat.
  useEffect(() => {
    if (!isOpen || hidden) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSeen(replies); setMode('minimized'); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, hidden, replies]);

  // The window covers the whole screen on a phone, so the page behind it stays still (loma-chat.css).
  useEffect(() => {
    document.body.classList.toggle('lvts-chat-open', isOpen && !hidden);
    return () => document.body.classList.remove('lvts-chat-open');
  }, [isOpen, hidden]);

  if (hidden) return null;
  if (isOpen) return <LomaChatPanel variant="window" inputRef={inputRef} onMinimize={() => away('minimized')} onClose={() => away('closed')} />;
  if (mode === 'minimized') {
    return (
      <div className="lvts-chat-mini" role="region" aria-label="Loma chat, minimized">
        <button type="button" className="lc-mini-open" onClick={open} aria-label="Open chat with Loma">
          <span className="lc-mini-face"><LomaAvatar size={40} person={person} />{unread && <span className="lc-dot" />}</span>
          <span><b>{name}{isTyping || agentTyping ? ' is typing…' : unread ? ': new message' : ''}</b><small>{preview(messages)}</small></span>
        </button>
        <button type="button" className="lc-mini-x" onClick={() => away('closed')} aria-label="Close chat"><X size={18} /></button>
      </div>
    );
  }
  return (
    <button type="button" className="lvts-chat-bubble" onClick={open} aria-label={unread ? 'Chat with Loma, new message' : 'Chat with Loma'}>
      <LomaAvatar size={56} person={person} />{unread && <span className="lc-dot" />}
    </button>
  );
}
