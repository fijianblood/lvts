// Noqublox's riddle brain: writes a new set of children's riddles for the
// Riddle Hunt. Claude writes them (RIDDLE_MODEL), then a second model (LOMA_MODEL)
// answers every one without being told the answer, and says whether it has one
// clear answer and suits children. Only riddles it got right and passed are
// kept (keepChecked), and the Neighbourhood server checks them again
// (cleanRiddles) before a day's set is stored. Answers are data only, never code.
// Only the Neighbourhood server can call this (a service binding, no web address).

import Anthropic from '@anthropic-ai/sdk';
import { WorkerEntrypoint } from 'cloudflare:workers';
import { RIDDLE_DAY, cleanRiddles, forCheck, keepChecked, type DayRiddle, type RiddleReply, type Written } from '../../neighbourhood/src/riddles.ts';

interface Env { ANTHROPIC_API_KEY: string; LOMA_MODEL?: string; RIDDLE_MODEL?: string }

/** A different topic each day, so the sets don't all feel the same. */
const THEMES = [
  'the sea, the reef and the beach', 'the garden, the farm and plants', 'food and the kitchen', 'the weather, the sky and space',
  'animals and birds', 'home and family life', 'school, books and words', 'the town, buses, boats and planes',
  'numbers, shapes and colours', 'your body and senses', 'sports and games', 'tools, machines and how things work',
];

const WRITE = `You write riddles for the Riddle Hunt in Noqublox, a friendly 3D toy-brick game for children in Fiji made by LvTS (LomaVata Tech Services) in Suva. A child walks up to a "?" post, reads your riddle and taps one of three answers. If they're right they earn a star.

Write riddles that children aged 5 to 12 enjoy and can solve:
- A mix: "What am I?" riddles about everyday things, animals, nature and food; classic riddles with a fun twist; easy science, numbers and words. Plenty about island life in Fiji: coconuts, dalo, cassava, mangoes, breadfruit, reef fish, turtles, rain, cyclones, buses, boats, rugby, the market, the village.
- Short and simple: at most 25 words, easy English a 7-year-old can read. End the question with a question mark.
- Exactly one right answer that any parent or teacher would agree with. Every fact must be true and must not change over time (no prices, records, leaders or "the newest" anything).
- Two wrong answers of the same kind as the right one (all animals, all fruits…), so they sound possible, but are clearly wrong once you know the answer. Never a wrong answer that could also be right.
- Answers are 1 to 4 words, like "A coconut" or "Footsteps". No "All of them" or "None of them".
- Fijian words only for well-known things (bure, lovo, lali, tanoa, drua, dalo, sulu, masi), with clues a child who doesn't know the word can still follow.
- Plain letters and everyday punctuation only: no emoji, symbols or links.

Never write about: religion or prayer, politics, war, death, injuries, scary or gross things, weapons, alcohol, smoking or drugs, real people, brands, shops, logos, or characters from films, TV, books or games, and never anything that makes fun of anyone (their looks, race, culture, religion, disability or gender).

Never repeat, or reword, a riddle from <already_used>.`;

const CHECK = `You check riddles for a children's game in Fiji before children see them. Each riddle has three answers, numbered 0, 1 and 2. Nobody has told you which is right.

For each riddle:
- n: its number, as given
- pick: the number of the answer you think is right
- oneRight: true only if exactly one answer is clearly right and a parent or teacher would agree, and the facts in it are true
- suitable: true only if it is kind and fit for children aged 5 to 12 (nothing scary, rude, unkind or gross, nothing about religion, politics, real people or brands) and easy to read

When in doubt, say false.`;

const WRITE_SCHEMA = {
  type: 'object',
  properties: {
    riddles: {
      type: 'array',
      items: {
        type: 'object',
        properties: { q: { type: 'string' }, right: { type: 'string' }, wrong1: { type: 'string' }, wrong2: { type: 'string' } },
        required: ['q', 'right', 'wrong1', 'wrong2'],
        additionalProperties: false,
      },
    },
  },
  required: ['riddles'],
  additionalProperties: false,
};

