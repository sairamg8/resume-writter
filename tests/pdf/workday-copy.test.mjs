import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, resume, experience, section, loadModule, render, read, readDocx } from './harness.mjs';
import { pdfLines, docxLines } from '../../src/utils/importFile.js';
import { resumeFromText } from '../../src/utils/importText.js';
import { generateAtsPlainText } from '../../src/utils/atsPlainText.js';
import { parseMonthYear } from '../../src/utils/dates.js';
import { pdftotext } from './extractors.mjs';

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
      'Apr 2023', 'Present', 'Bachelor of Science, Robotics', 'Python, SQL, C++']) {
      assert.ok(raw.includes(token), kind + ' ' + token + ' in ' + raw);
    }
    assert.doesNotMatch(raw, /Private|"|Degree:|Major:/);
    assert.ok(raw.indexOf('Employer: Northwind Labs') < raw.indexOf('Job Title: ZQX'), kind);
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

it('six jobs across pages retain both months, promotions and every description under its own employer', async () => {
  const { pdfjs } = await setup();
  const { applicationCopy } = await loadModule('/src/utils/applicationCopy.js');
  const { renderResumeDocx } = await loadModule('/src/utils/wordExport.js');
  const roles = ['Lead Developer', 'Software Developer', 'ZX - Engineer', 'Analyst', 'Support Specialist', 'Intern'];
  const jobs = roles.map((role, i) => ({
    role, company: i < 2 ? 'Fabrikam' : 'Northwind Group ' + i, location: 'Portland, OR',
    startDate: 'Apr ' + (2024 - i), current: i === 0, endDate: i === 0 ? '' : 'Mar ' + (2025 - i),
    description: '<ul>' + Array.from({ length: 9 }, (_, k) =>
      `<li>Delivered release R${i}B${k} for the service team.</li>`).join('') + '</ul>',
  }));
  const cv = resume({ template: 'sidebar', settings: { dateFormat: 'YYYY' },
    sections: [experience(jobs, { alignment: 'center', groupRoles: true })] });
  const copy = applicationCopy(cv, { workday: true });
  const pdf = await render(copy);
  const word = new Uint8Array(await (await renderResumeDocx(copy)).arrayBuffer());
  assert.ok((await read(pdf)).length > 1);
  // An independent PDF reader, without using our importer to interpret labels.
  const readers = pdftotext(pdf);
  assert.equal(readers.length, 3);
  for (const [reader, raw] of readers) {
    const records = raw.replace(/\s+/g, ' ').split('Employer: ').slice(1);
    assert.equal(records.length, jobs.length, reader);
    records.forEach((record, i) => {
      assert.ok(record.startsWith(jobs[i].company), reader + ' ' + record);
      assert.ok(record.includes('Job Title: ' + jobs[i].role), reader + ' ' + record);
      assert.deepEqual(record.match(/R\dB\d/g), Array.from({ length: 9 }, (_, k) => `R${i}B${k}`), reader);
    });
  }
  for (const [format, lines] of [['PDF', await pdfLines(pdf.slice(), pdfjs)], ['Word', await docxLines(word)], ['Text', generateAtsPlainText(copy)]]) {
    const got = resumeFromText(lines).sections.filter(s => s.type === 'experience').flatMap(s => s.items);
    assert.equal(got.length, jobs.length, format);
    got.forEach((item, i) => {
      const fields = j => [j.role, j.company, j.location, parseMonthYear(j.startDate), parseMonthYear(j.endDate), j.current];
      assert.deepEqual(fields(item), fields(jobs[i]), format + ' job ' + i);
      assert.deepEqual(item.description.match(/R\dB\d/g), jobs[i].description.match(/R\dB\d/g), format + ' job ' + i);
    });
  }
});
