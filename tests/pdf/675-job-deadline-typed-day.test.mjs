// The Overview's Deadline box saved every change event. While a year is typed, Chrome and Edge report each keystroke
// as a day ('0002-10-15', '0020-10-15', '0202-10-15', then '2026-10-15'), so one date typed was four days stored,
// 'Deadline has passed' flashed meanwhile, and another tab or the sync could take a half-typed one. Pinned: only a
// whole day (year 1000 or later) or a cleared box is saved as it is typed; leaving the box or Enter puts the saved
// day back over a half-typed year, and saves a two-digit one as 20xx; and another tab's day waits for the edit to
// end. A Backspace in one part of a day makes the box read as '' (validity.badInput), which was saved as a clear: it is
// half a day too, in this box and in the Applied and Follow-up ones (Field). On the real OverviewTab and Field
// (tests/pdf/fake-dom.mjs, loaded through Vite).
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

/** The event of a date box with one part of its day taken out, and of one with every part gone. */
const PART = { target: { value: '', validity: { badInput: true } } };
const EMPTY = { target: { value: '', validity: { badInput: false } } };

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
    backspace: () => fire('onChange', PART),
    blur: (e) => fire('onBlur', e),
    key: (key, e) => fire('onKeyDown', { key, ...e }),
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

it('a Backspace in a saved day clears nothing, and leaving the box, Enter or the page going keeps the day', async () => {
  const box = await deadlineBox('2099-10-15');
  try {
    box.backspace();
    assert.equal(box.shown(), '', 'the box is left as it is typed in');
    box.blur(PART);
    assert.equal(box.shown(), '2099-10-15');
    box.backspace();
    box.key('Enter', PART);
    assert.equal(box.shown(), '2099-10-15');
    box.backspace();
  } finally {
    await box.close();
  }
  assert.deepEqual(box.saved, [], 'before: the deadline was gone at the first Backspace');
});

it('a day emptied part by part is cleared once the box is left', async () => {
  const box = await deadlineBox('2099-10-15');
  try {
    box.backspace();
    box.blur(EMPTY);
    assert.deepEqual(box.saved, ['']);
    assert.equal(box.shown(), '');
  } finally {
    await box.close();
  }
});

/** What an opened date value (Applied Date, Follow-up Date) writes after `steps`, with the page left at the end. */
async function written(steps) {
  const { Field } = await loadModule('/src/components/job/Field.jsx');
  const saved = [];
  const page = await render(Field, { label: 'Applied Date', type: 'date', value: '2026-10-15', onChange: (v) => saved.push(v) });
  const input = () => page.all().find((el) => el.tagName === 'INPUT');
  try {
    page.fire(page.all().find((el) => el.getAttribute('title') === 'Edit'), 'onClick');
    steps({
      change: (e) => page.fire(input(), 'onChange', typeof e === 'string' ? { target: { value: e } } : e),
      blur: (e) => page.fire(input(), 'onBlur', e),
      key: (key, e) => page.fire(input(), 'onKeyDown', { key, ...e }),
    });
  } finally {
    await page.view.unmount();
  }
  return saved;
}

it('half a day in the Applied or Follow-up box is no edit, however the box is left', async () => {
  // '0020': the first half of 2026, not the year 2020.
  for (const half of [PART, '0002-10-15', '0020-10-15', '0202-10-15']) {
    const e = typeof half === 'string' ? { target: { value: half } } : half;
    assert.deepEqual(await written((b) => b.change(half)), [], 'the page goes');
    assert.deepEqual(await written((b) => { b.change(half); b.blur(e); }), [], 'a blur');
    assert.deepEqual(await written((b) => { b.change(half); b.key('Enter', e); }), [], 'Enter');
  }
});

it('a whole day in it is saved, and so is a cleared one', async () => {
  assert.deepEqual(await written((b) => { b.change(PART); b.change('2026-11-02'); }), ['2026-11-02']);
  assert.deepEqual(await written((b) => { b.change('2026-11-02'); b.blur({ target: { value: '2026-11-02' } }); }), ['2026-11-02']);
  assert.deepEqual(await written((b) => { b.change(EMPTY); }), ['']);
  assert.deepEqual(await written((b) => { b.change(PART); b.blur(EMPTY); }), [''], 'emptied part by part');
});
