// The owner's own résumé never shows Education (src/utils/ownerEducation.js): not in the PDF, which the preview
// is, nor in any other export. Everyone else's résumé keeps it.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { allText, experience, loadModule, read, render, renderDocx, resume, section, setup, teardown } from './harness.mjs';

// Read when setup() starts Vite. A made-up owner, never the real one.
process.env.VITE_DEMO_ACCOUNTS = 'owner@example.org';

const app = {};
before(async () => {
  await setup();
  for (const file of ['normalizeResume', 'newResume', 'starterTemplates', 'applicationCopy', 'atsPlainText', 'markdownExport', 'jsonResumeExport', 'publicLink']) {
    Object.assign(app, await loadModule(`/src/utils/${file}.js`));
  }
});
after(teardown);

const cv = (email) => resume({ personal: { email }, sections: [
  experience([{ role: 'Engineer', company: 'Northwind', description: '<p>Built services.</p>' }]),
  section('education', [{ institution: 'Harbor University', degree: 'BSc' }]), // `visible: true`, as the app writes it
] });

/** What every export prints of `r`, as text. */
const exportsOf = async (r) => [
  allText(await read(await render(r))),
  (await renderDocx(r)).texts.join(' '),
  allText(await read(await render(app.applicationCopy(r, { workday: true })))),
  app.generateAtsPlainText(r),
  app.generateMarkdownResume(r),
  JSON.stringify(app.cpwtResumeToJsonResume(r)),
  JSON.stringify(app.publicSnapshot(r)),
];

it('leaves Education out of every export of the owner\'s résumé, and keeps its entries', async () => {
  const mine = app.normalizeResume(cv(' Owner@Example.org '));
  const education = mine.sections.find((s) => s.type === 'education');
  assert.equal(education.visible, false);
  assert.equal(education.items[0].institution, 'Harbor University');
  for (const text of await exportsOf(mine)) {
    assert.match(text, /Northwind/);
    assert.doesNotMatch(text, /Harbor University/);
  }
});

it('keeps Education in every export of anyone else\'s résumé', async () => {
  for (const text of await exportsOf(app.normalizeResume(cv('someone@example.org')))) assert.match(text, /Harbor University/);
});

it('hides it on a role starter that takes the owner\'s contacts, and on no one else\'s', () => {
  const hidden = (email) => app.starterFrom(app.buildResumeFromStarter('software-engineer', 'new'), cv(email))
    .sections.filter((s) => s.type === 'education').map((s) => s.visible === false);
  assert.deepEqual(hidden('owner@example.org'), [true]);
  assert.deepEqual(hidden('someone@example.org'), [false]);
});
