import { useState, type ReactNode } from 'react';
import { Copy, ExternalLink } from 'lucide-react';

// Shared look for the two deep-dive posts: figures, formulas, tables, links.
// The SVG class names (box, posline, …) come from the owner's original notes.

export function Fig({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <figure className="dd-fig">
      {children}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** A formula as plain, readable text (no maths script to download). */
export function Formula({ children }: { children: ReactNode }) {
  return <div className="dd-formula">{children}</div>;
}

export function InWords({ children }: { children: ReactNode }) {
  return <p className="dd-words"><b>In words:</b> {children}</p>;
}

export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="dd-link">
      {children}<ExternalLink size={12} style={{ marginLeft: 3, verticalAlign: '-1px' }} />
    </a>
  );
}

export function H2({ id, n, children }: { id: string; n?: number; children: ReactNode }) {
  return <h2 id={id} className="dd-h2">{n !== undefined && <span className="dd-n">{n}</span>}{children}</h2>;
}

export function CopyBlock({ code, label }: { code: string; label: string }) {
  const [msg, setMsg] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMsg('Copied.');
    } catch {
      setMsg('Could not copy here: select the text and copy it by hand.');
    }
  }
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', margin: '0.6rem 0' }}>
        <button type="button" className="dd-btn" onClick={copy}><Copy size={16} /> {label}</button>
        <span className="dd-note" aria-live="polite">{msg}</span>
      </div>
      <pre className="dd-pre"><code>{code}</code></pre>
    </div>
  );
}
