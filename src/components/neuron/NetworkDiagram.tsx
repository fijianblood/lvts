import type { KeyboardEvent } from 'react';
import type { Bit } from '../../lib/perceptron';
import { forward, type Net } from '../../lib/network';

// The network drawing for the Neuron Lab's 2, 3 and 4 layer modes: two input boxes,
// columns of neurons, and the answer box. Each neuron glows brighter the closer its
// number is to 1. Lines follow the same colours as the one-neuron drawing: blue is a
// positive weight, red a negative one, thicker is stronger. Lines from an input of 0
// are faded, because 0 × any weight adds nothing.

const BLUE = '#2563eb';
const RED = '#dc2626';
const INK = '#0f172a';

const W = 600;
const H = 320;
const IN_X = 50;
const IN_Y = [100, 220];
const BOX = 60;
const OUT_X = 556;
const FIRST = 168;
const LAST = 452;
const R_HIDDEN = 21;
const R_OUT = 30;

interface Pt { x: number; y: number }

/** Where each neuron sits: one column per layer, the output neuron alone in the last. */
function layout(sizes: number[]): Pt[][] {
  const layers = sizes.length - 1;
  const cols: Pt[][] = [IN_Y.map((y) => ({ x: IN_X, y }))];
  for (let l = 1; l <= layers; l++) {
    const x = layers === 1 ? LAST : FIRST + ((LAST - FIRST) * (l - 1)) / (layers - 1);
    const n = sizes[l];
    const gap = n > 1 ? Math.min(74, 222 / (n - 1)) : 0;
    cols.push(Array.from({ length: n }, (_, j) => ({ x, y: H / 2 + (j - (n - 1) / 2) * gap })));
  }
  return cols;
}

/** White at 0, bright yellow at 1. */
function glow(v: number): string {
  const t = Math.max(0, Math.min(1, v));
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return `rgb(${mix(255, 253)},${mix(255, 224)},${mix(255, 71)})`;
}

const two = (v: number) => v.toFixed(2);

export interface NetworkDiagramProps {
  net: Net;
  inputs: [Bit, Bit];
  onToggle: (i: 0 | 1) => void;
}

export default function NetworkDiagram({ net, inputs, onToggle }: NetworkDiagramProps) {
  const a = forward(net, inputs[0], inputs[1]);
  const cols = layout(net.sizes);
  const layers = net.sizes.length - 1;
  const out = a[layers][0];
  const yes = out > 0.5;

  function keyToggle(e: KeyboardEvent, i: 0 | 1) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(i); }
  }

  const radius = (l: number) => (l === layers ? R_OUT : R_HIDDEN);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="group" aria-labelledby="nl-net-title"
      style={{ display: 'block', maxWidth: 620, margin: '0 auto', fontFamily: "'Space Grotesk',system-ui,sans-serif", overflow: 'visible' }}>
      <title id="nl-net-title">
        {`Network with ${layers} layers. Input 1 is ${inputs[0]}, Input 2 is ${inputs[1]}. `
          + a.slice(1, -1).map((col, i) => `Layer ${i + 1} neurons: ${col.map(two).join(', ')}.`).join(' ')
          + ` Output neuron ${two(out)}, so the answer is ${yes ? '1, yes' : '0, no'}.`}
      </title>

      {/* Connections: one line for every weight */}
      {net.w.map((m, l) => m.map((row, j) => row.map((w, i) => {
        const from = cols[l][i];
        const to = cols[l + 1][j];
        const fromEdge = l === 0 ? from.x + BOX / 2 + 2 : from.x + radius(l);
        const toEdge = to.x - radius(l + 1) - 2;
        const strength = Math.min(4, Math.abs(w)) / 4;
        const faded = l === 0 && inputs[i] === 0;
        return (
          <line key={`${l}-${j}-${i}`} x1={fromEdge} y1={from.y} x2={toEdge} y2={to.y}
            stroke={w >= 0 ? BLUE : RED} strokeWidth={0.8 + strength * 4.5} strokeLinecap="round"
            opacity={(0.2 + strength * 0.65) * (faded ? 0.3 : 1)} className="nl-anim" />
        );
      })))}

      {/* Layer names */}
      {cols.slice(1).map((col, i) => (
        <text key={`name-${i}`} x={col[0].x} y={14} textAnchor="middle" fontSize={14} fontWeight={700} fill="#64748b">
          {i + 1 === layers ? 'Output' : `Layer ${i + 1}`}
        </text>
      ))}

      {/* Neurons: brighter = closer to 1 */}
      {cols.slice(1).map((col, i) => col.map((p, j) => {
        const v = a[i + 1][j];
        const r = radius(i + 1);
        return (
          <g key={`n-${i}-${j}`}>
            <circle cx={p.x} cy={p.y} r={r} fill={glow(v)} stroke={v > 0.5 ? '#d97706' : '#cbd5e1'} strokeWidth={i + 1 === layers ? 4 : 2.5} className="nl-anim" />
            <text x={p.x} y={p.y + (i + 1 === layers ? 6 : 5)} textAnchor="middle" fontSize={i + 1 === layers ? 17 : 13} fontWeight={800} fill={INK}>{two(v)}</text>
          </g>
        );
      }))}

      {/* Input boxes: tap to switch between 0 and 1 */}
      {cols[0].map((p, i) => {
        const on = inputs[i] === 1;
        const idx = i as 0 | 1;
        return (
          <g key={`in-${i}`} role="button" tabIndex={0} aria-pressed={on} aria-label={`Input ${i + 1} is ${inputs[i]}. Tap to switch.`}
            onClick={() => onToggle(idx)} onKeyDown={(e) => keyToggle(e, idx)} className="nl-input-node" style={{ cursor: 'pointer' }}>
            <text x={p.x} y={i === 0 ? p.y - BOX / 2 - 10 : p.y + BOX / 2 + 22} textAnchor="middle" fontSize={17} fontWeight={700} fill="#334155">Input {i + 1}</text>
            <rect x={p.x - BOX / 2} y={p.y - BOX / 2} width={BOX} height={BOX} rx={14}
              fill={on ? INK : '#fff'} stroke={on ? INK : '#cbd5e1'} strokeWidth={3} className="nl-node-box" />
            <text x={p.x} y={p.y + 12} textAnchor="middle" fontSize={34} fontWeight={800} fill={on ? '#fff' : '#94a3b8'}>{inputs[i]}</text>
          </g>
        );
      })}

      {/* The answer */}
      <line x1={LAST + R_OUT + 4} y1={H / 2} x2={OUT_X - 30 - 8} y2={H / 2} stroke={yes ? '#f59e0b' : '#94a3b8'} strokeWidth={5} strokeLinecap="round" className="nl-anim" />
      <text x={OUT_X} y={H / 2 - 40} textAnchor="middle" fontSize={15} fontWeight={700} fill="#334155">Answer</text>
      <rect x={OUT_X - 30} y={H / 2 - 30} width={60} height={60} rx={14}
        fill={yes ? '#fde047' : '#fff'} stroke={yes ? '#d97706' : '#cbd5e1'} strokeWidth={3} className="nl-anim" />
      <text x={OUT_X} y={H / 2 + 12} textAnchor="middle" fontSize={34} fontWeight={800} fill={yes ? INK : '#94a3b8'}>{yes ? 1 : 0}</text>
      <text x={OUT_X} y={H / 2 + 54} textAnchor="middle" fontSize={17} fontWeight={800} fill={yes ? '#b45309' : '#64748b'}>{yes ? 'yes' : 'no'}</text>
    </svg>
  );
}
