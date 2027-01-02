// Run with: npm test (in workers/loma)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test("Cloudflare's logs do not keep visitors' internet addresses", () => {
  // Invocation logs hold the request headers, which include the address and the uploaded file's name.
  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"invocation_logs": false/);
  assert.doesNotMatch(config, /"invocation_logs": true/);
});

test('released database steps stay as they were, and the counter is a new step', () => {
  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"tag": "v1", "new_sqlite_classes": \["LomaDesk"\]/);
  assert.match(config, /"tag": "v2", "new_sqlite_classes": \["Usage"\]/);
});

test('the knowledge is saved on its own, so visitors share one copy', () => {
  const code = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
  assert.match(code, /text: instructions, cache_control: \{ type: 'ephemeral' \}/);
});
