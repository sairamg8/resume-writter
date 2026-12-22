// A Job Map role is tagged by the words that describe it, not by its employer's name or web address. The tags were
// read off the whole posting address, so every role at a company called Databricks, MongoDB, Snowflake or Figma
// carried that skill, and every role on a ".ai" site was AI / ML (about 2,200 roles).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterRows, roleWords, rowTags } from '../../src/utils/jobMapData.js';

const role = (title, url) => [0, 'other', 'other-eng', 'senior', title, 'Springfield', url, '', 0];

test('roleWords keeps the path, decoded, with spaces for separators, and drops the host and the query', () => {
  assert.equal(roleWords('https://www.example.ai/careers/senior-react-developer?gh_jid=12&team=python#apply'), 'careers senior react developer');
  assert.equal(roleWords('https://example.com/jobs/Node%20%26%20React_engineer+remote/'), 'jobs Node & React engineer remote');
  assert.equal(roleWords('https://example.com/'), '');
});

test('roleWords drops the employer: a job board\'s first part, the one after "companies", all but the last on Workday', () => {
  assert.equal(roleWords('https://boards.greenhouse.io/databricks/jobs/123'), 'jobs 123');
  assert.equal(roleWords('https://job-boards.eu.greenhouse.io/figma/jobs/123'), 'jobs 123');
  assert.equal(roleWords('https://jobs.ashbyhq.com/snowflake/0a1b'), '0a1b');
  assert.equal(roleWords('https://jobs.lever.co/mongodb/77'), '77');
  assert.equal(roleWords('https://jobs.smartrecruiters.com/Figma/99-java-developer'), '99 java developer');
  assert.equal(roleWords('https://apply.workable.com/redis/j/AB12'), 'j AB12');
  assert.equal(roleWords('https://www.example.com/jobs/companies/kafka-gmbh/linux-admin-1'), 'jobs companies linux admin 1');
  assert.equal(roleWords('https://acme.wd5.myworkdayjobs.com/en-US/Docker_Careers/job/Berlin/Data-Engineer_R1'), 'Data Engineer R1');
  assert.equal(roleWords('https://notgreenhouse.io/python/jobs'), 'python jobs', 'only the boards themselves');
});

test('roleWords gives no words for what is no address, and leaves a part it cannot decode as it is', () => {
  for (const bad of ['', null, undefined, 'no address', 42]) assert.equal(roleWords(bad), '', String(bad));
  assert.equal(roleWords('https://example.com/100%-remote/java%20dev'), '100% remote java dev');
});

test('a role is not tagged, or found by a filter, by its employer\'s name in the address', () => {
  const rows = [
    role('Account Executive', 'https://boards.greenhouse.io/databricks/jobs/1'),
    role('Recruiter', 'https://careers.example.ai/roles/2'),
    role('Databricks Platform Lead', 'https://jobs.lever.co/acme/3'),
    role('Engineer', 'https://www.example.com/jobs/machine-learning-engineer-4'),
  ];
  assert.deepEqual(rowTags(rows[0]).skills, []);
  assert.deepEqual(rowTags(rows[1]).skills, []);
  assert.deepEqual(rowTags(rows[2]).skills, ['Databricks']);
  assert.deepEqual(rowTags(rows[3]).skills, ['AI / ML'], 'the words of the role in the address still count');
  assert.deepEqual(filterRows(rows, [['X']], { skills: ['Databricks'] }).map((r) => r[4]), ['Databricks Platform Lead']);
});
