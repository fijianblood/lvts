import { useCallback, useEffect, useRef, useState } from 'react';
import { type ChatFile, type ChatMessage, WELCOME, findAnswer, uid, LVTS_KNOWLEDGE_SUMMARY } from './lvtsChat';
import { type ApiBlock, type ApiMessage, fitHistory, hasFiles, toTextOnly } from './chatPayload';
import type { Attachment } from './chatFiles';
import { type LomaReply, WorkerError, isOldWorker, postChat } from './lomaApi';
import { clearOldLomaMemory } from './lomaMemory';
import type { Source } from './sources';
import { limitMessage } from './workerError';
import { DeskSocket, type Entry, type ServerMsg, type Status } from './deskSocket';
import { photoForDesk } from './deskPhoto';

// ── Claude via Worker ─────────────────────────────────────────────────────────
async function askClaude(history: ApiMessage[], web: boolean, signal: AbortSignal): Promise<LomaReply> {
  const fitted = fitHistory(history);
  try {
    return await postChat(fitted, LVTS_KNOWLEDGE_SUMMARY, web, signal);
  } catch (err) {
    // The Worker before file support refuses anything but plain text ("No messages provided").
    // Send the same conversation as text: text files still work, images and PDFs get a note.
    if (isOldWorker(err) && hasFiles(fitted)) {
      return postChat(toTextOnly(fitted), LVTS_KNOWLEDGE_SUMMARY, web, signal);
    }
    throw err;
  }
}

// ── Talking to a person ───────────────────────────────────────────────────────
// The visitor's place in a chat with LvTS, kept in this browser tab so a reload carries on.
const DESK_KEY = 'lvts_loma_desk_v1';
interface Ticket { id: string; key: string; name: string }
function loadTicket(): Ticket | null {
  try { const t = JSON.parse(sessionStorage.getItem(DESK_KEY) ?? 'null'); return t?.id && t?.key ? t : null; } catch { return null; }
}
function saveTicket(t: Ticket | null) {
  try { if (t) sessionStorage.setItem(DESK_KEY, JSON.stringify(t)); else sessionStorage.removeItem(DESK_KEY); } catch { /* private window: the chat still works until a reload */ }
}

// The conversation with Loma itself, kept in this browser tab so it follows the visitor through page loads.
const CHAT_KEY = 'lvts_loma_chat_v1';
interface SavedChat { messages: ChatMessage[]; history: ApiMessage[]; /** A file was shared, so Loma stays off the web. */ sharedFile?: boolean; /** A question Loma hadn't answered when the page was left: put back in the message box. */ unasked?: string }
function loadChat(): SavedChat | null {
  // A chat with a person comes back from the server instead.
  if (loadTicket()) return null;
  try {
    const c: SavedChat | null = JSON.parse(sessionStorage.getItem(CHAT_KEY) ?? 'null');
    if (!c || !Array.isArray(c.messages) || !Array.isArray(c.history) || !c.messages.length) return null;
    const last = c.messages[c.messages.length - 1];
    if (last.role === 'user' && c.history.at(-1)?.role === 'user') return { ...c, messages: c.messages.slice(0, -1), history: c.history.slice(0, -1), unasked: last.text };
    return c;
  } catch { return null; }
}
function saveChat(c: SavedChat) {
  try {
    if (!c.messages.length) { sessionStorage.removeItem(CHAT_KEY); return; }
    // Picture previews only work on the page that made them, so just the file's name is kept.
    const messages = c.messages.slice(-60).map(m => (m.files ? { ...m, files: m.files.map(f => ({ name: f.name, kind: f.kind })) } : m));
    sessionStorage.setItem(CHAT_KEY, JSON.stringify({ ...c, messages }));
  } catch { /* private window or full: the chat still works until a reload */ }
}

/** 'none': just Loma. 'loma': a person was here and handed back to Loma. */
export type DeskState = 'none' | 'asking' | 'waiting' | 'live' | 'loma';
/** How long someone waits before the chat suggests WhatsApp too. */
const SLOW_MS = 120_000;
type Outgoing = { t: 'say' | 'loma' | 'photo'; cid: string; text?: string; name?: string; data?: string };

