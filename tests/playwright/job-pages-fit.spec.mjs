// What ran out of its box on the job pages, measured in Chromium (the DOM of the other tests has no layout):
//   - the Job Tracker's List at a laptop's width: the table is wider than its box there, and its last column, the delete button, was past
//     the box's right edge, the follow-up date half past it. The button's cell is held at that edge now, and the dates end before it. On a
//     phone it is not: it would lie over the status;
//   - the job form on a tablet (768 px, where the sidebar appears): the box for a stage of one's own kept its full width in half a section,
//     and pushed its Add button out of it.
// Run: playwright: tests/playwright/job-pages-fit.spec.mjs
import { test, expect } from '@playwright/test';

const JOB = {
  id: 'job_fits_0', company: 'Acme Corp', role: 'Senior Frontend Engineer', status: 'phone_screen', url: 'https://example.com/jobs',
  location: 'Berlin, Germany', salary: '$150k – $190k', appliedDate: '2026-09-01', deadline: '2026-09-20', followUpDate: '2026-09-21', contact: 'Jo Doe',
  notes: '', todos: [{ id: 't0', text: 'Write to them', done: false }],
  statusHistory: [{ status: 'phone_screen', changedAt: 1757000000000 }], createdAt: 1757000000000, updatedAt: 1757000000000,
};

async function open(page, width, hash, job = JOB) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto('about:blank');
  await page.addInitScript((saved) => {
    localStorage.clear();
    localStorage.setItem('cpwtcv_jobs_v1', JSON.stringify({ jobs: [saved], dataVersion: 2 }));
  }, job);
  await page.goto(`/#${hash}`);
}

for (const width of [1280, 1440]) {
  test(`the List at ${width} px shows a row's follow-up date and its delete button`, async ({ page }) => {
    await open(page, width, '/jobs?view=list');
    const row = page.getByRole('row').filter({ hasText: 'Acme Corp' });
    await row.waitFor({ timeout: 20_000 });
    await row.hover({ position: { x: 20, y: 10 } });

    const button = row.getByRole('button', { name: 'Delete application' });
    await expect(button, 'the delete button is inside the table\'s box').toBeInViewport({ ratio: 0.9 });
    const cells = row.getByRole('cell');
    const headers = await page.getByRole('columnheader').allTextContents();
    const followUp = await cells.nth(headers.findIndex((t) => t.trim() === 'Follow-up')).locator('span').first().boundingBox();
    const pinned = await cells.last().boundingBox();
    expect(followUp.x + followUp.width, 'the follow-up date ends before the delete button\'s cell').toBeLessThanOrEqual(pinned.x + 1);

    await button.click();
    await expect(page.getByText('Delete Acme Corp?')).toBeVisible();
  });
}

test('the List on a phone shows a job\'s status, with no button\'s cell over it', async ({ page }) => {
  // Long words, as companies and roles have: they push the status to where the button's cell would lie over it.
  const words = { company: 'Consolidated Instruments', role: 'Observability Engineer' };
  await open(page, 390, '/jobs?view=list', { ...JOB, ...words, status: 'applied', statusHistory: [{ status: 'applied', changedAt: 1757000000000 }] });
  const row = page.getByRole('row').filter({ hasText: words.company });
  await row.waitFor({ timeout: 20_000 });
  const status = row.getByText('Applied', { exact: true });
  await expect(status).toBeInViewport({ ratio: 0.9 });
  const badge = await status.boundingBox();
  const last = await row.getByRole('cell').last().boundingBox();
  const box = await page.getByRole('table').locator('..').boundingBox();
  expect(badge.x + badge.width, 'the status reaches the last 44 px of the table\'s box').toBeGreaterThan(box.x + box.width - last.width);
  expect(badge.x + badge.width, 'the status ends before the delete button\'s cell').toBeLessThanOrEqual(last.x);
});

for (const width of [700, 768, 900]) {
  test(`the job form at ${width} px keeps a stage's Add button in its section`, async ({ page }) => {
    await open(page, width, `/jobs/${JOB.id}/edit`);
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Interview Stage' }) });
    await section.waitFor({ timeout: 20_000 });
    const add = await section.getByRole('button', { name: 'Add', exact: true }).boundingBox();
    const box = await section.boundingBox();
    expect(add.x + add.width, 'Add ends inside the section').toBeLessThanOrEqual(box.x + box.width);
  });
}
