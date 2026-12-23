// The job page saves a job's tasks and interviews as whole lists. Adding, ticking or deleting one made the new list from
// the one drawn, so an entry another tab had just saved, whose storage event was still on its way, was gone after the
// save (renaming a task and saving an interview already used the list as stored). Pinned: every such edit keeps that
// entry, and one the other tab has just deleted is not offered back by an Undo. The real job page, job store and toasts
// (tests/pdf/fake-dom.mjs, loaded through Vite). Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { setup, teardown, loadModule } from './harness.mjs';
import { KEY, acme, atRoute, dayFromToday, storedJobs } from './100-r4-job-helpers.mjs';

let dom;
before(async () => {
  await setup();
  dom = await import('./fake-dom.mjs');
  const { patchFakeDom } = await import('../unit/ui-dom-harness.mjs');
  patchFakeDom();
});
after(teardown);

const EMAIL = { id: 't1', text: 'Email the recruiter', done: false };
const BOOK = { id: 't2', text: 'Book a mock interview', done: false };
const ASK = { id: 't3', text: 'Ask about the salary', done: false };
const SCREEN = { id: 'iv-screen', date: dayFromToday(2), time: '10:00', kind: 'Phone Screen', notes: '' };
const PANEL = { id: 'iv-panel', date: dayFromToday(5), time: '14:30', kind: 'Panel', notes: '' };
const FINAL = { id: 'iv-final', date: dayFromToday(9), time: '', kind: 'Final Round', notes: '' };

/** The page of a job with two tasks and two interviews, opened on its Tasks. */
async function jobPage() {
  const { JobDetail } = await loadModule('/src/pages/JobDetail.jsx');
  const { ToastProvider } = await loadModule('/src/components/ui/index.js');
  const page = await atRoute('/jobs/a', { '/jobs/:id': h(ToastProvider, null, h(JobDetail, { store: { appState: { resumes: [] } } })) },
    [{ ...acme, status: 'interview', todos: [EMAIL, BOOK], interviews: [SCREEN, PANEL] }]);
  // The toasts are portalled to <body>, outside the container.
  const all = () => [...dom.elements(page.view.document.body)];
  const label = (name) => all().find((el) => el.getAttribute('aria-label') === name);
  const task = (text) => all().find((el) => el.tagName === 'SPAN' && el.textContent === text);
  return {
    text: () => page.view.document.body.textContent,
    add(text) {
      page.fire(label('New task'), 'onChange', { target: { value: text } });
      page.fire(label('New task'), 'onKeyDown', { key: 'Enter' });
    },
    tick: (text) => page.fire(task(text).parentNode.childNodes[0], 'onClick'),
    remove: (text) => page.fire(task(text).parentNode.childNodes.at(-1), 'onClick'),
    rename(text, next) {
      page.fire(task(text), 'onDoubleClick');
      page.fire(label('Task'), 'onChange', { target: { value: next } });
      page.fire(label('Task'), 'onKeyDown', { key: 'Enter' });
    },
    removeInterview(kind) {
      page.fire(all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Overview'), 'onClick');
      const remove = (row) => [...dom.elements(row)].find((el) => el.getAttribute('aria-label') === 'Delete interview');
      page.fire(remove(all().find((el) => el.tagName === 'LI' && el.textContent.includes(kind) && remove(el))), 'onClick');
    },
    /** Another tab's save, in storage and not heard here yet. */
    otherTab(change) {
      const { jobs: [job], ...rest } = JSON.parse(localStorage.getItem(KEY));
      localStorage.setItem(KEY, JSON.stringify({ ...rest, jobs: [{ ...job, ...change, updatedAt: job.updatedAt + 1 }] }));
    },
    tasks: () => storedJobs()[0].todos.map((t) => `${t.done ? '✓ ' : ''}${t.text}`),
    interviews: () => storedJobs()[0].interviews.map((iv) => iv.kind),
    async close() { await page.view.unmount(); delete globalThis.localStorage; },
  };
}

const EDITS = [
  ['adding a task', (p) => p.add('Send a thank-you note'), [EMAIL.text, BOOK.text, ASK.text, 'Send a thank-you note']],
  ['ticking a task', (p) => p.tick(EMAIL.text), [`✓ ${EMAIL.text}`, BOOK.text, ASK.text]],
  ['deleting a task', (p) => p.remove(EMAIL.text), [BOOK.text, ASK.text]],
  ['renaming a task', (p) => p.rename(EMAIL.text, 'Call the recruiter'), ['Call the recruiter', BOOK.text, ASK.text]],
];
for (const [what, edit, left] of EDITS) {
  it(`${what} keeps the task another tab has just added`, async () => {
    const page = await jobPage();
    try {
      page.otherTab({ todos: [EMAIL, BOOK, ASK] });
      edit(page);
      assert.deepEqual(page.tasks(), left);
    } finally {
      await page.close();
    }
  });
}

it('a task another tab has just ticked stays ticked when it is ticked here', async () => {
  const page = await jobPage();
  try {
    page.otherTab({ todos: [{ ...EMAIL, done: true, completedAt: 5 }, BOOK] });
    page.tick(EMAIL.text);
    assert.deepEqual(page.tasks(), [`✓ ${EMAIL.text}`, BOOK.text], 'before: the click unticked it');
    page.tick(EMAIL.text);
    assert.deepEqual(page.tasks(), [EMAIL.text, BOOK.text], 'drawn ticked now, the next click unticks it');
  } finally {
    await page.close();
  }
});

it('deleting an interview keeps the one another tab has just added', async () => {
  const page = await jobPage();
  try {
    page.otherTab({ interviews: [SCREEN, PANEL, FINAL] });
    page.removeInterview('Panel');
    assert.deepEqual(page.interviews(), ['Phone Screen', 'Final Round']);
  } finally {
    await page.close();
  }
});

it('a task another tab has just deleted goes when it is ticked, renamed or deleted here, with no Undo to bring it back', async () => {
  for (const edit of [(p) => p.tick(EMAIL.text), (p) => p.rename(EMAIL.text, 'Call the recruiter'), (p) => p.remove(EMAIL.text)]) {
    const page = await jobPage();
    try {
      page.otherTab({ todos: [BOOK] });
      edit(page);
      assert.deepEqual(page.tasks(), [BOOK.text]);
      assert.doesNotMatch(page.text(), /Task deleted/);
    } finally {
      await page.close();
    }
  }
});
