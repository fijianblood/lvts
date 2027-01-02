import { LVTS_KNOWLEDGE } from '../data/lvtsKnowledge';
import { buildKnowledge } from '../data/lomaBrain';
import knowledgeFile from '../data/loma-knowledge.md?raw';

/** A file shown on a visitor's chat bubble. */
export interface ChatFile {
  name: string;
  kind: 'image' | 'pdf' | 'office' | 'text' | 'unsupported';
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  /** 'human' is a person at LvTS who joined; 'note' is a line such as "Josese has joined the conversation". */
  role: 'user' | 'bot' | 'human' | 'note';
  text: string;
  streaming?: boolean;
  files?: ChatFile[];
  at: number;
  /** The person's name, on a 'human' message. */
  name?: string;
  /** Shows a "Talk to a person" button under the message. */
  handoff?: boolean;
  /** Why it could not be delivered. */
  failed?: string;
}

export const WHATSAPP_URL = 'https://wa.me/6797466941';

export const WELCOME =
  "Bula! I'm **Loma** 🌺 Welcome to LomaVata Tech Services. Whether you need IT support, a website, or just have a question — I'm here. What can I help you with?\n\n" +
  "*Ni Bula vinaka mai Lomavata Tech Services. Ke o ni gadreva na veivuke ni IT, na i vola mata ni nomu kabani, se dua na vakatataro — keitou sa tiko qoi. Meu na vukei kemuni e na cava nikua?*";

 const NO_MATCH =
  "I don't have a canned answer for that one yet — [tap here to chat with us directly on WhatsApp](" + WHATSAPP_URL + "), or call LvTS on **833 1088 / 746 6941**.";

export const SUGGESTED_PROMPTS = [
  'My Wi-Fi is not connecting',
  'How much for a laptop repair?',
  'Do you build websites?',
  'Where can I buy from your store?',
  'My PC is really slow',
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(text: string, word: string): boolean {
  return new RegExp(`\\b${escapeRegex(word)}\\b`).test(text);
}

function hasKeyword(text: string, keyword: string): boolean {
  const words = keyword.split(' ');
  if (words.length === 1) return hasWord(text, keyword);
  return words.every(w => hasWord(text, w));
}

/** The ready-made answer when Claude can't be reached; `handoff` when there isn't one. */
export function findAnswer(input: string): { text: string; handoff: boolean } {
  const text = input.toLowerCase();
  let best: { score: number; answer: string } | null = null;
  for (const entry of LVTS_KNOWLEDGE) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (hasKeyword(text, kw)) score += kw.split(' ').length;
    }
    if (score > 0 && (!best || score > best.score)) best = { score, answer: entry.answer };
  }
  return best ? { text: best.answer, handoff: false } : { text: NO_MATCH, handoff: true };
}

export function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** When a message was sent: the time, with the day when it wasn't today. */
export function timeOf(at: number): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`;
}

/** A link to one of this site's own pages opens in this tab, so the chat comes along; others open a new tab. */
const ownPage = (href?: string) => {
  if (!href) return undefined;
  const m = href.match(/^https:\/\/(?:(?:www\.)?lomavata\.com\.fj|fijianblood\.github\.io\/lvts|lvts\.lomavatatechfiji\.workers\.dev)(?:\/(.*))?$/i);
  return m ? `${import.meta.env.BASE_URL}${m[1] ?? ''}` : undefined;
};

export const markdownComponents = {
  p: (props: React.ComponentProps<'p'>) => <p style={{ margin: '0 0 0.5em' }} {...props} />,
  ul: (props: React.ComponentProps<'ul'>) => <ul style={{ margin: '0 0 0.5em', paddingLeft: '1.2em' }} {...props} />,
  ol: (props: React.ComponentProps<'ol'>) => <ol style={{ margin: '0 0 0.5em', paddingLeft: '1.2em' }} {...props} />,
  li: (props: React.ComponentProps<'li'>) => <li style={{ margin: '0.15em 0' }} {...props} />,
  a: (props: React.ComponentProps<'a'>) => (
    <a {...props} {...(ownPage(props.href) ? { href: ownPage(props.href) } : { target: '_blank', rel: 'noopener noreferrer' })} style={{ color: '#2563eb', textDecoration: 'underline' }} />
  ),
  strong: (props: React.ComponentProps<'strong'>) => <strong style={{ fontWeight: 700 }} {...props} />,
  code: (props: React.ComponentProps<'code'>) => (
    <code style={{ background: 'rgba(15,23,42,0.06)', borderRadius: 4, padding: '0.1em 0.35em', fontSize: '0.85em', fontFamily: 'monospace' }} {...props} />
  ),
  pre: (props: React.ComponentProps<'pre'>) => (
    <pre style={{ background: '#0f172a', color: '#e2e8f0', borderRadius: 8, padding: '0.6em 0.8em', margin: '0.4em 0', overflowX: 'auto', fontSize: '0.82em' }} {...props} />
  ),
};

/** Everything Loma is told about LvTS, sent with each question. */
export const LVTS_KNOWLEDGE_SUMMARY: string = buildKnowledge(knowledgeFile, LVTS_KNOWLEDGE);
