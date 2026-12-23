// Cancel on the Add job form went to the tracker as a new history entry, and "Save as a new job" to the new
// job's page the same way, so the form stayed one Back behind them. The tracker now marks the entry it opens
// the form in (state.fromTracker) and Cancel steps back to the tracker as it was left; a form opened by its
// address, and the copy of a job deleted in another tab, take the form's place in the history instead.
// The real JobTracker, JobForm and store over tests/pdf/fake-dom.mjs, in a memory data router as the app's.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { createMemoryRouter, RouterProvider, Routes, Route, useParams } from 'react-router-dom';
import { setup, teardown, loadModule } from './harness.mjs';
import { KEY, MemoryStorage, acme } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const ev = (props = {}) => ({ preventDefault() {}, stopPropagation() {}, key: '', nativeEvent: {}, ...props });

/** The tracker, the form and a probe of the job page, at the last of `entries`. */
async function open(entries) {
  const dom = await import('./fake-dom.mjs');
  const { patchFakeDom } = await import('../unit/ui-dom-harness.mjs');
  patchFakeDom();
  const { JobTracker } = await loadModule('/src/pages/JobTracker.jsx');
  const { JobForm } = await loadModule('/src/pages/JobForm.jsx');
  const { ToastProvider, ConfirmProvider } = await loadModule('/src/components/ui/index.js');
  const { _resetJobStoreForTest } = await loadModule('/src/hooks/useJobStore.js');
  globalThis.localStorage = new MemoryStorage();
  localStorage.setItem(KEY, JSON.stringify({ jobs: [acme], dataVersion: 2 }));
  globalThis.sessionStorage = new MemoryStorage();
  _resetJobStoreForTest();
  const store = { appState: { resumes: [] } };
  function Detail() { return h('p', null, `DETAIL ${useParams().id}`); }
  const routes = () => h(ToastProvider, null, h(ConfirmProvider, null, h(Routes, null,
    h(Route, { path: '/', element: h('p', null, 'HOME') }),
    h(Route, { path: '/jobs', element: h(JobTracker, { store }) }),
    h(Route, { path: '/jobs/new', element: h(JobForm, { store }) }),
    h(Route, { path: '/jobs/:id/edit', element: h(JobForm, { store }) }),
    h(Route, { path: '/jobs/:id', element: h(Detail) }))));
  const router = createMemoryRouter([{ path: '*', element: h(routes) }], { initialEntries: entries, initialIndex: entries.length - 1 });
  const view = dom.mount(() => h(RouterProvider, { router }), {});
  Object.getPrototypeOf(view.document.body).scrollIntoView ??= () => {};
  const all = () => [...dom.elements(view.document.body)];
  const settle = async () => {
    for (let i = 0; i < 10; i += 1) { await new Promise((r) => { setImmediate(r); }); view.act(() => {}); }
    await new Promise((r) => { setTimeout(r, 30); });
    for (let i = 0; i < 10; i += 1) { await new Promise((r) => { setImmediate(r); }); view.act(() => {}); }
  };
  await settle();
  const onClick = (label) => {
    const el = all().find((b) => b.tagName === 'BUTTON' && b.textContent.trim() === label);
    assert.ok(el, `a ${label} button`);
    return dom.reactProps(el).onClick;
  };
  return {
    router, settle,
    at: () => `${router.state.location.pathname}${router.state.location.search}`,
    /** Press the button `label`, `times` before anything is drawn again. */
    async press(label, times = 1) {
      const press = onClick(label);
      view.act(() => { for (let i = 0; i < times; i += 1) press(ev()); });
      await settle();
    },
    type(field, value) {
      const input = all().find((el) => el.tagName === 'INPUT' && (el.getAttribute('id') || '').endsWith(field));
      view.act(() => dom.reactProps(input).onChange({ target: { value } }));
    },
    /** Another tab empties the list. */
    async deleteElsewhere() {
      const gone = JSON.stringify({ jobs: [], dataVersion: 2 });
      localStorage.setItem(KEY, gone);
      view.act(() => view.window.dispatchEvent({ type: 'storage', key: KEY, newValue: gone }));
      await settle();
    },
    async back() { view.act(() => { router.navigate(-1); }); await settle(); },
    async close() { await view.unmount(); delete globalThis.localStorage; delete globalThis.sessionStorage; },
  };
}

it('Cancel on a form opened from the tracker steps back to it, in the view it was left in', async () => {
  const app = await open(['/', '/jobs?view=list']);
  try {
    await app.press('Add job');
    assert.equal(app.at(), '/jobs/new');
    await app.press('Cancel');
    assert.equal(app.at(), '/jobs?view=list');
    await app.back();
    assert.equal(app.at(), '/', 'before: Back opened the form again');
  } finally { await app.close(); }
});

it('with something typed it asks first; Discard then steps back the same way', async () => {
  const app = await open(['/', '/jobs']);
  try {
    await app.press('Add job');
    app.type('company', 'Northwind Pixel');
    await app.press('Cancel');
    assert.equal(app.at(), '/jobs/new', 'the question is up');
    await app.press('Discard');
    assert.equal(app.at(), '/jobs');
    await app.back();
    assert.equal(app.at(), '/');
  } finally { await app.close(); }
});

it('a double click on Cancel steps back once, not past the tracker', async () => {
  const app = await open(['/', '/jobs']);
  try {
    await app.press('Add job');
    await app.press('Cancel', 2);
    assert.equal(app.at(), '/jobs');
  } finally { await app.close(); }
});

it('Cancel on a form opened by its address puts the tracker in its place', async () => {
  const app = await open(['/', '/jobs/new']);
  try {
    await app.press('Cancel');
    assert.equal(app.at(), '/jobs');
    await app.back();
    assert.equal(app.at(), '/');
  } finally { await app.close(); }
});

it('"Save as a new job" puts the new job\'s page in the form\'s place', async () => {
  const app = await open(['/', '/jobs/a/edit']);
  try {
    app.type('role', 'Senior Dev');
    await app.deleteElsewhere();
    await app.press('Save as a new job');
    assert.match(app.at(), /^\/jobs\/job_/);
    await app.back();
    assert.equal(app.at(), '/', 'before: Back opened the form of the deleted job');
  } finally { await app.close(); }
});
