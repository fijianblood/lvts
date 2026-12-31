import { useEffect, useReducer, type ReactNode } from 'react';
import { Brain, Check, Footprints, Layers, Pause, Play, Shuffle, Sparkles, X } from 'lucide-react';
import NetworkDiagram from './NetworkDiagram';
import { EXAMPLES, lessonById, type Bit, type LessonId } from '../../lib/perceptron';
import {
  NET_MAX_ROUNDS, NET_START, SHAPES, countNumbers, freshNet, netGuess, netSteps, output,
  type LayerCount, type Net, type NetTeachState,
} from '../../lib/network';

// The Neuron Lab's 2, 3 and 4 layer modes: the same lessons as the single neuron, but
// taught to a small network with backpropagation. It uses the Neuron Lab page's styles
// (the nl-* classes). The maths lives in src/lib/network.ts (tested in tests/site/network.test.ts).

const ACCENT = '#0d9488';
const MUTED = '#64748b';

interface State {
  net: Net;
  inputs: [Bit, Bit];
  lesson: LessonId;
  teach: NetTeachState;
  running: boolean;
}

type Action =
  | { type: 'toggle'; i: 0 | 1 }
  | { type: 'setInputs'; inputs: [Bit, Bit] }
  | { type: 'lesson'; id: LessonId }
  | { type: 'randomise' }
  | { type: 'step'; rounds: number }
  | { type: 'run' }
  | { type: 'pause' };

const finished = (t: NetTeachState) => t.status === 'learned' || t.status === 'stuck';

function makeReducer(layers: LayerCount) {
  return function reducer(s: State, a: Action): State {
    switch (a.type) {
      case 'toggle': {
        const inputs: [Bit, Bit] = [...s.inputs];
        inputs[a.i] = inputs[a.i] ? 0 : 1;
        return { ...s, inputs };
      }
      case 'setInputs': return { ...s, inputs: a.inputs };
      case 'lesson': return { ...s, lesson: a.id, net: freshNet(layers, lessonById(a.id)), teach: NET_START, running: false };
      case 'randomise': return { ...s, net: freshNet(layers, lessonById(s.lesson)), teach: NET_START, running: false };
      case 'step': {
        const r = netSteps(s.net, lessonById(s.lesson), s.teach, a.rounds);
        return { ...s, net: r.net, teach: r.state, running: s.running && !finished(r.state) };
      }
      case 'run': return finished(s.teach) ? s : { ...s, running: true };
      case 'pause': return { ...s, running: false };
    }
  };
}

/** Slow at first so visitors can follow, then many rounds at a time. */
function pace(round: number): { delay: number; rounds: number } {
  if (round < 3) return { delay: 500, rounds: 1 };
  if (round < 20) return { delay: 120, rounds: 1 };
  if (round < 100) return { delay: 50, rounds: 3 };
  return { delay: 40, rounds: 15 };
}

function Card({ title, icon, children, className = '' }: { title: string; icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`nl-card ${className}`} aria-label={title}>
      <h2 className="nl-card-title">{icon}{title}</h2>
      {children}
    </section>
  );
}

/** The error after each round as a falling line. */
function ErrorChart({ errors }: { errors: number[] }) {
  if (errors.length < 2) return null;
  const Wd = 300, Ht = 70;
  const step = Math.max(1, Math.ceil(errors.length / 150));
  const pts = errors.filter((_, i) => i % step === 0 || i === errors.length - 1);
  const top = Math.max(0.3, ...pts);
  const path = pts.map((e, i) => `${(i / (pts.length - 1)) * Wd},${Ht - (e / top) * Ht}`).join(' ');
  const last = errors[errors.length - 1];
  return (
    <figure style={{ margin: '0.8rem 0 0' }}>
      <svg viewBox={`0 0 ${Wd} ${Ht}`} width="100%" height={70} preserveAspectRatio="none" role="img"
        aria-label={`How wrong it is, round by round: from ${errors[0].toFixed(2)} at round 1 to ${last.toFixed(2)} now. 0 is perfect.`}
        style={{ display: 'block', background: '#f8fafc', borderRadius: 10 }}>
        <polyline points={path} fill="none" stroke={ACCENT} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption style={{ fontSize: '0.76rem', color: MUTED, marginTop: '0.3rem' }}>
        How wrong it is, round by round (0 is perfect). Now: <b style={{ color: '#0f172a' }}>{last.toFixed(3)}</b>
      </figcaption>
    </figure>
  );
}

