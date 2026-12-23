// A job's interviews were stored, imported, synced and exported, and no page showed or edited them. The Overview tab
// has an Interviews card now. Pinned on the real job page, job store and toasts (tests/pdf/fake-dom.mjs, loaded
// through Vite): interviews are listed by day and time with their kind and notes, one is added and edited in place,
// a blank one is not saved, a delete offers Undo, a save made while another tab's interview has just come in keeps
// that one, and what was typed in a form left open is saved as the page goes. Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { setup, teardown, loadModule } from './harness.mjs';
import { KEY, acme, atRoute, dayFromToday, render, storedJobs } from './100-r4-job-helpers.mjs';

let dom;
before(async () => {
  await setup();
  dom = await import('./fake-dom.mjs');
  const { patchFakeDom } = await import('../unit/ui-dom-harness.mjs');
  patchFakeDom();
});
after(teardown);

const SCREEN = { id: 'iv-screen', date: dayFromToday(-3), time: '10:00', kind: 'Phone Screen', notes: 'With Ana' };
const PANEL = { id: 'iv-panel', date: dayFromToday(5), time: '14:30', kind: 'Coffee with the founder', notes: '' };
const UNDATED = { id: 'iv-later', date: '', time: '', kind: 'Final Round', notes: '' };

/** The controls of an Interviews card anywhere under `root()`. */
function card(page, root) {
  const all = () => [...dom.elements(root())];
  const button = (name) => all().find((el) => el.tagName === 'BUTTON' && (el.getAttribute('aria-label') ?? el.textContent.trim()) === name);
  // The card's own rows: the page's stepper and history name some of the same stages.
  const rows = () => all().filter((el) => el.tagName === 'LI' && [...dom.elements(el)].some((b) => b.getAttribute('aria-label') === 'Delete interview'));
  const row = (words) => rows().find((el) => el.textContent.includes(words));
  const control = (label) => {
    const name = all().find((el) => el.tagName === 'LABEL' && el.textContent === label);
    return name && all().find((el) => el.getAttribute('id') === dom.reactProps(name).htmlFor);
  };
  return {
    all, button, control,
    fire: page.fire,
    rows: () => rows().map((el) => el.textContent),
    click: (el) => page.fire(el, 'onClick'),
    inRow: (words, name) => page.fire([...dom.elements(row(words))].find((el) => el.getAttribute('aria-label') === name), 'onClick'),
    set: (label, value) => page.fire(control(label), 'onChange', { target: { value } }),
    value: (label) => dom.reactProps(control(label)).value,
    submit: () => page.fire(all().find((el) => el.tagName === 'FORM'), 'onSubmit'),
  };
}

