// The Job Map's "Match: Any / All" switch shows only when it does something: with two or more languages, or two or
// more skills. It also showed for one language and one skill, which are always both asked for, and pressing it
// changed nothing.
// Run: node --test tests/pdf/648-job-map-match-switch.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

it('no switch for one language and one skill; with a second skill it shows and narrows to roles with both', async () => {
  const page = await openPage(fakeIo({ US: [
    role('Python Developer, Kubernetes and Docker'), role('Python Developer, Kubernetes'), role('Python Developer, Docker'), role('Paralegal'),
  ] }));
  try {
    await page.click('Python');
    await page.click('Kubernetes');
    assert.equal(page.cards().length, 2);
    assert.equal(page.button('Match:'), undefined, 'one of each: nothing to switch');
    await page.click('Docker');
    assert.equal(page.cards().length, 3, 'any of the two skills');
    await page.click('Match: Any');
    assert.deepEqual(page.cards(), ['Python Developer, Kubernetes and Docker']);
    await page.click('Docker');
    assert.equal(page.button('Match:'), undefined);
  } finally {
    await page.close();
  }
});
