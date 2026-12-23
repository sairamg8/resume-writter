// The application copy's layout rules, each one seen on a live portal: docs/ats/live-portal-results.md.
import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, resume, experience, section, loadModule, render, read, renderDocx, allText } from './harness.mjs';
import { generateAtsPlainText } from '../../src/utils/atsPlainText.js';
import { resumeFromText } from '../../src/utils/importText.js';

let applicationCopy;
before(async () => {
  await setup();
  ({ applicationCopy } = await loadModule('/src/utils/applicationCopy.js'));
});
after(teardown);

const job = (extra = {}) => ({ role: 'Engineer', company: 'Northwind Systems', location: 'Portland, OR', startDate: 'Apr 2023', current: true,
  description: '<ul><li>Built services.</li></ul>', ...extra });
const school = (extra = {}) => ({ institution: 'Harbor University', degree: 'Bachelor of Science', fieldOfStudy: 'Mathematics', location: 'Corvallis, OR', ...extra });
const cert = { name: 'Cloud Developer', issuer: 'Example Academy', url: 'https://certs.example.com/dev-0142', urlLabel: 'View Certificate' };
const both = [{ workday: false }, { workday: true }];

it('prints whole addresses as text alone in the PDF, and keeps them as links in Word', async () => {
  const cv = resume({
    personal: { website: 'averyquinn.example.com', websiteLabel: 'Portfolio', linkedin: 'avery-quinn', linkedinUrl: 'https://www.linkedin.com/in/avery-quinn-example',
      github: 'github.com/avery-quinn-example', email: 'avery.quinn@example.com' },
    sections: [experience([job({ description: '<p>See the <a href="https://demo.example.com/orbit">Orbit demo</a>.</p>' })]), section('certifications', [cert])],
  });
  const addresses = ['https://averyquinn.example.com', 'https://www.linkedin.com/in/avery-quinn-example', 'https://github.com/avery-quinn-example', cert.url];
  assert.ok((await read(await render(cv))).some((p) => p.links.length > 0));
  for (const options of both) {
    const copy = applicationCopy(cv, options);
    const pages = await read(await render(copy));
    assert.deepEqual(pages.flatMap((p) => p.links), []);
    const word = await renderDocx(copy);
    for (const text of [allText(pages), word.texts.join(' '), generateAtsPlainText(copy)]) {
      for (const address of addresses) assert.ok(text.includes(address), address + ' in ' + text);
      assert.doesNotMatch(text, /Portfolio|View Certificate/);
      assert.match(text, /Orbit demo/);
    }
    assert.ok(word.links.includes('https://demo.example.com/orbit'));
    assert.deepEqual(applicationCopy(copy, options), copy);
  }
});

it('prints the contacts along one line, and imports a city at the end of a wrapped one', async () => {
  const cv = resume({ personal: { email: 'avery.quinn@example.com', phone: '+1 503 555 0142', location: 'Portland, OR' }, sections: [experience([job()])] });
  for (const options of both) {
    const copy = applicationCopy(cv, options);
    const [page] = await read(await render(copy));
    const y = (text) => page.items.find((t) => t.str.includes(text)).y;
    assert.equal(y('avery.quinn@example.com'), y('+15035550142'));
    assert.equal(y('Portland, OR'), y('+15035550142'));
    assert.ok((await renderDocx(copy)).texts.some((t) => /avery\.quinn@example\.com.*\+15035550142.*Portland, OR/.test(t)));
  }
  const text = ['Avery Quinn', 'Engineer', 'avery.quinn@example.com | +15035550142 | Portland, OR |', 'https://linkedin.com/in/avery-quinn-example', '', 'Skills', 'Tools: Git, SQL'].join('\n');
  const { personal, sections } = resumeFromText(text);
  assert.equal(personal.location, 'Portland, OR');
  assert.deepEqual(sections.map((s) => s.type), ['skills']);
});

it('types the bullets of a Word copy as text, nested and legacy ones too, and leaves other exports their lists', async () => {
  const cv = resume({
    personal: { summary: '<ul><li>Leads small teams.</li></ul>' },
    sections: [experience([job({ description: '<ul><li>Built services.<ul><li>Wrote tests.</li></ul></li></ul><ol><li>Shipped it.</li></ol>', bullets: ['Ran workshops.'] })])],
  });
  const own = await renderDocx(cv);
  assert.match(own.xml, /<w:numPr>/);
  for (const options of both) {
    const { xml, texts } = await renderDocx(applicationCopy(cv, options));
    assert.doesNotMatch(xml, /<w:numPr>/);
    for (const line of ['•\tLeads small teams.', '•\tBuilt services.', '–\tWrote tests.', '1.\tShipped it.', '• Ran workshops.']) assert.ok(texts.includes(line), line + ' in ' + JSON.stringify(texts));
  }
});

it('prints the school with its place on one line, never a hidden place', async () => {
  const text = (settings, extra) => both.map((options) => generateAtsPlainText(applicationCopy(resume({ sections: [section('education', [school(extra)], settings)] }), options)));
  for (const t of text()) assert.match(t, /Harbor University, Corvallis, OR/);
  for (const t of [...text({ showLocation: false }), ...text({}, { hiddenFields: ['location'] })]) assert.doesNotMatch(t, /Corvallis/);
  for (const t of text({}, { hiddenFields: ['institution'] })) assert.doesNotMatch(t, /Harbor/);
  const [plain] = applicationCopy(resume({ sections: [section('education', [school()])] })).sections;
  assert.equal(plain.items[0].location, '');
});

