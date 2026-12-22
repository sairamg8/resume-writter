// The Overview's Deadline box saved every change event. While a year is typed, Chrome and Edge report each keystroke
// as a day ('0002-10-15', '0020-10-15', '0202-10-15', then '2026-10-15'), so one date typed was four days stored,
// 'Deadline has passed' flashed meanwhile, and another tab or the sync could take a half-typed one. Pinned: only a
// whole day (year 1000 or later) or a cleared box is saved as it is typed; leaving the box or Enter puts the saved
// day back over a half-typed year, and saves a two-digit one as 20xx; and another tab's day waits for the edit to
// end. On the real OverviewTab (tests/pdf/fake-dom.mjs, loaded through Vite).
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

/** The Overview of a job due on `deadline`; what the box saves is stored, and drawn, as the job page does. */
async function deadlineBox(deadline = '') {
  const { OverviewTab } = await loadModule('/src/components/job/OverviewTab.jsx');
  const saved = [];
  let job = { ...acme, deadline };
  const props = () => ({ job, set: (key, value) => { saved.push(value); job = { ...job, [key]: value }; }, resumes: [], navigate() {} });
  const page = await render(OverviewTab, props());
  const box = () => page.all().find((el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'Deadline');
  const fire = (name, e) => { page.fire(box(), name, e); page.view.update(props()); };
  return {
    saved,
    text: page.text,
    shown: () => page.props(box()).value,
    type: (...days) => days.forEach((value) => fire('onChange', { target: { value } })),
    blur: () => fire('onBlur'),
    key: (key) => fire('onKeyDown', { key }),
    /** Another tab's save, or an undo. */
    outside: (value) => { job = { ...job, deadline: value }; page.view.update(props()); },
    close: () => page.view.unmount(),
  };
}

it('a year typed digit by digit saves the whole day once, and never reads as passed on the way', async () => {
  const box = await deadlineBox();
  try {
    for (const half of ['0002-10-15', '0020-10-15', '0209-10-15']) {
      box.type(half);
      assert.equal(box.shown(), half, 'what is typed stays in the box');
      assert.doesNotMatch(box.text(), /Deadline has passed/);
    }
    assert.deepEqual(box.saved, []);
    box.type('2099-10-15');
    assert.deepEqual(box.saved, ['2099-10-15']);
    box.blur();
    assert.deepEqual(box.saved, ['2099-10-15'], 'leaving the box saves it no second time');
    assert.equal(box.shown(), '2099-10-15');
  } finally {
    await box.close();
  }
});

it('a cleared box is saved at once', async () => {
  const box = await deadlineBox('2099-10-15');
  try {
    box.type('');
    assert.deepEqual(box.saved, ['']);
    assert.equal(box.shown(), '');
  } finally {
    await box.close();
  }
});

it('a half-typed year puts the saved day back on blur and on Enter, and is not saved when the page goes', async () => {
  const box = await deadlineBox('2099-10-15');
  try {
    box.type('0202-10-15');
    box.blur();
    assert.equal(box.shown(), '2099-10-15');
    box.type('0202-10-15');
    box.key('Enter');
    assert.equal(box.shown(), '2099-10-15');
    box.type('0202-10-15');
  } finally {
    await box.close();
  }
  assert.deepEqual(box.saved, []);
});

// Needs jobDay (src/utils/normalizeJob.js) to read a year from 0 to 99 as 20xx.
it('a year typed in two digits is saved as 20xx on leaving the box', async () => {
  const box = await deadlineBox();
  try {
    box.type('0002-10-15', '0026-10-15');
    assert.deepEqual(box.saved, []);
    box.blur();
    assert.deepEqual(box.saved, ['2026-10-15']);
    assert.equal(box.shown(), '2026-10-15');
  } finally {
    await box.close();
  }
});

it('a day from another tab waits while the box is being edited, and is shown once it is left', async () => {
  const box = await deadlineBox('2099-10-15');
  try {
    box.outside('2099-11-01');
    assert.equal(box.shown(), '2099-11-01', 'nothing typed: shown at once');
    box.type('0020-10-15');
    box.outside('2099-12-01');
    assert.equal(box.shown(), '0020-10-15', 'what is typed is not replaced');
    box.blur();
    assert.equal(box.shown(), '2099-12-01');
    assert.deepEqual(box.saved, []);
  } finally {
    await box.close();
  }
});
