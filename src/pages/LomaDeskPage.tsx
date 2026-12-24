// LvTS only: the visitors who asked for a person in Loma's chat. Join one and you write in their
// chat window while Loma stays quiet; hand back and Loma carries on. Not linked from anywhere;
// the admin key (the same one as the Noqublox admin page) is what protects it, checked by the server.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { DeskSocket, type ChatRow, type Entry, type ServerMsg, type Status } from '../lib/deskSocket';
import { alertsOn, alertsProblem, startAlerts, stopAlerts } from '../lib/deskAlerts';
import { timeOf, uid, type ChatMessage } from '../lib/lvtsChat';
import ChatComposer from '../components/ChatComposer';
import { MessageRow, TypingDots } from '../components/ChatBits';
import '../components/loma-chat.css';

const KEY = 'loma-desk-key', NAME = 'loma-desk-name';
const TAG: Record<Status, string> = { waiting: 'Waiting', live: 'Live', loma: 'With Loma', ended: 'Ended' };
const read = (s: () => Storage, k: string) => { try { return s().getItem(k) ?? ''; } catch { return ''; } };
const write = (s: () => Storage, k: string, v: string) => { try { if (v) s().setItem(k, v); else s().removeItem(k); } catch { /* fine */ } };
const toMessage = (e: Entry): ChatMessage => ({
  id: e.cid, role: e.from === 'visitor' ? 'user' : e.from === 'loma' ? 'bot' : e.from, text: e.photo ? '' : e.text, at: e.at, name: e.name,
  ...(e.photo ? { files: [{ name: e.text, kind: 'image' as const, previewUrl: e.photo }] } : {}),
});

