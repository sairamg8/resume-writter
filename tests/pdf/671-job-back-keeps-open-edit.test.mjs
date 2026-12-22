// The browser's Back dropped an inline edit still open on the job page: an Overview value (Field) and a task's text
// (TodoItem) were saved by a blur or Enter only, and a page taken away fires neither. Pinned: what was typed is saved
// once as the component goes; nothing is written after Escape, for an untouched or closed box, a second time after a
// blur, or by StrictMode's mount-unmount-mount; and a task's edit that ends because another tab deleted or ticked
// the task does not bring the old list back. On the real components (tests/pdf/fake-dom.mjs, loaded through Vite).
import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { StrictMode, createElement as h } from 'react';
import { setup, teardown, loadModule } from './harness.mjs';
import { KEY, MemoryStorage, acme, render, storedJobs } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const BOXES = {
  'an Overview value': {
    file: '/src/components/job/Field.jsx', name: 'Field', was: 'Berlin',
    props: (writes) => ({ label: 'Location', value: 'Berlin', onChange: (v) => writes.push(v) }),
    open: (page) => page.fire(page.all().find((el) => el.getAttribute('title') === 'Edit'), 'onClick'),
  },
  "a task's text": {
    file: '/src/components/job/TodoItem.jsx', name: 'TodoItem', was: 'Send the form',
    props: (writes) => ({ todo: { id: 't1', text: 'Send the form', done: false }, onToggle() {}, onDelete() {}, onRename: (v) => writes.push(v) }),
    open: (page) => page.fire(page.all().find((el) => el.tagName === 'SPAN'), 'onDoubleClick'),
  },
};

for (const [what, box] of Object.entries(BOXES)) {
  describe(what, () => {
    /** Mounts the box in StrictMode, runs `steps` on it, unmounts it and returns what was written. */
    async function written(steps) {
      const Box = (await loadModule(box.file))[box.name];
      const writes = [];
      const page = await render(() => h(StrictMode, null, h(Box, box.props(writes))), {});
      const input = () => page.all().find((el) => el.tagName === 'INPUT');
      try {
        steps({
          open: () => box.open(page),
          type: (value) => page.fire(input(), 'onChange', { target: { value } }),
          blur: () => page.fire(input(), 'onBlur'),
          key: (key) => page.fire(input(), 'onKeyDown', { key }),
          writes,
        });
      } finally {
        await page.view.unmount();
      }
      return writes;
    }

    it('typed and then left with Back is saved, once', async () => {
      assert.deepEqual(await written((b) => {
        b.open();
        b.type('Something new');
        assert.deepEqual(b.writes, [], 'nothing before the page goes');
      }), ['Something new']);
    });

    it('is not saved a second time after a blur or Enter', async () => {
      assert.deepEqual(await written((b) => { b.open(); b.type('Something new'); b.blur(); }), ['Something new']);
      assert.deepEqual(await written((b) => { b.open(); b.type('Something new'); b.key('Enter'); }), ['Something new']);
    });

    it('is not saved after Escape', async () => {
      assert.deepEqual(await written((b) => { b.open(); b.type('Something new'); b.key('Escape'); }), []);
    });

    it('writes nothing when it was never opened, left untouched, or typed back as it was', async () => {
      assert.deepEqual(await written(() => {}), []);
      assert.deepEqual(await written((b) => b.open()), []);
      assert.deepEqual(await written((b) => { b.open(); b.type('Something new'); b.type(box.was); }), []);
    });
  });
}

