// A job's excitement (0, not rated, to 5) was stored, exported and sorted by, and nothing on the job page showed or
// set it. Pinned on the real job page and store (tests/pdf/fake-dom.mjs, loaded through Vite): five stars in the
// Details box show the rating, a click on one sets it, a click on the same one clears it to 0, and each star is a
// 44 px target of its own on a touch screen. Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, atRoute, storedJobs } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

async function open(job) {
  const { JobDetail } = await loadModule('/src/pages/JobDetail.jsx');
  const page = await atRoute('/jobs/a', { '/jobs/:id': h(JobDetail, { store: { appState: { resumes: [] } } }) }, [job]);
  const star = (n) => page.all().find((el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === `${n} of 5`);
  return {
    star,
    click: (n) => page.fire(star(n), 'onClick'),
    filled: () => [1, 2, 3, 4, 5].filter((n) => star(n).childNodes[0].getAttribute('fill') === 'currentColor').length,
    stored: () => storedJobs()[0].excitement,
    async close() { await page.view.unmount(); delete globalThis.localStorage; },
  };
}

it('a click on a star rates the job, another star changes it, and the same star clears it', async () => {
  const page = await open(acme);
  try {
    assert.equal(page.filled(), 0, 'a job never rated');
    page.click(4);
    assert.deepEqual([page.stored(), page.filled()], [4, 4]);
    page.click(2);
    assert.deepEqual([page.stored(), page.filled()], [2, 2]);
    page.click(2);
    assert.deepEqual([page.stored(), page.filled()], [0, 0]);
  } finally {
    await page.close();
  }
});

it('a saved rating is shown, and each star is a 44 px target on a touch screen', async () => {
  const page = await open({ ...acme, excitement: 3 });
  try {
    assert.equal(page.filled(), 3);
    assert.equal(page.star(3).getAttribute('aria-pressed'), 'true');
    for (const n of [1, 5]) assert.ok(page.star(n).getAttribute('class').split(' ').includes('pointer-coarse:size-11'), `star ${n}`);
  } finally {
    await page.close();
  }
});