let audio: AudioContext | null = null;
/** Two short notes. Browsers only allow sound after a tap, so the sign-in button starts it. */
function chime() {
  if (!audio) return;
  [660, 880].forEach((f, i) => {
    const o = audio!.createOscillator(), g = audio!.createGain(), t = audio!.currentTime + i * 0.16;
    o.frequency.value = f; o.connect(g).connect(audio!.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.start(t); o.stop(t + 0.32);
  });
}

export default function LomaDeskPage() {
  const [key, setKey] = useState(() => read(() => localStorage, KEY) || read(() => sessionStorage, KEY));
  const [name, setName] = useState(() => read(() => localStorage, NAME) || 'Josese');
  const [keep, setKeep] = useState(() => !!read(() => localStorage, KEY));
  const [inside, setInside] = useState(false);
  const [up, setUp] = useState(false);
  const [msg, setMsg] = useState('');
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [openId, setOpenId] = useState('');
  const [log, setLog] = useState<ChatMessage[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [typing, setTyping] = useState(false);
  const [vapid, setVapid] = useState('');
  const [alerts, setAlerts] = useState(false);
  const socket = useRef<DeskSocket | null>(null);
  const openRef = useRef('');
  const known = useRef<Map<string, Status>>(new Map());
  const unsent = useRef<{ id: string; cid: string; text: string }[]>([]);
  const typingTimer = useRef(0);
  const typingSent = useRef(0);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const connect = useCallback((k: string, n: string, stay: boolean) => {
    socket.current?.close();
    const s = new DeskSocket(() => s.send({ t: 'staff', key: k, name: n }), (m: ServerMsg) => {
      switch (m.t) {
        case 'welcome':
          setInside(true); setMsg(''); setVapid(m.vapid ?? '');
          write(() => localStorage, KEY, stay ? k : ''); write(() => sessionStorage, KEY, stay ? '' : k); write(() => localStorage, NAME, n);
          known.current = new Map(m.chats!.map((c) => [c.id, c.status]));
          setChats(m.chats!);
          if (openRef.current) s.send({ t: 'open', id: openRef.current });
          for (const u of unsent.current) s.send({ t: 'say', ...u });
          break;
        case 'chat': {
          const c = m.chat!;
          if (c.status === 'waiting' && known.current.get(c.id) !== 'waiting') chime();
          known.current.set(c.id, c.status);
          setChats((all) => [c, ...all.filter((x) => x.id !== c.id)].sort((a, b) => b.updatedAt - a.updatedAt));
          break;
        }
        case 'log':
          if (m.id === openRef.current) {
            const shown = m.entries!.map(toMessage);
            setLog([...shown, ...unsent.current.filter((u) => u.id === m.id && !shown.some((x) => x.id === u.cid)).map((u): ChatMessage => ({ id: u.cid, role: 'human', text: u.text, at: Date.now() }))]);
          }
          break;
        case 'entry': {
          const e = m.entry!;
          unsent.current = unsent.current.filter((u) => u.cid !== e.cid);
          if (e.from === 'visitor' && known.current.get(m.id!) === 'live' && (m.id !== openRef.current || document.hidden)) chime();
          if (m.id !== openRef.current) break;
          if (e.from === 'visitor') setTyping(false);
          setLog((l) => (l.some((x) => x.id === e.cid) ? l.map((x) => (x.id === e.cid ? toMessage(e) : x)) : [...l, toMessage(e)]));
          break;
        }
        case 'typing':
          if (m.id !== openRef.current) break;
          setTyping(true);
          window.clearTimeout(typingTimer.current);
          typingTimer.current = window.setTimeout(() => setTyping(false), 5000);
          break;
        case 'refused':
          unsent.current = unsent.current.filter((u) => u.cid !== m.cid);
          setLog((l) => l.map((x) => (x.id === m.cid ? { ...x, failed: m.message } : x)));
          break;
        case 'removed':
          setChats((all) => all.filter((c) => c.id !== m.id));
          if (m.id === openRef.current) { openRef.current = ''; setOpenId(''); }
          break;
        case 'pushed':
          setAlerts(!!m.on);
          break;
        case 'error':
          setMsg(m.message ?? 'Something went wrong.');
          // A wrong key: stop, so it isn't tried again and again.
          if (!known.current.size && s.up && /key/i.test(m.message ?? '')) { s.close(); socket.current = null; setInside(false); write(() => localStorage, KEY, ''); write(() => sessionStorage, KEY, ''); }
          break;
      }
    }, setUp);
    socket.current = s;
  }, []);

  // With a key kept from before, go straight in.
  useEffect(() => {
    if (key) connect(key, name, keep);
    void alertsOn().then(setAlerts);
    return () => { socket.current?.close(); socket.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [log, typing]);

  useEffect(() => { document.body.classList.add('ld-on'); return () => document.body.classList.remove('ld-on'); }, []);

  const waiting = chats.filter((c) => c.status === 'waiting').length;
  useEffect(() => { document.title = `${waiting ? `(${waiting}) ` : ''}Loma desk | LvTS`; }, [waiting]);

  const send = (m: unknown) => { if (!socket.current?.send(m)) setMsg('No connection just now. Try again in a moment.'); else setMsg(''); };
  function openChat(id: string) { openRef.current = id; setOpenId(id); setLog([]); setTyping(false); if (id) send({ t: 'open', id }); }
  function signIn(e: FormEvent) {
    e.preventDefault();
    audio ??= new AudioContext();
    setMsg(''); known.current = new Map();
    connect(key.trim(), name.trim() || 'LvTS', keep);
  }
  function signOut() {
    socket.current?.close(); socket.current = null;
    write(() => localStorage, KEY, ''); write(() => sessionStorage, KEY, '');
    setKey(''); setKeep(false); setInside(false); setChats([]); openRef.current = ''; setOpenId('');
  }
  function reply(text: string) {
    const t = text.trim();
    if (!t || !openId) return;
    const u = { id: openId, cid: uid(), text: t };
    unsent.current.push(u);
    setLog((l) => [...l, { id: u.cid, role: 'human', text: t, at: Date.now() }]);
    setDrafts((d) => ({ ...d, [u.id]: '' }));
    socket.current?.send({ t: 'say', ...u });
  }
  async function toggleAlerts() {
    try {
      if (alerts) { const e = await stopAlerts(); send({ t: 'unpush', endpoint: e }); setAlerts(false); }
      else send({ t: 'push', sub: await startAlerts(vapid) });
    } catch (e) { setMsg((e as Error).message); }
  }

  const chat = chats.find((c) => c.id === openId);
  return (
    <section style={{ maxWidth: 1100, margin: '0 auto', padding: '36px 1rem 60px', color: '#172033' }}>
      <h1 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.9rem', marginBottom: 6 }}>Loma desk</h1>
      {!inside ? (
        <form className="lc" onSubmit={signIn} style={{ maxWidth: 420, gap: 14, background: 'none', overflow: 'visible' }}>
          <p style={{ color: '#5b677d', lineHeight: 1.6 }}>Join the chat of a visitor who asked for a person.</p>
          <label>Admin key<input className="lc-input" style={{ width: '100%', marginTop: 6 }} type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" required /></label>
          <label>Your name, as visitors see it<input className="lc-input" style={{ width: '100%', marginTop: 6 }} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required /></label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 40 }}><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} style={{ width: 20, height: 20 }} /> Stay signed in on this device</label>
          <button className="lc-main" style={{ alignSelf: 'flex-start' }}>Open the desk</button>
        </form>
      ) : (
        <div className="lc" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginBottom: 14, background: 'none' }}>
          <span role="status" style={{ marginRight: 'auto' }}>{up ? (waiting ? `${waiting} waiting for a person` : 'Nobody is waiting') : 'Reconnecting…'}</span>
          <button type="button" className="lc-link" onClick={() => void toggleAlerts()}>{alerts ? 'Turn off phone alerts' : 'Turn on phone alerts'}</button>
          <button type="button" className="lc-link" onClick={signOut}>Sign out</button>
        </div>
      )}
      {msg && <p role="alert" style={{ background: '#fff4d6', padding: '10px 14px', borderRadius: 12, margin: '12px 0' }}>{msg}</p>}
      {inside && !alerts && alertsProblem() && <p style={{ color: '#5b677d', fontSize: '.88rem', lineHeight: 1.6, marginBottom: 14 }}>{alertsProblem()}</p>}

      {inside && (
        <div className="ld">
          <ul className="ld-list" aria-label="Conversations">
            {chats.length === 0 && <li className="ld-empty">When a visitor taps the headset in Loma’s chat, they show up here.</li>}
            {chats.map((c) => (
              <li key={c.id}>
                <button type="button" aria-current={c.id === openId} onClick={() => openChat(c.id)}>
                  <b>{c.name}</b><span className={`ld-tag ${c.status}`}>{TAG[c.status]}</span>
                  <small>{c.last || 'No messages yet'}</small><small style={{ justifySelf: 'end' }}>{timeOf(c.updatedAt)}</small>
                </button>
              </li>
            ))}
          </ul>
          <div className={`lc ld-chat${chat ? ' open' : ''}`}>
            {!chat ? <div className="ld-empty">Pick a conversation to read it.</div> : (
              <>
                <div className="lc-head">
                  <button type="button" className="lc-hbtn ld-back" onClick={() => openChat('')} aria-label="Back to the list"><ArrowLeft size={20} /></button>
                  <div className="lc-head-name"><b>{chat.name}</b><span className={`lc-online${chat.online ? '' : ' off'}`}>{chat.online ? 'On the page now' : 'Left the page'}{chat.contact ? ` · ${chat.contact}` : ''}</span></div>
                </div>
                <div className="lc-log" ref={logRef} role="log" aria-label={`Chat with ${chat.name}`}>
                  {log.map((m) => <MessageRow key={m.id} message={m} mine={m.role === 'human'}>{m.role === 'bot' && <div className="lc-who" style={{ marginTop: 6 }}>Loma</div>}</MessageRow>)}
                  {typing && <TypingDots who={chat.name} />}
                </div>
                <div className="lc-foot">
                  {chat.status === 'live' && (
                    <ChatComposer input={drafts[openId] ?? ''} setInput={(v) => setDrafts((d) => ({ ...d, [openId]: v }))} busy={false} onSend={reply} inputRef={inputRef} placeholder={`Write to ${chat.name}…`}
                      onType={() => { const now = Date.now(); if (now - typingSent.current > 3000) { typingSent.current = now; socket.current?.send({ t: 'typing', id: openId }); } }} />
                  )}
                  <div className="ld-acts" style={{ marginTop: chat.status === 'live' ? 10 : 0 }}>
                    {(chat.status === 'waiting' || chat.status === 'loma') && <button type="button" className="lc-main" onClick={() => { send({ t: 'join', id: openId }); window.setTimeout(() => inputRef.current?.focus(), 300); }}>Join the chat</button>}
                    {chat.status === 'live' && <button type="button" className="lc-link" onClick={() => send({ t: 'leave', id: openId })}>Hand back to Loma</button>}
                    {chat.status !== 'ended' && <button type="button" className="lc-link" onClick={() => { if (window.confirm(`End the chat with ${chat.name}?`)) send({ t: 'end', id: openId }); }}>End chat</button>}
                    {chat.status === 'ended' && <button type="button" className="lc-link" onClick={() => { if (window.confirm(`Delete the chat with ${chat.name}? This can't be undone.`)) send({ t: 'delete', id: openId }); }}>Delete chat</button>}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
