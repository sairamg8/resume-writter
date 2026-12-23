// The top bar's "Add job" and the c key opened the Add job form again while it was already open, so the
// history held it twice: after saving the job (which takes the top one's place), Back landed on a blank form.
// They do nothing on the form now. The same for a double press while the form's page is still loading: the
// page drawn is still the tracker then, so the router's own address is asked.
// The real TopBar in a memory data router set up as the app's (replaceSameAddress, one catch-all route),
// over tests/pdf/fake-dom.mjs.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { Suspense, createElement as h, lazy } from 'react';
import { createMemoryRouter, RouterProvider, Routes, Route } from 'react-router-dom';
import { replaceSameAddress } from '../../src/utils/replaceSameAddress.js';
import { kitLoader, patchFakeDom, mount, ev, reactProps, elements, wait } from '../unit/ui-dom-harness.mjs';

let kit;
let TopBar;
before(async () => {
  patchFakeDom();
  kit = await kitLoader();
  ({ TopBar } = await kit.load('/src/components/shell/TopBar.jsx'));
});
after(() => kit?.close());

/** The top bar over the job routes, at the last of `entries`; `Form` stands for the Add job page. */
async function open(entries, Form = () => h('p', null, 'FORM')) {
  const created = [];
  const page = () => h('div', null,
    h(TopBar, { projects: [], search: () => [], onCreate: () => created.push('issue') }),
    h(Suspense, { fallback: h('p', null, 'LOADING') }, h(Routes, null,
      h(Route, { path: '/jobs', element: h('p', null, 'TRACKER') }),
      h(Route, { path: '/jobs/new', element: h(Form) }),
      h(Route, { path: '*', element: h('p', null, 'OTHER') }))));
  const router = replaceSameAddress(createMemoryRouter([{ path: '*', element: h(page) }], { initialEntries: entries, initialIndex: entries.length - 1 }));
  const view = mount(() => h(RouterProvider, { router }), {});
  const settle = async () => { for (let i = 0; i < 15; i += 1) { await wait(1); view.act(() => {}); } };
  await settle();
  return {
    view, created, settle,
    at: () => router.state.location.pathname,
    text: () => view.container.textContent,
    async key() {
      view.act(() => { view.window.dispatchEvent(ev({ type: 'keydown', key: 'c', target: view.document.body, repeat: false, isComposing: false })); });
      await settle();
    },
    async button() {
      const add = [...elements(view.container)].find((el) => el.tagName === 'BUTTON' && /Add job/.test(el.textContent));
      assert.ok(add, 'the top bar has Add job');
      view.act(() => { reactProps(add).onClick(ev()); });
      await settle();
    },
    async back() { view.act(() => { router.navigate(-1); }); await settle(); },
  };
}

it('on the Add job form, Add job and c open it no second time: one Back is the tracker', async () => {
  const app = await open(['/jobs', '/jobs/new']);
  try {
    await app.key();
    await app.button();
    assert.equal(app.at(), '/jobs/new');
    await app.back();
    assert.equal(app.at(), '/jobs', 'before: Back opened the form again');
  } finally { await app.view.unmount(); }
});

it('pressed twice while the form\'s page is still loading, it is in the history once', async () => {
  let arrive;
  const Form = lazy(() => new Promise((resolve) => { arrive = () => resolve({ default: () => h('p', null, 'FORM') }); }));
  const app = await open(['/', '/jobs'], Form);
  try {
    await app.button();
    assert.match(app.text(), /TRACKER/, 'the form is not drawn yet');
    await app.button();
    arrive();
    for (const end = Date.now() + 10_000; !/FORM/.test(app.text()) && Date.now() < end;) await app.settle();
    assert.match(app.text(), /FORM/);
    await app.back();
    assert.equal(app.at(), '/jobs');
  } finally { await app.view.unmount(); }
});

it('elsewhere they work as before: a job\'s page opens the form, a project\'s page creates an issue', async () => {
  const job = await open(['/jobs', '/jobs/j1']);
  try {
    await job.key();
    assert.equal(job.at(), '/jobs/new');
  } finally { await job.view.unmount(); }
  const board = await open(['/boards']);
  try {
    await board.key();
    assert.deepEqual(board.created, ['issue']);
    assert.equal(board.at(), '/boards');
  } finally { await board.view.unmount(); }
});
