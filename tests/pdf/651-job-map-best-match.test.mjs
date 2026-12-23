// The Job Map can order the roles by how well they fit one of the user's résumés: "Best match for: <résumé>", a
// picker when there are several (never a cover letter), and on each card what matched. Roles with no match go last.
// Run: node --test tests/pdf/651-job-map-best-match.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

const resume = (id, name, skills, extra) => ({ id, name, personal: {}, sections: [{ id: 's', type: 'skills', visible: true, items: [{ id: 'i', category: '', skills }] }], ...extra });
const cloud = resume('r1', 'Cloud CV', 'Kubernetes, Docker');
const web = resume('r2', 'Web CV', 'React');
const letter = resume('r3', 'Letter', 'React', { kind: 'letter' });
const data = () => fakeIo({ US: [role('Paralegal'), role('React Developer'), role('Kubernetes, Docker and Kafka Engineer')] });

it('best match orders the list and says on each card what matched', async () => {
  const page = await openPage(data(), { resumes: [letter, cloud, web] });
  try {
    assert.deepEqual(page.cards(), ['Paralegal', 'React Developer', 'Kubernetes, Docker and Kafka Engineer'], 'the data\'s own order at first');
    assert.doesNotMatch(page.text(), /Matches/);
    assert.ok(page.options('Sort').some((o) => o.textContent === 'Best match for: Cloud CV'));
    await page.choose('Sort', 'match');
    assert.deepEqual(page.cards(), ['Kubernetes, Docker and Kafka Engineer', 'Paralegal', 'React Developer']);
    assert.match(page.text(), /Matches 2 of 3: Kubernetes, Docker/);
    assert.equal(page.text().match(/Matches/g).length, 1, 'a role with no match says nothing');
  } finally {
    await page.close();
  }
});

it('with several résumés another can be picked, never a letter, and the choice is kept for the tab', async () => {
  const page = await openPage(data(), { resumes: [letter, cloud, web] });
  let session;
  try {
    assert.equal(page.select('Résumé to match'), undefined, 'only once it is asked for');
    await page.choose('Sort', 'match');
    assert.deepEqual(page.options('Résumé to match').map((o) => o.textContent), ['Cloud CV', 'Web CV']);
    await page.choose('Résumé to match', 'r2');
    assert.equal(page.cards()[0], 'React Developer');
    session = page.session;
  } finally {
    await page.close();
  }
  const again = await openPage(data(), { resumes: [cloud, web], keep: session });
  try {
    assert.equal(again.cards()[0], 'React Developer');
  } finally {
    await again.close();
  }
  // Both résumés gone since: the plain order, not a crash.
  const none = await openPage(data(), { resumes: [letter], keep: session });
  try {
    assert.equal(none.cards()[0], 'Paralegal');
    assert.equal(none.select('Sort'), undefined);
  } finally {
    await none.close();
  }
});

it('one résumé needs no picker', async () => {
  const page = await openPage(data(), { resumes: [cloud] });
  try {
    await page.choose('Sort', 'match');
    assert.equal(page.select('Résumé to match'), undefined);
    assert.equal(page.cards()[0], 'Kubernetes, Docker and Kafka Engineer');
  } finally {
    await page.close();
  }
});
