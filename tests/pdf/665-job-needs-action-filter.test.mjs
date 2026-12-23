// The Job Tracker's "Needs action" filter: a chip with the number of open jobs whose follow-up is due or
// whose deadline is near (the rule: tests/unit/job-attention.unit.mjs). It narrows the Board and the List
// together with the search and a status, is remembered for the tab's session, and is not there when no job
// needs action, unless it is on.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { MemoryStorage, acme, dayFromToday } from './100-r4-job-helpers.mjs';
import { JOBS as QUIET, openTracker } from './660-job-helpers.mjs';

before(setup);
after(teardown);

const JOBS = [
  { ...acme, id: 'a', company: 'Acme', role: 'Frontend Dev', status: 'applied', followUpDate: dayFromToday(-2) },
  { ...acme, id: 'b', company: 'Beta Labs', role: 'QA Engineer', status: 'interview', deadline: dayFromToday(1) },
  { ...acme, id: 'c', company: 'Cobalt', role: 'Frontend Lead', status: 'rejected', followUpDate: dayFromToday(-2) },
  { ...acme, id: 'd', company: 'Delta Foods', role: 'Frontend Dev', status: 'applied', deadline: dayFromToday(30) },
];

it('the chip keeps the open jobs with a follow-up due or a deadline near, and a second press shows all', async () => {
  const page = await openTracker(JOBS);
  try {
    page.press(page.button('Needs action 2'));
    assert.deepEqual(page.shown(), ['Acme', 'Beta Labs']);
    assert.deepEqual(page.pressed(), ['Needs action 2']);
    assert.match(page.text(), /2 results/);
    page.press(page.button('Needs action 2'));
    assert.deepEqual(page.shown(), ['Acme', 'Beta Labs', 'Cobalt', 'Delta Foods']);
  } finally { await page.close(); }
});

it('it combines with the search and a status, and each chip counts what pressing it would show', async () => {
  const page = await openTracker(JOBS, { path: '/jobs?view=list' });
  try {
    page.search('frontend');
    assert.ok(page.button('Needs action 1'), 'of the three found, one needs action');
    page.search('');
    page.press(page.button('Applied 2'));
    page.press(page.button('Needs action 1'));
    assert.deepEqual(page.shown(), ['Acme']);
    assert.deepEqual(page.chips(), ['Needs action 1', 'Applied 1', 'Interview 1', 'Rejected 0']);
    page.search('delta');
    assert.match(page.text(), /No jobs match/);
    page.press(page.button('Clear filters'));
    assert.deepEqual(page.pressed(), []);
    assert.deepEqual(page.shown(), ['Acme', 'Beta Labs', 'Cobalt', 'Delta Foods']);
  } finally { await page.close(); }
});

it('it is remembered in the tab, and Clear turns it off', async () => {
  const session = new MemoryStorage();
  const first = await openTracker(JOBS, { session });
  try { first.press(first.button('Needs action 2')); } finally { await first.close(); }
  const again = await openTracker(JOBS, { session });
  try {
    assert.deepEqual(again.shown(), ['Acme', 'Beta Labs']);
    again.press(again.button('Clear'));
    assert.deepEqual(again.shown(), ['Acme', 'Beta Labs', 'Cobalt', 'Delta Foods']);
  } finally { await again.close(); }
});

it('with nothing to act on there is no chip, unless the filter is on', async () => {
  const quiet = await openTracker(QUIET);
  try {
    assert.equal(quiet.button(/Needs action/), undefined);
  } finally { await quiet.close(); }
  const session = new MemoryStorage();
  session.setItem('cpwtcv_jobs_needs_action', 'true');
  const on = await openTracker(QUIET, { session });
  try {
    assert.deepEqual(on.shown(), []);
    on.press(on.button('Needs action 0'));
    assert.deepEqual(on.shown(), ['Acme', 'Beta Labs', 'Cobalt']);
    assert.equal(on.button(/Needs action/), undefined);
  } finally { await on.close(); }
});
