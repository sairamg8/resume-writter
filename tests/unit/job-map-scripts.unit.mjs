// The Job Map refresh scripts as they run in production: tools/job-map/build-db.mjs is started as a child process in a
// throwaway copy of the tool (fake job boards), and what it prints, which exit code it ends with and what it writes or does
// not write is checked. The pure guards are in job-map-guards.unit.mjs; this file pins their wiring: the order of the checks,
// the exit codes, that a refused run writes nothing. upload.mjs has the same in job-map-upload.unit.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { mkTool, put, run } from './job-map-tool-dir.mjs';

// ---------------------------------------------------------------- build-db.mjs

// the real module's exports, with boards that need no network: 'fail*' slugs throw like a blocked host, 'gone*' slugs are boards that do not exist
const FAKE_ATS = [
  "export const net = { retries: 2 };",
  "export const get = async () => null;",
  "export const post = async () => null;",
  "export const ATS = { greenhouse: { async list(slug) {",
  "  if (slug.startsWith('fail')) throw new Error('429 https://x.example/' + slug);",
  "  if (slug.startsWith('gone')) return null;",
  "  return [{ title: 'Software Engineer', location: 'London, United Kingdom', url: 'https://x.example/' + slug, team: '' }];",
  "} }, workday: { async list() { throw new Error('429 https://w.example/jobs'); } } };",
].join('\n');

const board = (name, slug) => ({ name, tier: 1, category: 'tech', hq: 'London', ats: 'greenhouse', slug });
/** n greenhouse boards: `fail` of them throw, `gone` of them do not exist, the rest list one role each. */
function boards(n, { fail = 0, gone = 0 } = {}) {
  return Array.from({ length: n }, (_, i) => (i < fail ? board(`Fail ${i}`, `fail${i}`) : i < fail + gone ? board(`Gone ${i}`, `gone${i}`) : board(`Ok ${i}`, `ok${i}`)));
}
/** n companies the crawl does not read: no board, a board kind nobody knows, or an aggregator entry. */
const idle = (n, kind) => Array.from({ length: n }, (_, i) => ({ name: `Idle ${kind} ${i}`, tier: 0, category: 'other', hq: '', src: 'discovered', ats: kind === 'none' ? null : kind, slug: kind === 'none' ? null : `s${i}` }));

function buildDir({ companies, discovered = [], careers = [], agg = [] }) {
  const dir = mkTool();
  put(dir, 'ats.mjs', FAKE_ATS);
  put(dir, 'companies.json', companies);
  put(dir, 'discovered.json', discovered);
  put(dir, 'careers-results.json', careers);
  put(dir, 'jobs-agg.json', agg);
  return dir;
}

test('build-db: every board read => exit 0, db.json written, the summary line counts companies, roles, failed and gone boards', () => {
  const dir = buildDir({ companies: boards(5) });
  const r = run(dir, 'build-db.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.split('\n')[0].startsWith('5 companies, 5 roles, 0 boards failed, 0 boards gone'), r.stdout);
  const db = JSON.parse(readFileSync(path.join(dir, 'db.json'), 'utf8'));
  assert.equal(db.companies.length, 5);
  assert.equal(db.jobs.length, 5);
  assert.ok(db.companies.every((c) => c.open === 1));
  assert.deepEqual([...new Set(db.jobs.map((j) => j.country))], ['GB']);
  assert.equal(db.jobs[0].fn, 'engineering');
  assert.match(db.crawled, /^\d{4}-\d{2}-\d{2}$/);
});

test('build-db: a board the host says does not exist is gone, not a failure, however many there are', () => {
  const dir = buildDir({ companies: boards(100, { gone: 30 }) });
  const r = run(dir, 'build-db.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.startsWith('100 companies, 70 roles, 0 boards failed, 30 boards gone'), r.stdout);
  assert.ok(existsSync(path.join(dir, 'db.json')));
});

test('build-db: a few unreadable boards are skipped and listed, the rest is written (10 of 100)', () => {
  const dir = buildDir({ companies: boards(100, { fail: 10 }) });
  const r = run(dir, 'build-db.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.startsWith('100 companies, 90 roles, 10 boards failed, 0 boards gone'), r.stdout);
  assert.match(r.stderr, /Fail 0: 429 https:\/\/x\.example\/fail0/);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'db.json'), 'utf8')).jobs.length, 90);
});

