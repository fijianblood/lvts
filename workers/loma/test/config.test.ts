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
