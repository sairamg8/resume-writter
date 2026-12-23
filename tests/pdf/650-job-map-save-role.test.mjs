// A Job Map role is saved to the Job Tracker from its card: a Save button beside the card (not inside it: the card
// is a link to the posting), then the status it has in the tracker, a link to the job, with View and Undo offered.
// Storage that is full says so at the role instead of "saved", Undo leaves a job that was changed since alone, and a
// double click on Save stays on the page.
// Run: node --test tests/pdf/650-job-map-save-role.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule, setup, teardown } from './harness.mjs';
import { acme, storedJobs } from './100-r4-job-helpers.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

const URL_1 = 'https://jobs.example.com/roles/backend?gh_jid=7';
const links = (page, text) => page.all().filter((el) => el.tagName === 'A' && el.textContent.trim() === text);
const inLink = (el) => { for (let n = el.parentNode; n; n = n.parentNode) if (n.tagName === 'A') return true; return false; };

it('Save adds the role to the tracker and turns into its status, linked to the job', async () => {
  const page = await openPage(fakeIo({ US: [role('Backend Engineer', { url: URL_1, location: 'Remote' })] }));
  try {
    const save = page.button('Save');
    assert.ok(save && !inLink(save), 'beside the card, not inside its link');
    await page.fire(save, 'onClick');
    const [job] = storedJobs();
    assert.equal(storedJobs().length, 1);
    assert.deepEqual([job.company, job.role, job.url, job.location, job.status, job.source, job.workMode],
      ['Acme', 'Backend Engineer', URL_1, 'Remote', 'saved', 'company', 'remote']);
    assert.equal(page.button('Save'), undefined, 'not to be saved twice');
    assert.equal(links(page, 'Saved')[0].getAttribute('href'), `/jobs/${job.id}`);
    assert.match(page.text(), /Backend Engineer saved to the Job Tracker/);
    assert.equal(links(page, 'View')[0].getAttribute('href'), `/jobs/${job.id}`);
  } finally {
    await page.close();
  }
});

it('Undo takes it out again', async () => {
  const page = await openPage(fakeIo({ US: [role('Backend Engineer', { url: URL_1 })] }));
  try {
    await page.click('Save');
    await page.click('Undo');
    assert.deepEqual(storedJobs(), []);
    assert.ok(page.button('Save'), 'it can be saved again');
  } finally {
    await page.close();
  }
});

it('Undo leaves a job that was changed meanwhile, and says so', async () => {
  const page = await openPage(fakeIo({ US: [role('Backend Engineer', { url: URL_1 })] }));
  const { updateJob } = await loadModule('/src/hooks/useJobStore.js');
  try {
    await page.click('Save');
    await new Promise((r) => { setTimeout(r, 3); }); // the change has a later time than the save
    page.view.act(() => { updateJob(storedJobs()[0].id, { notes: 'Ask for Kim' }); });
    await page.click('Undo');
    assert.match(storedJobs()[0]?.notes ?? '', /Ask for Kim/);
    assert.match(page.text(), /Backend Engineer was changed since, so it stays in the Job Tracker/);
  } finally {
    await page.close();
  }
});

it('with the browser\'s storage full the toast says the role is not saved, and why', async () => {
  const page = await openPage(fakeIo({ US: [role('Backend Engineer', { url: URL_1 })] }));
  try {
    localStorage.setItem = () => { throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); };
    await page.click('Save');
    const toast = page.all().find((el) => el.getAttribute('data-toast') !== null);
    assert.match(toast.textContent, /Backend Engineer could not be saved.*browser storage is full/);
    assert.doesNotMatch(page.text(), /saved to the Job Tracker/);
  } finally {
    await page.close();
  }
});

it('a double click on Save saves the role and stays on the page; one click on its status opens the job', async () => {
  const page = await openPage(fakeIo({ US: [role('Backend Engineer', { url: URL_1 })] }));
  const press = (detail) => ({ button: 0, detail, preventDefault() { this.defaultPrevented = true; } });
  try {
    await page.fire(page.button('Save'), 'onClick', press(1));
    await page.fire(links(page, 'Saved')[0], 'onClick', press(2)); // the second click lands on what took its place
    assert.equal(page.path(), '/job-map');
    await page.fire(links(page, 'Saved')[0], 'onClick', press(1));
    assert.equal(page.path(), `/jobs/${storedJobs()[0].id}`);
  } finally {
    await page.close();
  }
});

it('a role already in the tracker shows its status there, however its address was copied', async () => {
  const job = { ...acme, id: 'job_x', status: 'interview', url: `${URL_1.replace('https://', 'http://www.')}&utm_source=mail` };
  const page = await openPage(fakeIo({ US: [role('Backend Engineer', { url: URL_1 }), role('Paralegal')] }), { jobs: [job] });
  try {
    assert.equal(links(page, 'Interview')[0].getAttribute('href'), '/jobs/job_x');
    assert.equal(page.all().filter((el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Save').length, 1, 'only the other one');
  } finally {
    await page.close();
  }
});

it('a role with no usable address has no Save: nothing would tell that it is saved', async () => {
  const page = await openPage(fakeIo({ US: [role('Backend Engineer', { url: 'javascript:alert(1)' })] }));
  try {
    assert.deepEqual(page.cards(), ['Backend Engineer']);
    assert.equal(page.button('Save'), undefined);
  } finally {
    await page.close();
  }
});