const fromEntry = (e: Entry): ChatMessage => ({
  id: e.cid, role: e.from === 'visitor' ? 'user' : e.from === 'loma' ? 'bot' : e.from, text: e.photo ? '' : e.text, at: e.at, name: e.name,
  ...(e.photo ? { files: [{ name: e.text, kind: 'image' as const, previewUrl: e.photo }] } : {}),
});

// ── Main hook ─────────────────────────────────────────────────────────────────
// Used once, by LomaChatProvider, so the chat window and the Loma page show the same conversation.
export function useLvtsChat() {
  const [saved] = useState(loadChat);
  const [messages, setMessages] = useState<ChatMessage[]>(saved?.messages ?? []);
  const [input, setInput] = useState(saved?.unasked ?? '');
  const [isTyping, setIsTyping] = useState(false);
  const [desk, setDeskState] = useState<DeskState>('none');
  const [agent, setAgent] = useState('');
  const [agentTyping, setAgentTyping] = useState(false);
  const [staffOnline, setStaffOnline] = useState<boolean | null>(null);
  const [deskError, setDeskError] = useState('');
  const [connected, setConnected] = useState(true);
  const hasWelcomed = useRef(!!saved);
  const historyRef = useRef<ApiMessage[]>(saved?.history ?? []);
  // Once a file is shared, Loma stays off the web in this chat, so nothing in it can end up in a search.
  const sharedFile = useRef(saved?.sharedFile ?? false);
  // The latest values, for code that runs after a wait.
  const deskRef = useRef<DeskState>('none');
  const messagesRef = useRef<ChatMessage[]>(messages);
  const socket = useRef<DeskSocket | null>(null);
  const ticket = useRef<Ticket | null>(null);
  const starting = useRef<{ name: string; contact: string } | null>(null);
  const seq = useRef(0);
  const unsent = useRef<Outgoing[]>([]);
  const slow = useRef(0);
  const typingTimer = useRef(0);
  const typingSent = useRef(0);
  const asking = useRef<AbortController | null>(null);
  /** Goes up when the chat is cleared or Loma is interrupted, so an answer still on its way is dropped. */
  const round = useRef(0);
  /** The whole of the answer being typed out. */
  const typingOut = useRef<{ id: string; text: string; handoff: boolean } | null>(null);
  const streams = useRef<Set<number>>(new Set());

  // Remove what earlier versions saved in the browser. Chats now stay in this tab only.
  useEffect(() => {
    try {
      clearOldLomaMemory(window.localStorage);
    } catch {
      // reading window.localStorage throws when the browser blocks storage
    }
  }, []);

  // Loma is thinking or typing. The visitor can still write: that interrupts her.
  const busy = desk !== 'live' && (isTyping || messages.some(m => m.streaming));

  const change = useCallback((next: (prev: ChatMessage[]) => ChatMessage[]) => {
    messagesRef.current = next(messagesRef.current);
    setMessages(messagesRef.current);
  }, []);
  function setDesk(s: DeskState) { deskRef.current = s; setDeskState(s); }
  function remember(m: ApiMessage) { historyRef.current = [...historyRef.current, m].slice(-10); }
  function note(text: string, handoff = false) { change(prev => [...prev, { id: uid(), role: 'note', text, at: Date.now(), handoff }]); }

  function streamMessage(fullText: string, initialDelay = 0, handoff = false, id = uid(), sources?: Source[]) {
    const timeout = window.setTimeout(() => {
      streams.current.delete(timeout);
      setIsTyping(false);
      typingOut.current = { id, text: fullText, handoff };
      change(prev => [...prev, { id, role: 'bot', text: '', streaming: true, at: Date.now() }]);
      let i = 0;
      const interval = window.setInterval(() => {
        // About the same time for a long answer as for a short one.
        i += Math.max(2, Math.ceil(fullText.length / 120));
        const done = i >= fullText.length;
        change(prev => prev.map(m => (m.id === id ? { ...m, text: fullText.slice(0, i), streaming: !done, handoff: done && handoff, sources: done ? sources : undefined } : m)));
        if (done) { window.clearInterval(interval); streams.current.delete(interval); }
      }, 18);
      streams.current.add(interval);
    }, initialDelay);
    streams.current.add(timeout);
  }
  function stopStreams() { streams.current.forEach(t => { window.clearTimeout(t); window.clearInterval(t); }); streams.current.clear(); }

  /** Stops Loma at once, thinking or typing. What she had typed so far stays, and is all she remembers saying. */
  function interrupt(): boolean {
    const typing = messagesRef.current.find(m => m.streaming);
    const thinking = asking.current !== null;
    if (!typing && !thinking) return false;
    round.current++;
    asking.current?.abort();
    asking.current = null;
    stopStreams();
    setIsTyping(false);
    if (typing) {
      const last = historyRef.current.at(-1);
      if (last?.role === 'assistant' && last.content === typingOut.current?.text) {
        historyRef.current = historyRef.current.slice(0, -1);
        if (typing.text.trim()) remember({ role: 'assistant', content: `${typing.text.trim()}…` });
      }
      change(prev => prev.flatMap(m => (m.id !== typing.id ? [m] : typing.text.trim() ? [{ ...m, text: `${m.text.trim()}…`, streaming: false, handoff: !!typingOut.current?.handoff }] : [])));
    }
    return true;
  }
  /** The Stop button. */
  function stop() {
    const thinking = asking.current !== null;
    if (interrupt() && thinking) note('You stopped Loma. Ask again any time');
  }

  /** Sends to the desk now, or as soon as the connection is back. The server drops repeats. */
  function toDesk(m: Outgoing) {
    unsent.current.push(m);
    if (ticket.current) socket.current?.send(m);
  }

  function applyStatus(status: Status | undefined, who: string | undefined) {
    if (!status) return;
    const was = deskRef.current;
    setAgent(who ?? '');
    if (status !== 'waiting') window.clearTimeout(slow.current);
    // A person has joined: Loma stops, even in the middle of a sentence.
    if (status === 'live') { if (was !== 'live') interrupt(); setIsTyping(false); }
    else setAgentTyping(false);
    if (status === 'ended') { leaveDesk(); return; }
    if (status === 'waiting' && was !== 'waiting') {
      window.clearTimeout(slow.current);
      slow.current = window.setTimeout(() => note('Nobody has joined yet. You can keep asking Loma, or message LvTS on WhatsApp 746 6941. Your request stays open while this page is open.'), SLOW_MS);
    }
    setDesk(status);
  }

  /** The chat with a person is over: only Loma is left. */
  function leaveDesk() {
    window.clearTimeout(slow.current);
    socket.current?.close();
    socket.current = null;
    ticket.current = null;
    starting.current = null;
    unsent.current = [];
    seq.current = 0;
    saveTicket(null);
    setAgent(''); setAgentTyping(false); setConnected(true);
    setDesk('none');
  }

  function takeEntry(e: Entry) {
    if (e.seq <= seq.current) return;
    seq.current = e.seq;
    unsent.current = unsent.current.filter(u => u.cid !== e.cid);
    if (messagesRef.current.some(m => m.id === e.cid)) return;
    // Loma reads what was said while a person was here, so she can carry on from it.
    if (e.from === 'human') { setAgentTyping(false); remember({ role: 'assistant', content: `[A person at LvTS, ${e.name}, wrote:] ${e.text}` }); }
    change(prev => [...prev, fromEntry(e)]);
  }

  function onServer(m: ServerMsg) {
    if (m.staffOnline !== undefined) setStaffOnline(m.staffOnline);
    switch (m.t) {
      case 'started':
        ticket.current = { id: m.id!, key: m.key!, name: starting.current?.name ?? '' };
        saveTicket(ticket.current);
        seq.current = m.seq ?? 0;
        starting.current = null;
        note(`Asking for a person at LvTS${m.staffOnline ? '' : ". Nobody is at the desk this minute, so it may take a while"}`);
        applyStatus('waiting', '');
        for (const u of unsent.current) socket.current?.send(u);
        break;
      case 'state': {
        const fresh = messagesRef.current.length === 0;
        for (const e of m.entries ?? []) {
          if (fresh && e.from !== 'human' && e.from !== 'note') remember({ role: e.from === 'visitor' ? 'user' : 'assistant', content: e.photo ? `[The visitor sent LvTS a photo: ${e.text}]` : e.text });
          takeEntry(e);
        }
        applyStatus(m.status, m.agent);
        for (const u of unsent.current) socket.current?.send(u);
        break;
      }
      case 'entry':
        takeEntry(m.entry!);
        applyStatus(m.status, m.agent);
        break;
      case 'typing':
        setAgentTyping(true);
        window.clearTimeout(typingTimer.current);
        typingTimer.current = window.setTimeout(() => setAgentTyping(false), 5000);
        break;
      case 'refused':
        unsent.current = unsent.current.filter(u => u.cid !== m.cid);
        change(prev => prev.map(x => (x.id === m.cid && x.role === 'user' ? { ...x, failed: m.message } : x)));
        break;
      case 'gone':
        leaveDesk();
        note('That chat with LvTS has been closed.');
        break;
      case 'error':
        setDeskError(m.message ?? 'Something went wrong.');
        if (starting.current) { socket.current?.close(); socket.current = null; starting.current = null; setDesk('none'); }
        break;
    }
  }

  function connectDesk() {
    socket.current?.close();
    socket.current = new DeskSocket(
      () => {
        if (ticket.current) socket.current!.send({ t: 'hello', id: ticket.current.id, key: ticket.current.key, since: seq.current });
        else if (starting.current) {
          const transcript = messagesRef.current.filter(m => (m.role === 'user' || m.role === 'bot') && !m.streaming && m.id !== 'welcome')
            .map(m => ({ from: m.role === 'user' ? 'visitor' : 'loma', text: [m.text, ...(m.files ?? []).map(f => `[Showed Loma a file: ${f.name}]`)].filter(Boolean).join('\n'), at: m.at }));
          socket.current!.send({ t: 'start', ...starting.current, transcript });
        }
      },
      onServer,
      setConnected,
    );
  }

  /** The headset button's form: ask LvTS to join. */
  function askHuman(name: string, contact: string) {
    setDeskError('');
    if (deskRef.current !== 'none') return;
    starting.current = { name: name.trim(), contact: contact.trim() };
    setDesk('asking');
    connectDesk();
    window.setTimeout(() => {
      if (!starting.current || deskRef.current !== 'asking') return;
      leaveDesk();
      setDeskError("The chat desk can't be reached just now. Please message LvTS on WhatsApp instead.");
    }, 15_000);
  }
  /** Ask again after the person handed back to Loma. */
  function askAgain() { socket.current?.send({ t: 'ask' }); }

  function endHuman() {
    if (deskRef.current === 'asking') { leaveDesk(); return; }
    if (!socket.current?.send({ t: 'end' })) { leaveDesk(); note('You left the chat with LvTS'); }
  }

  /** Called while the visitor writes, so LvTS sees "typing". */
  function typed() {
    const now = Date.now();
    if (deskRef.current !== 'live' || now - typingSent.current < 3000) return;
    typingSent.current = now;
    socket.current?.send({ t: 'typing' });
  }

  /** The first time the chat opens: Loma's welcome (not when a chat with LvTS is being picked up again). */
  const start = useCallback(() => {
    if (hasWelcomed.current) return;
    hasWelcomed.current = true;
    // (The saved place is read here too: a page's effects run before this hook's own.)
    if (!ticket.current && !loadTicket()) streamMessage(WELCOME, 400, false, 'welcome');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Saved once per message, not on every letter as Loma types: an answer is saved whole as soon as it starts.
  const count = messages.length, settled = !messages.some(m => m.streaming);
  useEffect(() => {
    const whole = messagesRef.current.map(m => (m.streaming && m.id === typingOut.current?.id ? { ...m, text: typingOut.current.text, handoff: typingOut.current.handoff, streaming: false } : m));
    saveChat({ messages: whole, history: historyRef.current, sharedFile: sharedFile.current });
  }, [count, settled]);

  // After a reload, pick up a chat with LvTS where it was.
  useEffect(() => {
    const t = loadTicket();
    if (!t) return;
    ticket.current = t;
    connectDesk();
    return () => { socket.current?.close(); socket.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toPerson(text: string, files: Attachment[]) {
    const now = Date.now();
    if (text) {
      const id = uid();
      change(prev => [...prev, { id, role: 'user', text, at: now }]);
      remember({ role: 'user', content: text });
      toDesk({ t: 'say', cid: id, text });
    }
    for (const f of files) {
      const id = uid();
      const shown: ChatFile = { name: f.name, kind: f.kind, previewUrl: f.previewUrl };
      if (f.kind !== 'image' || !f.previewUrl) {
        change(prev => [...prev, { id, role: 'user', text: '', files: [shown], at: now, failed: 'Only photos can be sent to a person here. Please send other files on WhatsApp.' }]);
        continue;
      }
      change(prev => [...prev, { id, role: 'user', text: '', files: [shown], at: now }]);
      remember({ role: 'user', content: `[The visitor sent LvTS a photo: ${f.name}]` });
      void photoForDesk(f.previewUrl).then(
        data => toDesk({ t: 'photo', cid: id, name: f.name, data }),
        () => change(prev => prev.map(x => (x.id === id ? { ...x, failed: 'That photo could not be sent.' } : x))),
      );
    }
  }

  async function handleSend(text: string, attachments: Attachment[] = []) {
    const trimmed = text.trim();
    const files = attachments.filter(a => a.status === 'ready' && (a.block || deskRef.current === 'live'));
    if (!trimmed && !files.length) return;
    setInput('');
    interrupt();
    if (deskRef.current === 'live') { toPerson(trimmed, files); return; }
    const mine = round.current;
    const question = trimmed || (files.length > 1 ? 'Please look at these files.' : 'Please look at this file.');
    const id = uid();
    change(prev => [...prev, {
      id, role: 'user', text: trimmed, at: Date.now(),
      files: files.length ? files.map(f => ({ name: f.name, kind: f.kind, previewUrl: f.previewUrl })) : undefined,
    }]);
    // Someone at LvTS may be about to join: they see this too.
    const mirrored = () => deskRef.current === 'waiting' || deskRef.current === 'loma' || deskRef.current === 'live';
    if (mirrored()) toDesk({ t: 'say', cid: id, text: [trimmed, ...files.map(f => `[Showed Loma a file: ${f.name}]`)].filter(Boolean).join('\n') });
    setIsTyping(true);
    if (files.length) sharedFile.current = true;
    remember({ role: 'user', content: files.length ? [...files.map(f => f.block as ApiBlock), { type: 'text', text: question }] : question });
    const control = new AbortController();
    asking.current = control;
    let reply: LomaReply;
    try {
      reply = await askClaude(historyRef.current, !sharedFile.current, control.signal);
    } catch (err) {
      if (mine !== round.current) return;
      console.warn('Claude unavailable, falling back:', err);
      const limit = limitMessage(err);
      reply = limit ? { text: `${limit}.`, handoff: true } : files.length
        ? {
            text: err instanceof WorkerError
              ? `Sorry, I couldn't read that: ${err.message}. You can also send it to LvTS on [WhatsApp](https://wa.me/6797466941).`
              : "Sorry, I couldn't read your file just now. Please try again in a moment, or send it to LvTS on [WhatsApp](https://wa.me/6797466941).",
            handoff: true,
          }
        : findAnswer(question);
    }
    // The chat was cleared, Loma was interrupted, or a person joined while Loma was thinking: they answer instead.
    if (mine !== round.current) return;
    asking.current = null;
    if ((deskRef.current as DeskState) === 'live') { setIsTyping(false); return; }
    remember({ role: 'assistant', content: reply.text });
    const answerId = uid();
    if (mirrored()) toDesk({ t: 'loma', cid: answerId, text: reply.text });
    streamMessage(reply.text, 0, reply.handoff && deskRef.current === 'none', answerId, reply.sources);
  }

  function resetChat() {
    if (deskRef.current !== 'none') { socket.current?.send({ t: 'end' }); leaveDesk(); }
    interrupt();
    round.current++;
    stopStreams();
    change(() => []);
    setInput('');
    setIsTyping(false);
    setDeskError('');
    historyRef.current = [];
    sharedFile.current = false;
    streamMessage(WELCOME, 200, false, 'welcome');
  }

  return {
    messages, input, setInput, isTyping, busy, stop, handleSend, resetChat, start,
    desk, agent, agentTyping, staffOnline, deskError, clearDeskError: () => setDeskError(''), connected, askHuman, askAgain, endHuman, typed,
  };
}