test('build-db: 11 of 100 boards unreadable => exit 1, the problem is named, db.json is not written', () => {
  const dir = buildDir({ companies: boards(100, { fail: 11 }) });
  const r = run(dir, 'build-db.mjs');
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('11 of 100 boards failed'), r.stderr);
  assert.ok(!existsSync(path.join(dir, 'db.json')), 'a refused crawl must leave no db.json for the upload to find');
});

test('build-db: the failed-board limit is the larger of 10 and 2% of the boards tried (1000 boards: 20 pass, 21 stop)', () => {
  const ok = buildDir({ companies: boards(1000, { fail: 20 }) });
  const a = run(ok, 'build-db.mjs');
  assert.equal(a.status, 0, a.stderr);
  assert.ok(existsSync(path.join(ok, 'db.json')));
  const bad = buildDir({ companies: boards(1000, { fail: 21 }) });
  const b = run(bad, 'build-db.mjs');
  assert.equal(b.status, 1);
  assert.ok(b.stderr.includes('21 of 1000 boards failed'), b.stderr);
  assert.ok(!existsSync(path.join(bad, 'db.json')));
});

test('build-db: a refused crawl leaves an older db.json alone (it is neither replaced nor emptied)', () => {
  const dir = buildDir({ companies: boards(100, { fail: 11 }) });
  put(dir, 'db.json', '{"old":true}');
  const r = run(dir, 'build-db.mjs');
  assert.equal(r.status, 1);
  assert.equal(readFileSync(path.join(dir, 'db.json'), 'utf8'), '{"old":true}');
});

for (const kind of ['none', 'nosuchats', 'aggregator', 'workday']) {
  test(`build-db: companies with ${kind === 'none' ? 'no board' : kind === 'aggregator' ? 'an aggregator entry' : kind === 'workday' ? 'a bot-blocked Workday board' : 'a board kind nobody reads'} are not boards tried: 11 of 100 still stops the crawl`, () => {
    // counted over all 1600 companies the limit would be 2% = 32 and these 11 would pass
    const dir = buildDir({ companies: boards(100, { fail: 11 }), discovered: idle(1500, kind) });
    const r = run(dir, 'build-db.mjs');
    assert.equal(r.status, 1, r.stdout);
    assert.ok(r.stderr.includes('11 of 100 boards failed'), r.stderr);
    assert.ok(!existsSync(path.join(dir, 'db.json')));
  });
}

test('build-db: Workday boards and companies without a board are kept with 0 open roles, a feed\'s company without a role is not, and none costs a failure', () => {
  const dir = buildDir({ companies: boards(3), discovered: [...idle(4, 'aggregator'), ...idle(2, 'none'), ...idle(2, 'nosuchats'), ...idle(2, 'workday')] });
  const r = run(dir, 'build-db.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.startsWith('9 companies, 3 roles, 0 boards failed, 0 boards gone'), r.stdout);
  const db = JSON.parse(readFileSync(path.join(dir, 'db.json'), 'utf8'));
  assert.deepEqual(db.companies.filter((c) => c.name.startsWith('Idle')).map((c) => c.open), Array(6).fill(0));
});

test('build-db: job-API rows are added after the boards and their companies counted', () => {
  const agg = [{ company: 'Feedco', fn: 'engineering', track: 'other-eng', level: 'unspecified', title: 'Dev', location: 'Remote', url: 'https://f.example/1', country: 'REMOTE', src: 'remotive' }];
  const dir = buildDir({ companies: boards(2), agg });
  const r = run(dir, 'build-db.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.startsWith('3 companies, 3 roles, 0 boards failed, 0 boards gone'), r.stdout);
  const db = JSON.parse(readFileSync(path.join(dir, 'db.json'), 'utf8'));
  assert.equal(db.companies.find((c) => c.name === 'Feedco').open, 1);
});
