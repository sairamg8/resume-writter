// An interview is over at a time of its day, and the pages that say so read the clock only as they were drawn: with the
// tracker left open, a 10:30 interview was still the next one on the board's card, still ahead on the Summary and still
// in bold on the job page at noon, until midnight drew them again. Pinned: a minute after its time each has moved on, with
// the page left alone. On the real components (tests/pdf/fake-dom.mjs, loaded through Vite) over mocked timers.
// Fictional data only.
import { before, after, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const MINUTE = 60 * 1000;
const interviews = [
  { id: 'i1', date: '2026-10-10', time: '10:30', kind: 'HR Round', notes: '' },
  { id: 'i2', date: '2026-10-12', time: '09:00', kind: 'Final Round', notes: '' },
];
const jobs = [{ ...acme, status: 'interview', appliedDate: '', interviews }];

/** Component `name` of `file` drawn at 10:00 on 10 October 2026, with `wait(ms)` to let the time pass. */
async function openAtTen(file, name, props) {
  const Component = (await loadModule(file))[name];
  await import('./fake-dom.mjs'); // react-dom keeps the setTimeout it loads with: the real one
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(2026, 9, 10, 10, 0, 20).getTime() });
  // A browser's clearTimeout takes the null of a clock not yet set; the mocked one of some Node versions throws on it.
  const clear = globalThis.clearTimeout;
  globalThis.clearTimeout = (id) => { if (id != null) clear(id); };
  const page = await render(Component, props);
  return {
    ...page,
    wait: (ms) => page.view.act(() => mock.timers.tick(ms)),
    // Unmounted first: the clock clears its timer with the clearTimeout that belongs to it.
    async close() { await page.view.unmount(); mock.timers.reset(); },
  };
}

it("the board's card goes on to the next interview once the time of the first has passed", async () => {
  const page = await openAtTen('/src/components/job/KanbanView.jsx', 'KanbanView', { jobs, updateJob() {}, onNavigate() {}, onDelete() {} });
  try {
    page.wait(30 * MINUTE);
    assert.match(page.text(), /10 Oct, 10:30/, 'at 10:30 it is on');
    page.wait(MINUTE);
    assert.match(page.text(), /12 Oct, 09:00/);
    assert.doesNotMatch(page.text(), /10:30/);
  } finally {
    await page.close();
  }
});

it('the Summary takes it off the interviews ahead', async () => {
  const page = await openAtTen('/src/components/job/JobSummary.jsx', 'JobSummary', { jobs, onOpen() {} });
  try {
    page.wait(30 * MINUTE);
    assert.match(page.text(), /10 Oct, 10:30.*12 Oct, 09:00/);
    page.wait(MINUTE);
    assert.match(page.text(), /Upcoming interviews.*12 Oct, 09:00/);
    assert.doesNotMatch(page.text(), /10:30/);
  } finally {
    await page.close();
  }
});

it("the job page's card draws it quieter", async () => {
  const page = await openAtTen('/src/components/job/Interviews.jsx', 'Interviews', { interviews, onChange() {} });
  try {
    const bold = (when) => /font-semibold/.test(page.all().find((el) => el.tagName === 'P' && el.textContent.endsWith(when)).getAttribute('class'));
    page.wait(30 * MINUTE);
    assert.deepEqual([bold('10 Oct, 10:30'), bold('12 Oct, 09:00')], [true, true]);
    page.wait(MINUTE);
    assert.deepEqual([bold('10 Oct, 10:30'), bold('12 Oct, 09:00')], [false, true]);
  } finally {
    await page.close();
  }
});
