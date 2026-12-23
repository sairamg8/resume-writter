// A double click on a link, or on a button that opens a page, put that page in the history twice, so Back seemed to
// do nothing. replaceSameAddress is there for it, but inside the app's own <Routes> react-router hands the router the
// address taken apart ({ pathname, search, hash }), and it looked at text only. Test 481 gives the router text, so it
// passed. Here a Link and a useNavigate button inside <Routes>, as on every page of the app, over fake-dom.mjs.
// Run: node --test tests/pdf/680-double-press-one-entry.test.mjs
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { createMemoryRouter, Link, Route, RouterProvider, Routes, useNavigate } from 'react-router-dom';
import { replaceSameAddress } from '../../src/utils/replaceSameAddress.js';
import { byText, ev, mount, reactProps, wait } from '../unit/ui-dom-harness.mjs';

function Home() {
  const navigate = useNavigate();
  return h('div', null,
    h(Link, { to: '/jobs?view=list' }, 'Jobs'),
    h('button', { onClick: () => navigate('/jobs?view=list') }, 'Open the list'),
    h('button', { onClick: () => navigate('/jobs') }, 'Open the board'));
}

/** The pages in a router set up as the app's (one catch-all route, <Routes> inside it), at Home after another page. */
async function open() {
  const Pages = () => h(Routes, null,
    h(Route, { path: '/home', element: h(Home) }),
    h(Route, { path: '*', element: h('p', null, 'OTHER') }));
  const router = replaceSameAddress(createMemoryRouter([{ path: '*', element: h(Pages) }], { initialEntries: ['/start', '/home'], initialIndex: 1 }));
  const view = mount(() => h(RouterProvider, { router }), {});
  const settle = async () => { for (let i = 0; i < 15; i += 1) { await wait(1); view.act(() => {}); } };
  await settle();
  return {
    view, settle,
    at: () => `${router.state.location.pathname}${router.state.location.search}`,
    /** A press while Home is still the page drawn: the router draws a navigation in a transition. */
    press(text, tag = 'BUTTON') {
      const target = byText(view.container, text, tag);
      assert.ok(target, `${text} is still there to press`);
      view.act(() => { reactProps(target).onClick(ev({ button: 0 })); });
    },
    async back() { await router.navigate(-1); await settle(); },
  };
}

for (const [what, text, tag] of [['a link', 'Jobs', 'A'], ['a button', 'Open the list', 'BUTTON']]) {
  it(`${what} pressed twice opens its page once: one Back is the page before`, async () => {
    const app = await open();
    try {
      app.press(text, tag);
      app.press(text, tag);
      await app.settle();
      assert.equal(app.at(), '/jobs?view=list');
      await app.back();
      assert.equal(app.at(), '/home', 'before: Back landed on the same page again');
    } finally { await app.view.unmount(); }
  });
}

it('two presses on different addresses are two pages', async () => {
  const app = await open();
  try {
    app.press('Open the list');
    app.press('Open the board');
    await app.settle();
    assert.equal(app.at(), '/jobs');
    await app.back();
    assert.equal(app.at(), '/jobs?view=list');
    await app.back();
    assert.equal(app.at(), '/home');
  } finally { await app.view.unmount(); }
});
