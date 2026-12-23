// Ranking the Job Map's roles by a résumé (src/utils/jobMapMatch.js): what a résumé's own text names, how much of a
// role's tags that covers, and the order it gives: the roles with no match last, none left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestMatchFirst, matchRole, matchRows, resumeTags } from '../../src/utils/jobMapMatch.js';

const tags = (resume) => [...resumeTags(resume)].sort();
const sections = (...list) => ({ sections: list.map(([type, items, extra]) => ({ type, items, ...extra })) });

test('resumeTags reads the headline, summary, work, projects, skills and languages, with the HTML taken off', () => {
  assert.deepEqual(tags({ personal: { title: 'Android Developer', summary: '<p>I like <strong>Kub</strong>ernetes &amp; Kafka.</p>' } }), ['Android', 'Kafka', 'Kubernetes']);
  assert.deepEqual(tags(sections(['experience', [{ company: 'Acme', role: 'iOS Lead', description: '<ul><li>Moved it to <em>GraphQL</em></li></ul>', bullets: ['Used Redis'] }]])), ['GraphQL', 'Redis', 'iOS']);
  assert.deepEqual(tags(sections(['projects', [{ name: 'Site', technologies: 'Vue, Docker', description: '' }]])), ['Docker', 'Vue']);
  assert.deepEqual(tags(sections(['languages', [{ language: 'English', proficiency: 'Fluent' }, { language: 'German', proficiency: 'Professional' }]])), ['English', 'German']);
});

test('the last skill of a list counts as the others do', () => {
  assert.deepEqual(tags(sections(['skills', [{ category: 'Tools', skills: 'Docker, Go' }, { category: '', skills: ['Terraform', 'Rust'] }]])), ['Docker', 'Go', 'Rust', 'Terraform']);
});

test('a list of skills counts however it is written', () => {
  for (const skills of ['Python; Go; Rust', 'Python (expert), Go (advanced), Rust (basic)', 'Python • Go • Rust']) {
    assert.deepEqual(tags(sections(['skills', [{ category: '', skills }]])), ['Go', 'Python', 'Rust'], skills);
    assert.deepEqual(tags(sections(['projects', [{ name: 'Site', technologies: skills }]])), ['Go', 'Python', 'Rust'], skills);
  }
  assert.deepEqual(tags({ personal: { summary: 'Ready to go; at home in any team (or alone).' } }), [], 'a sentence is no list');
});

test('English counts at any level, as every other language does', () => {
  for (const proficiency of ['Professional', 'Intermediate', 'Basic', 'C1', '', undefined]) {
    assert.deepEqual(tags(sections(['languages', [{ language: 'English', proficiency }, { language: 'German', proficiency }]])), ['English', 'German'], String(proficiency));
  }
  assert.deepEqual(tags(sections(['languages', [{ language: 'English (UK)', proficiency: 'Professional' }]])), ['English']);
});

test('what the résumé hides does not count: an entry, a field, the headline', () => {
  assert.deepEqual(tags(sections(
    ['experience', [{ role: 'iOS Lead', description: 'Kafka', visible: false }, { role: 'Android Lead', description: 'Redis', hiddenFields: ['description'] }]],
    ['skills', [{ category: 'Cloud', skills: 'AWS, Docker', hiddenFields: ['skills'] }, { category: '', skills: 'Terraform', visible: true, hiddenFields: [] }]],
    ['languages', [{ language: 'German', proficiency: 'Fluent', hiddenFields: ['language'] }]],
  )), ['Android', 'Terraform']);
  assert.deepEqual(tags({ personal: { title: 'Android Developer', summary: 'Kafka', hiddenFields: ['title'] } }), ['Kafka']);
});

test('an employer\'s name, a hidden section and other sections give no tag', () => {
  assert.deepEqual(tags(sections(
    ['experience', [{ company: 'Snowflake', role: 'Accountant', description: '' }]],
    ['skills', [{ category: '', skills: 'Kafka, Spark' }], { visible: false }],
    ['references', [{ name: 'A', company: 'MongoDB' }]],
  )), []);
});

test('a résumé with nothing, or with odd saved values, has no tags', () => {
  for (const odd of [null, {}, { sections: 'x', personal: { title: { a: 1 } } }, sections(['skills', [null, 5, { skills: { a: 1 } }]], ['experience', null]), { sections: [null] }]) assert.deepEqual(tags(odd), []);
});

test('matchRole: how many of the role\'s tags the résumé has; five of six is above one of one', () => {
  const mine = new Set(['React', 'TypeScript', 'AWS', 'Docker', 'Kafka']);
  const five = matchRole({ langs: ['TypeScript'], skills: ['React', 'AWS', 'Docker', 'Kafka', 'SAP'] }, mine);
  const one = matchRole({ langs: [], skills: ['React'] }, mine);
  assert.deepEqual([five.hits, five.total], [5, 6]);
  assert.deepEqual(five.labels, ['TypeScript', 'React', 'AWS', 'Docker', 'Kafka']);
  assert.equal(five.score, 5 / 8);
  assert.ok(five.score > one.score);
  assert.deepEqual(matchRole({ langs: [], skills: [] }, mine), { hits: 0, total: 0, score: 0, labels: [] });
});

test('bestMatchFirst orders by the match, keeps equals in their order and leaves nobody out', () => {
  const role = (title) => [0, 'engineering', 'other-eng', 'senior', title, 'Springfield', 'https://acme.example/jobs/1', '', 0];
  const rows = [role('Paralegal'), role('Kafka Engineer'), role('Chef'), role('Kafka, Docker and Terraform Engineer')];
  const matches = matchRows(rows, new Set(['Kafka', 'Docker', 'Terraform']));
  assert.deepEqual(bestMatchFirst(rows, matches).map((r) => r[4]), ['Kafka, Docker and Terraform Engineer', 'Kafka Engineer', 'Paralegal', 'Chef']);
  assert.equal(rows[0][4], 'Paralegal', 'the list it was given stays as it was');
});
