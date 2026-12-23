// Unit tests for the rule behind the Job Tracker's "Needs action" filter (src/utils/jobAttention.js): an open
// job whose follow-up is due, or whose deadline is today or in the next 3 days. Every date is relative to one
// fixed `now`. Run: yarn test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsAction } from '../../src/utils/jobAttention.js';

/** Tuesday 2026-09-22, 23:30 local time: late in the day, so a count of hours would be a day off. */
const NOW = new Date(2026, 8, 22, 23, 30);
const job = (extra = {}) => ({ id: 'j', status: 'applied', deadline: '', followUpDate: '', ...extra });

test('a follow-up needs action from its day on, not before', () => {
  assert.equal(needsAction(job({ followUpDate: '2026-09-23' }), NOW), false);
  assert.equal(needsAction(job({ followUpDate: '2026-09-22' }), NOW), true);
  assert.equal(needsAction(job({ followUpDate: '2026-08-01' }), NOW), true, 'overdue still wants doing');
});

test('a deadline needs action today and in the 3 days before it, and not once it has passed', () => {
  const days = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-25', '2026-09-26'];
  assert.deepEqual(days.map((deadline) => needsAction(job({ deadline }), NOW)), [false, true, true, true, false]);
  assert.equal(needsAction(job({ deadline: '2026-09-25' }), new Date(2026, 8, 22, 0, 5)), true, 'the same just after midnight');
});

test('either date is enough, and a job with neither needs nothing', () => {
  assert.equal(needsAction(job({ deadline: '2026-12-01', followUpDate: '2026-09-20' }), NOW), true);
  assert.equal(needsAction(job({ deadline: '2026-09-23', followUpDate: '2026-12-01' }), NOW), true);
  assert.equal(needsAction(job(), NOW), false);
  assert.equal(needsAction({ id: 'old', status: 'applied' }, NOW), false, 'a job saved before the fields existed');
});

test('a closed job never needs action; every open status can', () => {
  const due = { deadline: '2026-09-22', followUpDate: '2026-09-22' };
  for (const status of ['on_hold', 'rejected', 'withdrawn']) assert.equal(needsAction(job({ ...due, status }), NOW), false, status);
  for (const status of ['saved', 'applied', 'phone_screen', 'interview', 'offer']) assert.equal(needsAction(job({ ...due, status }), NOW), true, status);
});

test('a date that is no calendar day is not acted on', () => {
  assert.equal(needsAction(job({ deadline: 'next week', followUpDate: 'soon' }), NOW), false);
});
