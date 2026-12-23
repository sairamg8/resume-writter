// The Job Map names countries, not codes: the Country select listed "DE (5202)", "EUROPE (152)" and "OTHER (7859)".
// Run: node --test tests/pdf/653-job-map-country-names.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

it('the Country select, and what the page says while a country loads or fails, use its name', async () => {
  const io = fakeIo({ US: [role('A'), role('B')], DE: [role('C')], REMOTE: [role('D')] });
  const page = await openPage(io);
  try {
    assert.deepEqual(page.options('Country').map((o) => o.textContent), ['United States (2)', 'Germany (1)', 'Remote (anywhere) (1)']);
    io.fail.DE = new Error('offline');
    await page.choose('Country', 'DE');
    assert.match(page.text(), /Could not load the roles for Germany/);
  } finally {
    await page.close();
  }
});
