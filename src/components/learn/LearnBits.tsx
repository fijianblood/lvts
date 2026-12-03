import { useState, type ReactNode } from 'react';
import { ArrowRight, Calculator, Check, CircleHelp, Route, X } from 'lucide-react';
import { AI_PATH } from '../../data/aiPath';
import { AI_QUIZZES } from '../../data/aiQuizzes';
import { pageLink } from '../../links';

// Small shared pieces for the AI learning pages: the path bar, the "Next step"
// card, the "Check yourself" quiz and the "Show the maths" toggle.

const ACCENT = '#0d9488';

/** The four steps of the AI learning path, with this page highlighted. */
export function PathBar({ current, onNav }: { current: string; onNav: (p: string) => void }) {
  const at = AI_PATH.findIndex((s) => s.page === current);
  return (
    <nav aria-label="AI learning path" className="lvts-path">
      <style>{LEARN_CSS}</style>
      <div className="lvts-path-inner">
        <span className="lvts-path-label"><Route size={16} /> Learn AI, step by step</span>
        <ol>
          {AI_PATH.map((s, i) => (
            <li key={s.page}>
              <a {...pageLink(s.page, onNav)} aria-current={i === at ? 'page' : undefined} className={i === at ? 'here' : i < at ? 'done' : ''}>
                <span className="n">{i + 1}</span>
                <span><b>{s.short}</b><span className="t">{s.title}</span></span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}

/** The card at the bottom of each page pointing to the next step. */
export function NextStep({ current, onNav, last }: { current: string; onNav: (p: string) => void; last?: ReactNode }) {
  const at = AI_PATH.findIndex((s) => s.page === current);
  const next = AI_PATH[at + 1];
  return (
    <section className="lvts-next" aria-label="Next step">
      <style>{LEARN_CSS}</style>
      <div className="lvts-next-card">
        <div className="lvts-next-kicker"><Route size={16} /> {next ? `Next step: ${at + 2} of ${AI_PATH.length}` : 'You finished the path'}</div>
        {next ? (
          <>
            <h2>{next.title}</h2>
            <p>{next.blurb}</p>
            <a {...pageLink(next.page, onNav)} className="lvts-next-btn">Go to step {at + 2} <ArrowRight size={18} /></a>
          </>
        ) : (
          <>
            <h2>Well done!</h2>
            {last}
            <a {...pageLink(AI_PATH[0].page, onNav)} className="lvts-next-btn">Back to the Neuron Lab <ArrowRight size={18} /></a>
          </>
        )}
      </div>
    </section>
  );
}

/** "Check yourself": a few multiple-choice questions with instant feedback. */
export function QuickCheck({ id }: { id: string }) {
  const questions = AI_QUIZZES[id] ?? [];
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null));
  const done = picked.filter((p) => p !== null).length;
  const right = picked.filter((p, i) => p === questions[i].answer).length;
  if (!questions.length) return null;
  return (
    <section className="lvts-quiz" aria-labelledby={`quiz-${id}`}>
      <style>{LEARN_CSS}</style>
      <h2 id={`quiz-${id}`}><CircleHelp size={22} color={ACCENT} /> Check yourself</h2>
      <p className="lvts-quiz-intro">{questions.length} quick questions. Nothing is saved or sent anywhere.</p>
      <ol>
        {questions.map((q, i) => {
          const p = picked[i];
          return (
            <li key={q.q}>
              <div className="q">{q.q}</div>
              <div className="opts" role="group" aria-label={`Answers for question ${i + 1}`}>
                {q.options.map((o, j) => {
                  const state = p === null ? '' : j === q.answer ? 'right' : j === p ? 'wrong' : 'dim';
                  return (
                    <button key={o} type="button" className={`opt ${state}`} disabled={p !== null} aria-pressed={p === j}
                      onClick={() => setPicked((prev) => prev.map((v, k) => (k === i ? j : v)))}>
                      {state === 'right' && <Check size={16} />}{state === 'wrong' && <X size={16} />} {o}
                    </button>
                  );
                })}
              </div>
              {p !== null && (
                <p className={`why ${p === q.answer ? 'ok' : 'no'}`} aria-live="polite">
                  <b>{p === q.answer ? 'Right. ' : 'Not quite. '}</b>{q.why}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {done === questions.length && (
        <div className="lvts-quiz-score" role="status">
          You got {right} of {questions.length}.
          {right < questions.length && (
            <button type="button" className="again" onClick={() => setPicked(questions.map(() => null))}>Try again</button>
          )}
        </div>
      )}
    </section>
  );
}

/** Hides formulas until asked: the plain-words explanation stays the main text. */
export function ShowMaths({ children, label = 'Show the maths' }: { children: ReactNode; label?: string }) {
  return (
    <details className="lvts-maths">
      <style>{LEARN_CSS}</style>
      <summary><Calculator size={16} /> {label}</summary>
      <div className="lvts-maths-body">{children}</div>
    </details>
  );
}

const LEARN_CSS = `
.lvts-path { background: #0b1220; border-bottom: 1px solid #1e293b; padding: 0.7rem 1rem; }
.lvts-path-inner { max-width: 1100px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; }
.lvts-path-label { display: inline-flex; align-items: center; gap: 0.4rem; color: #5eead4; font-size: 0.78rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.lvts-path ol { list-style: none; display: flex; gap: 0.4rem; margin: 0; padding: 0; overflow-x: auto; scrollbar-width: none; max-width: 100%; }
.lvts-path ol::-webkit-scrollbar { display: none; }
.lvts-path a { display: inline-flex; align-items: center; gap: 0.45rem; white-space: nowrap; color: #cbd5e1; text-decoration: none; border: 1px solid #334155; border-radius: 999px; padding: 0.3rem 0.75rem 0.3rem 0.35rem; font-size: 0.8rem; }
.lvts-path a .n { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: #1e293b; color: #e2e8f0; font-weight: 800; font-size: 0.75rem; }
.lvts-path a b { font-weight: 700; color: #f8fafc; margin-right: 0.3rem; }
.lvts-path a .t { color: #94a3b8; }
.lvts-path a.done .n { background: #134e4a; color: #5eead4; }
.lvts-path a.here { border-color: #2dd4bf; background: rgba(45,212,191,0.12); }
.lvts-path a.here .n { background: #2dd4bf; color: #0f172a; }
.lvts-path a:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; }
@media (max-width: 640px) { .lvts-path a .t { display: none; } }
.lvts-next { padding: 48px 1.5rem; background: #f8fafc; }
.lvts-next-card { max-width: 860px; margin: 0 auto; background: linear-gradient(135deg,#0f172a,#134e4a); color: #fff; border-radius: 22px; padding: clamp(1.4rem,4vw,2.2rem); }
.lvts-next-kicker { display: flex; align-items: center; gap: 0.45rem; color: #5eead4; font-weight: 700; font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 0.5rem; }
.lvts-next-card h2 { font-family: 'Syne', sans-serif; font-weight: 800; font-size: clamp(1.4rem,3.5vw,1.9rem); line-height: 1.2; margin: 0 0 0.5rem; }
.lvts-next-card p { color: #cbd5e1; line-height: 1.7; margin: 0 0 1.2rem; max-width: 640px; }
.lvts-next-card a.dd-link { color: #5eead4; }
.lvts-next-btn { display: inline-flex; align-items: center; gap: 0.5rem; background: #fff; color: #0f172a; font-weight: 700; padding: 0.8rem 1.3rem; border-radius: 12px; text-decoration: none; }
.lvts-next-btn:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; }
.lvts-quiz { max-width: 860px; margin: 0 auto; padding: 8px 1.5rem 40px; }
.lvts-quiz h2 { display: flex; align-items: center; gap: 0.5rem; font-family: 'Syne', sans-serif; font-weight: 800; font-size: clamp(1.4rem,3.5vw,1.8rem); color: #0f172a; margin: 0 0 0.3rem; }
.lvts-quiz-intro { color: #64748b; font-size: 0.9rem; margin: 0 0 1rem; }
.lvts-quiz ol { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.9rem; counter-reset: q; }
.lvts-quiz li { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 1rem; counter-increment: q; }
.lvts-quiz .q { font-weight: 800; color: #0f172a; margin-bottom: 0.6rem; line-height: 1.45; }
.lvts-quiz .q::before { content: counter(q) ". "; color: #0d9488; }
.lvts-quiz .opts { display: grid; gap: 0.45rem; }
.lvts-quiz .opt { display: flex; align-items: center; gap: 0.4rem; text-align: left; min-height: 44px; padding: 0.55rem 0.8rem; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; font: inherit; font-size: 0.93rem; cursor: pointer; line-height: 1.4; }
.lvts-quiz .opt:hover:not(:disabled) { border-color: #0d9488; }
.lvts-quiz .opt:disabled { cursor: default; }
.lvts-quiz .opt.right { background: #ecfdf5; border-color: #16a34a; color: #14532d; font-weight: 700; }
.lvts-quiz .opt.wrong { background: #fef2f2; border-color: #dc2626; color: #7f1d1d; }
.lvts-quiz .opt.dim { opacity: 0.55; }
.lvts-quiz .opt:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; }
.lvts-quiz .why { margin: 0.6rem 0 0; font-size: 0.9rem; line-height: 1.6; color: #334155; border-radius: 10px; padding: 0.6rem 0.75rem; }
.lvts-quiz .why.ok { background: #f0fdf4; }
.lvts-quiz .why.no { background: #fff7ed; }
.lvts-quiz-score { margin-top: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.8rem; font-weight: 800; color: #134e4a; background: #ccfbf1; border-radius: 12px; padding: 0.8rem 1rem; }
.lvts-quiz-score .again { font: inherit; font-weight: 700; font-size: 0.9rem; border: 1px solid #0d9488; background: #fff; color: #0f766e; border-radius: 10px; padding: 0.4rem 0.8rem; cursor: pointer; }
.lvts-maths { margin: 0.4rem 0 1.2rem; border: 1px solid #e2e8f0; border-radius: 12px; background: #f8fafc; }
.lvts-maths summary { display: flex; align-items: center; gap: 0.45rem; cursor: pointer; padding: 0.65rem 0.9rem; font-weight: 700; color: #0f766e; font-size: 0.92rem; list-style: none; }
.lvts-maths summary::-webkit-details-marker { display: none; }
.lvts-maths summary:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; border-radius: 12px; }
.lvts-maths[open] summary { border-bottom: 1px solid #e2e8f0; }
.lvts-maths-body { padding: 0.8rem 0.9rem; color: #334155; line-height: 1.7; font-size: 0.93rem; overflow-x: auto; }
`;
