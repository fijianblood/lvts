// Styles for the two deep-dive posts (see deepDiveKit.tsx).
export const DD_CSS = `
.dd { --pos: #2461B3; --neg: #CF5A14; --led: #D7263D; --board: #E2D2B6; --board-ink: #3A2E21; --ink: #172026; --muted: #5A6873; --line: #D3DAD5; --surface: #fff; }
.dd { max-width: 860px; margin: 0 auto; color: #1e293b; font-size: 1.03rem; line-height: 1.75; }
.dd p { margin: 0 0 1.1rem; }
.dd-lede { font-size: 1.1rem; color: #334155; }
.dd-h2 { display: flex; align-items: baseline; gap: 0.6rem; font-family: 'Syne', sans-serif; font-weight: 800; font-size: clamp(1.4rem, 3.4vw, 1.85rem); color: #0f172a; line-height: 1.2; margin: 2.6rem 0 0.9rem; scroll-margin-top: 16px; }
.dd-n { display: inline-flex; align-items: center; justify-content: center; min-width: 2rem; height: 2rem; border-radius: 10px; background: #ccfbf1; color: #0f766e; font-size: 1rem; flex-shrink: 0; }
.dd h3 { font-weight: 800; font-size: 1.15rem; color: #0f172a; margin: 1.8rem 0 0.6rem; }
.dd ul.dd-list, .dd ol.dd-list { padding-left: 1.4rem; margin: 0 0 1.1rem; display: grid; gap: 0.35rem; }
.dd ul.dd-list { list-style: disc; } .dd ol.dd-list { list-style: decimal; }
.dd-fig { margin: 0.4rem 0 1.4rem; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 1rem; display: grid; gap: 0.8rem; min-width: 0; }
.dd-fig figcaption { font-size: 0.88rem; color: #475569; line-height: 1.6; }
.dd-fig figcaption b { color: #0f172a; }
.dd-fig img { width: 100%; height: auto; display: block; border-radius: 8px; }
.dd-svg { overflow-x: auto; }
.dd-svg svg { display: block; width: 100%; height: auto; min-width: 480px; }
.dd-svg.fit svg { min-width: 0; }
.dd-formula { font-family: 'JetBrains Mono', ui-monospace, monospace; background: #0f172a; color: #e2e8f0; border-radius: 10px; padding: 0.7rem 0.9rem; font-size: clamp(0.8rem, 2.4vw, 0.95rem); line-height: 1.8; overflow-x: auto; margin: 0.4rem 0 0.8rem; white-space: nowrap; }
.dd-words { background: #f0fdfa; border-left: 4px solid #0d9488; border-radius: 0 10px 10px 0; padding: 0.6rem 0.9rem; font-size: 0.95rem; }
.dd-words b { color: #0f766e; }
.dd-table-wrap { overflow-x: auto; margin: 0.3rem 0 1.2rem; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff; }
.dd-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
.dd-table th { text-align: left; background: #f1f5f9; color: #0f172a; padding: 0.55rem 0.75rem; font-size: 0.8rem; }
.dd-table td { padding: 0.55rem 0.75rem; border-top: 1px solid #e2e8f0; vertical-align: top; line-height: 1.5; }
.dd-table td.num, .dd-table th.num { text-align: right; font-family: 'JetBrains Mono', ui-monospace, monospace; white-space: nowrap; }
.dd-link { color: #2563eb; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
.dd-note { font-size: 0.85rem; color: #64748b; }
.dd-pre { background: #0f172a; color: #e2e8f0; border-radius: 12px; padding: 0.9rem 1rem; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 0.78rem; line-height: 1.65; overflow-x: auto; margin: 0; }
.dd-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 44px; padding: 0.5rem 0.9rem; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; font: inherit; font-weight: 700; font-size: 0.88rem; cursor: pointer; line-height: 1.2; }
.dd-btn:hover:not(:disabled) { border-color: #0d9488; }
.dd-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.dd-btn.primary { background: #0d9488; border-color: #0d9488; color: #fff; }
.dd-btn[aria-pressed=true] { background: #0f172a; border-color: #0f172a; color: #fff; }
.dd-btn:focus-visible, .dd input:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; }
.dd-btns { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.dd-status { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 0.84rem; line-height: 1.5; background: #f1f5f9; border-radius: 10px; padding: 0.6rem 0.8rem; min-height: 2.6rem; }
.dd-two { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.dd-two > * { min-width: 0; }
@media (max-width: 720px) { .dd-two { grid-template-columns: 1fr; } }
.dd-curious { margin: 2.4rem 0 1rem; border: 1px solid #e2e8f0; border-radius: 16px; background: #f8fafc; }
.dd-curious > summary { cursor: pointer; padding: 1rem 1.1rem; font-family: 'Syne', sans-serif; font-weight: 800; font-size: 1.15rem; color: #0f172a; }
.dd-curious > summary:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; border-radius: 16px; }
.dd-curious > div { padding: 0 1.1rem 1rem; }
.dd-sources { display: grid; gap: 0.35rem; font-size: 0.88rem; color: #475569; padding-left: 1.2rem; list-style: disc; }
/* SVG classes */
.dd .t { fill: var(--ink); font: 13px 'Space Grotesk', system-ui, sans-serif; }
.dd .ts { fill: var(--muted); font: 12px 'Space Grotesk', system-ui, sans-serif; }
.dd .tm { fill: var(--ink); font: 500 12px 'JetBrains Mono', ui-monospace, monospace; }
.dd .tb { fill: var(--board-ink); font: 13px 'Space Grotesk', system-ui, sans-serif; }
.dd .tbs { fill: var(--board-ink); font: 11px 'JetBrains Mono', ui-monospace, monospace; opacity: .8; }
.dd .ax { stroke: var(--muted); stroke-width: 1; fill: none; }
.dd .grid { stroke: var(--line); stroke-width: 1; fill: none; }
.dd .wire { stroke: var(--board-ink); stroke-width: 2; fill: none; opacity: .65; }
.dd .inkline { stroke: var(--ink); stroke-width: 2; fill: none; }
.dd .posline { stroke: var(--pos); stroke-width: 2.5; fill: none; }
.dd .negline { stroke: var(--neg); stroke-width: 2.5; fill: none; }
.dd .dash { stroke-dasharray: 6 5; }
.dd .board { fill: var(--board); }
.dd .box { fill: var(--surface); stroke: var(--ink); stroke-width: 1.5; }
.dd .boxp { fill: var(--surface); stroke: var(--pos); stroke-width: 2; }
.dd .boxn { fill: var(--surface); stroke: var(--neg); stroke-width: 2; }
.dd .frame { fill: none; stroke: var(--muted); stroke-width: 1.5; stroke-dasharray: 5 5; }
.dd .ledf { fill: var(--led); }
.dd .offf { fill: var(--surface); stroke: var(--ink); stroke-width: 2; }
.dd .posfill { fill: var(--pos); }
.dd .negfill { fill: var(--neg); }
.dd .region { fill: var(--pos); opacity: .14; }
.dd .dark { fill: var(--board-ink); }
.dd .knob { fill: var(--surface); stroke: var(--board-ink); stroke-width: 2.5; }
`;