/** The job page opened from the tracker, over storage holding `jobs`; `go` is the router's navigate. */
async function jobPage(jobs) {
  const { MemoryRouter, Routes, Route, useNavigate } = await import('react-router-dom');
  const { JobDetail } = await loadModule('/src/pages/JobDetail.jsx');
  const { _resetJobStoreForTest } = await loadModule('/src/hooks/useJobStore.js');
  globalThis.localStorage = new MemoryStorage();
  localStorage.setItem(KEY, JSON.stringify({ jobs, dataVersion: 2 }));
  _resetJobStoreForTest();
  let navigate;
  function Hold() { navigate = useNavigate(); return null; }
  const page = await render(() => h(MemoryRouter, { initialEntries: ['/jobs', '/jobs/b', '/jobs/a'], initialIndex: 2 },
    h(Hold), h(Routes, null,
      h(Route, { path: '/jobs', element: h('p', null, 'The tracker') }),
      h(Route, { path: '/jobs/:id', element: h(JobDetail, { store: { appState: { resumes: [] } } }) }))), {});
  const tab = (label) => page.all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim().replace(/\d+$/, '') === label);
  return {
    ...page,
    tab: (label) => page.fire(tab(label), 'onClick'),
    go: (delta) => page.view.act(() => navigate(delta)),
    editTask: (text, next) => {
      page.fire(page.all().find((el) => el.tagName === 'SPAN' && el.textContent === text), 'onDoubleClick');
      page.fire(page.all().find((el) => el.getAttribute('aria-label') === 'Task'), 'onChange', { target: { value: next } });
    },
    /** Another tab's save: the storage event this one hears. */
    otherTab: (list) => page.view.act(() => {
      const newValue = JSON.stringify({ jobs: list, dataVersion: 2 });
      localStorage.setItem(KEY, newValue);
      page.view.window.dispatchEvent({ type: 'storage', key: KEY, newValue });
    }),
    /** The router moves in a transition, and React runs an unmounted component's clean-ups from a task of its own. */
    settle: async () => {
      for (let i = 0; i < 10; i += 1) { await new Promise((r) => { setImmediate(r); }); page.view.act(() => {}); }
      await new Promise((r) => { setTimeout(r, 30); });
      for (let i = 0; i < 10; i += 1) { await new Promise((r) => { setImmediate(r); }); page.view.act(() => {}); }
    },
    async close() { await page.view.unmount(); delete globalThis.localStorage; },
  };
}

const tasks = [{ id: 't1', text: 'Email the recruiter', done: false }, { id: 't2', text: 'Book a mock interview', done: false }];
const job = { ...acme, todos: tasks };
const other = { ...acme, id: 'b', company: 'Beta', location: 'Oslo' };
const stored = (id) => storedJobs().find((j) => j.id === id);

it('Back from the job page saves the open task into the job', async () => {
  const page = await jobPage([job, other]);
  try {
    page.editTask('Email the recruiter', 'Call the recruiter');
    page.go(-2);
    await page.settle();
    assert.match(page.text(), /The tracker/);
    assert.deepEqual(stored('a').todos.map((t) => t.text), ['Call the recruiter', 'Book a mock interview']);
  } finally {
    await page.close();
  }
});

it("Back to another job's page saves the open value into the job it was typed on, not the one shown now", async () => {
  const page = await jobPage([job, other]);
  try {
    page.tab('Overview');
    const row = page.all().find((el) => el.tagName === 'P' && el.textContent === 'Location').parentNode;
    page.fire(page.all().find((el) => el.getAttribute('title') === 'Edit' && row.contains(el)), 'onClick');
    page.fire(page.all().find((el) => el.getAttribute('aria-label') === 'Location'), 'onChange', { target: { value: 'Hamburg' } });
    page.go(-1);
    await page.settle();
    assert.match(page.text(), /Beta/);
    assert.deepEqual([stored('a').location, stored('b').location], ['Hamburg', 'Oslo']);
  } finally {
    await page.close();
  }
});

it('a task another tab deletes while its text is being typed stays deleted, and the other tasks stay as that tab left them', async () => {
  const page = await jobPage([job, other]);
  try {
    page.editTask('Email the recruiter', 'Call the recruiter');
    page.otherTab([{ ...job, todos: [{ ...tasks[1], done: true }], updatedAt: 2 }, other]);
    await page.settle();
    assert.deepEqual(stored('a').todos.map((t) => [t.id, t.done]), [['t2', true]]);
  } finally {
    await page.close();
  }
});

it('a task another tab ticks while its text is being typed stays ticked, with the text typed here', async () => {
  const page = await jobPage([job, other]);
  try {
    page.editTask('Email the recruiter', 'Call the recruiter');
    page.otherTab([{ ...job, todos: [{ ...tasks[0], done: true, completedAt: 5 }, tasks[1]], updatedAt: 2 }, other]);
    await page.settle();
    assert.deepEqual(stored('a').todos.map((t) => [t.text, t.done]), [['Call the recruiter', true], ['Book a mock interview', false]]);
  } finally {
    await page.close();
  }
});
