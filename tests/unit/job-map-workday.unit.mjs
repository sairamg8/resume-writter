import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { fetchRetry } from '../../tools/job-map/retry.mjs';
import { get, post } from '../../tools/job-map/ats.mjs';
import { shrinkProblems } from '../../tools/job-map/docs.mjs';
import { companyPortalHref, filterPortals } from '../../src/utils/jobMapData.js';

const TOOLS = fileURLToPath(new URL('../../tools/job-map/', import.meta.url));
const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test('fetchRetry: fails fast with 0 retries when cf-mitigated=challenge is returned', async () => {
  const sleeps = [];
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return new Response('<html>challenge</html>', { status: 429, headers: { 'cf-mitigated': 'challenge' } });
  };
  const r = await fetchRetry('https://example.wd5.myworkdayjobs.com/wday/cxs/ex/ext/jobs', { method: 'POST' }, {
    retries: 4,
    base: 3000,
    fetchImpl,
    sleep: async (ms) => { sleeps.push(ms); },
  });
  assert.equal(r.status, 429);
  assert.equal(calls, 1);
  assert.deepEqual(sleeps, []);
});

test('filterPortals & companyPortalHref: surfaces safe Workday and direct career portals with open=0', () => {
  const companies = [
    ['Adobe', 'saas', 1, 'us', 'workday', 0, 'curated', 'https://adobe.wd5.myworkdayjobs.com/en-US/external_experienced'],
    ['Hotstar', 'media', 1, 'in', 'workday', 206, 'curated', 'https://jiostar.wd102.myworkdayjobs.com/en-US/JioStar'],
    ['Bad', 'other', 0, 'us', 'workday', 0, 'curated', 'javascript:alert(1)'],
    ['Flipkart', 'ecommerce', 1, 'in', '', 0, 'curated', 'https://www.flipkartcareers.com'],
  ];

  assert.equal(companyPortalHref(companies[2]), null);
  assert.equal(filterPortals(companies).map((c) => c[0]).join(','), 'Adobe,Flipkart');
  assert.equal(filterPortals(companies, { workdayOnly: true }).map((c) => c[0]).join(','), 'Adobe');
  assert.equal(filterPortals(companies, { q: 'adobe' }).map((c) => c[0]).join(','), 'Adobe');
  assert.equal(filterPortals(companies, { q: 'hotstar' }).length, 0);
});

test('build-db & build-data: reads open Workday boards best-effort, skips challenged ones without failing, and fills portal URLs', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jobmap-wd-'));
  dirs.push(dir);
  for (const f of readdirSync(TOOLS)) if (f.endsWith('.mjs')) copyFileSync(path.join(TOOLS, f), path.join(dir, f));

  const fakeAts = [
    "export const net = { retries: 2 };",
    "export const get = async () => null;",
    "export const post = async () => null;",
    "export const ATS = {",
    "  greenhouse: { async list() { return [{ title: 'Backend Engineer', location: 'London, UK', url: 'https://x.test/1', team: '' }]; } },",
    "  workday: { async list(slug) {",
    "    if (slug.startsWith('blocked')) throw new Error('429 https://blocked.wd1.myworkdayjobs.com');",
    "    return [{ title: 'Java Engineer', location: 'Bengaluru, India', url: 'https://open.wd5.myworkdayjobs.com/en-US/Ext/job/Java-Eng_1', team: '' }];",
    "  } },",
    "};",
  ].join('\n');

  writeFileSync(path.join(dir, 'ats.mjs'), fakeAts);
  writeFileSync(path.join(dir, 'companies.json'), JSON.stringify([
    { name: 'GhCo', tier: 1, category: 'saas', hq: 'gb', ats: 'greenhouse', slug: 'gh' },
    { name: 'OpenWd', tier: 1, category: 'saas', hq: 'in', ats: 'workday', slug: 'open.wd5.myworkdayjobs.com|open|Ext' },
    { name: 'BlockedWd', tier: 1, category: 'saas', hq: 'us', ats: 'workday', slug: 'blocked.wd1.myworkdayjobs.com|blocked|Careers' },
  ]));
  writeFileSync(path.join(dir, 'discovered.json'), '[]');
  writeFileSync(path.join(dir, 'careers-results.json'), '[]');
  writeFileSync(path.join(dir, 'jobs-agg.json'), '[]');

  const r1 = spawnSync(process.execPath, [path.join(dir, 'build-db.mjs')], { cwd: dir, encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stderr);
  const db = JSON.parse(readFileSync(path.join(dir, 'db.json'), 'utf8'));
  assert.equal(db.jobs.length, 2);
  assert.equal(db.companies.find((c) => c.name === 'OpenWd').open, 1);
  assert.equal(db.companies.find((c) => c.name === 'BlockedWd').open, 0);

  const r2 = spawnSync(process.execPath, [path.join(dir, 'build-data.mjs')], { cwd: dir, encoding: 'utf8' });
  assert.equal(r2.status, 0, r2.stderr);
  const data = JSON.parse(readFileSync(path.join(dir, 'jobmap-data.json'), 'utf8'));
  const blockedMeta = data.meta.companies.find((c) => c[0] === 'BlockedWd');
  assert.equal(blockedMeta[7], 'https://blocked.wd1.myworkdayjobs.com/en-US/Careers');
});