it('writes an international number without spaces in both copies', () => {
  for (const options of both) assert.equal(applicationCopy(resume({ personal: { phone: '+1 (503) 555-0142' } }), options).personal.phone, '+15035550142');
});

it('turns a labelled list line under a job into a list item, and no other paragraph', () => {
  const described = (description) => applicationCopy(resume({ sections: [experience([job({ description })])] })).sections[0].items[0].description;
  assert.equal(described('<ul><li>Built it.</li></ul><p>Tech: React, <strong>Node.js</strong></p>'), '<ul><li>Built it.</li></ul><ul><li>Tech: React, <strong>Node.js</strong></li></ul>');
  for (const kept of ['<p>Client portal – Northwind</p>', '<p>Key achievements:</p>', '<p>Built with React, Node.js.</p>', '<p>In 2023, we shipped: search, maps.</p>',
    '<ul><li>Led the team<p>Tech: React, Node.js</p></li></ul>']) assert.equal(described(kept), kept);
});

it('ends the jobs with Education or Skills, moving one there only when neither follows', () => {
  const make = (type) => (type === 'experience' ? experience([job()]) : section(type, [{ education: school(), skills: { category: 'Tools', skills: 'Git, SQL' }, certifications: cert,
    awards: { title: 'Prize' } }[type]]));
  const order = (...types) => applicationCopy(resume({ sections: types.map(make) })).sections.map((s) => s.type).join(' ');
  assert.equal(order('skills', 'experience', 'certifications', 'education'), 'skills experience education certifications');
  assert.equal(order('education', 'experience', 'certifications'), 'experience education certifications');
  assert.equal(order('experience', 'awards', 'skills', 'education'), 'experience skills awards education');
  for (const same of [['education', 'experience', 'skills', 'certifications'], ['education', 'skills', 'experience'], ['experience', 'certifications'], ['certifications', 'education']]) {
    assert.equal(order(...same), same.join(' '));
  }
  const blank = applicationCopy(resume({ sections: [make('experience'), section('skills', [{ category: '', skills: '' }]), make('certifications'), make('education')] }));
  assert.deepEqual(blank.sections.map((s) => s.type), ['experience', 'education', 'skills', 'certifications']);
});

it('prints the summary under its own heading, and no page header over a job that crosses the page', async () => {
  const bullets = Array.from({ length: 70 }, (_, i) => `<li>Shipped release ${i + 1}.</li>`).join('');
  const long = experience([job({ description: `<ul>${bullets}</ul>` })]);
  const cv = resume({ personal: { summary: '<p>Engineer with ten years of experience.</p>' }, sections: [long] });
  assert.match(allText(await read(await render(cv))), /Test Person · Page 2/);
  for (const options of both) {
    const copy = applicationCopy(cv, options);
    const pages = await read(await render(copy));
    assert.ok(pages.length > 1);
    assert.doesNotMatch(allText(pages), /· Page \d/);
    for (const text of [allText(pages), (await renderDocx(copy)).texts.join(' '), generateAtsPlainText(copy)]) assert.match(text, /\bSUMMARY\b\W+Engineer with ten years/i);
    const back = resumeFromText(generateAtsPlainText(copy));
    assert.match(back.personal.summary, /Engineer with ten years of experience\./);
    assert.deepEqual(back.sections.map((s) => s.type), ['experience']);
    assert.deepEqual(applicationCopy(copy, options), copy);
  }
  const hidden = applicationCopy(resume({ personal: { summary: '<p>Private words.</p>', hiddenFields: ['summary'] }, sections: [long] }));
  assert.deepEqual(hidden.sections.map((s) => s.type), ['experience']);
});

it('calls the skills under a job that ends in a labelled list "Technical Skills", and no others', () => {
  const skills = section('skills', [{ category: 'Tools', skills: 'Git, SQL' }], {}, { title: 'Skills' });
  const listed = job({ description: '<ul><li>Built services.</li></ul><p><em>Tech: React, Node.js</em></p>' });
  const title = (options, ...sections) => applicationCopy(resume({ sections }), options).sections.find((s) => s.type === 'skills').title;
  for (const options of both) {
    assert.equal(title(options, experience([job(), listed]), skills), 'Technical Skills');
    assert.equal(title(options, experience([job()]), { ...skills, title: 'Technical Skills' }), 'Technical Skills');
    for (const kept of [[experience([listed, job()]), skills], [skills, experience([listed]), section('education', [school()])],
      [experience([{ ...listed, hiddenFields: ['description'] }]), skills]]) assert.equal(title(options, ...kept), 'Skills');
  }
});

it('imports labelled jobs with either line first', () => {
  for (const lines of [['Employer: Northwind Labs\tApr 2023 - Mar 2024', 'Job Title: ZQX - Engineer\tPortland, OR'], ['Job Title: ZQX - Engineer\tApr 2023 - Mar 2024', 'Employer: Northwind Labs\tPortland, OR']]) {
    const { sections } = resumeFromText(['AVERY QUINN', '', 'WORK EXPERIENCE', ...lines, '* Built services.'].join('\n'));
    const [got] = sections.find((s) => s.type === 'experience').items;
    assert.deepEqual([got.role, got.company, got.location, got.startDate, got.endDate], ['ZQX - Engineer', 'Northwind Labs', 'Portland, OR', 'Apr 2023', 'Mar 2024']);
  }
});