function Message({ s, total }: { s: State; total: number }) {
  const t = s.teach;
  const lesson = lessonById(s.lesson);
  const allRight = EXAMPLES.every(([a, b]) => netGuess(s.net, a, b) === lesson.answer(a, b));
  if (t.status === 'learned' && t.round === 0) {
    return <p className="nl-msg nl-msg-ok"><Sparkles size={18} /> It already knows this one. Press <b>Randomise</b> to give it something to learn.</p>;
  }
  if (t.status === 'learned') {
    return (
      <div className="nl-msg nl-msg-win" role="status">
        <div style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.35rem' }}>Learned it in {t.round} {t.round === 1 ? 'round' : 'rounds'}!</div>
        <div style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>
          It set all {total} of its numbers by itself.
          {lesson.id === 'xor' ? ' One neuron could never learn XOR. With layers, it can.' : ' Now try XOR, the one a single neuron can’t learn.'}
        </div>
      </div>
    );
  }
  if (t.status === 'stuck') {
    return (
      <div className="nl-msg nl-msg-bad" role="status">
        <div style={{ fontWeight: 800 }}>Stuck after {NET_MAX_ROUNDS} rounds.</div>
        <div style={{ fontSize: '0.88rem', marginTop: '0.25rem' }}>Real networks sometimes get stuck too, when their starting numbers lead them into a dead end. Press <b>Randomise</b> for a fresh start.</div>
      </div>
    );
  }
  if (t.round === 0) {
    return <p className="nl-msg">Press <b>Teach one round</b> to show it the four examples once, or <b>Teach until it learns</b> and watch it fix itself.</p>;
  }
  if (allRight) {
    return <p className="nl-msg nl-msg-nudge">Round {t.round}: all four are right, but it isn’t sure yet. It needs 0.6 or more for yes and 0.4 or less for no. Keep teaching.</p>;
  }
  return (
    <p className="nl-msg nl-msg-nudge">
      Round {t.round}: after each example, the error was sent backwards through the layers and every weight and bias got a small nudge. That’s called <b>backpropagation</b>.
    </p>
  );
}

const COUNTS: { label: string; n: string }[] = [
  { label: 'One neuron', n: '3' },
  { label: '2 layers', n: String(countNumbers(SHAPES[2].sizes).total) },
  { label: '3 layers', n: String(countNumbers(SHAPES[3].sizes).total) },
  { label: '4 layers', n: String(countNumbers(SHAPES[4].sizes).total) },
  { label: 'A chatbot', n: 'billions' },
];

export interface LayersLabProps {
  layers: LayerCount;
  lesson: LessonId;
  onLesson: (id: LessonId) => void;
  reduceMotion: boolean;
}

