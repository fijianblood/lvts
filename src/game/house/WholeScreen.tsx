// "Play on the whole screen", on the start card on an iPhone: the browser's bars can't be hidden by a website there, so
// this shows how to put Noqublox on the Home Screen, where it opens with no bars (data/noqubloxApp.ts).
import { useState } from 'react';
import { useInstallApp } from '../../lib/installApp';

const isIPhone = () => typeof navigator !== 'undefined' && /iPhone|iPod/i.test(navigator.userAgent);
/** Safari itself, not another browser or an app's own one (they all say "Safari" too). */
const isSafari = () => /Version\/[\d.]+.*Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Ddg\/|Brave|GSA\/|FBAN|FBAV|Instagram|TikTok|musical_ly|Bytedance/i.test(navigator.userAgent);

export function WholeScreen() {
  const { installed } = useInstallApp();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (installed || !isIPhone()) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(window.location.href.split(/[?#]/)[0]); setCopied(true); } catch { /* no clipboard: they can type it */ } };
  return (
    <div className="hh-whole">
      <button type="button" className="hh-btn hh-btn-whole" aria-expanded={open} onClick={() => setOpen((v) => !v)}>📱 Play on the whole screen</button>
      {open && (
        <div className="hh-whole-steps">
          <p>iPhone doesn't let a website hide the browser's bars. Put Noqublox on your Home Screen and it opens with no bars, like an app. It's free and takes a few taps.</p>
          <ol>
            {!isSafari() && <li>Open this page in <b>Safari</b>. <button type="button" onClick={() => void copy()}>{copied ? 'Copied ✓ Paste it in Safari' : 'Copy the link'}</button></li>}
            <li>Tap <b>Share</b> (the square with an arrow ↑). Can't see it? Tap <b>•••</b> by the address first.</li>
            <li>Tap <b>Add to Home Screen</b>, then <b>Add</b>. If you see “Open as Web App”, leave it on.</li>
            <li>Close Safari and tap the <b>Noqublox</b> icon.</li>
          </ol>
        </div>
      )}
    </div>
  );
}
