import { useRef, useState, type CSSProperties, type RefObject } from 'react';
import { FileText, FileSpreadsheet, FileImage, File as FileIcon, Paperclip, Send, Smile, Square, X, Loader2, AlertCircle } from 'lucide-react';
import type { Attachment } from '../lib/chatFiles';
import type { ChatFile } from '../lib/lvtsChat';
import type { useAttachments } from '../lib/useAttachments';

// The message box for Loma's chat (the chat window and the Loma page): text,
// a paperclip to attach files, drag-and-drop and paste, and chips for each file.

function FileKindIcon({ kind, size = 15 }: { kind: ChatFile['kind'] | Attachment['kind']; size?: number }) {
  if (kind === 'image') return <FileImage size={size} />;
  if (kind === 'pdf' || kind === 'text') return <FileText size={size} />;
  if (kind === 'office') return <FileSpreadsheet size={size} />;
  return <FileIcon size={size} />;
}

const chip: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: '0.4rem', maxWidth: '100%', padding: '0.3rem 0.4rem 0.3rem 0.55rem',
  borderRadius: 10, fontSize: '0.75rem', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#334155',
};

const EMOJI = ['😀', '😂', '😊', '😍', '🙏', '👍', '👋', '👏', '🎉', '❤️', '🌺', '🌴', '🤔', '😕', '😢', '😮', '🔥', '✅', '❌', '💻', '📱', '🖨️', '🎮', '🛠️'];

interface ComposerProps {
  input: string;
  setInput: (v: string) => void;
  /** Called when the person types, not when the box is cleared. */
  onType?: () => void;
  /** Loma is thinking or typing: sending interrupts her, and an empty box shows Stop. */
  busy: boolean;
  onStop?: () => void;
  onSend: (text: string, attachments: Attachment[]) => void;
  /** Left out where files can't be sent. */
  files?: ReturnType<typeof useAttachments>;
  inputRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
}

export default function ChatComposer({ input, setInput, onType, busy, onStop, onSend, files, inputRef, placeholder = 'Ask anything…' }: ComposerProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const [emoji, setEmoji] = useState(false);
  const attachments = files?.attachments ?? [];
  const change = (v: string) => { setInput(v); if (v) onType?.(); };
  const reading = attachments.some((a) => a.status === 'reading');
  const ready = attachments.filter((a) => a.status === 'ready');
  const canSend = !reading && (input.trim().length > 0 || ready.length > 0);

  function submit() {
    if (!canSend) return;
    onSend(input, ready);
    files?.clear();
  }

  return (
    <div>
      {attachments.length > 0 && (
        <div aria-label="Attached files" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', padding: '0 0 0.7rem' }}>
          {attachments.map((a) => (
            <span key={a.id} title={a.error ?? a.name}
              style={{ ...chip, ...(a.status === 'error' ? { borderColor: '#fecaca', background: '#fef2f2', color: '#991b1b' } : {}) }}>
              {a.status === 'reading' ? <Loader2 size={15} className="lvts-spin" /> : a.status === 'error' ? <AlertCircle size={15} /> : a.previewUrl
                ? <img src={a.previewUrl} alt="" style={{ width: 22, height: 22, objectFit: 'cover', borderRadius: 4 }} />
                : <FileKindIcon kind={a.kind} />}
              <span role={a.status === 'error' ? 'alert' : undefined}
                style={a.status === 'error' ? { whiteSpace: 'normal', overflowWrap: 'anywhere' } : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>
                {a.status === 'error' ? a.error : a.name}
              </span>
              <button type="button" onClick={() => files?.remove(a.id)} aria-label={`Remove ${a.name}`}
                style={{ display: 'inline-flex', border: 'none', background: 'none', padding: 2, cursor: 'pointer', color: 'inherit' }}>
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
      {emoji && (
        <div className="lc-emoji" role="group" aria-label="Emoji">
          {EMOJI.map((e) => <button key={e} type="button" aria-label={`Add ${e}`} onClick={() => { change(input + e); setEmoji(false); inputRef?.current?.focus(); }}>{e}</button>)}
        </div>
      )}
      <form className="lc-form" onSubmit={(e) => { e.preventDefault(); setEmoji(false); submit(); }}>
        <button type="button" className="lc-ibtn" aria-label="Add an emoji" aria-expanded={emoji} onClick={() => setEmoji((v) => !v)}><Smile size={21} /></button>
        {files && (
          <>
            <input ref={pickerRef} type="file" multiple hidden aria-hidden tabIndex={-1}
              onChange={(e) => { if (e.target.files) files.addFiles(e.target.files); e.target.value = ''; }} />
            <button type="button" className="lc-ibtn" onClick={() => pickerRef.current?.click()} aria-label="Attach files"
              title="Attach photos, PDFs, Word, Excel, PowerPoint or text files"><Paperclip size={20} /></button>
          </>
        )}
        <input ref={inputRef} className="lc-input" type="text" value={input} aria-label="Your message" maxLength={4000}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape' && emoji) { e.stopPropagation(); setEmoji(false); } }}
          onPaste={(e) => { if (files && e.clipboardData.files.length) { e.preventDefault(); files.addFiles(e.clipboardData.files); } }}
          placeholder={ready.length ? 'Ask about your file…' : placeholder} />
        {busy && onStop && !canSend
          ? <button type="button" className="lc-ibtn" onClick={() => { onStop(); inputRef?.current?.focus(); }} aria-label="Stop Loma" title="Stop Loma"><Square size={17} fill="currentColor" /></button>
          : <button type="submit" className="lc-ibtn" disabled={!canSend} aria-label="Send"><Send size={20} /></button>}
      </form>
      <style>{`.lvts-spin { animation: lvts-spin 0.9s linear infinite; } @keyframes lvts-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

/** The files on a visitor's chat bubble. */
export function BubbleFiles({ files }: { files: ChatFile[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.35rem' }}>
      {files.map((f, i) => f.previewUrl
        ? <img key={i} src={f.previewUrl} alt={f.name} title={f.name} style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 8, border: '1px solid rgba(255,255,255,0.4)' }} />
        : (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: 'rgba(255,255,255,0.18)', borderRadius: 8, padding: '0.3rem 0.5rem', fontSize: '0.75rem', maxWidth: '100%' }}>
            <FileKindIcon kind={f.kind} size={14} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>{f.name}</span>
          </span>
        ))}
    </div>
  );
}

/** The small print under the message box. The privacy note shows only when someone opens it. */
export function ChatSmallPrint() {
  const [open, setOpen] = useState(false);
  return (
    <div className="lc-small">
      {open && (
        <div id="loma-privacy" role="note"
          style={{ textAlign: 'left', marginBottom: '0.6rem', background: '#fff', border: '1px solid #d8deea', borderRadius: 12, padding: '0.7rem 0.85rem', color: '#475569', lineHeight: 1.55 }}>
          Messages and files you send go to Loma’s AI (Claude, made by Anthropic) only to answer you. Loma can
          search the web and open links through Claude, but not in a chat where you’ve shared a file. Uploaded files expire
          automatically after 24 hours. Your chat with Loma stays in this browser tab: LvTS doesn’t save it or share it with other
          visitors. If you ask for a person, LvTS can read this chat, and it is deleted 7 days after the last message. Please don’t share passwords, PINs or bank details.
        </div>
      )}
      <div>AI-generated content may be incorrect</div>
      <div>Powered by <b>LvTS</b> · <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="loma-privacy">Privacy</button></div>
    </div>
  );
}
