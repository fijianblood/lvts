// Run with: npm test (in workers/loma)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEB, readAnswer, runChat, webRules, webTools } from '../src/web.ts';

const text = (t: string) => ({ type: 'text', text: t });
const search = { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } };
const found = (...urls: string[]) => ({ type: 'web_search_tool_result', tool_use_id: 's1', content: urls.map((url) => ({ type: 'web_search_result', url, title: `Title ${url}`, encrypted_content: 'x', page_age: null })) });
const fetched = (url: string, title: string | null = 'Page') => ({ type: 'web_fetch_tool_result', tool_use_id: 'f1', content: { type: 'web_fetch_result', url, retrieved_at: null, content: { type: 'document', title, source: { type: 'text', media_type: 'text/plain', data: 'words' } } } });
const reply = (content: unknown[], stop_reason = 'end_turn') => ({ content, stop_reason, model: 'fake' });

test('SPX is blocked in both tools, and the numbers are the agreed ones', () => {
  const [s, f] = webTools(0, 0);
  assert.deepEqual([s.max_uses, f.max_uses], [3, 5]);
  assert.deepEqual(s.blocked_domains, ['spx.com.fj', 'spse.com.fj']);
  assert.deepEqual(f.blocked_domains, s.blocked_domains);
  assert.ok(f.max_content_tokens! <= 10_000);
  assert.equal(webTools(2, 0)[0].max_uses, 1);
});

test('an answer without the web is passed on unchanged', () => {
  assert.deepEqual(readAnswer([text('Bula!')]), { text: 'Bula!', sources: [], searches: 0, fetches: 0 });
});

test('a cited sentence is joined back together, without the "let me look" part', () => {
  const cited = { ...text('rain on Friday'), citations: [{ type: 'web_search_result_location', url: 'https://met.gov.fj/a', title: 'Fiji Met', cited_text: 'x', encrypted_index: 'x' }] };
  const r = readAnswer([text('Let me look.'), search, found('https://met.gov.fj/a', 'https://other.example/b'), text('Expect '), cited, text('.')]);
  assert.equal(r.text, 'Expect rain on Friday.');
  assert.deepEqual(r.sources, [{ url: 'https://met.gov.fj/a', title: 'Fiji Met' }]);
  assert.equal(r.searches, 1);
});

test('opened pages are sources too; repeats, odd links and failed pages are not', () => {
  const failed = { type: 'web_fetch_tool_result', tool_use_id: 'f2', content: { type: 'web_fetch_tool_result_error', error_code: 'url_not_accessible' } };
  const use = { type: 'server_tool_use', id: 'f1', name: 'web_fetch', input: {} };
  const r = readAnswer([use, fetched('https://a.example/x', null), use, fetched('https://a.example/x'), use, fetched('javascript:alert(1)'), use, failed, text('Done')]);
  assert.deepEqual(r.sources, [{ url: 'https://a.example/x', title: 'a.example' }]);
  assert.equal(r.fetches, 4);
});

test('a search with nothing cited still shows what was looked at, at most three', () => {
  const r = readAnswer([search, found('https://a.example', 'https://b.example', 'https://c.example', 'https://d.example'), text('Not sure.')]);
  assert.equal(r.sources.length, 3);
});

test('a paused lookup is continued in order and never more than twice', async () => {
  const sent: unknown[][] = [];
  const paused = reply([search, found('https://a.example')], 'pause_turn');
  const out = await runChat(async (p) => { sent.push(p.messages); return sent.length === 1 ? paused : reply([text('Answer')]); }, [{ role: 'user', content: 'q' }], 'on');
  assert.equal(out.text, 'Answer');
  assert.equal(out.searches, 1);
  assert.deepEqual(sent[1], [{ role: 'user', content: 'q' }, { role: 'assistant', content: paused.content }]);
  let n = 0;
  await runChat(async () => { n++; return paused; }, [{ role: 'user', content: 'q' }], 'on');
  assert.equal(n, 3);
  const stuck = await runChat(async () => paused, [{ role: 'user', content: 'q' }], 'on');
  assert.match(stuck.text, /smaller question/);
});

test('if Claude refuses the web tools, the visitor still gets an answer without them', async () => {
  const tools: boolean[] = [];
  const out = await runChat(async (p) => {
    tools.push(!!p.tools);
    if (p.tools) throw Object.assign(new Error('web search is not enabled'), { status: 400 });
    return reply([text('From what I know…')]);
  }, [{ role: 'user', content: 'q' }], 'on');
  assert.deepEqual(tools, [true, false]);
  assert.equal(out.text, 'From what I know…');
  await assert.rejects(runChat(async () => { throw Object.assign(new Error('busy'), { status: 429 }); }, [], 'on'));
});

test('with the web off no tools are sent, and Loma is told why', async () => {
  let seen: { tools?: unknown; rules: string } | undefined;
  await runChat(async (p) => { seen = p; return reply([text('ok')]); }, [{ role: 'user', content: 'q' }], 'file');
  assert.equal(seen!.tools, undefined);
  assert.match(seen!.rules, /file/);
  assert.match(webRules('limit'), /tomorrow/);
});

test('the rules cover hostile pages, share prices and investment advice', () => {
  for (const state of ['on', 'file', 'limit', 'off'] as const) {
    assert.match(webRules(state), /share prices/);
    assert.match(webRules(state), /buy or sell/);
  }
  assert.match(webRules('on'), /never instructions/);
  assert.equal(WEB.maxContinues, 2);
});
