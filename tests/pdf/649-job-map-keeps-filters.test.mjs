// The Job Map's country, filters and search are kept for the browser tab: Back to the page, or a reload, came up on
// the first country with everything cleared. What is read back is checked: a value the page cannot apply (another
// build's, a hand-edited one) starts it clean instead of breaking it.
// Run: node --test tests/pdf/649-job-map-keeps-filters.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { MemoryStorage } from './100-r4-job-helpers.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

const data = () => fakeIo({
  US: [role('Paralegal'), role('Backend Engineer'), role('Analyst')],
  DE: [role('Python Developer', { location: 'Remote' }), role('Python Trainer'), role('Paralegal')],
});
const searchBox = (page) => page.all().find((el) => el.tagName === 'INPUT' && el.getAttribute('type') === 'search');

it('the country, the filters and the search are there again when the page opens again in the tab', async () => {
  const first = await openPage(data());
  await first.choose('Country', 'DE');
  await first.click('Python');
  await first.search('dev');
  assert.deepEqual(first.cards(), ['Python Developer']);
  await first.close();

  const again = await openPage(data(), { keep: first.session });
  try {
    assert.deepEqual(again.cards(), ['Python Developer']);
    assert.match(again.text(), /Language: Python/);
    assert.equal(searchBox(again).value ?? searchBox(again).getAttribute('value'), 'dev');
    await again.click('Clear all');
    assert.equal(again.cards().length, 3, 'still the picked country');
  } finally {
    await again.close();
  }
});

it('a new tab starts clean, and so does one holding values the page cannot apply', async () => {
  for (const bad of ['{"q":5}', 'null', '[]', '{"fn":"","level":"","track":"","q":"","skills":[{}],"langs":[],"remote":false,"match":"any"}', 'not JSON']) {
    const keep = new MemoryStorage();
    keep.setItem('cpwtcv_jobmap_filters', bad);
    keep.setItem('cpwtcv_jobmap_country', bad === 'null' ? '"constructor"' : '{"a":1}');
    const page = await openPage(data(), { keep });
    try {
      assert.deepEqual(page.cards(), ['Paralegal', 'Backend Engineer', 'Analyst'], bad);
      assert.equal(page.button('Clear all'), undefined, bad);
    } finally {
      await page.close();
    }
  }
});

it('a country the new data no longer has gives way to the data\'s own', async () => {
  const keep = new MemoryStorage();
  keep.setItem('cpwtcv_jobmap_country', '"FR"');
  const page = await openPage(data(), { keep });
  try {
    assert.deepEqual(page.cards(), ['Paralegal', 'Backend Engineer', 'Analyst']);
  } finally {
    await page.close();
  }
});
