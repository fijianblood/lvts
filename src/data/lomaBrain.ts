// What Loma is told with every question: src/data/loma-knowledge.md (the business, prices, pages and games),
// followed by the step-by-step fixes from lvtsKnowledge.ts.
//
// To change what Loma knows about LvTS, edit loma-knowledge.md. The file is public (so is this repo, and the
// browser sends it with each chat), so never put codes, keys or private details in it.
// Plain code with no imports of its own, so the tests can read it.

import type { KnowledgeEntry } from './lvtsKnowledge.ts';

/** The chat server cuts off anything longer (maxKnowledgeChars in workers/loma/src/validate.ts). */
export const KNOWLEDGE_LIMIT = 80_000;

/** Ready-made answers that loma-knowledge.md already covers. They are still used when the AI can't be reached. */
export const COVERED_BY_FILE: readonly string[] = [
  'about-lvts', 'networking-setup', 'labview-student-help', 'ps5-service', 'computer-laptop-repair',
  'website-services', 'online-store', 'contact-hours', 'talk-to-human', 'greeting-hello', 'greeting-thanks',
  'greeting-bye', 'three-d-websites', 'lomavata-rewards', 'meditrack', 'free-tools', 'booking-warranty-payment',
  'store-shipping-returns', 'neuron-lab', 'lvts-app',
];

export function buildKnowledge(file: string, entries: readonly KnowledgeEntry[]): string {
  const fixes = entries.filter((e) => !COVERED_BY_FILE.includes(e.id)).map((e) => e.answer);
  return `${file.trim()}\n\n---\n\n## Step-by-step fixes\n\n${fixes.join('\n\n')}`;
}