const CHECK_SCHEMA = {
  type: 'object',
  properties: {
    checks: {
      type: 'array',
      items: {
        type: 'object',
        properties: { n: { type: 'integer' }, pick: { type: 'integer' }, oneRight: { type: 'boolean' }, suitable: { type: 'boolean' } },
        required: ['n', 'pick', 'oneRight', 'suitable'],
        additionalProperties: false,
      },
    },
  },
  required: ['checks'],
  additionalProperties: false,
};

const textOf = (res: Anthropic.Message) => res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');

/** Write and check a new set of riddles. Always answers (never throws). */
export async function makeRiddles(env: Env, day: string, count: number, avoid: readonly string[]): Promise<RiddleReply> {
  if (!env.ANTHROPIC_API_KEY) return { ok: false, why: 'failed' };
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const theme = THEMES[Math.abs(Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)) % THEMES.length];
  try {
    // 1. write
    const w = await client.messages.create({
      model: env.RIDDLE_MODEL || 'claude-sonnet-5-5',
      max_tokens: 8000,
      output_config: { format: { type: 'json_schema', schema: WRITE_SCHEMA } },
      system: WRITE,
      messages: [{ role: 'user', content: `<already_used>\n${avoid.join('\n')}\n</already_used>\n\nWrite ${count} new riddles for ${day}. About half of them about today's topic, ${theme}; the rest on anything else above.` }],
    });
    if (w.stop_reason === 'refusal') return { ok: false, why: 'failed' };
    const written = (JSON.parse(textOf(w)) as { riddles?: unknown }).riddles;
    if (!Array.isArray(written)) return { ok: false, why: 'failed' };
    // the same checks the game uses, before the checker sees them (answers in a known order)
    const asked = cleanRiddles(
      (written as Written[]).map((r, i) => (r && typeof r === 'object' ? forCheck(r, i) : null)),
      [],
      RIDDLE_DAY.ask,
    );
    if (!asked.length) return { ok: false, why: 'failed' };

    // 2. check, blind: the checker sees the answers but not which is right
    const list = asked.map((r, n) => `${n}. ${r.q}\n  0: ${r.options[0]}\n  1: ${r.options[1]}\n  2: ${r.options[2]}`).join('\n\n');
    const c = await client.messages.create({
      model: env.LOMA_MODEL || 'claude-haiku-5-5',
      max_tokens: 6000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: CHECK_SCHEMA } },
      system: CHECK,
      messages: [{ role: 'user', content: `Check these ${asked.length} riddles:\n\n${list}` }],
    });
    if (c.stop_reason === 'refusal') return { ok: false, why: 'failed' };
    const kept: DayRiddle[] = keepChecked(asked, (JSON.parse(textOf(c)) as { checks?: unknown }).checks);
    console.log(`riddles ${day}: written ${written.length}, tidy ${asked.length}, passed the check ${kept.length}`);
    return { ok: true, riddles: kept };
  } catch (err) {
    const status = (err as { status?: number }).status;
    console.error('riddle brain:', status ?? '', (err as Error).message);
    return { ok: false, why: status === 429 || status === 529 ? 'busy' : 'failed' };
  }
}

/** What the Neighbourhood server calls through its RIDDLES service binding. */
export class RiddleMaker extends WorkerEntrypoint<Env> {
  async make(day: string, count: number, avoid: string[]): Promise<RiddleReply> {
    // what the server sent is checked again here before it goes into the request
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(day)) ? String(day) : new Date().toISOString().slice(0, 10);
    const n = Number.isInteger(count) ? Math.min(60, Math.max(6, count)) : RIDDLE_DAY.ask;
    const a = Array.isArray(avoid) ? avoid.filter((s) => typeof s === 'string').slice(-RIDDLE_DAY.avoid - 100).map((s) => s.slice(0, 200)) : [];
    return makeRiddles(this.env, d, n, a);
  }
}
