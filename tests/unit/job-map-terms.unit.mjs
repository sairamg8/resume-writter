// The Job Map's language and skill filters: a tag chip lists exactly the roles it counts. A picked tag was also
// looked for as letters in the role's text, so "Go 5" listed every "good", "Mongo" and "Category" (2,265 US roles),
// "R 3" nearly all of them, and "Vue" every "revue". A known label now matches the tags only; a word the user
// typed that no tag stands for matches as a whole word. The search box still finds any part of a word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distinctTags, filterRows } from '../../src/utils/jobMapData.js';
import { isKnownTag } from '../../src/utils/jobMapTags.js';

let n = 0;
const role = (title, { track = 'other-eng', position = '', skills, langs } = {}) => {
  n += 1;
  const row = [0, 'engineering', track, 'senior', title, 'Springfield', `https://jobs.example.com/${n}`, position, 0];
  return skills || langs ? [...row, skills ?? [], langs ?? []] : row;
};
const companies = [['Acme']];
const rows = [
  role('Senior Go Engineer'),
  role('Category Manager, good going'),
  role('MongoDB Administrator'),
  role('Revue Editor'),
  role('Vue Developer'),
  role('Rust Engineer (Systems)'),
  role('Trust and Safety Lead'),
  role('Python / R Analyst'),
  role('React Native Developer'),
  role('React Developer', { skills: ['CI/CD'], langs: ['C++'] }),
  role('Backend Engineer', { track: 'java', position: 'backend' }),
  role('Support, German speaking'),
  role('Catalan Translator'),
  role('Scatalana Restaurant Host'),
];
const titles = (list) => list.map((r) => r[4]);

test('filtering by any tag of the rows lists exactly the roles it counts', () => {
  const { languages, skills } = distinctTags(rows);
  assert.ok(languages.length >= 7 && skills.length >= 6, 'a real mix of tags');
  for (const { value, count } of languages) assert.equal(filterRows(rows, companies, { langs: [value] }).length, count, value);
  for (const { value, count } of skills) assert.equal(filterRows(rows, companies, { skills: [value] }).length, count, value);
});

test('a known label is matched in any case, against the tags only', () => {
  assert.ok(isKnownTag('go') && isKnownTag('C++') && !isKnownTag('Catalan'));
  assert.deepEqual(titles(filterRows(rows, companies, { langs: ['go'] })), ['Senior Go Engineer']);
  assert.deepEqual(titles(filterRows(rows, companies, { langs: ['R'] })), ['Python / R Analyst']);
  assert.deepEqual(titles(filterRows(rows, companies, { skills: ['Vue'] })), ['Vue Developer']);
  assert.deepEqual(titles(filterRows(rows, companies, { langs: ['rust'] })), ['Rust Engineer (Systems)']);
});

test('a term that is no label matches whole words, with any spacing and any sign in it', () => {
  assert.deepEqual(titles(filterRows(rows, companies, { langs: ['Catalan'] })), ['Catalan Translator']);
  assert.deepEqual(titles(filterRows(rows, companies, { skills: ['safety  lead'] })), ['Trust and Safety Lead']);
  assert.deepEqual(titles(filterRows(rows, companies, { skills: ['(systems)'] })), ['Rust Engineer (Systems)']);
  assert.equal(filterRows(rows, companies, { skills: ['.*'] }).length, 0, 'a sign is a sign, not a pattern');
  assert.equal(filterRows(rows, companies, { skills: ['  '] }).length, 0);
});

test('any and all combine the terms of one list', () => {
  assert.equal(filterRows(rows, companies, { langs: ['Go', 'Catalan'], match: 'any' }).length, 2);
  assert.equal(filterRows(rows, companies, { langs: ['Python', 'R'], match: 'all' }).length, 1);
  assert.equal(filterRows(rows, companies, { langs: ['Python', 'Go'], match: 'all' }).length, 0);
});

test('the search box still finds part of a word', () => {
  assert.equal(filterRows(rows, companies, { q: 'catal' }).length, 2);
});
