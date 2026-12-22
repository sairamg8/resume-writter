// The Overview tab's deadline words ('Coming up soon!', 'Deadline has passed') were worked out from the clock as the
// tab was drawn, and nothing drew it again at midnight: a job page left open overnight kept saying 'Coming up soon!'
// about a deadline that had gone, while the Details box beside it (DatePill, useToday) already said it was over.
// Pinned: the words change at the local midnight with the page left alone, and an open page of a closed job still
// says nothing. On the real OverviewTab (tests/pdf/fake-dom.mjs, loaded through Vite) over mocked timers.
import { before, after, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const MINUTE = 60 * 1000;

async function openAt(job, now) {
  const { OverviewTab } = await loadModule('/src/components/job/OverviewTab.jsx');
  await import('./fake-dom.mjs'); // react-dom keeps the setTimeout it loads with: the real one
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: now.getTime() });
  // A browser's clearTimeout takes the null of a clock not yet set; the mocked one of some Node versions throws on it.
  const clear = globalThis.clearTimeout;
  globalThis.clearTimeout = (id) => { if (id != null) clear(id); };
  const page = await render(OverviewTab, { job, set() {}, resumes: [], navigate() {} });
  return {
    text: page.text,
    wait: (ms) => page.view.act(() => mock.timers.tick(ms)),
    // Unmounted first: the clock clears its timer with the clearTimeout that belongs to it.
    async close() { await page.view.unmount(); mock.timers.reset(); },
  };
}

it('a deadline of today reads as passed once midnight is over, with the page left open', async () => {
  const page = await openAt({ ...acme, deadline: '2026-10-10' }, new Date(2026, 9, 10, 23, 30));
  try {
    assert.match(page.text(), /Coming up soon!/);
    page.wait(20 * MINUTE);
    assert.match(page.text(), /Coming up soon!/, 'still its own day at 23:50');
    page.wait(11 * MINUTE);
    assert.match(page.text(), /Deadline has passed/, 'at 00:01 the day is over');
    assert.doesNotMatch(page.text(), /Coming up soon!/);
  } finally {
    await page.close();
  }
});

it('a closed job has no deadline to chase, before midnight or after', async () => {
  const page = await openAt({ ...acme, status: 'rejected', deadline: '2026-10-10' }, new Date(2026, 9, 10, 23, 30));
  try {
    page.wait(31 * MINUTE);
    assert.doesNotMatch(page.text(), /Coming up soon!|Deadline has passed/);
  } finally {
    await page.close();
  }
});
