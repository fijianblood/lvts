// The web pages behind one of Loma's answers, sent by her Worker (workers/loma/src/web.ts).

export interface Source {
  url: string;
  title: string;
  /** The site's address without "www.", so people can see where a link goes. */
  site: string;
}

/** Keeps only real web links: the titles and addresses come from other people's pages. */
export function cleanSources(v: unknown): Source[] {
  if (!Array.isArray(v)) return [];
  const out: Source[] = [];
  for (const s of v as ({ url?: unknown; title?: unknown } | null)[]) {
    if (typeof s?.url !== 'string') continue;
    try {
      const u = new URL(s.url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
      const site = u.hostname.replace(/^www\./, '');
      out.push({ url: s.url, title: typeof s.title === 'string' && s.title.trim() ? s.title.trim().slice(0, 120) : site, site });
    } catch {
      // not a web address
    }
  }
  return out.slice(0, 6);
}
