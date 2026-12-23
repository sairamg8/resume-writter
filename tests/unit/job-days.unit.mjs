// A job's days as they are stored (src/utils/jobDays.js). A browser's date box gives a year typed with two digits as the
// year 26: '0026-10-15' was stored as it came, so a follow-up set for next month was due at once and a deadline had passed
// the day it was set. The other forms a day comes in: 105-r5-hunt5-job-import-dates.unit.mjs. And the times of its history
// (historyTime), from the ways an imported file writes one. Fictional data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completeJob, jobDay } from '../../src/utils/normalizeJob.js';
import { historyTime } from '../../src/utils/jobDays.js';
import { applyEdits } from '../../src/utils/jobEdits.js';
import { isFollowUpDue } from '../../src/utils/jobQuery.js';

const NOW = new Date(2026, 8, 22, 15);
const job = (extra = {}) => ({
  id: 'j1', company: 'Acme', role: 'Dev', status: 'applied', appliedDate: '', deadline: '', followUpDate: '', notes: '', todos: [],
  statusHistory: [{ status: 'applied', changedAt: 1000 }], createdAt: 1000, updatedAt: 1000, ...extra,
});

test('a year typed with two digits is this century\'s; any other day stays as it is', () => {
  assert.equal(jobDay('0026-10-15'), '2026-10-15');
  assert.equal(jobDay('0010-01-31'), '2010-01-31');
  for (const day of ['2026-10-15', '1999-12-31', '0202-10-15', '']) assert.equal(jobDay(day), day);
});

test('one digit is a year half typed, not a year of the 2000s', () => {
  for (const day of ['0002-10-15', '0009-10-15']) assert.equal(jobDay(day), day);
});

test('an edit stores each of the job\'s days so, and text that looks like one as typed', () => {
  const out = applyEdits(job(), { appliedDate: '0026-09-01', deadline: '0026-10-30', followUpDate: '0026-10-15', notes: '0026-10-15' }, NOW.getTime());
  assert.deepEqual([out.appliedDate, out.deadline, out.followUpDate, out.notes], ['2026-09-01', '2026-10-30', '2026-10-15', '0026-10-15']);
  assert.equal(isFollowUpDue(out, NOW), false, 'before: due the day it was set');
});

test('the day the job has, typed again with a short year, is no edit', () => {
  const same = job({ deadline: '2026-10-30' });
  assert.equal(applyEdits(same, { deadline: '0026-10-30' }, NOW.getTime()), same);
});

test('a job added or loaded with such a day gets it right too', () => {
  assert.equal(completeJob(job({ deadline: '0026-10-30' })).deadline, '2026-10-30');
});

test('a time written as text is its ms: a moment, a day of the user\'s own, ms or seconds', () => {
  assert.equal(historyTime('2026-01-15T10:00:00Z'), Date.UTC(2026, 0, 15, 10));
  assert.equal(historyTime(' 2026-01-15 '), new Date(2026, 0, 15).getTime(), 'before: midnight in Greenwich, 14 January in America');
  assert.equal(historyTime('1768471200000'), 1768471200000);
  assert.equal(historyTime('1768471200'), 1768471200000, 'before: 21 January 1970');
  assert.equal(historyTime(1000), 1000, 'a number is ms as it is');
});

test('what names no time is none', () => {
  for (const v of ['', '  ', 'yesterday', '2026', null, undefined, NaN, {}]) assert.equal(historyTime(v), null, String(v));
});