test('shrinkProblems & refresh.mjs: skipAts=["workday"] prevents Workday 429 drops from blocking weekly uploads while keeping Greenhouse guarded', () => {
  const mk = (wd, gh = 20) => [
    ...Array.from({ length: 40 }, (_, i) => [`W${i}`, 'saas', 1, 'us', 'workday', wd, 'curated', '']),
    ...Array.from({ length: 100 }, (_, i) => [`G${i}`, 'saas', 1, 'us', 'greenhouse', gh, 'curated', '']),
  ];
  const prev = { counts: { US: 10000 }, companies: mk(400, 50) };
  const nextOk = { counts: { US: 9000 }, companies: mk(20, 50) };
  assert.equal(shrinkProblems({ previous: prev, next: nextOk }).length, 1);
  assert.deepEqual(shrinkProblems({ previous: prev, next: nextOk }, { skipAts: ['workday'] }), []);

  const nextBadGh = { counts: { US: 9000 }, companies: mk(20, 10) };
  const bad = shrinkProblems({ previous: prev, next: nextBadGh }, { skipAts: ['workday'] });
  assert.equal(bad.length, 1);
  assert.match(bad[0], /greenhouse/);

  const refreshSrc = readFileSync(path.join(TOOLS, 'refresh.mjs'), 'utf8');
  assert.match(refreshSrc, /--skip-ats=workday/);
  assert.match(refreshSrc, /fatal:\s*false/);
  const wfSrc = readFileSync(fileURLToPath(new URL('../../.github/workflows/job-map-refresh.yml', import.meta.url)), 'utf8');
  assert.match(wfSrc, /cron:\s*'17 3 \* \* 1'/);
  assert.match(wfSrc, /node refresh\.mjs/);
});

test('ats get/post: 410 is gone (null), cf-mitigated=challenge marks err.botChallenge without failing build-db', async () => {
  const goneRes = await get('https://b.test/410', { fetchImpl: async () => new Response('', { status: 410 }) });
  assert.equal(goneRes, null);
  const gonePost = await post('https://w.test/410', {}, { fetchImpl: async () => new Response('', { status: 410 }) });
  assert.equal(gonePost, null);

  await assert.rejects(
    get('https://b.test/cf', { retries: 2, fetchImpl: async () => new Response('cf', { status: 429, headers: { 'cf-mitigated': 'challenge' } }) }),
    (e) => e.botChallenge === true && e.message === '429 https://b.test/cf',
  );

  // Even when 20 Greenhouse boards are Cloudflare-challenged (> 2% and > 10), build-db completes and writes db.json.
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jobmap-cf-'));
  dirs.push(dir);
  for (const f of readdirSync(TOOLS)) if (f.endsWith('.mjs')) copyFileSync(path.join(TOOLS, f), path.join(dir, f));
  writeFileSync(path.join(dir, 'ats.mjs'), [
    "export const net = { retries: 2 };",
    "export const get = async () => null;",
    "export const post = async () => null;",
    "export const ATS = { greenhouse: { async list(slug) {",
    "  if (slug.startsWith('cf')) { const e = new Error('429 https://x/' + slug); e.botChallenge = true; throw e; }",
    "  return [{ title: 'Engineer', location: 'London, UK', url: 'https://x/' + slug, team: '' }];",
    "} } };",
  ].join('\n'));
  const companies = [
    ...Array.from({ length: 20 }, (_, i) => ({ name: `Cf${i}`, tier: 1, category: 'saas', hq: 'us', ats: 'greenhouse', slug: `cf${i}` })),
    ...Array.from({ length: 5 }, (_, i) => ({ name: `Ok${i}`, tier: 1, category: 'saas', hq: 'gb', ats: 'greenhouse', slug: `ok${i}` })),
  ];
  writeFileSync(path.join(dir, 'companies.json'), JSON.stringify(companies));
  writeFileSync(path.join(dir, 'discovered.json'), '[]');
  writeFileSync(path.join(dir, 'careers-results.json'), '[]');
  writeFileSync(path.join(dir, 'jobs-agg.json'), '[]');
  const r = spawnSync(process.execPath, [path.join(dir, 'build-db.mjs')], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /20 boards bot-gated/);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'db.json'), 'utf8')).jobs.length, 5);
});