export default function LayersLab({ layers, lesson: startLesson, onLesson, reduceMotion }: LayersLabProps) {
  const [s, dispatch] = useReducer(makeReducer(layers), undefined, (): State => ({
    net: freshNet(layers, lessonById(startLesson)), inputs: [1, 1], lesson: startLesson, teach: NET_START, running: false,
  }));
  const lesson = lessonById(s.lesson);
  const done = finished(s.teach);
  const sizes = SHAPES[layers].sizes;
  const numbers = countNumbers(sizes);
  const hidden = sizes.slice(1, -1);

  useEffect(() => {
    if (!s.running) return;
    const { delay, rounds } = pace(s.teach.round);
    const id = window.setTimeout(() => dispatch({ type: 'step', rounds }), delay);
    return () => window.clearTimeout(id);
  }, [s.running, s.teach.round]);

  function teachAll() {
    if (reduceMotion) dispatch({ type: 'step', rounds: NET_MAX_ROUNDS });
    else dispatch({ type: s.running ? 'pause' : 'run' });
  }

  function pickLesson(id: LessonId) {
    dispatch({ type: 'lesson', id });
    onLesson(id);
  }

  const score = EXAMPLES.filter(([a, b]) => netGuess(s.net, a, b) === lesson.answer(a, b)).length;
  const out = output(s.net, s.inputs[0], s.inputs[1]);

  return (
    <div className="nl-grid">
      <Card title={`The network: ${layers} layers`} icon={<Layers size={18} color={ACCENT} />} className="nl-area-diagram">
        <NetworkDiagram net={s.net} inputs={s.inputs} onToggle={(i) => dispatch({ type: 'toggle', i })} />
        <p className="nl-sum" aria-live="polite">
          {hidden.map((n) => `${n} neurons`).join(', then ')}, then 1 output neuron. The output gives <b>{out.toFixed(2)}</b>
          {' '}→ {out > 0.5 ? 'above 0.5' : 'not above 0.5'}, so the answer is <b style={{ color: out > 0.5 ? '#b45309' : MUTED }}>{out > 0.5 ? '1 (yes)' : '0 (no)'}</b>
        </p>
        <p className="nl-legend">
          <span><i style={{ background: '#2563eb' }} /> blue = positive weight</span>
          <span><i style={{ background: '#dc2626' }} /> red = negative</span>
          <span>thicker = stronger</span>
          <span>brighter neuron = closer to 1</span>
        </p>
      </Card>

      <Card title="Teach it" icon={<Sparkles size={18} color={ACCENT} />} className="nl-area-teach">
        <label htmlFor="nl-net-lesson" className="nl-label">Pick a lesson</label>
        <select id="nl-net-lesson" className="nl-select" value={s.lesson} onChange={(e) => pickLesson(e.target.value as LessonId)}>
          <option value="and">AND: both must be 1</option>
          <option value="or">OR: either can be 1</option>
          <option value="not">NOT: Input 1 must be 0</option>
          <option value="xor">XOR: exactly one is 1</option>
        </select>
        <p style={{ fontSize: '0.85rem', color: MUTED, margin: '0.4rem 0 0.9rem' }}>
          {lesson.rule}.
          {lesson.id === 'xor' && ' Like Joe’s budget for one job at LvTS: a website or a Facebook shop page, but not both.'}
        </p>

        <div className="nl-buttons">
          <button type="button" className="nl-btn" onClick={() => dispatch({ type: 'step', rounds: 1 })} disabled={done || s.running}>
            <Footprints size={18} /> Teach one round
          </button>
          <button type="button" className="nl-btn nl-btn-primary" onClick={teachAll} disabled={done}>
            {s.running ? <><Pause size={18} /> Pause</> : <><Play size={18} /> Teach until it learns</>}
          </button>
          <button type="button" className="nl-btn" onClick={() => dispatch({ type: 'randomise' })} style={{ gridColumn: '1 / -1' }}>
            <Shuffle size={18} /> Randomise (new starting numbers)
          </button>
        </div>

        <div className="nl-status">
          <span><b>Round {s.teach.round}</b> <span style={{ color: MUTED }}>(stops at {NET_MAX_ROUNDS})</span></span>
          <span><b>{score} of 4</b> right</span>
        </div>
        <div aria-live="polite"><Message s={s} total={numbers.total} /></div>
        <ErrorChart errors={s.teach.errors} />

        <table className="nl-table">
          <caption className="nl-sr">The four examples for {lesson.label}, with the right answer and the network’s answer</caption>
          <thead>
            <tr><th scope="col">Input 1</th><th scope="col">Input 2</th><th scope="col">Right answer</th><th scope="col">Network says</th><th scope="col"><span className="nl-sr">Right or wrong</span></th></tr>
          </thead>
          <tbody>
            {EXAMPLES.map(([a, b], i) => {
              const right = lesson.answer(a, b);
              const o = output(s.net, a, b);
              const g = o > 0.5 ? 1 : 0;
              const showing = s.inputs[0] === a && s.inputs[1] === b;
              return (
                <tr key={i} className={showing ? 'nl-row-show' : ''}
                  onClick={() => dispatch({ type: 'setInputs', inputs: [a, b] })} title={`Show ${a}, ${b} on the network`}>
                  <td>{a}</td><td>{b}</td><td>{right}</td>
                  <td>{g} <span style={{ color: MUTED, fontWeight: 600 }}>({o.toFixed(2)})</span></td>
                  <td>{g === right
                    ? <Check size={20} color="#16a34a" aria-label="right" />
                    : <X size={20} color="#dc2626" aria-label="wrong" />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p style={{ fontSize: '0.78rem', color: MUTED, marginTop: '0.5rem' }}>
          It says yes when the output is above 0.5. Tap a row to show it on the network.
        </p>
      </Card>

      <Card title="Its numbers" icon={<Brain size={18} color={ACCENT} />} className="nl-area-hand">
        <div className="nl-label" id="nl-net-inputs-label">Inputs</div>
        <div className="nl-toggles" role="group" aria-labelledby="nl-net-inputs-label">
          {([0, 1] as const).map((i) => (
            <button key={i} type="button" className={`nl-toggle ${s.inputs[i] ? 'on' : ''}`} aria-pressed={s.inputs[i] === 1}
              onClick={() => dispatch({ type: 'toggle', i })}>
              Input {i + 1}: <b>{s.inputs[i]}</b>
            </button>
          ))}
        </div>
        <p style={{ fontSize: '0.92rem', color: '#334155', lineHeight: 1.6, margin: '0 0 0.7rem' }}>
          This network has <b>{numbers.total} numbers</b> ({numbers.weights} weights and {numbers.biases} biases). Nobody sets them: training finds them all.
          {' '}They’re too many for sliders, and that’s the point. The more numbers, the harder it is to see why it decides what it does.
        </p>
        <table className="nl-table nl-counts">
          <caption className="nl-sr">How many numbers training has to set</caption>
          <tbody>
            {COUNTS.map((c) => (
              <tr key={c.label} className={c.label === `${layers} layers` ? 'nl-row-show' : ''}>
                <th scope="row">{c.label}</th><td>{c.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details className="nl-details">
          <summary>Show all {numbers.total} numbers</summary>
          {s.net.w.map((m, l) => (
            <div key={l} style={{ marginTop: '0.6rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#475569' }}>{l + 1 === s.net.w.length ? 'Output neuron' : `Layer ${l + 1}`}</div>
              {m.map((row, j) => (
                <div key={j} className="nl-numrow">
                  <span>neuron {j + 1}:</span> weights {row.map((w) => w.toFixed(2)).join(', ')}; bias {s.net.b[l][j].toFixed(2)}
                </div>
              ))}
            </div>
          ))}
        </details>
      </Card>
    </div>
  );
}
