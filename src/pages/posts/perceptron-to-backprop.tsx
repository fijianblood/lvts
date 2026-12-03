import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Pause, Play, RotateCcw, Footprints } from 'lucide-react';
import { Term, GlossarySheet } from '../../components/learn/Glossary';
import { NextStep, PathBar, QuickCheck, ShowMaths } from '../../components/learn/LearnBits';
import { CopyBlock, Ext, Fig, Formula, H2, InWords } from '../../components/learn/deepDiveKit';
import { DD_CSS } from '../../components/learn/deepDiveCss';
import { DotsSquare, XorNetwork } from '../../components/neuron/LearnDiagrams';
import { BACKPROP_START, MNIST_LAYERS, MODEL_SIZES, backpropExample, countParameters, num, sigmoid } from '../../lib/deepDive';
import {
  EXAMPLES, MAX_ROUNDS, START, fmt, lessonById, step, total, type Bit, type LessonId, type Neuron, type StepResult, type TeachState,
} from '../../lib/perceptron';
import { pageLink } from '../../links';

// Blog post "Perceptron to backprop" (deep dive part 1), from the owner's
// "Perceptron to Transformer" notes. It uses the same settings as the Neuron
// Lab (inputs 0 or 1, dials −2 to 2, nudges of 0.1, stop after 100 rounds) and
// the same code (src/lib/perceptron.ts), so the two never disagree.

const PAGE = 'post-perceptron-to-backprop';

/* ---------- 1. The board drawing ---------- */
function Board() {
  return (
    <div className="dd-svg">
      <svg viewBox="0 0 760 320" role="img" aria-label="A perceptron as a board: two switches with lights, three dials, an adding point and a meter">
        <rect x="10" y="10" width="740" height="300" rx="14" className="board" />
        <rect x="34" y="50" width="86" height="26" rx="6" className="dark" /><rect x="34" y="90" width="86" height="26" rx="6" className="dark" />
        <text x="77" y="40" textAnchor="middle" className="tbs">BATTERY</text>
        <path d="M120 63 C142 63 146 80 170 80" className="wire" /><path d="M120 103 C142 103 146 170 170 170" className="wire" /><path d="M77 116 V255 H170" className="wire" />
        <rect x="170" y="66" width="46" height="28" rx="5" className="dark" /><line x1="193" y1="80" x2="205" y2="60" stroke="var(--board-ink)" strokeWidth="4" strokeLinecap="round" />
        <text x="193" y="112" textAnchor="middle" className="tb">switch 1</text>
        <rect x="170" y="156" width="46" height="28" rx="5" className="dark" /><line x1="193" y1="170" x2="205" y2="150" stroke="var(--board-ink)" strokeWidth="4" strokeLinecap="round" />
        <text x="193" y="202" textAnchor="middle" className="tb">switch 2</text>
        <text x="193" y="282" textAnchor="middle" className="tbs">always on = 1</text>
        <circle cx="242" cy="80" r="8" className="ledf" /><circle cx="242" cy="170" r="8" className="ledf" />
        <text x="242" y="58" textAnchor="middle" className="tbs">LIGHT</text>
        <path d="M250 80 H314" className="wire" /><path d="M250 170 H314" className="wire" /><path d="M216 255 H314" className="wire" />
        <circle cx="340" cy="80" r="26" className="knob" /><line x1="340" y1="80" x2="353" y2="66" stroke="var(--pos)" strokeWidth="3" strokeLinecap="round" />
        <circle cx="340" cy="170" r="26" className="knob" /><line x1="340" y1="170" x2="353" y2="156" stroke="var(--pos)" strokeWidth="3" strokeLinecap="round" />
        <circle cx="340" cy="255" r="22" className="knob" /><line x1="340" y1="255" x2="327" y2="242" stroke="var(--neg)" strokeWidth="3" strokeLinecap="round" />
        <text x="340" y="124" textAnchor="middle" className="tb">dial 1 (weight)</text>
        <text x="340" y="214" textAnchor="middle" className="tb">dial 2 (weight)</text>
        <text x="400" y="292" textAnchor="middle" className="tb">bias dial</text>
        <text x="296" y="52" className="tbs">−2</text><text x="366" y="52" className="tbs">+2</text>
        <path d="M366 80 C430 80 432 160 470 166" className="wire" /><path d="M366 170 H470" className="wire" /><path d="M362 255 C430 255 432 182 470 177" className="wire" />
        <circle cx="492" cy="172" r="22" className="knob" /><text x="492" y="178" textAnchor="middle" className="tb" style={{ fontSize: 18 }}>Σ</text>
        <text x="492" y="214" textAnchor="middle" className="tbs">ADD UP</text>
        <path d="M514 172 H560" className="wire" />
        <rect x="560" y="92" width="174" height="160" rx="10" className="knob" />
        <path d="M587 200 A58 58 0 0 1 703 200" className="inkline" />
        <line x1="645" y1="200" x2="645" y2="136" stroke="var(--muted)" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="645" y1="200" x2="676" y2="152" stroke="var(--led)" strokeWidth="3" strokeLinecap="round" />
        <text x="582" y="218" className="tm">−</text><text x="641" y="128" className="tm">0</text><text x="700" y="218" className="tm">+</text>
        <text x="647" y="236" textAnchor="middle" className="tbs">METER</text>
      </svg>
    </div>
  );
}

