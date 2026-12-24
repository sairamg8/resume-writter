// A certificate whose name holds a spaced em dash comes back whole from the app's own PDF, Word and text
// files, with its issuer (tests/unit/import-cert-name-dash.unit.mjs has the lines). All records are made up.
import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, resume, experience, section, loadModule, render } from './harness.mjs';
import { pdfLines, docxLines } from '../../src/utils/importFile.js';
import { resumeFromText } from '../../src/utils/importText.js';
import { generateAtsPlainText } from '../../src/utils/atsPlainText.js';

before(setup);
after(teardown);

it('keeps the name and the issuer of a certificate with a dash in its name', async () => {
  const { pdfjs } = await setup();
  const { applicationCopy } = await loadModule('/src/utils/applicationCopy.js');
  const { renderResumeDocx } = await loadModule('/src/utils/wordExport.js');
  const cv = resume({ sections: [
    experience([{ role: 'Engineer', company: 'Northwind Systems', startDate: 'Apr 2023', current: true, description: '<ul><li>Built services.</li></ul>' }]),
    section('certifications', [
      { name: 'Cloud Foundations — Data Track', issuer: 'Northwind Academy', date: 'Jun 2022' },
      { name: 'Network Basics', issuer: 'Harbor Institute', date: 'Mar 2021' },
    ]),
  ] });
  for (const [kind, doc] of [['as designed', cv], ['in the Sidebar\'s column', { ...cv, template: 'sidebar' }], ['application copy', applicationCopy(cv)], ['Workday copy', applicationCopy(cv, { workday: true })]]) {
    const word = new Uint8Array(await (await renderResumeDocx(doc)).arrayBuffer());
    for (const [format, lines] of [['PDF', await pdfLines(await render(doc), pdfjs)], ['Word', await docxLines(word)], ['Text', generateAtsPlainText(doc)]]) {
      const { sections } = resumeFromText(lines);
      const certs = sections.filter((s) => s.type === 'certifications').flatMap((s) => s.items);
      assert.deepEqual(certs.map((c) => [c.name, c.issuer]), [
        ['Cloud Foundations — Data Track', 'Northwind Academy'], ['Network Basics', 'Harbor Institute'],
      ], `${kind}, ${format}: ${JSON.stringify(lines)}`);
      assert.ok(!sections.some((s) => s.title === 'Additional Information'), `${kind}, ${format}`);
    }
  }
});
