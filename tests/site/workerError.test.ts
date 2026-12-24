// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorkerError, limitMessage, uploadProblem } from '../../src/lib/workerError.ts';

test('only the daily limit is shown as a limit message', () => {
  assert.equal(limitMessage(new WorkerError(429, 'Try tomorrow', 'daily_limit')), 'Try tomorrow');
  assert.equal(limitMessage(new WorkerError(429, 'Loma is busy')), null);
  assert.equal(limitMessage(new Error('offline')), null);
});

test('a refused upload says why, and the daily limit is not hidden behind the file name', () => {
  assert.equal(uploadProblem(new WorkerError(429, 'Try tomorrow', 'daily_limit'), 'photo.jpg'), 'Try tomorrow.');
  assert.equal(uploadProblem(new WorkerError(415, 'Not accepted'), 'photo.jpg'), 'photo.jpg: Not accepted.');
  assert.equal(uploadProblem(new Error('offline'), 'photo.jpg'), "photo.jpg couldn't be uploaded. Check your connection and try again.");
});
