import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, resume, experience, section, loadModule, render, read, readDocx } from './harness.mjs';
import { pdfLines, docxLines } from '../../src/utils/importFile.js';
import { resumeFromText } from '../../src/utils/importText.js';
import { generateAtsPlainText } from '../../src/utils/atsPlainText.js';

before(setup);
after(teardown);

it('the optional Workday copy keeps unusual titles, employers and descriptions distinct in all formats', async () => {
  const { pdfjs } = await setup();
  const { applicationCopy } = await loadModule('/src/utils/applicationCopy.js');
  const { renderResumeDocx } = await loadModule('/src/utils/wordExport.js');
  const cv = resume({
    personal: { phone: '+1 (503) 555-0142' },
    sections: [
      experience([
        { role: 'ZQX - Platform Engineer', company: 'Northwind Labs', startDate: 'Apr 2023', current: true,
          description: '<ul><li>Built &quot;<strong>Orbit</strong>&quot; for clients.</li></ul>' },
        { role: 'Engineer', company: 'Fabrikam', startDate: 'Mar 2020', endDate: 'Mar 2023',
          description: '<p>Shipped "Skylark" updates.</p>' },
        { role: 'Private role', company: 'Private employer', visible: false },
      ], { groupRoles: true }),
      section('education', [{ institution: 'Harbor University', degree: 'Bachelor of Science', fieldOfStudy: 'Robotics', startDate: '2015', endDate: '2019' }]),
      section('skills', [{ category: 'Tools', skills: 'Python, SQL, C++' }, { category: 'Languages', skills: 'Private skill', hiddenFields: ['skills'] }]),
    ],
  });
  const original = structuredClone(cv);
  const copy = applicationCopy(cv, { workday: true });
  const pdf = await render(copy);
  const word = new Uint8Array(await (await renderResumeDocx(copy)).arrayBuffer());
  const text = generateAtsPlainText(copy);
  const files = [
    ['pdf', (await read(pdf)).map(p => p.text).join(' '), await pdfLines(pdf.slice(), pdfjs)],
    ['word', readDocx(word).texts.join(' '), await docxLines(word)],
    ['text', text, text],
  ];
  for (const [kind, raw, lines] of files) {
    for (const token of ['+15035550142', 'Job Title: ZQX - Platform Engineer', 'Employer: Northwind Labs',
      'Apr 2023', 'Present', 'Degree: Bachelor of Science', 'Major: Robotics', 'Python, SQL, C++']) {
      assert.ok(raw.includes(token), kind + ' ' + token + ' in ' + raw);
    }
    assert.doesNotMatch(raw, /Private|"/);
    const imported = resumeFromText(lines);
    const items = type => imported.sections.filter(s => s.type === type).flatMap(s => s.items);
    const jobs = items('experience');
    assert.deepEqual(jobs.map(j => [j.role, j.company, j.current]), [
      ['ZQX - Platform Engineer', 'Northwind Labs', true], ['Engineer', 'Fabrikam', false],
    ], kind + ' ' + JSON.stringify(jobs));
    assert.match(jobs[0].description, /Orbit/);
    assert.doesNotMatch(jobs[0].description, /Skylark/);
    assert.match(jobs[1].description, /Skylark/);
    assert.doesNotMatch(jobs[1].description, /Orbit/);
    assert.deepEqual(items('education').map(i => [i.institution, i.degree, i.fieldOfStudy]),
      [['Harbor University', 'Bachelor of Science', 'Robotics']], kind);
  }
  assert.deepEqual(cv, original);
  assert.deepEqual(applicationCopy(copy, { workday: true }), copy);
  const regular = generateAtsPlainText(applicationCopy(cv));
  assert.match(regular, /"Orbit"/);
  assert.doesNotMatch(regular, /Job Title:|Employer:|Major:/);
});

it('avoids guesses and respects field visibility, links, encoded quotes and legacy bullets', async () => {
  const { applicationCopy } = await loadModule('/src/utils/applicationCopy.js');
  const cv = resume({ sections: [
    experience([{ role: 'Never print', company: 'Northwind', hiddenFields: ['role'],
      description: '<p><a href="https://example.org/demo">See &#34;Launch&#x22;</a></p>', bullets: ['Ran "Demo"'] }]),
    section('education', [{ institution: 'Harbor College', fieldOfStudy: 'Private major', hiddenFields: ['fieldOfStudy'] }]),
  ] });
  for (const phone of ['+44 (0)20 5555 0142', '+1 503 555 0142 ext. 23', '+1 *** 555 0142', '555-0142']) {
    cv.personal.phone = phone;
    const copy = applicationCopy(cv, { workday: true });
    assert.equal(copy.personal.phone, phone);
    assert.match(copy.sections[0].items[0].description, /href="https:\/\/example.org\/demo"/);
    const text = generateAtsPlainText(copy);
    assert.doesNotMatch(text, /Never print|Private major|Job Title:|Major:|"/);
    assert.match(text, /See “Launch”/);
    assert.match(text, /Ran “Demo”/);
  }
});
