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
  for (const [kind, doc] of [['as designed', cv], ['in the Sidebar design', { ...cv, template: 'sidebar' }], ['application copy', applicationCopy(cv)], ['Workday copy', applicationCopy(cv, { workday: true })]]) {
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

// The Sidebar prints the name, the issuer and the date a line each in its side column. A résumé of a usual length;
// the short one is above.
for (const template of ['sidebar', 'compact']) {
  it(`keeps them from the ${template} design's own PDF`, async () => {
    const { pdfjs } = await setup();
    const list = (...points) => `<ul>${points.map((p) => `<li>${p}</li>`).join('')}</ul>`;
    const lines = await pdfLines(await render(resume({
      template,
      personal: { name: 'Avery Quinn', title: 'Data Engineer', email: 'avery.quinn@example.com', phone: '+1 503 555 0142', location: 'Portland, OR',
        summary: '<p>Data engineer with nine years of building reliable pipelines and warehouses for analytics teams, from ingestion to dashboards.</p>' },
      sections: [
        experience([
          { role: 'Senior Data Engineer', company: 'Northwind Systems', location: 'Portland, OR', startDate: 'Mar 2021', current: true,
            description: list('Built the streaming pipeline that feeds every product dashboard.', 'Cut warehouse costs by a third with partitioning and caching.') },
          { role: 'Data Engineer', company: 'Contoso Freight', location: 'Remote', startDate: 'Jun 2017', endDate: 'Feb 2021',
            description: list('Moved the nightly batch jobs to Airflow.', 'Wrote the first tests of the billing exports.') },
        ]),
        section('skills', [{ category: 'Programming', skills: 'Python, SQL, Scala' }, { category: 'Platforms', skills: 'Spark, Airflow, AWS' }]),
        section('certifications', [
          { name: 'Cloud Foundations — Data Track', issuer: 'Northwind Academy', date: 'Jun 2022' },
          { name: 'Network Basics', issuer: 'Harbor Institute', date: 'Mar 2021' },
        ]),
      ],
    })), pdfjs);
    const certs = resumeFromText(lines).sections.filter((s) => s.type === 'certifications').flatMap((s) => s.items);
    assert.deepEqual(certs.map((c) => [c.name, c.issuer, c.date]), [
      ['Cloud Foundations — Data Track', 'Northwind Academy', 'Jun 2022'], ['Network Basics', 'Harbor Institute', 'Mar 2021'],
    ], JSON.stringify(lines));
  });
}
