// Loma's daily limits, so the Claude bill can't run away.
// Plain rules with no Cloudflare imports, so test/limits.test.ts can run them with
// node --test. The counts are kept by the Usage Durable Object (usage.ts).

/** 'chat': a message or an upload. 'web': a question that looks something up online. */
export type UsageKind = 'chat' | 'web';

export const DAILY = {
  /** Messages plus uploads per internet address. High because a school or a mobile network can share one address. */
  chatPerVisitor: 300,
  /** Web or GitHub questions per internet address. */
  webPerVisitor: 30,
  /** Web searches for the whole site. */
  searchesPerSite: 200,
} as const;

export interface UsageStore {
  /** Adds n and returns the new total for that day and key. */
  add(day: string, key: string, n: number): number;
  /** Forgets every day before this one. */
  dropBefore(day: string): void;
}

/** The date in Fiji (UTC+12, no daylight saving), as YYYY-MM-DD. */
export function fijiDay(now: Date): string {
  return new Date(now.getTime() + 12 * 3600_000).toISOString().slice(0, 10);
}

/** What counts as one visitor's address: IPv4 whole; IPv6 by its network (first four groups), since one home gets many. */
export function addressKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill('0'), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

/** Counts one use; false when the visitor is over today's limit. */
export function take(store: UsageStore, now: Date, visitor: string, kind: UsageKind): boolean {
  const day = fijiDay(now);
  store.dropBefore(day);
  const limit = kind === 'web' ? DAILY.webPerVisitor : DAILY.chatPerVisitor;
  return store.add(day, `${kind}:${visitor}`, 1) <= limit;
}

/** Counts searches made for the whole site; false once today's total reaches the limit. */
export function addSearches(store: UsageStore, now: Date, n: number): boolean {
  const day = fijiDay(now);
  store.dropBefore(day);
  return store.add(day, 'searches', n) < DAILY.searchesPerSite;
}

/** If the counter can't be reached: ordinary chat keeps working, web lookups (which cost more) stop. */
export function whenCounterFails(kind: UsageKind): boolean {
  return kind === 'chat';
}