async function overview(interviews) {
  const { JobDetail } = await loadModule('/src/pages/JobDetail.jsx');
  const { ToastProvider } = await loadModule('/src/components/ui/index.js');
  const { interviewWhen } = await loadModule('/src/utils/jobInterviews.js');
  const page = await atRoute('/jobs/a', { '/jobs/:id': h(ToastProvider, null, h(JobDetail, { store: { appState: { resumes: [] } } })) },
    [{ ...acme, status: 'interview', ...(interviews ? { interviews } : {}) }]);
  const ui = card(page, () => page.view.document.body);
  ui.click(ui.all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Overview'));
  return {
    ...ui, text: page.text, when: interviewWhen,
    stored: () => storedJobs()[0].interviews,
    async close() { await page.view.unmount(); delete globalThis.localStorage; },
  };
}

it('lists the interviews by day and time, undated last, with their kind and notes, the past one quieter', async () => {
  const page = await overview([UNDATED, PANEL, SCREEN]);
  try {
    assert.deepEqual(page.rows(), [
      `${page.when(SCREEN)}Phone ScreenWith Ana`, `${page.when(PANEL)}Coffee with the founder`, 'Date to be setFinal Round',
    ]);
    const look = (words) => page.all().find((el) => el.tagName === 'P' && el.textContent === words).getAttribute('class');
    assert.match(look(page.when(PANEL)), /font-semibold/);
    assert.doesNotMatch(look(page.when(SCREEN)), /font-semibold/);
  } finally {
    await page.close();
  }
});

it('a job with none says so, and one is added from the date, time, kind and notes typed', async () => {
  const page = await overview();
  try {
    assert.match(page.text(), /No interviews yet\./);
    page.click(page.button('Add interview'));
    page.set('Date', PANEL.date);
    page.set('Time', '09:15');
    page.set('Kind', 'HR Round');
    page.set('Notes', 'Bring the portfolio');
    page.submit();
    assert.equal(page.stored().length, 1);
    const { id, ...saved } = page.stored()[0];
    assert.match(id, /^iv_/);
    assert.deepEqual(saved, { date: PANEL.date, time: '09:15', kind: 'HR Round', notes: 'Bring the portfolio' });
    assert.equal(page.rows().length, 1);
    assert.ok(page.button('Add interview'), 'the form closed');
  } finally {
    await page.close();
  }
});

it('with no date, kind or notes there is nothing to save; Cancel writes nothing', async () => {
  const page = await overview();
  try {
    page.click(page.button('Add interview'));
    page.set('Time', '09:15');
    assert.equal(dom.reactProps(page.button('Save')).disabled, true);
    page.submit();
    assert.equal(page.stored(), undefined);
    page.set('Notes', 'Bring the portfolio');
    assert.equal(dom.reactProps(page.button('Save')).disabled, false);
    page.click(page.button('Cancel'));
    assert.equal(page.stored(), undefined);
    assert.match(page.text(), /No interviews yet\./);
  } finally {
    await page.close();
  }
});

it('an interview is edited in its place, its own kind offered though it is in no list', async () => {
  const page = await overview([SCREEN, PANEL]);
  try {
    page.inRow('Coffee with the founder', 'Edit interview');
    assert.deepEqual(['Date', 'Time', 'Kind', 'Notes'].map(page.value), [PANEL.date, '14:30', 'Coffee with the founder', '']);
    const kinds = page.control('Kind').options.map((o) => o.textContent);
    assert.ok(kinds.includes('Coffee with the founder') && kinds.includes('Technical Screen'), kinds.join(', '));
    assert.equal(page.button('Add interview'), undefined, 'one form at a time');
    page.set('Time', '16:00');
    page.submit();
    assert.deepEqual(page.stored(), [SCREEN, { ...PANEL, time: '16:00' }]);
  } finally {
    await page.close();
  }
});

it("the user's own stages are offered as kinds", async () => {
  const page = await overview();
  try {
    const { addCustomStage } = await loadModule('/src/utils/jobStages.js');
    addCustomStage('Culture chat');
    page.click(page.button('Add interview'));
    assert.ok(page.control('Kind').options.some((o) => o.textContent === 'Culture chat'));
  } finally {
    await page.close();
  }
});

it('a delete is one click with Undo, which puts the interview back', async () => {
  const page = await overview([SCREEN, PANEL]);
  try {
    page.inRow('Phone Screen', 'Delete interview');
    assert.deepEqual(page.stored(), [PANEL]);
    const toast = page.all().find((el) => el.hasAttribute('data-toast') && el.textContent.includes('Interview deleted'));
    assert.ok(toast);
    page.click([...dom.elements(toast)].find((el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Undo'));
    assert.deepEqual(page.stored(), [SCREEN, PANEL]);
  } finally {
    await page.close();
  }
});

it('a save is made on the interviews as stored now: one another tab added, and its edit of another field, stay', async () => {
  const { Interviews } = await loadModule('/src/components/job/Interviews.jsx');
  const saved = [];
  const now = [{ ...PANEL, notes: 'Room 4' }, UNDATED];
  const view = await render(Interviews, { interviews: [PANEL], onChange: (list) => saved.push(list), readNow: () => now });
  try {
    const page = card(view, () => view.view.container);
    page.inRow('Coffee with the founder', 'Edit interview');
    page.set('Time', '16:00');
    page.submit();
    assert.deepEqual(saved, [[{ ...PANEL, notes: 'Room 4', time: '16:00' }, UNDATED]]);
  } finally {
    await view.view.unmount();
  }
});

it('an interview another tab has just saved, its save not heard here yet, stays when one is added', async () => {
  const page = await overview([SCREEN]);
  try {
    page.click(page.button('Add interview'));
    page.set('Date', PANEL.date);
    page.set('Kind', 'HR Round');
    const { jobs: [job], ...rest } = JSON.parse(localStorage.getItem(KEY));
    localStorage.setItem(KEY, JSON.stringify({ ...rest, jobs: [{ ...job, interviews: [SCREEN, UNDATED], updatedAt: job.updatedAt + 1 }] }));
    page.submit();
    assert.deepEqual(page.stored().map((iv) => iv.kind), ['Phone Screen', 'Final Round', 'HR Round'], 'before: the other tab\'s interview was gone');
  } finally {
    await page.close();
  }
});

/** What the card writes for `interviews` after `steps` on it, the page then gone (the browser's Back). */
async function written(interviews, steps, readNow) {
  const { Interviews } = await loadModule('/src/components/job/Interviews.jsx');
  const saved = [];
  const view = await render(Interviews, { interviews, onChange: (list) => saved.push(list), readNow });
  try {
    steps(card(view, () => view.view.container));
  } finally {
    await view.view.unmount();
  }
  return saved;
}
const edit = (page) => page.inRow('Coffee with the founder', 'Edit interview');

it('an interview left open as the page goes is saved as typed', async () => {
  const [added] = await written([SCREEN], (page) => {
    page.click(page.button('Add interview'));
    page.set('Kind', 'HR Round');
    page.set('Notes', 'Bring the portfolio');
  });
  assert.deepEqual(added?.map((iv) => iv.notes), ['With Ana', 'Bring the portfolio'], 'before: what was typed was gone');
  assert.deepEqual(await written([PANEL], (page) => { edit(page); page.set('Time', '16:00'); }), [[{ ...PANEL, time: '16:00' }]]);
});

it('nothing more is written as the page goes after Save or Cancel, nor for one untouched, blank, or with its time half typed', async () => {
  assert.deepEqual(await written([PANEL], (page) => { edit(page); page.set('Notes', 'Room 4'); page.submit(); }), [[{ ...PANEL, notes: 'Room 4' }]]);
  assert.deepEqual(await written([PANEL], (page) => { edit(page); page.set('Notes', 'Room 4'); page.click(page.button('Cancel')); }), []);
  assert.deepEqual(await written([PANEL], edit), []);
  assert.deepEqual(await written([], (page) => { page.click(page.button('Add interview')); page.set('Time', '09:15'); }), []);
  assert.deepEqual(await written([PANEL], (page) => { edit(page); page.set('Time', ''); }), []);
});

it('one deleted in another tab, not heard of here yet, is brought back neither by Save nor as the page goes', async () => {
  for (const end of [(page) => page.submit(), () => {}]) {
    const steps = (page) => { edit(page); page.set('Time', '16:00'); end(page); };
    assert.deepEqual(await written([PANEL, UNDATED], steps, () => [UNDATED]), [], 'before: an interview with a time and nothing else');
  }
});

it("half a day typed is not saved as an interview's day", async () => {
  const half = { target: { value: '0002-10-15' } };
  assert.deepEqual(await written([PANEL], (page) => {
    edit(page);
    page.fire(page.control('Date'), 'onChange', half);
    page.fire(page.control('Date'), 'onBlur', half);
    page.set('Time', '16:00');
    page.submit();
  }), [[{ ...PANEL, time: '16:00' }]]);
});

it('an interview another tab deletes while it is being edited takes its form with it, and one can be added again', async () => {
  const { Interviews } = await loadModule('/src/components/job/Interviews.jsx');
  const props = { onChange() {}, readNow: () => [UNDATED] };
  const view = await render(Interviews, { ...props, interviews: [PANEL, UNDATED] });
  try {
    const page = card(view, () => view.view.container);
    page.inRow('Coffee with the founder', 'Edit interview');
    view.view.update({ ...props, interviews: [UNDATED] });
    assert.equal(page.control('Date'), undefined);
    assert.ok(page.button('Add interview'));
  } finally {
    await view.view.unmount();
  }
});
