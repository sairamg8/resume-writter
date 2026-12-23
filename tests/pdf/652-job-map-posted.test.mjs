// The Job Map says when a role was posted, can list the newest first and can keep to the past week or month. With no
// date in the country's rows (data of an earlier crawl) none of the three is there. Filters a tab kept from before
// the page knew dates still apply.
// Run: node --test tests/pdf/652-job-map-posted.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { MemoryStorage, dayFromToday } from './100-r4-job-helpers.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

const data = () => fakeIo({
  US: [role('Undated', { posted: '' }), role('Older', { posted: dayFromToday(-20) }), role('Newer', { posted: dayFromToday(-3) })],
  DE: [role('Earlier crawl')],
});

it('the card says when, Newest first orders, and the filter narrows', async () => {
  const page = await openPage(data());
  try {
    assert.match(page.text(), /Posted 3 days ago/);
    assert.equal(page.text().match(/Posted \d+ days ago/g).length, 2, 'the undated one says nothing');
    await page.choose('Sort', 'newest');
    assert.deepEqual(page.cards(), ['Newer', 'Older', 'Undated']);
    await page.choose('Posted', 'week');
    assert.deepEqual(page.cards(), ['Newer']);
    await page.choose('Posted', 'month');
    assert.deepEqual(page.cards(), ['Newer', 'Older']);
    await page.click('Clear all');
    assert.equal(page.cards().length, 3);
  } finally {
    await page.close();
  }
});

it('a country with no dates has no date filter, order or line, whatever was picked before', async () => {
  const page = await openPage(data());
  try {
    await page.choose('Sort', 'newest');
    await page.choose('Posted', 'week');
    await page.choose('Country', 'DE');
    assert.deepEqual(page.cards(), ['Earlier crawl']);
    assert.equal(page.select('Posted'), undefined);
    assert.equal(page.select('Sort'), undefined);
    assert.doesNotMatch(page.text(), /Posted|Past week/);
  } finally {
    await page.close();
  }
});

it('filters kept by the page as it was before dates are still applied', async () => {
  const keep = new MemoryStorage();
  keep.setItem('cpwtcv_jobmap_filters', JSON.stringify({ fn: '', level: '', track: '', q: 'newer', skills: [], langs: [], remote: false, match: 'any' }));
  const page = await openPage(data(), { keep });
  try {
    assert.deepEqual(page.cards(), ['Newer']);
    await page.choose('Posted', 'month');
    assert.deepEqual(page.cards(), ['Newer']);
  } finally {
    await page.close();
  }
});

it('the filters stand in one row only where a country and its count fit', async () => {
  const page = await openPage(data());
  // The DOM here has no layout, so this reads the row's column classes.
  const columns = () => {
    let el = page.select('Country');
    while (!/grid-cols/.test(el.getAttribute('class') || '')) el = el.parentNode;
    return el.getAttribute('class').split(/\s+/).filter((c) => c.includes('grid-cols'));
  };
  try {
    assert.deepEqual(columns(), ['grid-cols-2', 'sm:grid-cols-3', 'lg:grid-cols-5']);
    await page.choose('Country', 'DE');
    assert.deepEqual(columns(), ['grid-cols-2', 'lg:grid-cols-4'], 'without dates there are four');
  } finally {
    await page.close();
  }
});
