// The Summary listed the deadlines ahead and the follow-ups due, and said nothing about an interview tomorrow.
// Pinned: an "Upcoming interviews" card lists those of the open jobs in the next 14 days, soonest first, each with
// its company, kind, role and time, and opens its job; past six the rest are counted, as the deadlines are; with
// none there is no card. On the real JobSummary (tests/pdf/fake-dom.mjs, loaded through Vite). Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, dayFromToday, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const kids = (el) => el.childNodes.filter((n) => n.nodeType === 1);
const interview = (id, days, rest = {}) => ({ id, date: dayFromToday(days), time: '10:00', kind: 'HR Round', notes: '', ...rest });

async function summary(jobs) {
  const { JobSummary } = await loadModule('/src/components/job/JobSummary.jsx');
  const { interviewWhen } = await loadModule('/src/utils/jobInterviews.js');
  const opened = [];
  const page = await render(JobSummary, { jobs, onOpen: (id) => opened.push(id) });
  const card = page.all().find((el) => el.tagName === 'SECTION' && el.firstChild?.firstChild?.textContent === 'Upcoming interviews');
  const list = card && kids(card).find((el) => el.tagName === 'UL');
  return { page, opened, card, when: interviewWhen, buttons: list ? kids(list).map((li) => kids(li)[0]) : [] };
}

it('the interviews of the next two weeks are listed soonest first, and each opens its job', async () => {
  const later = interview('i1', 9);
  const soon = interview('i2', 2, { time: '14:30', kind: 'Final Round' });
  const { page, opened, buttons, when } = await summary([
    { ...acme, id: 'a', company: 'Acme', role: 'Dev', interviews: [later, interview('old', -2), interview('far', 15)] },
    { ...acme, id: 'b', company: 'Beta', role: '', interviews: [soon] },
    { ...acme, id: 'c', company: 'Gamma', status: 'rejected', interviews: [interview('i3', 1)] },
  ]);
  try {
    assert.equal(buttons.length, 2);
    assert.match(buttons[0].textContent, /BetaFinal Round/);
    assert.ok(buttons[0].textContent.endsWith(when(soon)), buttons[0].textContent);
    assert.match(buttons[1].textContent, /AcmeHR Round · Dev/);
    assert.ok(buttons[1].textContent.endsWith(when(later)), buttons[1].textContent);
    page.fire(buttons[0], 'onClick');
    page.fire(buttons[1], 'onClick');
    assert.deepEqual(opened, ['b', 'a']);
  } finally {
    await page.view.unmount();
  }
});

it('with more than six the rest are counted', async () => {
  const { page, buttons, card } = await summary([{ ...acme, interviews: [1, 2, 3, 4, 5, 6, 7, 8].map((d) => interview(`i${d}`, d)) }]);
  try {
    assert.equal(buttons.length, 6);
    assert.match(card.textContent, /\+2 more interviews ahead/);
  } finally {
    await page.view.unmount();
  }
});

it('with none ahead there is no card', async () => {
  const { page, card } = await summary([{ ...acme, interviews: [interview('old', -1), interview('undated', 1, { date: '' })] }, { ...acme, id: 'b' }]);
  try {
    assert.equal(card, undefined);
    assert.match(page.text(), /Upcoming deadlines/);
  } finally {
    await page.view.unmount();
  }
});
