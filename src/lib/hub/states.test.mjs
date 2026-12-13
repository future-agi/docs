import assert from 'node:assert/strict';
import test from 'node:test';
import { SUBMISSION_STATES } from './states.mjs';

test('check errors describe the workflow without a future retry promise', () => {
  const text = SUBMISSION_STATES.find((row) => row.state === 'check_error').meaning;
  assert.equal(text, 'We could not run the checks after three tries. A maintainer is told and runs them again; you do not need to upload again.');
  assert.doesNotMatch(text, /will|has been told/);
});

test('/hub/submit lists every submission state of SPEC §3.1, in order', () => {
  assert.deepEqual(SUBMISSION_STATES.map((row) => row.state), [
    'received', 'checking', 'checks_failed', 'check_error', 'in_review', 'changes_requested', 'rejected', 'approved', 'withdrawn', 'superseded'
  ]);
  for (const row of SUBMISSION_STATES) {
    assert.ok(row.label && row.meaning, row.state);
    assert.doesNotMatch(`${row.label} ${row.meaning}`, new RegExp(['com' + 'ment', 're' + 'ply', 'ques' + 'tion', 'discus' + 'sion'].join('|'), 'i'), row.state);
  }
});
