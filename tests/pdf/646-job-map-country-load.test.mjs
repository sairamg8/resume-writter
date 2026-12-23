// The Job Map lists only the roles of the country it names. Picking another country kept the last one's roles under
// the new name until its own arrived, and the first load said "0 roles" and "No roles match" before anything had.
// The page now says it is loading, offers Retry when a load failed, and when newer data was uploaded since the page
// read its index (jobMapIo's 'jobmap/stale') it reads the index again and retries once by itself.
// Run: node --test tests/pdf/646-job-map-country-load.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { fakeIo, openPage, role, settle, stale } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

const data = () => ({ US: [role('Backend Engineer'), role('Paralegal')], DE: [role('Data Analyst')] });

it('the first load says it is loading, not that there are no roles', async () => {
  const io = fakeIo(data());
  const open = io.gate('US');
  const page = await openPage(io);
  try {
    assert.match(page.text(), /Loading the roles for/);
    assert.doesNotMatch(page.text(), /No roles match|0 roles/);
    open();
    await settle();
    assert.deepEqual(page.cards(), ['Backend Engineer', 'Paralegal']);
    assert.match(page.text(), /2 roles/);
    assert.doesNotMatch(page.text(), /Loading/);
  } finally {
    await page.close();
  }
});

it('picking a country takes the last one\'s roles away at once, and lists the new one\'s when they arrive', async () => {
  const io = fakeIo(data());
  const page = await openPage(io);
  try {
    const open = io.gate('DE');
    await page.choose('Country', 'DE');
    assert.deepEqual(page.cards(), [], 'no US role under Germany');
    assert.match(page.text(), /Loading the roles for/);
    assert.doesNotMatch(page.text(), /No roles match/);
    open();
    await settle();
    assert.deepEqual(page.cards(), ['Data Analyst']);
  } finally {
    await page.close();
  }
});

it('an answer for a country left meanwhile is not shown under the one picked since', async () => {
  const io = fakeIo(data());
  const page = await openPage(io);
  try {
    const open = io.gate('DE');
    await page.choose('Country', 'DE');
    await page.choose('Country', 'US');
    assert.deepEqual(page.cards(), ['Backend Engineer', 'Paralegal']);
    open();
    await settle();
    assert.deepEqual(page.cards(), ['Backend Engineer', 'Paralegal']);
  } finally {
    await page.close();
  }
});

it('a country that failed to load says so in plain words, and Retry loads it', async () => {
  const io = fakeIo(data());
  const page = await openPage(io);
  try {
    io.fail.DE = new Error('Failed to get document because the client is offline.');
    await page.choose('Country', 'DE');
    assert.match(page.text(), /Could not load the roles for/);
    assert.doesNotMatch(page.text(), /client is offline|No roles match/);
    io.fail.DE = null;
    await page.click('Retry');
    assert.deepEqual(page.cards(), ['Data Analyst']);
  } finally {
    await page.close();
  }
});

it('data replaced since the page read its index: the index is read again and the new roles load, with no click', async () => {
  const io = fakeIo(data());
  io.loadCountry = async (country, count, build) => {
    io.calls.push(`${country} ${count} ${build}`);
    if (build === 'b1') {
      io.build = 'b2';
      io.countries = { US: [role('Site Engineer')] };
      throw stale();
    }
    return io.countries[country];
  };
  const page = await openPage(io);
  try {
    assert.deepEqual(io.calls, ['meta', 'US 2 b1', 'meta', 'US 1 b2']);
    assert.deepEqual(page.cards(), ['Site Engineer']);
  } finally {
    await page.close();
  }
});

it('another country picked while the new index is on its way: still loading, never "Could not load"', async () => {
  const io = fakeIo(data());
  let open;
  io.loadCountry = async (country, count, build) => {
    if (build !== 'b1') return io.countries[country];
    if (!open) { open = io.gate('meta'); io.build = 'b2'; }
    throw stale();
  };
  const page = await openPage(io);
  try {
    await page.choose('Country', 'DE');
    assert.match(page.text(), /Loading the roles for Germany/);
    assert.doesNotMatch(page.text(), /Could not load/);
    open();
    await settle();
    assert.deepEqual(page.cards(), ['Data Analyst']);
  } finally {
    await page.close();
  }
});

it('still replaced after that one retry: the failed state, no endless loop, and Retry tries again', async () => {
  const io = fakeIo(data());
  io.fail.US = stale();
  const page = await openPage(io);
  try {
    assert.equal(io.calls.length, 4, 'the index and the country, twice');
    assert.match(page.text(), /Could not load the roles for/);
    io.fail.US = null;
    await page.click('Retry');
    assert.deepEqual(page.cards(), ['Backend Engineer', 'Paralegal']);
  } finally {
    await page.close();
  }
});
