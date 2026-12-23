// The Job Map says how old its data is ("crawled 3 days ago"), in the warning colour past 14 days: a bare date left
// the reader to work out that the roles were weeks old.
// Run: node --test tests/pdf/654-job-map-crawl-age.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { dayFromToday } from './100-r4-job-helpers.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

it('the age in words, a warning only past 14 days, and an unreadable date as it is', async () => {
  for (const [crawled, words, warns] of [
    [dayFromToday(-3), 'crawled 3 days ago', false], [dayFromToday(-14), 'crawled 14 days ago', false],
    [dayFromToday(-15), 'crawled 15 days ago', true], [dayFromToday(0), 'crawled today', false], ['last week', 'crawled last week', false],
  ]) {
    const page = await openPage(fakeIo({ US: [role('Paralegal')] }, { crawled }));
    try {
      const note = page.all().find((el) => el.tagName === 'SPAN' && el.textContent === words);
      assert.ok(note, words);
      assert.equal(note.className.includes('text-cv-warn'), warns, words);
      assert.match(page.text(), /2 companies · crawled/);
    } finally {
      await page.close();
    }
  }
});
