// The Job Tracker's status chips counted every job, so with a search typed "Interview 1" opened on nothing;
// and a chip went away with the last job at its status even while the board was filtered by it. They count
// what the search keeps, and stay while their status has a job or is the filter. The List, filtered down to
// nothing, told the user to add a job; it now says "No jobs match" with Clear filters, as the Board does.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { MemoryStorage } from './100-r4-job-helpers.mjs';
import { JOBS, openTracker } from './660-job-helpers.mjs';

before(setup);
after(teardown);

it('a chip counts the jobs the search keeps, and stays when that is none', async () => {
  const page = await openTracker();
  try {
    assert.deepEqual(page.chips(), ['Applied 1', 'Interview 1', 'Rejected 1']);
    page.search('frontend');
    assert.deepEqual(page.chips(), ['Applied 1', 'Interview 0', 'Rejected 1']);
    page.search('');
    assert.deepEqual(page.chips(), ['Applied 1', 'Interview 1', 'Rejected 1']);
  } finally { await page.close(); }
});

it('the chip of the status filtered by stays when its last job is gone, and pressing it shows the rest', async () => {
  const session = new MemoryStorage();
  session.setItem('cpwtcv_jobs_status', JSON.stringify('offer'));
  const page = await openTracker(JOBS, { session });
  try {
    assert.deepEqual(page.shown(), []);
    assert.deepEqual(page.pressed(), ['Offer 0']);
    page.press(page.button('Offer 0'));
    assert.deepEqual(page.shown(), ['Acme', 'Beta Labs', 'Cobalt']);
    assert.deepEqual(page.chips(), ['Applied 1', 'Interview 1', 'Rejected 1'], 'no job is at Offer: its chip goes once it is off');
  } finally { await page.close(); }
});

it('the List with nothing to show says no jobs match, and Clear filters brings them back', async () => {
  const page = await openTracker(JOBS, { path: '/jobs?view=list' });
  try {
    page.press(page.button('Interview 1'));
    page.search('frontend');
    assert.match(page.text(), /No jobs match/);
    assert.doesNotMatch(page.text(), /No jobs here/);
    page.press(page.button('Clear filters'));
    assert.deepEqual(page.shown(), ['Acme', 'Beta Labs', 'Cobalt']);
    assert.deepEqual(page.pressed(), []);
  } finally { await page.close(); }
});

it('the List with no jobs at all still says to add one, also with a search left from earlier', async () => {
  const page = await openTracker([], { path: '/jobs?view=list' });
  try {
    assert.match(page.text(), /No jobs here/);
    page.search('frontend');
    assert.match(page.text(), /No jobs here/);
    assert.doesNotMatch(page.text(), /No jobs match/);
  } finally { await page.close(); }
});
