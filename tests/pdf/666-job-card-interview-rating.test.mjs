// A Board card shows the job's next interview ("Thu 24 Sep, 10:00") and how exciting it is (1 to 5): both
// were on the job's own page only. Nothing is drawn for an interview that is over, on a closed job, or for a
// rating of 0. Which interview is next, and its words, are src/utils/jobInterviews.js's. The real KanbanView
// (tests/pdf/fake-dom.mjs, loaded through Vite). Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, dayFromToday, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const quiet = { ...acme, status: 'interview', appliedDate: '', deadline: '', todos: [], interviews: [], excitement: 0 };
const interview = (id, days, time = '10:00') => ({ id, date: dayFromToday(days), time, kind: 'Video call', notes: '' });

/** The board of one `job`: its text, and the element with a title starting `Next interview` or `Excitement`. */
async function card(job, check) {
  const { KanbanView } = await loadModule('/src/components/job/KanbanView.jsx');
  const page = await render(KanbanView, { jobs: [job], updateJob() {}, onNavigate() {}, onDelete() {} });
  const titled = (start) => page.all().find((el) => el.getAttribute('title')?.startsWith(start));
  try {
    check({ titled });
  } finally { await page.view.unmount(); }
}

it('the soonest interview still ahead is on the card, with its day and time', async () => {
  const { interviewWhen } = await loadModule('/src/utils/jobInterviews.js');
  const next = interview('i2', 3);
  await card({ ...quiet, interviews: [interview('i3', 9), interview('i1', -5), next] }, ({ titled }) => {
    const line = titled('Next interview');
    assert.ok(line, 'the card has an interview line');
    assert.equal(line.textContent, interviewWhen(next));
    assert.match(line.textContent, /10:00/);
  });
});

it('an interview that is over, or one of a closed job, is not on the card', async () => {
  await card({ ...quiet, interviews: [interview('i1', -5)] }, ({ titled }) => assert.equal(titled('Next interview'), undefined));
  await card({ ...quiet, status: 'withdrawn', interviews: [interview('i1', 3)] }, ({ titled }) => assert.equal(titled('Next interview'), undefined));
});

it('the rating shows from 1 to 5, and nothing at 0', async () => {
  await card({ ...quiet, excitement: 4 }, ({ titled }) => {
    assert.equal(titled('Excitement')?.textContent.trim(), '4/5');
    assert.equal(titled('Excitement').getAttribute('title'), 'Excitement: 4 of 5');
  });
  await card(quiet, ({ titled }) => assert.equal(titled('Excitement'), undefined));
});
