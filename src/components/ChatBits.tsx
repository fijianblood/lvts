import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import { type ChatMessage, markdownComponents, timeOf } from '../lib/lvtsChat';
import { BubbleFiles } from './ChatComposer';
import LomaAvatar from './LomaAvatar';

// Pieces of Loma's chat that the visitor's window and LvTS's desk share.

/** One message or note. `mine` puts it on the right; `children` goes under the text. */
export function MessageRow({ message: m, mine, children }: { message: ChatMessage; mine: boolean; children?: ReactNode }) {
  if (m.role === 'note') return <div className="lc-note">{m.text}<span className="lc-time">{timeOf(m.at)}</span>{children}</div>;
  const human = m.role === 'human';
  const markdown = m.role === 'bot' && !m.streaming;
  const photo = m.files?.length === 1 && !m.text ? m.files[0].previewUrl : undefined;
  return (
    <div className={`lc-row${mine ? ' me' : ''}${human ? ' human' : ''}`}>
      {human && !mine && <LomaAvatar size={36} person={m.name ?? 'LvTS'} />}
      <div className="lc-card">
        {human && !mine && <div className="lc-who">Human · {m.name}</div>}
        {photo ? <a href={photo} target="_blank" rel="noopener noreferrer"><img className="lc-photo" src={photo} alt={m.files![0].name} /></a> : m.files && <BubbleFiles files={m.files} />}
        {markdown ? <div className="lc-md"><ReactMarkdown components={markdownComponents}>{m.text}</ReactMarkdown></div>
          : m.text && <div className={`lc-plain${m.streaming ? ' lc-typing' : ''}`}>{m.text}</div>}
        {!!m.sources?.length && (
          <div className="lc-sources">
            <div>Pages Loma looked at</div>
            <ul>{m.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}</a> {s.title !== s.site && <span>{s.site}</span>}</li>)}</ul>
          </div>
        )}
        {children}
        {m.failed && <div className="lc-failed" role="alert">Not sent. {m.failed}</div>}
        {!m.streaming && <span className="lc-time">{timeOf(m.at)}</span>}
      </div>
    </div>
  );
}

export function TypingDots({ who }: { who: string }) {
  return <div className="lc-row"><div className="lc-card" role="status" aria-label={`${who} is typing`}><div className="lc-dots" aria-hidden><i /><i /><i /></div></div></div>;
}
