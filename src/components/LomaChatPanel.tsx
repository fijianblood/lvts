import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Headset, Minus, RotateCcw, X } from 'lucide-react';
import { SUGGESTED_PROMPTS, WHATSAPP_URL } from '../lib/lvtsChat';
import { useLomaChat } from '../lib/lomaChatContext';
import { dropProps, useAttachments } from '../lib/useAttachments';
import ChatComposer, { ChatSmallPrint } from './ChatComposer';
import { MessageRow, TypingDots } from './ChatBits';
import LomaAvatar from './LomaAvatar';
import './loma-chat.css';

// Loma's chat itself: header, messages and message box. ChatWidget puts it in a window on every
// page; the Loma page shows it in the page. The headset asks for a person at LvTS, who then
// writes in this same chat (from /loma-desk/) while Loma stays quiet.

interface Props {
  variant: 'window' | 'page';
  inputRef: RefObject<HTMLInputElement | null>;
  onMinimize?: () => void;
  onClose?: () => void;
}

export default function LomaChatPanel({ variant, inputRef, onMinimize, onClose }: Props) {
  const chat = useLomaChat();
  const { messages, isTyping, busy, handleSend, desk, agent, agentTyping, connected } = chat;
  const live = desk === 'live';
  const files = useAttachments(live);
  const [dragOver, setDragOver] = useState(false);
  const [asking, setAsking] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);

  useEffect(() => {
    const el = logRef.current;
    // The greeting is read from its start; after that the newest message is kept in view.
    if (el) el.scrollTo({ top: messages.length > 1 ? el.scrollHeight : 0, behavior: last?.streaming ? 'auto' : 'smooth' });
  }, [messages, isTyping, agentTyping, last?.streaming]);

  const wantHuman = () => { if (desk === 'loma') chat.askAgain(); else if (desk === 'none') setAsking(true); };
  const humanLabel = live ? `${agent} is in this chat` : desk === 'waiting' || desk === 'asking' ? 'A person has been asked for' : 'Talk to a person';

  return (
    <div className={`lc lc-${variant}`} role={variant === 'window' ? 'dialog' : 'region'} aria-label="Chat with Loma" {...dropProps(files.addFiles, setDragOver)}>
      <div className="lc-head">
        <LomaAvatar person={live ? agent : undefined} />
        <div className="lc-head-name">
          <b>{live ? agent : 'Loma'}</b>
          <span className={`lc-online${connected ? '' : ' off'}`}>{connected ? live ? 'LvTS · Online now' : 'AI · Online now' : 'Reconnecting…'}</span>
        </div>
        {desk === 'none' && messages.length > 1 && (
          <button type="button" className="lc-hbtn" onClick={() => { chat.resetChat(); files.clear(); }} aria-label="New chat" title="New chat"><RotateCcw size={18} /></button>
        )}
        <button type="button" className={`lc-hbtn${desk === 'none' || desk === 'loma' ? '' : ' on'}`} onClick={wantHuman} disabled={desk !== 'none' && desk !== 'loma'} aria-label={humanLabel} title={humanLabel}><Headset size={20} /></button>
        {onMinimize && onClose && (
          <div className="lc-pill">
            <button type="button" onClick={onMinimize} aria-label="Minimize chat" title="Minimize (keeps your chat)"><Minus size={20} /></button>
            <button type="button" onClick={onClose} aria-label="Close chat" title="Close"><X size={20} /></button>
          </div>
        )}
      </div>

      {desk !== 'none' && (
        <div className={`lc-bar${connected ? '' : ' warn'}`} role="status">
          <span>{!connected && desk !== 'asking' ? 'Connection lost. Your messages will send when it’s back.' : live ? <>You’re chatting with <b>{agent}</b> from LvTS</> : desk === 'loma' ? 'You’re back with Loma' : 'Waiting for a person. Loma can help until then'}</span>
          {desk === 'loma' && <button type="button" className="lc-link" onClick={wantHuman}>Ask again</button>}
          <button type="button" className="lc-link" onClick={chat.endHuman}>{live || desk === 'loma' ? 'End chat' : 'Cancel'}</button>
        </div>
      )}

      <div ref={logRef} className="lc-log" role="log" aria-label="Messages">
        {messages.map((m) => (
          <MessageRow key={m.id} message={m} mine={m.role === 'user'}>
            {m.handoff && desk === 'none' && <button type="button" className="lc-main" onClick={wantHuman}><Headset size={17} /> Talk to a person</button>}
          </MessageRow>
        ))}
        {isTyping && !live && <TypingDots who="Loma" />}
        {agentTyping && live && <TypingDots who={agent} />}
        {messages.length === 1 && !messages[0].streaming && desk === 'none' && !isTyping && (
          <div className="lc-chips">
            {SUGGESTED_PROMPTS.map((p) => <button key={p} type="button" onClick={() => void handleSend(p)}>{p}</button>)}
          </div>
        )}
      </div>

      <div className="lc-foot">
        <ChatComposer input={chat.input} setInput={chat.setInput} onType={chat.typed} busy={busy} onStop={chat.stop} files={files} inputRef={inputRef}
          onSend={(t, a) => void handleSend(t, a)} placeholder={live ? `Write to ${agent}…` : 'Ask anything…'} />
        <ChatSmallPrint />
      </div>

      {dragOver && <div className="lc-drop" aria-hidden><span>{live ? 'Drop a photo to send it' : 'Drop files to ask Loma about them'}</span></div>}
      {(asking || chat.deskError) && desk === 'none' && <AskSheet onClose={() => { setAsking(false); chat.clearDeskError(); }} />}
    </div>
  );
}

/** Name and number, then LvTS is asked to join. */
function AskSheet({ onClose }: { onClose: () => void }) {
  const { askHuman, deskError } = useLomaChat();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) { askHuman(name, contact); }
  }
  return (
    <div className="lc-sheet" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <form onSubmit={submit} aria-label="Talk to a person">
        <h2>Talk to a person at LvTS</h2>
        <p>They’ll join this chat and can read what you and Loma have said. Leave a number so they can reach you if you miss each other.</p>
        <label>Your name<input className="lc-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={40} required autoFocus /></label>
        <label>Phone or WhatsApp (optional)<input className="lc-input" value={contact} onChange={(e) => setContact(e.target.value)} type="tel" autoComplete="tel" maxLength={80} /></label>
        {deskError && <p className="lc-err" role="alert">{deskError}</p>}
        <div className="lc-sheet-btns"><button className="lc-main" disabled={!name.trim()}>Ask for a person</button><button type="button" className="lc-link" onClick={onClose}>Not now</button></div>
        <p>In a hurry? <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">WhatsApp 746 6941</a> or call 833 1088.</p>
      </form>
    </div>
  );
}
