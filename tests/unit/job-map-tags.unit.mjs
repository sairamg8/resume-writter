import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkData, distinctTags, filterRows, isRemoteRow, rowTags } from '../../src/utils/jobMapData.js';
import { extractTagsFromText, isSpokenLanguage } from '../../src/utils/jobMapTags.js';
import { classify, extractTags } from '../../tools/job-map/lib.mjs';

const row = (company, fn, track, level, title, location, url, position = '', careers = 0, skills, langs) => {
  const base = [company, fn, track, level, title, location, url, position, careers];
  if (skills !== undefined || langs !== undefined) base.push(skills ?? [], langs ?? []);
  return base;
};

test('extractTagsFromText: distinguishes Java vs JavaScript, avoids Go false positives, detects C++ / C# / .NET', () => {
  const js = extractTagsFromText({ title: 'Senior JavaScript & TypeScript Engineer' });
  assert.ok(js.langs.includes('JavaScript'));
  assert.ok(js.langs.includes('TypeScript'));
  assert.ok(!js.langs.includes('Java'));

  const gtm = extractTagsFromText({ title: 'Go-to-Market Strategy Lead' });
  assert.ok(!gtm.langs.includes('Go'));

  const go = extractTagsFromText({ title: 'Senior Go Backend Engineer (Kubernetes, AWS)' });
  assert.ok(go.langs.includes('Go'));
  assert.ok(go.skills.includes('Kubernetes'));
  assert.ok(go.skills.includes('AWS'));
  assert.ok(go.skills.includes('Backend'));

  const cpp = extractTagsFromText({ title: 'Systems Engineer - C++ / C# / .NET Core' });
  assert.ok(cpp.langs.includes('C++'));
  assert.ok(cpp.langs.includes('C#'));
  assert.ok(cpp.langs.includes('.NET'));
});

test('rowTags: extracts spoken languages from title/slug, never from location', () => {
  const berlin = row(0, 'engineering', 'other-eng', 'senior', 'Platform Engineer', 'Berlin, Germany', 'https://x/jobs/1');
  assert.ok(!rowTags(berlin).langs.includes('German'));

  const support = row(0, 'support', 'other-eng', 'mid', 'Customer Support Specialist (German & French)', 'Berlin, Germany', 'https://x/jobs/2');
  const tags = rowTags(support);
  assert.deepEqual(tags.spokenLangs.sort(), ['French', 'German']);
  assert.equal(isSpokenLanguage('German'), true);
  assert.equal(isSpokenLanguage('Python'), false);
});

test('rowTags & filterRows: supports pre-extracted ROW.skills/ROW.langs, custom keywords, match=any/all, and remote', () => {
  const companies = [['Acme'], ['Globex']];
  const rows = [
    row(0, 'engineering', 'java', 'senior', 'Backend Engineer', 'Bengaluru, India', 'https://x/java-spring', 'backend', 0, ['Spring Boot', 'Kafka'], ['Java', 'Python']),
    row(1, 'engineering', 'ui', 'mid', 'Frontend Developer', 'Remote - India', 'https://x/react-ts', 'frontend', 0),
    row(1, 'engineering', 'other-eng', 'senior', 'Functional Engineer', 'London, UK', 'https://x/elixir-phoenix-engineer', 'backend', 0),
    row(0, 'support', 'other-eng', 'junior', 'Bilingual Support Rep', 'Toronto, Canada', 'https://x/catalan-support', '', 0),
  ];

  // checkData accepts both 9-field and 11-field rows
  assert.equal(checkData({ meta: { counts: { IN: 2 }, companies }, chunks: { 'IN-0': rows } }), '');

  // Stored skills/langs from ROW[9]/ROW[10] merge with title/url extraction
  assert.ok(rowTags(rows[0]).skills.includes('Kafka'));
  assert.ok(rowTags(rows[0]).langs.includes('Python'));

  // Search `q` matches skills, languages, and URL slug
  assert.equal(filterRows(rows, companies, { q: 'kafka' }).length, 1);
  assert.equal(filterRows(rows, companies, { q: 'elixir' }).length, 1);
  assert.equal(filterRows(rows, companies, { q: 'catalan' }).length, 1);

  // Filter by curated + custom skills/langs
  assert.equal(filterRows(rows, companies, { langs: ['Python', 'Java'], match: 'all' }).length, 1);
  assert.equal(filterRows(rows, companies, { langs: ['Python', 'Elixir'], match: 'any' }).length, 2);
  assert.equal(filterRows(rows, companies, { langs: ['Elixir'] }).length, 1);
  assert.equal(filterRows(rows, companies, { skills: ['Kafka'], langs: ['Python'] }).length, 1);
  assert.equal(filterRows(rows, companies, { remote: true }).length, 1);
  assert.equal(isRemoteRow(rows[1]), true);
  assert.equal(isRemoteRow(rows[0]), false);

  const catalog = distinctTags(rows);
  assert.ok(catalog.languages.some((l) => l.value === 'Java' && l.kind === 'programming'));
  assert.ok(catalog.languages.some((l) => l.value === 'Bilingual' && l.kind === 'spoken'));
  assert.ok(catalog.skills.some((s) => s.value === 'Kafka' && s.count === 1));
});

test('tools/job-map/lib.mjs classify & extractTags: extracts skills and languages from job description too', () => {
  const job = {
    title: 'Software Engineer',
    location: 'London, UK',
    url: 'https://x.test/jobs/backend-eng',
    desc: 'We build microservices in Go and Python on AWS and Kubernetes with PostgreSQL.',
  };
  const { skills, langs } = extractTags(job);
  assert.ok(langs.includes('Go'));
  assert.ok(langs.includes('Python'));
  assert.ok(langs.includes('SQL'));
  assert.ok(skills.includes('AWS'));
  assert.ok(skills.includes('Kubernetes'));
  assert.ok(skills.includes('Microservices'));

  const out = classify(job, 'any');
  assert.deepEqual(out.langs, langs);
  assert.deepEqual(out.skills, skills);
});
