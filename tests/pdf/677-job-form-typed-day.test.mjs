// The job form's three dates. One Backspace in a saved day makes the box read as '' (validity.badInput), and while a year
// is typed Chrome and Edge report every keystroke as a day ('0002-10-15' after the first digit). Save took both as they
// stood: the deadline was gone, or two thousand years past. Pinned: Save writes a whole day, the day the job had when
// what is typed is half a one, or none once the box is emptied; a year typed in two digits is 20xx, by Enter too. On the
// real JobForm and store (tests/pdf/fake-dom.mjs, loaded through Vite). Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, atRoute, storedJobs } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const DATES = { appliedDate: '2026-09-01', deadline: '2099-10-15', followUpDate: '2099-10-08' };
/** The event of a date box with one part of its day taken out, of one with every part gone, and of one with a day in it. */
const PART = { target: { value: '', validity: { badInput: true } } };
const EMPTY = { target: { value: '', validity: { badInput: false } } };
const day = (value) => ({ target: { value, validity: { badInput: false } } });

/** The date `field` of a job once `steps` were done to its box on the Edit form, a new role typed, and the form saved. */
async function saved(field, steps) {
  const { JobForm } = await loadModule('/src/pages/JobForm.jsx');
  const page = await atRoute('/jobs/a/edit', {
    '/jobs/:id/edit': h(JobForm, { store: { appState: { resumes: [] } } }),
    '/jobs/:id': h('p', null, 'DETAIL'),
  }, [{ ...acme, ...DATES }]);
  try {
    const box = (name) => page.all().find((el) => el.tagName === 'INPUT' && (el.getAttribute('id') || '').endsWith(name));
    page.fire(box('role'), 'onChange', { target: { value: 'Lead Dev' } });
    for (const [name, e] of steps) page.fire(box(field), name, e);
    page.fire(page.all().find((el) => el.tagName === 'FORM'), 'onSubmit');
    const [job] = storedJobs();
    assert.equal(job.role, 'Lead Dev', 'the rest of the form is saved');
    for (const other of Object.keys(DATES)) if (other !== field) assert.equal(job[other], DATES[other]);
    return job[field];
  } finally {
    await page.view.unmount();
    delete globalThis.localStorage;
  }
}

for (const field of Object.keys(DATES)) {
  it(`half a day typed in ${field} saves the day the job had`, async () => {
    for (const half of [PART, day('0002-10-15'), day('0202-10-15')]) {
      assert.equal(await saved(field, [['onChange', half], ['onBlur', half]]), DATES[field], 'a click on Save, which leaves the box');
      assert.equal(await saved(field, [['onChange', half], ['onKeyDown', { ...half, key: 'Enter' }]]), DATES[field], 'Enter in the box');
      assert.equal(await saved(field, [['onChange', half]]), DATES[field], 'a Save that does not take the box out of focus');
    }
  });

  it(`a whole day typed in ${field} is saved, a year in two digits as 20xx, and an emptied box clears it`, async () => {
    assert.equal(await saved(field, [['onChange', day('0002-11-02')], ['onChange', day('2099-11-02')]]), '2099-11-02');
    assert.equal(await saved(field, [['onChange', day('0027-11-02')], ['onKeyDown', { ...day('0027-11-02'), key: 'Enter' }]]), '2027-11-02');
    assert.equal(await saved(field, [['onChange', EMPTY]]), '');
    assert.equal(await saved(field, [['onChange', PART], ['onBlur', EMPTY]]), '', 'emptied part by part');
  });
}
