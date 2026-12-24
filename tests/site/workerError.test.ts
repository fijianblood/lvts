// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorkerError, limitMessage } from '../../src/lib/workerError.ts';

test('only the daily limit is shown as a limit message', () => {
  assert.equal(limitMessage(new WorkerError(429, 'Try tomorrow', 'daily_limit')), 'Try tomorrow');
  assert.equal(limitMessage(new WorkerError(429, 'Loma is busy')), null);
  assert.equal(limitMessage(new Error('offline')), null);
});