/* ---------- 2 and 3. Turn the dials, then let it learn ---------- */
const PRESETS: Record<string, Neuron> = {
  AND: { w1: 1, w2: 1, bias: -1.5 },
  OR: { w1: 1, w2: 1, bias: -0.5 },
  NAND: { w1: -1, w2: -1, bias: 1.5 },
};
const LO = -0.5, HI = 1.5;
const S = (u: number) => 20 + ((u - LO) / (HI - LO)) * 300;
const T = (v: number) => 320 - ((v - LO) / (HI - LO)) * 300;
const BOX: [number, number][] = [[LO, LO], [HI, LO], [HI, HI], [LO, HI]];

function region(n: Neuron): string {
  const f = (p: [number, number]) => n.w1 * p[0] + n.w2 * p[1] + n.bias;
  const out: [number, number][] = [];
  for (let i = 0; i < 4; i++) {
    const P = BOX[i], Q = BOX[(i + 1) % 4], fp = f(P), fq = f(Q);
    if (fp > 0) out.push(P);
    if ((fp > 0) !== (fq > 0) && fp !== fq) { const t = fp / (fp - fq); out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
  }
  return out.map((p) => `${S(p[0])},${T(p[1])}`).join(' ');
}

function boundary(n: Neuron): [number, number][] | null {
  if (!n.w1 && !n.w2) return null;
  const f = (p: [number, number]) => n.w1 * p[0] + n.w2 * p[1] + n.bias;
  const pts: [number, number][] = [];
  for (let i = 0; i < 4; i++) {
    const P = BOX[i], Q = BOX[(i + 1) % 4], fp = f(P), fq = f(Q);
    if (fp === 0) pts.push(P);
    else if (fp * fq < 0) { const t = fp / (fp - fq); pts.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
  }
  return pts.length >= 2 ? [pts[0], pts[1]] : null;
}

function lineText(n: Neuron): string {
  if (n.w2 !== 0) {
    const slope = -n.w1 / n.w2, cross = -n.bias / n.w2;
    return `line: y = ${num(slope, 2)}·x ${cross >= 0 ? '+' : '−'} ${num(Math.abs(cross), 2)}`;
  }
  if (n.w1 !== 0) return `line: x = ${num(-n.bias / n.w1, 2)} (straight up)`;
  return 'no line: both weights are 0';
}

function DialSlider({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="dl-dial">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={-2} max={2} step={0.1} value={value} onChange={(e) => onChange(Math.round(Number(e.target.value) * 10) / 10)} />
      <output htmlFor={id}>{fmt(value)}</output>
    </div>
  );
}

function LineLab() {
  const reduce = useReducedMotion();
  const [n, setN] = useState<Neuron>(PRESETS.AND);
  const [sw, setSw] = useState<[Bit, Bit]>([1, 1]);
  const [lesson, setLesson] = useState<LessonId>('and');
  const [teach, setTeach] = useState<TeachState>(START);
  const [last, setLast] = useState<StepResult | null>(null);
  const [running, setRunning] = useState(false);
  const done = teach.status === 'learned' || teach.status === 'stuck';

  function hand(next: Neuron) { setN(next); setTeach(START); setLast(null); setRunning(false); }
  function resetDials() { hand({ w1: 0, w2: 0, bias: 0 }); }
  function pickLesson(id: LessonId) { setLesson(id); setTeach(START); setLast(null); setRunning(false); }

  function doStep(cur: Neuron, t: TeachState): { n: Neuron; t: TeachState; r: StepResult } {
    const r = step(cur, lessonById(lesson), t);
    return { n: r.neuron, t: r.state, r };
  }

  const oneStep = useCallback(() => {
    const r = step(n, lessonById(lesson), teach);
    setN(r.neuron); setTeach(r.state);
    if (r.checked !== null) { setLast(r); setSw([...EXAMPLES[r.checked]] as [Bit, Bit]); }
    if (r.state.status === 'learned' || r.state.status === 'stuck') setRunning(false);
  }, [n, lesson, teach]);

  function run() {
    if (running) { setRunning(false); return; }
    if (done) return;
    if (reduce) {
      let cur = n, t = teach, lastR: StepResult | null = last;
      for (let g = 0; g < MAX_ROUNDS * 4 + 2 && t.status !== 'learned' && t.status !== 'stuck'; g++) {
        const r = doStep(cur, t); cur = r.n; t = r.t; if (r.r.checked !== null) lastR = r.r;
      }
      setN(cur); setTeach(t); setLast(lastR);
      return;
    }
    setRunning(true);
  }

  // "Run": one step at a time on a timer, slow at first so each check can be followed.
  useEffect(() => {
    if (!running || done) return;
    const id = window.setTimeout(oneStep, teach.round > 6 ? 60 : 380);
    return () => window.clearTimeout(id);
  }, [running, done, teach.round, oneStep]);

  const sum = total(n, sw[0], sw[1]);
  const line = boundary(n);
  const angle = Math.max(-4, Math.min(4, sum)) / 4 * 1.2;
  const nudges = teach.mistakes.reduce((a, b) => a + b, 0);
  const hi = last?.checked ?? -1;

  let status = 'Pick a lesson, press “Reset dials to 0”, then Run. Or press One step to watch each check.';
  if (teach.status === 'learned' && teach.round === 0) status = `The dials already do ${lesson.toUpperCase()}. Reset them to 0 to watch it learn.`;
  else if (teach.status === 'learned') status = `${lesson.toUpperCase()} learned in ${teach.round} ${teach.round === 1 ? 'round' : 'rounds'}, after ${nudges} ${nudges === 1 ? 'nudge' : 'nudges'}. Dials settled at ${fmt(n.w1)}, ${fmt(n.w2)}, ${fmt(n.bias)}.`;
  else if (teach.status === 'stuck') status = `Still wrong after ${MAX_ROUNDS} rounds (${nudges} nudges). No straight line can do XOR, so the dials never settle.`;
  else if (last && last.checked !== null && last.result) {
    const [a, b] = EXAMPLES[last.checked];
    const want = lessonById(lesson).answer(a, b);
    const got = (want - last.result.error) as Bit;
    status = `Round ${Math.max(1, teach.next === 0 ? teach.round - 1 : teach.round)}, corner (${a}, ${b}): wanted ${want}, got ${got}` +
      (last.result.error ? ' → wrong, dials nudged.' : ' → right, no change.') + ` Nudges so far: ${nudges}.`;
  }

  return (
    <Fig caption={<><b>Try it.</b> Start on AND: only the top-right corner fires (filled red). Press OR and only the bias changes, so the line keeps its tilt and slides down. Flip the switches to move the meter. The shaded side is where the neuron says yes. Then reset the dials to 0 and let it learn.</>}>
      <div className="dl-lab">
        <div className="dd-svg fit">
          <svg viewBox="0 0 340 340" role="img" aria-label={`The four switch settings and the dividing line. ${lineText(n)}.`}>
            <polygon points={region(n)} className="region" />
            {line && <line x1={S(line[0][0])} y1={T(line[0][1])} x2={S(line[1][0])} y2={T(line[1][1])} className="posline" />}
            <line x1="20" y1={T(0)} x2="320" y2={T(0)} className="ax" /><line x1={S(0)} y1="20" x2={S(0)} y2="320" className="ax" />
            <text x="312" y={T(0) - 8} className="ts">x</text><text x={S(0) + 8} y="32" className="ts">y</text>
            {EXAMPLES.map(([a, b], i) => {
              const on = n.w1 * a + n.w2 * b + n.bias > 0;
              return (
                <g key={i}>
                  <circle cx={S(a)} cy={T(b)} r={12} className={on ? 'ledf' : 'offf'} stroke={i === hi ? 'var(--neg)' : undefined} strokeWidth={i === hi ? 5 : undefined} />
                  <text x={S(a)} y={T(b) + (b ? -20 : 30)} textAnchor="middle" className="ts">({a}, {b})</text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="dl-controls">
          <DialSlider id="dl-w1" label="dial 1" value={n.w1} onChange={(v) => hand({ ...n, w1: v })} />
          <DialSlider id="dl-w2" label="dial 2" value={n.w2} onChange={(v) => hand({ ...n, w2: v })} />
          <DialSlider id="dl-b" label="bias" value={n.bias} onChange={(v) => hand({ ...n, bias: v })} />
          <div className="dl-eq">{lineText(n)}</div>
          <div className="dd-btns">{Object.keys(PRESETS).map((k) => <button key={k} type="button" className="dd-btn" onClick={() => hand(PRESETS[k])}>{k}</button>)}</div>
          <div className="dd-btns">
            {([0, 1] as const).map((i) => (
              <button key={i} type="button" className="dd-btn" aria-pressed={sw[i] === 1} onClick={() => setSw((s) => { const c = [...s] as [Bit, Bit]; c[i] = s[i] ? 0 : 1; return c; })}>
                switch {i + 1} = {sw[i]}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 220 128" style={{ maxWidth: 240 }} role="img" aria-label={`Meter reading ${fmt(sum)}`}>
            <path d="M20 112 A90 90 0 0 1 200 112" className="inkline" />
            <line x1="110" y1="112" x2="110" y2="22" stroke="var(--line)" strokeWidth="1" />
            <text x="14" y="126" className="tm">−4</text><text x="104" y="16" className="tm">0</text><text x="190" y="126" className="tm">+4</text>
            <line x1="110" y1="112" x2={110 + 82 * Math.sin(angle)} y2={112 - 82 * Math.cos(angle)} stroke="var(--led)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="110" cy="112" r="5" fill="var(--ink)" />
          </svg>
          <div className="dd-status">meter = {fmt(n.w1)}×{sw[0]} + {fmt(n.w2)}×{sw[1]} + ({fmt(n.bias)}) = {fmt(sum)} → {sum > 0 ? 'fires (1)' : 'off (0)'}</div>
        </div>
      </div>
      <div className="dl-teach">
        <div className="dd-btns" role="group" aria-label="What to teach">
          {(['and', 'or', 'xor'] as LessonId[]).map((id) => (
            <button key={id} type="button" className="dd-btn" aria-pressed={lesson === id} onClick={() => pickLesson(id)}>Teach {id.toUpperCase()}</button>
          ))}
        </div>
        <div className="dd-btns">
          <button type="button" className="dd-btn" onClick={oneStep} disabled={done || running}><Footprints size={16} /> One step</button>
          <button type="button" className="dd-btn primary" onClick={run} disabled={done}>{running ? <><Pause size={16} /> Pause</> : <><Play size={16} /> Run</>}</button>
          <button type="button" className="dd-btn" onClick={resetDials}><RotateCcw size={16} /> Reset dials to 0</button>
        </div>
        <div className="dd-status" aria-live="polite">{status}</div>
      </div>
    </Fig>
  );
}

/* ---------- 5. Step vs sigmoid ---------- */
function MiniPlot({ fns, label, dot }: { fns: { f: (x: number) => number; cls: string }[]; label: string; dot?: [number, number] }) {
  const W = 300, H = 190, L = 34, R = 10, Tp = 12, B = 26;
  const X = (x: number) => L + (x + 6) / 12 * (W - L - R);
  const Y = (y: number) => H - B - (y + 0.1) / 1.25 * (H - Tp - B);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <line x1={L} y1={Y(0)} x2={W - R} y2={Y(0)} className="ax" /><line x1={X(0)} y1={Tp} x2={X(0)} y2={H - B} className="ax" />
      <text x={L - 6} y={Y(1) + 4} textAnchor="end" className="ts">1</text><text x={L - 6} y={Y(0.25) + 4} textAnchor="end" className="ts">0.25</text>
      <text x={X(-6)} y={H - 8} textAnchor="middle" className="ts">−6</text><text x={X(6)} y={H - 8} textAnchor="middle" className="ts">6</text>
      {fns.map((fn, i) => {
        let d = '';
        for (let k = 0; k <= 240; k++) { const x = -6 + 12 * k / 240; d += `${k ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(fn.f(x)).toFixed(1)}`; }
        return <path key={i} d={d} className={fn.cls} />;
      })}
      {dot && <circle cx={X(dot[0])} cy={Y(dot[1])} r={4} className="negfill" />}
    </svg>
  );
}

/* ---------- 5. Backprop picture with real numbers ---------- */
function BackpropFigure() {
  const r = backpropExample();
  return (
    <div className="dd-svg">
      <svg viewBox="0 0 720 300" role="img" aria-label={`A 2-2-1 network. Forward: h1 ${num(r.h[0], 4)}, h2 ${num(r.h[1], 4)}, output ${num(r.o, 4)}, target 0.9. Backward blame: output ${num(r.dOut, 5)}, h1 ${num(r.dHidden[0], 5)}, h2 ${num(r.dHidden[1], 5)}.`}>
        <defs>
          <marker id="dd-ab" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--pos)" /></marker>
          <marker id="dd-ao" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--neg)" /></marker>
        </defs>
        <circle cx="90" cy="90" r="30" className="box" /><text x="90" y="86" textAnchor="middle" className="t">input 1</text><text x="90" y="104" textAnchor="middle" className="tm">1</text>
        <circle cx="90" cy="210" r="30" className="box" /><text x="90" y="206" textAnchor="middle" className="t">input 2</text><text x="90" y="224" textAnchor="middle" className="tm">0</text>
        <circle cx="340" cy="90" r="34" className="boxp" /><text x="340" y="86" textAnchor="middle" className="t">h₁</text><text x="340" y="104" textAnchor="middle" className="tm">{num(r.h[0], 4)}</text>
        <circle cx="340" cy="210" r="34" className="boxp" /><text x="340" y="206" textAnchor="middle" className="t">h₂</text><text x="340" y="224" textAnchor="middle" className="tm">{num(r.h[1], 4)}</text>
        <circle cx="580" cy="150" r="36" className="boxp" /><text x="580" y="146" textAnchor="middle" className="t">output</text><text x="580" y="164" textAnchor="middle" className="tm">{num(r.o, 4)}</text>
        <text x="630" y="112" className="ts">target 0.9</text>
        <path d="M120 90 H302 M120 210 H302 M118 100 L308 196 M118 200 L308 104" className="posline" style={{ strokeWidth: 1.6 }} markerEnd="url(#dd-ab)" />
        <path d="M374 98 L542 140 M374 202 L542 160" className="posline" style={{ strokeWidth: 1.6 }} markerEnd="url(#dd-ab)" />
        <path d="M548 186 C500 250 430 250 372 230" className="negline dash" markerEnd="url(#dd-ao)" />
        <path d="M548 116 C500 50 430 50 372 72" className="negline dash" markerEnd="url(#dd-ao)" />
        <text x="580" y="210" textAnchor="middle" className="tm" style={{ fill: 'var(--neg)' }}>blame {num(r.dOut, 5)}</text>
        <text x="440" y="40" textAnchor="middle" className="tm" style={{ fill: 'var(--neg)' }}>blame {num(r.dHidden[0], 5)}</text>
        <text x="440" y="270" textAnchor="middle" className="tm" style={{ fill: 'var(--neg)' }}>blame {num(r.dHidden[1], 5)}</text>
        <text x="210" y="290" textAnchor="middle" className="ts">blue = forward pass (the answer)</text>
        <text x="520" y="290" textAnchor="middle" className="ts">orange = backward pass (the blame)</text>
      </svg>
    </div>
  );
}

/* ---------- 6. Model sizes on a log scale ---------- */
function SizeChart() {
  const L = 230, R = 20, Tp = 16, row = 34, W = 720;
  const X = (v: number) => L + (Math.log10(v) - 4) / 8 * (W - L - R);
  const bottom = Tp + MODEL_SIZES.length * row;
  const ticks: [number, string][] = [[1e4, '10 thousand'], [1e6, '1 million'], [1e8, '100 million'], [1e10, '10 billion'], [1e12, '1 trillion']];
  return (
    <div className="dd-svg">
      <svg viewBox={`0 0 ${W} ${bottom + 50}`} role="img" aria-label={`Model sizes on a log scale: ${MODEL_SIZES.map((m) => `${m.name} ${m.label}`).join('; ')}.`}>
        {ticks.map(([v, t]) => (
          <g key={t}>
            <line x1={X(v)} y1={Tp - 4} x2={X(v)} y2={bottom} className="grid" />
            <text x={X(v)} y={bottom + 18} textAnchor="middle" className="ts">{t}</text>
          </g>
        ))}
        {MODEL_SIZES.map((m, i) => {
          const y = Tp + i * row;
          return (
            <g key={m.name}>
              <text x={L - 10} y={y + 18} textAnchor="end" className="t">{m.name}</text>
              <rect x={L} y={y + 5} width={Math.max(4, X(m.value) - L)} height={18} rx={3} className={i === 0 ? 'negfill' : 'posfill'} opacity={i === 0 ? 1 : 0.8} />
              <text x={X(m.value) + 6} y={y + 18} className="tm">{m.label}</text>
            </g>
          );
        })}
        <text x={(L + W) / 2} y={bottom + 40} textAnchor="middle" className="ts">number of weights and biases (each grid step is 100 times more)</text>
      </svg>
    </div>
  );
}

/* ---------- 7. The digit network ---------- */
const NET_COLS = [{ x: 90, n: 12, lab: '784 pixels', sub: '28 × 28 picture' }, { x: 290, n: 16, lab: '16 neurons', sub: 'hidden layer 1' }, { x: 470, n: 16, lab: '16 neurons', sub: 'hidden layer 2' }, { x: 640, n: 10, lab: '10 outputs', sub: 'digits 0 to 9' }];
const NET_POS = NET_COLS.map((c) => Array.from({ length: c.n }, (_, i) => 24 + (i * 270) / (c.n - 1)));
/** A fixed sample of the connections (the same every time), coloured positive or negative. */
const NET_LINES = (() => {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lines: { x1: number; y1: number; x2: number; y2: number; cls: string }[] = [];
  for (let k = 0; k < 3; k++) for (const ya of NET_POS[k]) for (const yb of NET_POS[k + 1]) if (rnd() < 0.55) lines.push({ x1: NET_COLS[k].x, y1: ya, x2: NET_COLS[k + 1].x, y2: yb, cls: rnd() < 0.55 ? 'posline' : 'negline' });
  return lines;
})();

function MnistNet() {
  const cols = NET_COLS, pos = NET_POS, lines = NET_LINES;
  return (
    <div className="dd-svg">
      <svg viewBox="0 0 720 360" role="img" aria-label="A network of 784 pixel inputs, two hidden layers of 16 neurons and 10 outputs, with 12,544, 256 and 160 weights between the layers">
        <g>{lines.map((l, i) => <line key={i} {...l} className={l.cls} style={{ strokeWidth: 0.7, opacity: 0.35 }} />)}</g>
        {cols.map((c, k) => (
          <g key={k}>
            {pos[k].map((y, i) => (k === 0 && i === 6
              ? <text key={i} x={c.x} y={y + 5} textAnchor="middle" className="t">⋮</text>
              : <circle key={i} cx={c.x} cy={y} r={k === 0 ? 6 : 7} className="box" />))}
            <text x={c.x} y={322} textAnchor="middle" className="t" style={{ fontWeight: 600 }}>{c.lab}</text>
            <text x={c.x} y={340} textAnchor="middle" className="ts">{c.sub}</text>
          </g>
        ))}
        {[['784 × 16 = 12,544', 190], ['16 × 16 = 256', 380], ['16 × 10 = 160', 555]].map(([t, x]) => <text key={t} x={x} y={14} textAnchor="middle" className="tm">{t}</text>)}
      </svg>
    </div>
  );
}

const COLAB_SCRIPT = `import numpy as np, matplotlib.pyplot as plt, keras
from keras import layers

(x_tr, y_tr), (x_te, y_te) = keras.datasets.mnist.load_data()      # 60000 / 10000, 28x28
x_tr = x_tr.reshape(-1, 784).astype("float32") / 255
x_te = x_te.reshape(-1, 784).astype("float32") / 255

model = keras.Sequential([
    keras.Input(shape=(784,)),
    layers.Dense(16, activation="sigmoid", name="hidden1"),
    layers.Dense(16, activation="sigmoid", name="hidden2"),
    layers.Dense(10, activation="softmax", name="output"),
])
print("count_params =", model.count_params())                       # 13002

W0 = model.get_layer("hidden1").get_weights()[0].copy()            # random start
model.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])
hist = model.fit(x_tr, y_tr, epochs=10, batch_size=32, validation_data=(x_te, y_te), verbose=2)

W1 = model.get_layer("hidden1").get_weights()[0]                   # after training
fig, ax = plt.subplots(4, 8, figsize=(12, 6.5))
for i in range(16):
    for col, W, tag in ((0, W0, "before"), (1, W1, "after")):
        a = ax[i // 4, (i % 4) * 2 + col]; m = np.abs(W[:, i]).max()
        a.imshow(W[:, i].reshape(28, 28), cmap="bwr", vmin=-m, vmax=m)   # red +, blue -
        a.set_title(f"n{i} {tag}", fontsize=7); a.axis("off")
plt.tight_layout(); plt.show()

fig, (a1, a2) = plt.subplots(1, 2, figsize=(10, 3.5))
a1.plot(hist.history["loss"], label="train"); a1.plot(hist.history["val_loss"], label="test"); a1.set_title("Loss"); a1.legend()
a2.plot(hist.history["accuracy"], label="train"); a2.plot(hist.history["val_accuracy"], label="test"); a2.set_title("Accuracy"); a2.legend()
plt.show()`;

export default function PerceptronToBackpropPost({ onNav }: { onNav: (p: string) => void }) {
  const r = backpropExample();
  const p = countParameters(MNIST_LAYERS);
  const s = BACKPROP_START;
  return (
    <>
      <style>{DD_CSS + LAB_CSS}</style>
      <PathBar current={PAGE} onNav={onNav} />
      <div style={{ padding: '36px 1.25rem 20px' }}>
        <div className="dd">
          <p className="dd-lede">
            How a board of switches, dials and one meter grew into the AI on your laptop. This is part 1 of 2, for anyone who has played with the{' '}
            <a {...pageLink('neuron-lab', onNav)} className="dd-link">Neuron Lab</a> and wants to see what happens next. Every idea has a picture, the maths stays hidden until you ask for it,
            and dotted words like <Term k="weight">weight</Term> show their meaning when you tap them.
          </p>

          <H2 id="board" n={1}>The board: switches, dials and a meter</H2>
          <p>
            A <Term k="perceptron">perceptron</Term> is a weighted vote. Each switch is an <Term k="input">input</Term>: off is 0, on is 1. Each dial is a <Term k="weight">weight</Term>: it says how hard that switch pushes the meter, and in which direction.
            One extra dial, the <Term k="bias">bias</Term>, pushes the meter whatever the switches do. The meter adds everything up. If the needle ends right of zero, the perceptron “fires”: it says yes.
          </p>
          <Fig caption={<><b>How the parts match the maths.</b> Switch = input. Dial = weight. Bias dial = bias. Meter = the total. The drawing follows the kind of board shown in Welch Labs’ perceptron video; the wiring is our own interpretation. Rosenblatt’s real Mark I Perceptron (shown to the public in 1960) had 400 light sensors, and its weights were dials (potentiometers) turned by small electric motors.</>}>
            <Board />
          </Fig>
          <InWords>multiply each switch (0 or 1) by its dial, add the bias, and fire if the total is above zero.</InWords>
          <ShowMaths>
            <Formula>total = w₁·x + w₂·y + b<br />output = 1 if total &gt; 0, otherwise 0</Formula>
            x and y are the switches, w₁ and w₂ the dials, b the bias.
          </ShowMaths>

          <H2 id="line" n={2}>Turn the dials, watch the line move</H2>
          <p>
            Each switch setting is a point on a graph: (1, 1) is top right, (0, 0) is bottom left. The straight line is every place where the meter reads exactly zero.
            The two weight dials set its tilt; the bias dial slides it up or down without tilting it. Everything on the shaded side fires.
          </p>
          <ShowMaths>
            <Formula>w₁·x + w₂·y + b = 0  →  y = −(w₁ / w₂)·x − b / w₂</Formula>
            The tilt (slope) is −w₁/w₂ and the line crosses the y axis at −b/w₂. When w₂ is 0 the line stands straight up at x = −b/w₁.
          </ShowMaths>
          <LineLab />

          <H2 id="learning" n={3}>Learning: the dials turn themselves</H2>
          <p>
            Rosenblatt’s rule only touches the dials when the answer is wrong. Then each dial moves a little towards the right answer: up if it should have said yes, down if it should have said no.
            The bias learns the same way, as a dial on a switch that is always on. A switch that was off played no part, so its dial stays put.
          </p>
          <p>
            Press <b>Teach AND</b>, <b>Reset dials to 0</b>, then <b>Run</b> on the board above. With nudges of 0.1 (the Neuron Lab’s <Term k="learning-rate">learning rate</Term>), AND is learned in 5 <Term k="round">rounds</Term> after 10 nudges, exactly like the worked example in{' '}
            <a {...pageLink('neuron-learn', onNav)} className="dd-link">How AI learns</a>. XOR never settles, however long it runs. In 1962 Albert Novikoff proved that whenever a straight line can split the yes and no corners, the nudges always stop after a limited number.
          </p>
          <ShowMaths>
            <Formula>w ← w + r · (t − f(x)) · x</Formula>
            t is the right answer, f(x) the neuron’s answer and r the step size (0.1 here). If they match, the bracket is 0 and nothing moves.
          </ShowMaths>

          <H2 id="xor" n={4}>XOR: one line can’t do it, two lines can</H2>
          <p>
            <Term k="xor">XOR</Term> fires when exactly one switch is on. Those two corners sit on one diagonal and the “off” corners on the other, so no single straight line separates them.
            Marvin Minsky and Seymour Papert made this limit rigorous in their 1969 book <i>Perceptrons</i>. The fix is a second layer: two neurons each draw a line, and a third keeps only the band between them.
          </p>
          <Fig caption={<><b>Left:</b> the two “on” corners fit in the band between the lines x + y = 0.5 and x + y = 1.5. <b>Right:</b> neuron A (OR) and neuron B (NAND) each draw one of those lines, and the output neuron (AND) fires only when both agree. The 1986 authors put the real problem clearly: a solution always exists with enough <Term k="hidden-layer">hidden</Term> neurons, so the obstacle was <b>learning</b> their dials, not drawing them.</>}>
            <div className="dd-two" style={{ alignItems: 'center' }}>
              <DotsSquare lesson="xor" lines={[0.5, 1.5]} />
              <XorNetwork />
            </div>
          </Fig>

          <H2 id="backprop" n={5}>Why the on/off switch blocks learning, and how 1986 fixed it</H2>
          <p>
            To learn a hidden dial, you need to know how much a small turn changes the error. That is the <Term k="slope">slope</Term>. An on/off <Term k="step">step</Term> is flat everywhere except the jump, so its slope is zero:
            the hidden dials get no signal at all. David Rumelhart, Geoffrey Hinton and Ronald Williams swapped the step for a smooth S-curve, the <Term k="sigmoid">sigmoid</Term>, whose slope is never zero.
          </p>
          <Fig caption={<><b>Solid</b> = the neuron’s answer. <b>Dashed orange</b> = its slope. The step’s slope is 0 everywhere (and has no proper value at the jump). The sigmoid’s slope is biggest, 0.25, in the middle, so undecided neurons learn fastest.</>}>
            <div className="dd-two">
              <div><MiniPlot label="Step function: its slope is zero" fns={[{ f: (x) => (x >= 0 ? 1 : 0), cls: 'posline' }, { f: () => 0, cls: 'negline dash' }]} /><p className="dd-note" style={{ textAlign: 'center', margin: 0 }}>Step: no slope to learn from</p></div>
              <div><MiniPlot label="Sigmoid: its slope peaks at 0.25" dot={[0, 0.25]} fns={[{ f: sigmoid, cls: 'posline' }, { f: (x) => sigmoid(x) * (1 - sigmoid(x)), cls: 'negline dash' }]} /><p className="dd-note" style={{ textAlign: 'center', margin: 0 }}>Sigmoid: a soft switch with a slope</p></div>
            </div>
          </Fig>
          <ShowMaths>
            <Formula>o = 1 / (1 + e^(−total))      slope = o · (1 − o)</Formula>
          </ShowMaths>

          <h3>Backpropagation: blame flows backwards</h3>
          <p>
            Run the network forward to get an answer. Compare it with the target. Then send the error backwards: each neuron’s share of the blame is worked out from the neurons it feeds.
            Every dial then changes by <b>learning rate × blame at the receiving end × signal from the sending end</b>. That is <Term k="backprop">backpropagation</Term>.
          </p>
          <Fig caption={<><b>One real update, worked out by the same code the page runs.</b> Input (1, 0), target 0.9, learning rate {s.rate}. Starting dials: into h₁ the weight plus bias add up to {s.hiddenTotals[0]}, into h₂ to {s.hiddenTotals[1]} (Input 2 is 0, so its weights add nothing); output weights {s.outWeights[0]} and {num(s.outWeights[1], 1)}, output bias {s.outBias}. Forward: the output is {num(r.o, 4)} and the error ½(target − output)² is {num(r.error, 5)}. After one update, biases included, the output rises to {num(r.oAfter, 4)} and the error falls to <b>{num(r.errorAfter, 5)}</b>. The dials fed by Input 2 don’t move, because it sends no signal.</>}>
            <BackpropFigure />
          </Fig>
          <ShowMaths>
            <Formula>change in a dial = η · δ(receiving) · signal(sending)<br />δ(output) = (t − o) · o · (1 − o)<br />δ(hidden) = o · (1 − o) · Σ δ(next) · w(to next)</Formula>
            η is the learning rate and δ the blame. A hidden neuron’s blame is the blame of the neurons it feeds, weighted by the dials between them.
          </ShowMaths>
          <p>
            In their 1986 chapter, a small network learned XOR in about 558 sweeps through the four patterns, and in hundreds of runs got stuck only about twice. The authors wrote that they believed they had “answered Minsky and Papert’s challenge”.
          </p>

          <H2 id="relay" n={6}>1986 to your laptop: same rule, far more dials</H2>
          <p>No single team made the jump. It was a relay over 30 years. The learning rule stayed the same; the wiring, the activations, the data and the hardware changed.</p>
          <div className="dd-table-wrap">
            <table className="dd-table">
              <thead><tr><th>Year</th><th>What happened</th><th>Why it mattered</th></tr></thead>
              <tbody>
                <tr><td className="num">1986</td><td>Backpropagation (Rumelhart, Hinton, Williams)</td><td>Hidden layers can learn</td></tr>
                <tr><td className="num">1989</td><td>Yann LeCun’s network reads postcode digits at Bell Labs</td><td>Backprop works on real pictures</td></tr>
                <tr><td className="num">1994</td><td><Term k="mnist">MNIST</Term> made: 60,000 training + 10,000 test digits (described in a 1998 paper)</td><td>The dataset Joe trained on, and a shared benchmark</td></tr>
                <tr><td className="num">1997</td><td>LSTM memory cells</td><td>Blame no longer fades over long sequences</td></tr>
                <tr><td className="num">2010–11</td><td><Term k="relu">ReLU</Term> comes back</td><td>Slope is 1 when active, so deep networks keep learning</td></tr>
                <tr><td className="num">2012</td><td>AlexNet: 60 million weights on 2 gaming <Term k="gpu">GPUs</Term></td><td>Graphics cards make big networks practical</td></tr>
                <tr><td className="num">2013</td><td>word2vec</td><td>Words become lists of numbers</td></tr>
                <tr><td className="num">2014</td><td>Attention for translation (Bahdanau and others)</td><td>The model looks back at the right words</td></tr>
                <tr><td className="num">2017</td><td>The Transformer (part 2)</td><td>Attention only, fully parallel</td></tr>
                <tr><td className="num">today</td><td>llama.cpp and Ollama run 4-bit open models</td><td>Billions of dials fit in laptop memory</td></tr>
              </tbody>
            </table>
          </div>
          <Fig caption={<><b>Each grid step is 100 times more dials.</b> The small digit network has 13,002 <Term k="parameter">parameters</Term>. An 8-billion-weight model is about 615,000 times bigger, yet Ollama’s 4-bit download of Llama 3.1 8B is about 4.9 GB, because each weight is squeezed into about half a byte.</>}>
            <SizeChart />
          </Fig>

          <H2 id="digits" n={7}>Watch 13,002 dials learn</H2>
          <p>
            The network from 3Blue1Brown’s videos reads a 28 × 28 picture (784 pixels), passes it through two layers of 16 neurons, and lights one of 10 outputs.
            Each neuron is section 1’s perceptron again, with 784 switches instead of two.
          </p>
          <Fig caption={<>Every pixel connects to every first-layer neuron, and so on down the line, plus one bias per neuron: {p.weights.toLocaleString('en-GB')} weights + {p.biases} biases = <b>{p.total.toLocaleString('en-GB')}</b>.</>}>
            <MnistNet />
          </Fig>
          <p>
            Training means <Term k="gradient-descent">gradient descent</Term>: measure the average <Term k="loss">loss</Term> over the training pictures, use backprop to find which way to turn all 13,002 dials to lower it, turn each a little, and repeat.
          </p>
          <Fig caption={<><b>The dials, before and after.</b> Each small square is one hidden neuron’s 784 weights laid out as a 28 × 28 picture (red = positive, blue = negative). Before training: random speckle. After: smooth blobs and strokes, the patterns each neuron learned to look for. The borders stay pale because 67 of the 784 pixels are blank in every training picture, so their dials get no blame and never move.</>}>
            <img src={`${import.meta.env.BASE_URL}learn/mnist-weights.png`} width={1080} height={585} loading="lazy"
              alt="The first-layer weights of the 16 hidden neurons as 28 by 28 pictures: random speckle before training, smooth stroke-like blobs after" />
          </Fig>
          <Fig caption={<><b>Measured on Joe’s own run</b> (TensorFlow on a CPU, 3 December 2026): test accuracy went from 88.79% after the first round to <b>94.55%</b> after ten, and test loss fell from 0.530 to 0.187. Each round took about 3 to 5 seconds.</>}>
            <img src={`${import.meta.env.BASE_URL}learn/mnist-curves.png`} width={900} height={315} loading="lazy"
              alt="Loss falling and accuracy rising over 10 rounds of training, for the training and test pictures" />
          </Fig>
          <h3>Three windows to watch learning live</h3>
          <div className="dd-table-wrap">
            <table className="dd-table">
              <tbody>
                <tr><td><Ext href="https://www.3blue1brown.com/lessons/gradient-descent">3Blue1Brown, chapter 2</Ext></td><td>The same 784–16–16–10 network animated, then gradient descent and <Ext href="https://www.3blue1brown.com/lessons/backpropagation">backprop</Ext></td></tr>
                <tr><td><Ext href="https://playground.tensorflow.org/">TensorFlow Playground</Ext></td><td>Weights drawn as lines (thicker = bigger). Pick the four-squares dataset and keep only X1 and X2: with no hidden layer it fails XOR; with one hidden layer of 2 to 4 neurons it solves it.</td></tr>
                <tr><td><Ext href="https://inf-schule.de/assets/thirdparty/nn_vis/">Adam Harley’s visualiser</Ext></td><td>Draw a digit and watch every neuron light up, in 2D and 3D</td></tr>
              </tbody>
            </table>
          </div>
          <h3>Try it yourself in Google Colab</h3>
          <p>This is the script that made the two pictures above. Open a new notebook at <Ext href="https://colab.research.google.com/">colab.research.google.com</Ext>, paste it in and press run. It takes about a minute.</p>
          <CopyBlock code={COLAB_SCRIPT} label="Copy the script" />

          <h3 style={{ marginTop: '2.4rem' }}>Sources</h3>
          <ul className="dd-sources">
            <li>Welch Labs, <Ext href="https://www.youtube.com/watch?v=l-9ALe3U-Fg">“ChatGPT is made from 100 million of these [The Perceptron]”</Ext> (2025)</li>
            <li><Ext href="https://en.wikipedia.org/wiki/Perceptron">Perceptron</Ext> (Mark I hardware, learning rule, Novikoff) · <Ext href="https://www.cs.cornell.edu/courses/cs4780/2018fa/lectures/lecturenote03.html">Cornell CS4780 notes</Ext></li>
            <li>Rumelhart, Hinton &amp; Williams (1986), <Ext href="https://link.springer.com/article/10.1038/323533a0">Nature 323</Ext>, and <i>Parallel Distributed Processing</i> vol. 1, chapter 8</li>
            <li>3Blue1Brown: <Ext href="https://www.3blue1brown.com/lessons/gradient-descent">gradient descent</Ext> · <Ext href="https://www.3blue1brown.com/lessons/neural-network-analysis">analysing the network</Ext></li>
            <li><Ext href="https://en.wikipedia.org/wiki/AlexNet">AlexNet</Ext> · <Ext href="https://en.wikipedia.org/wiki/LeNet">LeNet and MNIST</Ext> · <Ext href="https://ollama.com/library/llama3.1">Ollama Llama 3.1</Ext> · <Ext href="https://github.com/ggml-org/llama.cpp">llama.cpp</Ext></li>
          </ul>
        </div>
      </div>
      <div style={{ background: '#f8fafc', paddingTop: 32 }}><QuickCheck id={PAGE} /></div>
      <NextStep current={PAGE} onNav={onNav} />
      <GlossarySheet />
    </>
  );
}

const LAB_CSS = `
.dl-lab { display: grid; grid-template-columns: minmax(0, 340px) minmax(0, 1fr); gap: 1.1rem; align-items: start; }
@media (max-width: 720px) { .dl-lab { grid-template-columns: 1fr; } }
.dl-controls { display: grid; gap: 0.7rem; }
.dl-dial { display: grid; grid-template-columns: 64px 1fr 48px; align-items: center; gap: 0.6rem; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 0.88rem; }
.dl-dial input { width: 100%; height: 32px; accent-color: #0d9488; touch-action: pan-y; }
.dl-dial output { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
.dl-eq { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 0.9rem; font-weight: 600; }
.dl-teach { display: grid; gap: 0.6rem; border-top: 1px solid #e2e8f0; padding-top: 0.9rem; }
`;
