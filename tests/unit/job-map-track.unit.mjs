// Saving a Job Map role to the Job Tracker (src/utils/jobMapTrack.js): the job a role becomes, with ids the tracker
// knows, and telling which roles are saved already by the posting's address, however the copy was written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postingKey, roleToJob, trackedByUrl } from '../../src/utils/jobMapTrack.js';
import { JOB_SOURCES, STATUS_MAP, WORK_MODES } from '../../src/constants/jobs.js';

const role = (title, location, url) => [0, 'engineering', 'ui', 'senior', title, location, url, '', 0];
const own = ['Acme', 'saas', 1, 'us', 'greenhouse', 3];
const board = ['Globex', 'saas', 1, 'us', 'aggregator', 3];

test('a role becomes a saved job with the company, title, place and address of the posting', () => {
  assert.deepEqual(roleToJob(role('Frontend Engineer', 'Springfield', 'https://acme.example/jobs/1'), own), {
    company: 'Acme', role: 'Frontend Engineer', url: 'https://acme.example/jobs/1', location: 'Springfield',
    status: 'saved', source: 'company', workMode: '',
  });
});

test('a role read off a job board, and a remote one, are marked so, with ids the tracker knows', () => {
  const job = roleToJob(role('Engineer', 'Remote, Anywhere', 'https://acme.example/jobs/1'), board);
  assert.equal(job.source, 'board');
  assert.equal(job.workMode, 'remote');
  assert.ok(STATUS_MAP[job.status]);
  for (const j of [job, roleToJob(role('Engineer', '', ''), own)]) assert.ok(JOB_SOURCES.some((s) => s.id === j.source));
  assert.ok(WORK_MODES.some((m) => m.id === job.workMode));
});

test('a role listed on a job board is marked so for a company with a site of its own too', () => {
  const sourceOf = (url) => roleToJob(role('Engineer', '', url), own).source;
  for (const url of ['https://www.arbeitnow.com/jobs/companies/acme/engineer-1', 'https://www.arbeitnow.co.uk/jobs/2', 'https://remotive.com/remote-jobs/3', 'https://himalayas.app/companies/acme/jobs/4']) assert.equal(sourceOf(url), 'board', url);
  for (const url of ['https://acme.example/jobs/1', 'https://boards.greenhouse.io/acme/jobs/1', 'https://notremotive.com/jobs/1', 'https://acme.example/?from=remotive.com']) assert.equal(sourceOf(url), 'company', url);
});

test('a role with fields missing, or an address that must not be a link, still makes a job of texts', () => {
  const job = roleToJob([0, 'engineering', '', '', 'Engineer', null, 'javascript:alert(1)'], undefined);
  assert.deepEqual(job, { company: '', role: 'Engineer', url: '', location: '', status: 'saved', source: 'company', workMode: '' });
});

test('one posting has one key: scheme, www, trailing slash and where the visitor came from aside', () => {
  const key = postingKey('https://acme.example/jobs/1');
  for (const same of ['http://acme.example/jobs/1', 'https://www.acme.example/jobs/1/', 'acme.example/jobs/1', 'https://ACME.example/jobs/1#apply',
    'https://acme.example/jobs/1?utm_source=board&utm_medium=x&ref=home&source=mail']) assert.equal(postingKey(same), key, same);
});

test('what tells two postings apart stays in the key', () => {
  const at = (q) => postingKey(`https://acme.example/careers${q}`);
  assert.notEqual(at('?gh_jid=1'), at('?gh_jid=2'));
  assert.equal(at('?gh_jid=1&team=a&ref=x'), at('?team=a&gh_jid=1'), 'in any order');
  assert.notEqual(at('#/job/1'), at('#/job/2'), 'a page of a one-page site');
  assert.notEqual(postingKey('https://acme.example/jobs/a'), postingKey('https://acme.example/jobs/A'));
  for (const none of ['', undefined, 'mailto:hr@acme.example', 'javascript:alert(1)']) assert.equal(postingKey(none), '');
});

test('trackedByUrl finds the job of a posting, the first of several, and never one with no address', () => {
  const jobs = [{ id: 'a', url: '' }, { id: 'b', url: 'https://www.acme.example/jobs/1/?utm_source=x' }, { id: 'c', url: 'acme.example/jobs/1' }];
  const tracked = trackedByUrl(jobs);
  assert.equal(tracked('https://acme.example/jobs/1').id, 'b');
  assert.equal(tracked('https://acme.example/jobs/2'), undefined);
  assert.equal(tracked(''), undefined);
  assert.equal(trackedByUrl(undefined)('https://acme.example/jobs/1'), undefined);
});
