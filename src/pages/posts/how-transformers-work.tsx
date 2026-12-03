import { useState } from 'react';
import { Term, GlossarySheet } from '../../components/learn/Glossary';
import { NextStep, PathBar, QuickCheck, ShowMaths } from '../../components/learn/LearnBits';
import { Ext, Fig, Formula, H2, InWords } from '../../components/learn/deepDiveKit';
import { DD_CSS } from '../../components/learn/deepDiveCss';
import { ATTN_WORDS, attention, num, transformerRate } from '../../lib/deepDive';
import { pageLink } from '../../links';

// Blog post "How transformers work" (deep dive part 2), from the owner's
// "Perceptron to Transformer" notes. Plain words first; formulas sit behind
// "Show the maths"; research details sit in "For the curious".

const PAGE = 'post-how-transformers-work';

function RnnVsAttention() {
  const words = ['Joe', 'fixes', 'old', 'laptops'];
  return (
    <div className="dd-svg">
      <svg viewBox="0 0 720 200" role="img" aria-label="Left: an RNN reads four words one after another, three waits in a row. Right: attention links every word to every other word in one step.">
        <defs><marker id="dd-am" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--muted)" /></marker></defs>
        <text x="170" y="24" textAnchor="middle" className="t" style={{ fontWeight: 600 }}>Old way (RNN): one word after another</text>
        {words.map((w, i) => (
          <g key={w}><rect x={20 + i * 80} y="120" width="66" height="34" rx="6" className="box" /><text x={53 + i * 80} y="142" textAnchor="middle" className="t">{w}</text></g>
        ))}
        <path d="M86 112 C93 90 93 90 100 112 M166 112 C173 90 173 90 180 112 M246 112 C253 90 253 90 260 112" className="ax" markerEnd="url(#dd-am)" />
        <text x="93" y="84" textAnchor="middle" className="tm">1</text><text x="173" y="84" textAnchor="middle" className="tm">2</text><text x="253" y="84" textAnchor="middle" className="tm">3</text>
        <text x="170" y="184" textAnchor="middle" className="ts">3 waits in a row; far-apart words are many steps apart</text>
        <line x1="360" y1="20" x2="360" y2="190" className="grid" />
        <text x="550" y="24" textAnchor="middle" className="t" style={{ fontWeight: 600 }}>Attention: all words at once</text>
        {words.map((w, i) => (
          <g key={w}><rect x={400 + i * 80} y="120" width="66" height="34" rx="6" className="boxp" /><text x={433 + i * 80} y="142" textAnchor="middle" className="t">{w}</text></g>
        ))}
        <path d="M433 118 Q473 80 513 118 M433 118 Q513 50 593 118 M433 118 Q553 30 673 118 M513 118 Q553 80 593 118 M513 118 Q593 50 673 118 M593 118 Q633 80 673 118" className="posline" style={{ strokeWidth: 1.5, opacity: 0.75 }} />
        <text x="550" y="184" textAnchor="middle" className="ts">1 step; any two words are directly linked</text>
      </svg>
    </div>
  );
}

