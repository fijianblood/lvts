// Loma's daily limits, so the Claude bill can't run away.
// Plain rules with no Cloudflare imports, so test/limits.test.ts can run them with
// node --test. The counts are kept by the Usage Durable Object (usage.ts).

export const DAILY = {
  /** Messages plus uploads per internet address. High because a school or a mobile network can share one address. */
  chatPerVisitor: 300,
  /** Questions that looked something up online, per internet address. */
  webPerVisitor: 30,
  /** Web searches for the whole site. */
  searchesPerSite: 200,
} as const;

export interface UsageStore {
  /** Adds n and returns the new total for that day and key. */
  add(day: string, key: string, n: number): number;
  /** The total for that day and key; 0 when there is none. */
  get(day: string, key: string): number;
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

/** Counts one message or upload; false when the visitor is over today's limit. */
export function take(store: UsageStore, now: Date, visitor: string): boolean {
  const day = fijiDay(now);
  store.dropBefore(day);
  return store.add(day, `chat:${visitor}`, 1) <= DAILY.chatPerVisitor;
}

/** Whether this visitor, and the site, may still look things up today. Counts nothing: most messages don't use the web. */
export function webLeft(store: UsageStore, now: Date, visitor: string): boolean {
  const day = fijiDay(now);
  return store.get(day, `web:${visitor}`) < DAILY.webPerVisitor && store.get(day, 'searches') < DAILY.searchesPerSite;
}

/** Counts a question that used the web, and the searches it made. Questions asked at the same moment can go slightly over. */
export function addWeb(store: UsageStore, now: Date, visitor: string, searches: number): void {
  const day = fijiDay(now);
  store.dropBefore(day);
  store.add(day, `web:${visitor}`, 1);
  if (searches > 0) store.add(day, 'searches', searches);
}

/** If the counter can't be reached: ordinary chat keeps working, web lookups (which cost more) stop. */
export const whenCounterFails = { chat: true, web: false };
