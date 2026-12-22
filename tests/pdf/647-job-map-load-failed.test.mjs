// The Job Map says in plain words what went wrong and offers a way on. A first read of the index that failed printed
// the exception ("Failed to get document because the client is offline.") with nothing to press, and choosing a file
// that is not JSON printed the parser's error.
// Run: node --test tests/pdf/647-job-map-load-failed.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { fakeIo, openPage, role, settle, stale } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

const file = (text) => ({ text: async () => text });
const offline = () => new Error('Failed to get document because the client is offline.');

it('the index loads: the page says so until it is there', async () => {
  const io = fakeIo({ US: [role('Backend Engineer')] });
  const open = io.gate('meta');
  const page = await openPage(io);
  try {
    assert.match(page.text(), /Loading the Job Map/);
    open();
    await settle();
    assert.deepEqual(page.cards(), ['Backend Engineer']);
  } finally {
    await page.close();
  }
});

it('the first read failed: plain words and a Retry that loads the page', async () => {
  const io = fakeIo({ US: [role('Backend Engineer')] });
  io.fail.meta = offline();
  const page = await openPage(io);
  try {
    assert.match(page.text(), /Could not load the Job Map/);
    assert.doesNotMatch(page.text(), /client is offline|No data yet/);
    io.fail.meta = null;
    await page.click('Retry');
    assert.deepEqual(page.cards(), ['Backend Engineer']);
    assert.doesNotMatch(page.text(), /Could not load/);
  } finally {
    await page.close();
  }
});

it('an index replaced while it was read is read once more by itself', async () => {
  const io = fakeIo({ US: [role('Backend Engineer')] });
  io.fail.meta = [stale()];
  const page = await openPage(io);
  try {
    assert.deepEqual(io.calls, ['meta', 'meta', 'US 1 b1']);
    assert.deepEqual(page.cards(), ['Backend Engineer']);
  } finally {
    await page.close();
  }
});

it('no data loaded yet is its own state, not a failure', async () => {
  const page = await openPage(fakeIo(null));
  try {
    assert.match(page.text(), /No data yet/);
    assert.doesNotMatch(page.text(), /Could not load|Loading/);
  } finally {
    await page.close();
  }
});

it('a file that is not a data file is refused in plain words, and nothing is saved', async () => {
  const io = fakeIo({ US: [role('Backend Engineer')] });
  const page = await openPage(io);
  try {
    for (const text of ['hello, not JSON', '', 'null', '[]"']) {
      await page.upload(file(text));
      assert.match(page.text(), /This is not a Job Map data file\./, JSON.stringify(text));
      assert.doesNotMatch(page.text(), /Unexpected|JSON/);
    }
    assert.ok(!io.calls.includes('save'));
    assert.deepEqual(page.cards(), ['Backend Engineer'], 'the page stays as it was');
  } finally {
    await page.close();
  }
});

it('a data file is saved and the page reads it; a save that failed says so in plain words', async () => {
  const io = fakeIo({ US: [role('Backend Engineer')] });
  const page = await openPage(io);
  const good = file(JSON.stringify({ meta: { counts: { US: 1 }, companies: [] }, chunks: { 'US-0': [role('Paralegal')] } }));
  try {
    io.fail.save = offline();
    await page.upload(good);
    assert.match(page.text(), /Could not save the data file/);
    assert.doesNotMatch(page.text(), /client is offline/);
    io.fail.save = null;
    io.countries = { US: [role('Paralegal')] };
    await page.upload(good);
    assert.match(page.text(), /Saved\./);
    assert.deepEqual(page.cards(), ['Paralegal']);
  } finally {
    await page.close();
  }
});