function AttentionTable() {
  const [masked, setMasked] = useState(false);
  const { weights, out } = attention(masked);
  return (
    <Fig caption={<><b>“Joe fixes laptops” with tiny vectors</b> of 2 numbers each (a real model learns its own, with hundreds of numbers). Queries and keys: Joe (1, 0), fixes (0, 1), laptops (1, 1). Values: the same, except laptops hands over (2, 2). Darker = more attention; each row adds up to 1. Every number here is worked out live by the page.</>}>
      <div className="dd-btns">
        <button type="button" className="dd-btn" aria-pressed={masked} onClick={() => setMasked((m) => !m)}>
          {masked ? 'Turn off the mask (sees every word, like BERT)' : 'Turn on the mask (GPT and Claude style)'}
        </button>
      </div>
      <div className="dd-table-wrap">
        <table className="dd-table at-table">
          <caption className="at-sr">Attention weights: each row is one word asking, each column a word it looks at</caption>
          <thead><tr><th scope="col">asks ↓ · looks at →</th>{ATTN_WORDS.map((w) => <th key={w} scope="col" className="num">{w}</th>)}</tr></thead>
          <tbody>
            {ATTN_WORDS.map((w, i) => (
              <tr key={w}>
                <th scope="row">{w}</th>
                {weights[i].map((v, j) => (
                  <td key={j} className="num at-cell" style={{ background: `rgba(36,97,179,${(v * 0.8).toFixed(2)})`, color: v > 0.45 ? '#fff' : '#0f172a' }}>
                    {masked && j > i ? '—' : num(v, 3)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dd-status" aria-live="polite">
        New vectors: {ATTN_WORDS.map((w, i) => `${w} (${num(out[i][0], 3)}, ${num(out[i][1], 3)})`).join(' · ')}
      </div>
    </Fig>
  );
}

function PositionWaves() {
  const W = 320, H = 200, L = 30, R = 10, Tp = 14, B = 28;
  const X = (p: number) => L + p / 60 * (W - L - R);
  const Y = (v: number) => H - B - (v + 1) / 2 * (H - Tp - B);
  const waves: [number, string, string][] = [[0, 'posline', 'fast'], [4, 'negline', 'medium'], [8, 'inkline', 'slow']];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Three position waves at different speeds: fast, medium and slow">
      <line x1={L} y1={Y(0)} x2={W - R} y2={Y(0)} className="ax" />
      {waves.map(([d, cls, label], j) => {
        let path = '';
        for (let p = 0; p <= 60; p += 0.25) path += `${p ? 'L' : 'M'}${X(p).toFixed(1)} ${Y(Math.sin(p / 10000 ** (d / 16))).toFixed(1)}`;
        return (
          <g key={label}>
            <path d={path} className={cls} style={{ strokeWidth: 1.8 }} />
            <text x={W - R} y={12 + j * 14} textAnchor="end" className="ts">{label}</text>
          </g>
        );
      })}
      <text x={(W + L) / 2} y={H - 8} textAnchor="middle" className="ts">word position 0 → 60</text>
    </svg>
  );
}

function RateChart() {
  const W = 320, H = 200, L = 38, R = 10, Tp = 14, B = 28, max = 100000, ymax = 7.5e-4;
  const X = (s: number) => L + s / max * (W - L - R);
  const Y = (v: number) => H - B - v / ymax * (H - Tp - B);
  let d = `M${X(0)} ${Y(0)}`;
  for (let k = 1; k <= 400; k++) { const s = k * max / 400; d += `L${X(s).toFixed(1)} ${Y(transformerRate(s)).toFixed(1)}`; }
  const peak = transformerRate(4000);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Learning rate rises for 4,000 steps to ${num(peak, 6)}, then slowly falls`}>
      <line x1={L} y1={Y(0)} x2={W - R} y2={Y(0)} className="ax" /><line x1={L} y1={Tp} x2={L} y2={Y(0)} className="ax" />
      <path d={d} className="posline" />
      <circle cx={X(4000)} cy={Y(peak)} r={4} className="negfill" />
      <text x={X(4000) + 8} y={Y(peak) - 4} className="tm">peak {num(peak, 6)} at step 4,000</text>
      <text x={(W + L) / 2} y={H - 8} textAnchor="middle" className="ts">training step 0 → 100,000</text>
    </svg>
  );
}

function Machine() {
  return (
    <div className="dd-svg">
      <svg viewBox="0 0 660 560" role="img" aria-label="The Transformer: an encoder stack of 6 layers on the left reads the source sentence; a decoder stack of 6 layers on the right writes the translation one word at a time and picks the next word with softmax.">
        <defs><marker id="dd-at" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--ink)" /></marker></defs>
        <text x="180" y="548" textAnchor="middle" className="t">sentence to translate (English)</text>
        <text x="480" y="548" textAnchor="middle" className="t">words written so far (German)</text>
        <rect x="80" y="484" width="200" height="38" rx="6" className="box" /><text x="180" y="508" textAnchor="middle" className="t">embedding + position</text>
        <rect x="380" y="484" width="200" height="38" rx="6" className="box" /><text x="480" y="508" textAnchor="middle" className="t">embedding + position</text>
        <rect x="62" y="250" width="236" height="210" rx="10" className="frame" /><text x="44" y="360" textAnchor="middle" className="tm">×6</text>
        <text x="180" y="270" textAnchor="middle" className="ts">ENCODER</text>
        <rect x="80" y="370" width="200" height="66" rx="6" className="boxp" /><text x="180" y="398" textAnchor="middle" className="t">self-attention</text><text x="180" y="418" textAnchor="middle" className="ts">8 heads · add &amp; norm</text>
        <rect x="80" y="284" width="200" height="66" rx="6" className="box" /><text x="180" y="312" textAnchor="middle" className="t">feed-forward</text><text x="180" y="332" textAnchor="middle" className="ts">512 → 2048 → 512 · add &amp; norm</text>
        <rect x="362" y="150" width="236" height="310" rx="10" className="frame" /><text x="616" y="310" textAnchor="middle" className="tm">×6</text>
        <text x="480" y="170" textAnchor="middle" className="ts">DECODER</text>
        <rect x="380" y="380" width="200" height="60" rx="6" className="boxn" /><text x="480" y="405" textAnchor="middle" className="t">masked self-attention</text><text x="480" y="424" textAnchor="middle" className="ts">can’t see future words</text>
        <rect x="380" y="282" width="200" height="72" rx="6" className="boxp" /><text x="480" y="308" textAnchor="middle" className="t">attention over encoder</text><text x="480" y="328" textAnchor="middle" className="ts">queries here, keys + values</text><text x="480" y="343" textAnchor="middle" className="ts">from the encoder</text>
        <rect x="380" y="186" width="200" height="66" rx="6" className="box" /><text x="480" y="214" textAnchor="middle" className="t">feed-forward</text><text x="480" y="234" textAnchor="middle" className="ts">add &amp; norm</text>
        <rect x="380" y="78" width="200" height="40" rx="6" className="box" /><text x="480" y="103" textAnchor="middle" className="t">linear + softmax</text>
        <text x="480" y="40" textAnchor="middle" className="t" style={{ fontWeight: 600 }}>chance of each possible next word</text>
        <path d="M180 484 V438 M180 370 V352 M480 484 V442 M480 380 V356 M480 282 V254 M480 186 V120 M480 78 V52" className="inkline" style={{ strokeWidth: 1.5 }} markerEnd="url(#dd-at)" />
        <path d="M180 284 V210 H330 V318 H378" className="inkline" style={{ strokeWidth: 1.5 }} markerEnd="url(#dd-at)" />
        <text x="255" y="202" textAnchor="middle" className="tm">keys, values</text>
      </svg>
    </div>
  );
}

function FamilyTree() {
  return (
    <div className="dd-svg">
      <svg viewBox="0 0 740 230" role="img" aria-label="Family tree: the 2017 Transformer led to BERT (encoder only, 2018), the GPT line (GPT-1 2018, GPT-2 2019, GPT-3 2020, ChatGPT 2022) and Claude.">
        <defs><marker id="dd-af" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--muted)" /></marker></defs>
        <rect x="10" y="88" width="150" height="56" rx="8" className="boxp" /><text x="85" y="112" textAnchor="middle" className="t" style={{ fontWeight: 600 }}>Transformer</text><text x="85" y="130" textAnchor="middle" className="ts">2017 · encoder + decoder</text>
        <rect x="210" y="14" width="140" height="50" rx="8" className="box" /><text x="280" y="36" textAnchor="middle" className="t">BERT 2018</text><text x="280" y="53" textAnchor="middle" className="ts">encoder only</text>
        <rect x="210" y="92" width="110" height="50" rx="8" className="boxn" /><text x="265" y="114" textAnchor="middle" className="t">GPT-1 2018</text><text x="265" y="131" textAnchor="middle" className="ts">decoder only</text>
        <rect x="340" y="92" width="110" height="50" rx="8" className="boxn" /><text x="395" y="114" textAnchor="middle" className="t">GPT-2 2019</text><text x="395" y="131" textAnchor="middle" className="ts">1.5 billion</text>
        <rect x="470" y="92" width="110" height="50" rx="8" className="boxn" /><text x="525" y="114" textAnchor="middle" className="t">GPT-3 2020</text><text x="525" y="131" textAnchor="middle" className="ts">175 billion</text>
        <rect x="600" y="92" width="130" height="50" rx="8" className="boxn" /><text x="665" y="114" textAnchor="middle" className="t">ChatGPT</text><text x="665" y="131" textAnchor="middle" className="ts">Nov 2022 · + human feedback</text>
        <rect x="210" y="168" width="260" height="50" rx="8" className="box" /><text x="340" y="190" textAnchor="middle" className="t">Claude</text><text x="340" y="207" textAnchor="middle" className="ts">transformer-based (Claude 2 model card)</text>
        <path d="M160 104 C185 104 185 39 206 39 M160 116 H206 M160 128 C185 128 185 193 206 193 M320 117 H336 M450 117 H466 M580 117 H596" className="ax" markerEnd="url(#dd-af)" />
      </svg>
    </div>
  );
}

export default function HowTransformersWorkPost({ onNav }: { onNav: (p: string) => void }) {
  return (
    <>
      <style>{DD_CSS + '.at-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}.at-table td.at-cell{font-weight:700;text-align:center}.at-table th.num{text-align:center}'}</style>
      <PathBar current={PAGE} onNav={onNav} />
      <div style={{ padding: '36px 1.25rem 20px' }}>
        <div className="dd">
          <p className="dd-lede">
            Part 2 of 2. <a {...pageLink('post-perceptron-to-backprop', onNav)} className="dd-link">Part 1</a> showed how dials learn with backpropagation. This part shows the idea that turned those dials into ChatGPT and Claude:{' '}
            <Term k="attention">attention</Term>, from Google’s 2017 paper “Attention Is All You Need”. Plain words first; tap “Show the maths” only if you want it.
          </p>

          <H2 id="one-at-a-time" n={1}>The problem with reading one word at a time</H2>
          <p>
            Before 2017, translation models were mostly RNNs: they read one word at a time, each step waiting for the last. The paper’s authors pointed out that this “inherently sequential nature precludes parallelization”: a graphics card can’t share out the work.
            The <Term k="transformer">Transformer</Term> drops the one-word-at-a-time reading and uses only attention, so every word looks at every other word in one step.
          </p>
          <Fig caption={<><b>The trade-off.</b> Attention compares every word with every word, so its work grows with the square of the text’s length: twice as long means about four times the work. That is why very long chats are expensive. But all those comparisons run at the same time on a <Term k="gpu">GPU</Term>, which an RNN can’t do.</>}>
            <RnnVsAttention />
          </Fig>

          <H2 id="qkv" n={2}>Query, key, value: a search engine inside every word</H2>
          <p>
            Each word (really each <Term k="token">token</Term>, turned into an <Term k="embedding">embedding</Term>) makes three lists of numbers with its own learned dials. These are the <Term k="qkv">query, key and value</Term>:
          </p>
          <ul className="dd-list">
            <li><b>Query:</b> what am I looking for?</li>
            <li><b>Key:</b> what do I offer?</li>
            <li><b>Value:</b> what I hand over if I’m picked.</li>
          </ul>
          <p>
            A word’s query is compared with every key. The scores go through <Term k="softmax">softmax</Term>, which turns them into percentages that add up to 100%, and the word’s new meaning is a blend of the values by those percentages.
            In “The PS5 overheated because it was full of dust”, attention is how the model links “it” to “the PS5”.
          </p>
          <AttentionTable />
          <p>
            With the <Term k="mask">mask</Term> on, a word can only look at itself and earlier words. That is how GPT- and Claude-style models write: one token at a time, never peeking at words they haven’t written yet. The last word, “laptops”, sees everything either way.
          </p>
          <ShowMaths>
            <Formula>Attention(Q, K, V) = softmax( Q·Kᵀ / √d_k ) · V</Formula>
            Score every query against every key, shrink the scores by √d_k (the square root of how many numbers each vector has), turn each row into percentages, then blend the values. Try it with the vectors above: Joe’s scores are 1, 0 and 1, divided by √2.
          </ShowMaths>
          <p>
            <b>Why shrink the scores?</b> With 64 numbers per vector, raw scores spread out widely. Very big scores push softmax into flat places with almost no <Term k="slope">slope</Term>, the same problem that blocked learning before 1986. Dividing by √64 = 8 brings them back to a sensible size, so the blame can keep flowing.
          </p>

          <H2 id="more-ideas" n={3}>Many heads, a thinking step, and word order</H2>
          <ul className="dd-list">
            <li><b>Many heads.</b> The model runs 8 smaller attentions side by side. Each is free to track a different link: one might connect “it” to its noun, another verbs to their subjects. Then it joins them up.</li>
            <li><b>A thinking step.</b> After attention, each word goes through a small two-layer network of its own (with <Term k="relu">ReLU</Term>). Attention is where words talk to each other; this is where each word thinks.</li>
            <li><b>Word order.</b> Attention on its own ignores order: “Joe fixes laptops” and “laptops fixes Joe” would look the same. So each position gets a unique mix of waves added in, fast and slow, like the second, minute and hour hands of a clock.</li>
          </ul>
          <Fig caption={<>Three of the position waves, drawn small. Each position along the sentence gets a different combination of them.</>}>
            <div className="dd-svg fit" style={{ maxWidth: 420 }}><PositionWaves /></div>
          </Fig>
          <ShowMaths>
            <Formula>MultiHead(Q, K, V) = Concat(head₁ … head₈) · Wᴼ,  headᵢ = Attention(Q·W_i^Q, K·W_i^K, V·W_i^V)</Formula>
            <Formula>FFN(x) = max(0, x·W₁ + b₁) · W₂ + b₂</Formula>
            <Formula>PE(pos, 2i) = sin(pos / 10000^(2i/d_model))   PE(pos, 2i+1) = cos(pos / 10000^(2i/d_model))</Formula>
          </ShowMaths>

          <H2 id="machine" n={4}>The machine: 6 layers that read, 6 that write</H2>
          <p>
            The original Transformer translated sentences. Its <Term k="encoder">encoder</Term> reads the whole sentence to translate at once. Its <Term k="decoder">decoder</Term> writes the translation one word at a time: it looks at the words it has written so far (masked, so it can’t peek ahead),
            then at the encoder’s output, then picks the most likely next word.
          </p>
          <Fig caption={<><b>Read it from bottom to top</b>, like the paper’s own figure. Every block has a shortcut around it (“add &amp; norm”) that keeps the blame flowing through deep stacks.</>}>
            <Machine />
          </Fig>

          <H2 id="family" n={5}>From one translator to GPT, BERT, ChatGPT and Claude</H2>
          <p>
            The two halves started two families. Google’s BERT kept the encoder, which is good at understanding text. OpenAI’s GPT kept only the masked decoder, which is good at writing one token at a time, and grew it into a <Term k="llm">large language model</Term>.
            ChatGPT added training with human feedback. Anthropic’s Claude 2 model card describes Claude models as transformer-based.
          </p>
          <Fig><FamilyTree /></Fig>

          <H2 id="still-dials" n={6}>It’s still dials</H2>
          <p>
            A Transformer’s dials are its query, key, value and output weights and its thinking-step weights: 65 million of them in the original base model, turned by the same backprop update as the 13,002 in the digit network and the 1986 XOR network.
            The new idea is that attention lets the network decide, sentence by sentence, which words get to influence which.
          </p>
          <InWords>the same nudging rule as the Neuron Lab, on far more dials, with attention deciding which words listen to which.</InWords>

          <details className="dd-curious">
            <summary>For the curious: the numbers from the 2017 paper</summary>
            <div>
              <h3>Base and big models</h3>
              <div className="dd-table-wrap">
                <table className="dd-table">
                  <thead><tr><th>Setting</th><th className="num">Base</th><th className="num">Big</th></tr></thead>
                  <tbody>
                    <tr><td>Layers (encoder + decoder)</td><td className="num">6 + 6</td><td className="num">6 + 6</td></tr>
                    <tr><td>Width / thinking-step width</td><td className="num">512 / 2048</td><td className="num">1024 / 4096</td></tr>
                    <tr><td>Heads × numbers each</td><td className="num">8 × 64</td><td className="num">16 × 64</td></tr>
                    <tr><td>Parameters (dials)</td><td className="num">65 million</td><td className="num">213 million</td></tr>
                  </tbody>
                </table>
              </div>
              <h3>Training and results</h3>
              <p>
                English to German used about 4.5 million sentence pairs; English to French about 36 million. Everything ran on one machine with 8 NVIDIA P100 graphics cards: the base model trained for 12 hours, the big one for 3.5 days.
              </p>
              <div className="dd-table-wrap">
                <table className="dd-table">
                  <thead><tr><th>Model (newstest2014)</th><th className="num">EN→DE BLEU</th><th className="num">EN→FR BLEU</th><th className="num">Training cost (FLOPs)</th></tr></thead>
                  <tbody>
                    <tr><td>Transformer base</td><td className="num">27.3</td><td className="num">38.1</td><td className="num">3.3×10¹⁸</td></tr>
                    <tr><td>Transformer big</td><td className="num">28.4</td><td className="num">41.8</td><td className="num">2.3×10¹⁹</td></tr>
                    <tr><td>Previous best (ConvS2S ensemble)</td><td className="num">26.36</td><td className="num">41.29</td><td className="num">7.7×10¹⁹ / 1.2×10²¹</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="dd-note">BLEU measures how closely a translation matches human ones; higher is better. The first version of the paper (June 2017) gave 41.0 for English to French; versions from December 2017 give 41.8.</p>
              <h3>The learning-rate schedule</h3>
              <p>The dials were turned gently at first, fastest at step 4,000, then slower and slower.</p>
              <div className="dd-svg fit" style={{ maxWidth: 420 }}><RateChart /></div>
              <Formula>rate = d_model^−0.5 · min(step^−0.5, step · 4000^−1.5)</Formula>
              <h3>The eight authors</h3>
              <p>The paper says the authors contributed equally and their order is random. Its footnote describes each person’s part:</p>
              <div className="dd-table-wrap">
                <table className="dd-table">
                  <thead><tr><th>Author</th><th>Part in the paper</th></tr></thead>
                  <tbody>
                    <tr><td>Jakob Uszkoreit</td><td>Proposed replacing RNNs with self-attention and started the effort</td></tr>
                    <tr><td>Ashish Vaswani</td><td>With Illia, designed and built the first Transformer models; involved in every part of the work</td></tr>
                    <tr><td>Noam Shazeer</td><td>Proposed scaled dot-product attention, multi-head attention and the position encoding</td></tr>
                    <tr><td>Niki Parmar</td><td>Designed, built, tuned and tested many model variants</td></tr>
                    <tr><td>Llion Jones</td><td>Model variants, the first codebase, fast running and visualisations</td></tr>
                    <tr><td>Łukasz Kaiser</td><td>With Aidan, built tensor2tensor, the training library</td></tr>
                    <tr><td>Aidan N. Gomez</td><td>With Łukasz, built tensor2tensor (then at the University of Toronto)</td></tr>
                    <tr><td>Illia Polosukhin</td><td>With Ashish, designed and built the first models</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </details>

          <h3>Sources</h3>
          <ul className="dd-sources">
            <li>Vaswani and others (2017), <Ext href="https://arxiv.org/abs/1706.03762">“Attention Is All You Need”</Ext> (versions 1, 5 and 7 compared) · <Ext href="https://research.google/blog/transformer-a-novel-neural-network-architecture-for-language-understanding/">Google Research blog</Ext></li>
            <li><Ext href="https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf">GPT-1 paper</Ext> · <Ext href="https://arxiv.org/abs/1810.04805">BERT</Ext> · <Ext href="https://arxiv.org/abs/2005.14165">GPT-3</Ext> · <Ext href="https://www-cdn.anthropic.com/5c49cc247484cecf107c699baf29250302e5da70/claude-2-model-card.pdf">Claude 2 model card</Ext></li>
            <li>3Blue1Brown, <Ext href="https://www.3blue1brown.com/lessons/attention">“Attention in transformers”</Ext></li>
          </ul>
        </div>
      </div>
      <div style={{ background: '#f8fafc', paddingTop: 32 }}><QuickCheck id={PAGE} /></div>
      <NextStep current={PAGE} onNav={onNav} last={
        <p>
          Next, try it yourself: write the “Joe fixes laptops” table above in ten lines of Python with NumPy, add the mask, and check you get 0.330 and 0.670 for “fixes”.
          Then watch <Ext href="https://www.3blue1brown.com/lessons/attention">3Blue1Brown’s “Attention in transformers”</Ext>.
        </p>
      } />
      <GlossarySheet />
    </>
  );
}

