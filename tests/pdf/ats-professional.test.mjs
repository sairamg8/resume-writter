// Check actual application downloads from every original look, including the deliberate year-only
// and grouped settings. Keep source résumés and their hidden fields intact.
import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, resume, experience, section, loadModule, render, read, renderDocx } from './harness.mjs';
import { auditCases } from '../../tools/ats-audit.mjs';
import { jobFields } from '../../src/utils/parserText.js';

before(setup);
after(teardown);

it('the template is selectable and the application copy preserves content, visibility and paper', async () => {
  const { withTemplate } = await loadModule('/src/utils/templateSwitch.js');
  const { applicationCopy } = await loadModule('/src/utils/applicationCopy.js');
  const { pickerCards } = await loadModule('/src/utils/templatePicker.js');
  const cv = resume({ template: 'sidebar', settings: { pageSize: 'LETTER', dateFormat: 'YYYY' },
    personal: { email: 'hidden@example.com', hiddenFields: ['email'], photo: 'hidden-photo' },
    sections: [experience([{ role: 'Engineer', company: 'Northwind', location: 'Privateville' }],
      { showLocation: false, groupRoles: true, titleStyle: 'inline' }),
    section('skills', [{ category: 'Tools', skills: 'Python, SQL' }], { columns: 2 })] });
  const original = structuredClone(cv);
  const card = pickerCards(cv.settings).find(c => c.label === 'ATS Professional');
  assert.ok(card);
  const picked = withTemplate(cv, card.engine, card.preset);
  assert.equal(picked.settings.templatePreset, 'ats-professional');
  assert.equal(picked.sections[0].settings.groupRoles, false);
  const copy = applicationCopy(cv);
  assert.equal(copy.settings.pageSize, 'LETTER');
  assert.equal(copy.settings.contactLayout, 'justify'); // SmartRecruiters missed a city on a line of its own
  assert.equal(copy.sections[1].settings.columns, 1);
  assert.equal(copy.sections[0].settings.titleOrder, 'role');
  assert.equal(copy.sections[0].settings.titleStyle, 'stacked');
  assert.equal(copy.personal.photo, null);
  assert.deepEqual(applicationCopy(copy), copy);
  const pdf = await read(await render(copy));
  const word = await renderDocx(copy);
  for (const text of [pdf.map(p => p.text).join(' '), word.texts.join(' ')]) {
    assert.match(text, /Northwind/);
    assert.doesNotMatch(text, /hidden@example|Privateville/);
  }
  assert.deepEqual(cv, original);
});

it('checks complete date ranges including current employment and missing months', () => {
  const job = { role: 'Analyst', company: 'Northwind', startDate: 'Feb 2020', endDate: 'Mar 2023' };
  const result = (s, j = job) => jobFields([[['Analyst', s], ['Northwind']]], [j])[0].dates;
  assert.equal(result('02/2020 – 03/2023'), 'own');
  for (const s of ['2020 – 2023', 'Feb 2020', 'Feb 2020 – May 2023', 'Mar 2023 – Feb 2020']) {
    assert.equal(result(s), 'missing', s);
  }
  assert.equal(result('Feb 2020 – Mar 2023', { ...job, current: true }), 'missing');
});

it('every ATS Professional export preserves every audited record and avoids Word layout objects', { timeout: 300000 }, async () => {
  const cases = await auditCases(true);
  assert.ok(Object.keys(cases).length >= 40);
  assert.ok(cases['classic-single-long'].pages > 1);
  for (const [name, row] of Object.entries(cases)) {
    for (const key of ['rawText', 'poppler', 'pdf', 'docx', 'text']) assert.deepEqual(row[key], [], name + ' ' + key + JSON.stringify(row[key]));
    assert.equal(row.tables + row.drawings, 0, name);
    assert.equal(row.preview.length, 3);
    for (const job of row.preview) assert.deepEqual(job, { title: 'own', company: 'own', dates: 'own', location: 'own' }, name);
  }
});

it('styled files retain separate education, identity and employer fields on reimport', async () => {
  const cases = await auditCases(false, ['executive', 'crimson', 'timeline', 'grove', 'compact', 'inkwell']);
  const differences = [];
  for (const [name, row] of Object.entries(cases)) {
    for (const kind of ['executive', 'crimson'].includes(name) ? ['pdf', 'docx'] : ['docx']) {
      if (row[kind].length) differences.push([name, kind, row[kind]]);
    }
  }
  assert.deepEqual(differences, []);
});

it('new sections use the chosen design and keep their single-column layout on reset', async () => {
  const { createSectionActions } = await loadModule('/src/hooks/useResumeSectionActions.js');
  const { newSectionGrid } = await loadModule('/src/templates/pdf/shared/templateSectionDefaults.js');
  let cv = resume({ settings: { templatePreset: 'ats-professional' } });
  const actions = createSectionActions(update => { cv = update(cv); });
  actions.addSection('languages');
  actions.addSection('experience');
  assert.equal(cv.sections[0].settings.columns, 1);
  assert.equal(cv.sections[1].settings.titleOrder, 'role');
  assert.equal(newSectionGrid(section('languages'), 'classic', 'ats-professional').settings.columns, 1);
  assert.equal(newSectionGrid(section('languages'), 'classic').settings.columns, 2);
});
