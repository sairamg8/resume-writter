// The Job Map's build (tools/job-map/build-db.mjs, then build-data.mjs) run as child processes in a throwaway copy of the tool with made-up
// boards and feeds: which company, country and date a role is given, and the rows that are written. The exit codes and refusals are in
// job-map-scripts.unit.mjs. No request leaves the machine: ats.mjs is replaced.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const TOOLS = fileURLToPath(new URL('../../tools/job-map/', import.meta.url));
const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

// boards.json is {slug: rows | null}, every list() call is noted; feeds.json is {url: answer} for get(), null for any other address
const FAKE_ATS = [
  "import fs from 'node:fs';",
  "const file = (f) => JSON.parse(fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8'));",
  "const boards = file('boards.json'), feeds = file('feeds.json');",
  "const list = async (slug) => { fs.appendFileSync(new URL('./asked.txt', import.meta.url), slug + '\\n'); if (!(slug in boards)) throw new Error('503 ' + slug); return boards[slug]; };",
  "export const net = { retries: 2 };",
  "export const get = async (url) => { if (feeds[url] === 'down') throw new Error('403 ' + url); return feeds[url] ?? null; };",
  "export const post = async () => null;",
  "export const ATS = { greenhouse: { list }, lever: { list }, workday: { list } };",
].join('\n');

/** Runs the build; gives {status, stdout, stderr, db, asked, data()}. */
function build({ companies = [], discovered = [], careers = [], agg = [], boards = {}, feeds = {} }) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jobmap-build-'));
  dirs.push(dir);
  for (const f of readdirSync(TOOLS)) if (f.endsWith('.mjs')) copyFileSync(path.join(TOOLS, f), path.join(dir, f));
  const files = { 'companies.json': companies, 'discovered.json': discovered, 'careers-results.json': careers, 'jobs-agg.json': agg, 'boards.json': boards, 'feeds.json': feeds };
  for (const [f, v] of Object.entries(files)) writeFileSync(path.join(dir, f), JSON.stringify(v));
  writeFileSync(path.join(dir, 'ats.mjs'), FAKE_ATS);
  writeFileSync(path.join(dir, 'asked.txt'), '');
  const go = (script) => spawnSync(process.execPath, [path.join(dir, script)], { cwd: dir, encoding: 'utf8', timeout: 30000 });
  const json = (f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
  const r = go('build-db.mjs');
  assert.equal(r.status, 0, r.stderr);
  return {
    dir, stdout: r.stdout, stderr: r.stderr, db: json('db.json'), asked: readFileSync(path.join(dir, 'asked.txt'), 'utf8').split('\n').filter(Boolean), aggFile: json('jobs-agg.json'),
    data() { const d = go('build-data.mjs'); assert.equal(d.status, 0, d.stderr); return { ...json('jobmap-data.json'), stderr: d.stderr }; },
  };
}
const co = (name, slug, extra = {}) => ({ name, tier: 1, category: 'fintech', hq: 'gb', ats: slug ? 'greenhouse' : null, slug: slug ?? null, ...extra });
const role = (n, extra = {}) => ({ title: `Software Engineer ${n}`, location: 'London, UK', url: `https://x.example/${n}`, team: '', ...extra });
const feedRow = (company, extra = {}) => ({ company, fn: 'other', track: 'other-eng', how: '-', level: 'unspecified', title: 'Software Engineer', location: 'London, Germany', url: `https://f.example/${encodeURIComponent(company)}`, country: 'DE', src: 'arbeitnow', ...extra });
const rowsOf = (data) => Object.values(data.chunks).flat();
const companyOf = (db, name) => db.companies.find((c) => c.name === name);

test('a stored feed role is read again with today\'s rules: the glued Germany goes, function and country are right', () => {
  const { db, aggFile } = build({ agg: [feedRow('Nordlicht')] });
  assert.deepEqual(db.jobs.map((j) => [j.company, j.location, j.country, j.fn]), [['Nordlicht', 'London', 'GB', 'engineering']]);
  assert.equal(aggFile[0].location, 'London, Germany', 'the committed file is not written by the weekly build');
});

test('a board goes to the company it names: a guessed company loses it and stays listed, the named one is added', () => {
  const { db, asked, stdout } = build({
    companies: [co('Avia India', 'avia', { category: 'airline' }), co('Avia Liquide', 'avia'), co('Tata Tools', 'tt')],
    boards: { avia: [role(1, { employer: 'Avia' }), role(2, { employer: 'Avia' })], tt: [role(3, { employer: 'Tata Tools Ltd' })] },
  });
  assert.deepEqual(asked.sort(), ['avia', 'tt'], 'a shared board is read once');
  assert.deepEqual(db.jobs.map((j) => j.company).sort(), ['Avia', 'Avia', 'Tata Tools']);
  assert.ok(db.jobs.every((j) => !('employer' in j)));
  for (const name of ['Avia India', 'Avia Liquide']) assert.deepEqual([companyOf(db, name).ats, companyOf(db, name).slug, companyOf(db, name).open], [null, null, 0], name);
  const { tier, category, hq, ats, slug, open } = companyOf(db, 'Avia');
  assert.deepEqual({ tier, category, hq, ats, slug, open }, { tier: 0, category: 'other', hq: '', ats: 'greenhouse', slug: 'avia', open: 2 });
  assert.ok(stdout.startsWith('4 companies, 3 roles, 0 boards failed'), stdout);
});

test('a board whose company is already known by that name is given to it, and its own board is kept', () => {
  const { db } = build({
    companies: [co('Kilter Bank Luxembourg', 'kilter'), co('Wrong Guess', 'kilter2')],
    discovered: [co('Kilter Inc.', 'kilter2'), { name: 'Feedless', tier: 0, category: 'startup', hq: 'us', src: 'remotive', ats: 'aggregator' }, co('Other Guess', 'feedless')],
    boards: { kilter: [role(1, { employer: 'Kilter' })], kilter2: [role(2, { employer: 'KILTER' })], feedless: [role(3, { employer: 'Feedless Jobs' })] },
  });
  assert.deepEqual(db.jobs.map((j) => j.company).sort(), ['Feedless', 'Kilter Inc.', 'Kilter Inc.']);
  assert.deepEqual([companyOf(db, 'Kilter Inc.').slug, companyOf(db, 'Kilter Inc.').open], ['kilter2', 2]);
  assert.deepEqual([companyOf(db, 'Feedless').ats, companyOf(db, 'Feedless').slug, companyOf(db, 'Feedless').category], ['greenhouse', 'feedless', 'startup']);
  assert.equal(companyOf(db, 'Wrong Guess').ats, null);
});

test('a board that does not name its company goes to the first one listed with it, once', () => {
  const { db } = build({ companies: [co('Curated', 'same')], discovered: [co('Guessed', 'SAME')], boards: { same: [role(1), role(2)] } });
  assert.deepEqual(db.jobs.map((j) => j.company), ['Curated', 'Curated']);
  assert.deepEqual([companyOf(db, 'Curated').open, companyOf(db, 'Guessed').open, companyOf(db, 'Guessed').ats], [2, 0, null]);
});

test('an internal job board gives no roles; a board with no roles or one that failed leaves its companies as they are', () => {
  const { db, stdout } = build({
    companies: [co('Inward', 'corp'), co('Quiet', 'quiet'), co('Gone', 'gone'), co('Down', 'down'), co('Down Twin', 'down')],
    boards: { corp: [role(1, { employer: 'Z - Inward Internal Job Board (Approval Needed for Use)' })], quiet: [], gone: null },
  });
  assert.equal(db.jobs.length, 0);
  assert.deepEqual(db.companies.map((c) => c.open), [0, 0, 0, 0, 0]);
  assert.deepEqual(['Quiet', 'Gone', 'Down', 'Down Twin'].map((n) => companyOf(db, n).slug), ['quiet', 'gone', 'down', 'down']);
  assert.ok(stdout.startsWith('5 companies, 0 roles, 1 boards failed, 1 boards gone'), stdout);
});

test('a company whose board was read does not also list its feed roles', () => {
  const { db } = build({ companies: [co('Wrong Guess', 'nord')], boards: { nord: [role(1, { employer: 'Nordlicht' })] }, agg: [feedRow('Nordlicht'), feedRow('Elsewhere')] });
  assert.deepEqual(db.jobs.map((j) => [j.company, j.url]), [['Nordlicht', 'https://x.example/1'], ['Elsewhere', 'https://f.example/Elsewhere']]);
});

test('feed roles are not listed beside the board\'s for a company the feed or its own board spells another way', () => {
  const { db } = build({
    companies: [co('Nebula Group', 'nebula'), co('Backyard', 'by'), co('Mesh', 'mesh'), co('Inward', 'corp')],
    boards: { nebula: [role(1, { employer: 'Nebula' })], by: [role(2)], mesh: [role(3)], corp: [role(4, { employer: 'Z - Inward Internal Job Board (Approval Needed for Use)' })] },
    agg: ['Nebula', 'Back Yard', 'MESH AG', 'Z'].map((n) => feedRow(n)),
  });
  assert.deepEqual(db.jobs.map((j) => j.company), ['Nebula Group', 'Backyard', 'Mesh', 'MESH AG', 'Z'], 'MESH AG may be another company; an internal board says nothing');
});

test('a board that carries another name of a listed company (`aka`) is that company\'s, and so are not the feed roles under it', () => {
  const { db } = build({ companies: [co('Interfone', 'interfone', { aka: 'Finn' })], boards: { interfone: [role(1, { employer: 'Finn' })] }, agg: [feedRow('Finn')] });
  assert.deepEqual(db.jobs.map((j) => [j.company, j.url]), [['Interfone', 'https://x.example/1']]);
  assert.deepEqual([db.companies.length, companyOf(db, 'Interfone').slug, companyOf(db, 'Interfone').category], [1, 'interfone', 'fintech']);
});

test('the build says how many boards did not name their company', () => {
  const { stdout } = build({ companies: [co('Acme', 'acme'), co('Kilter', 'k'), co('Quiet', 'q')], boards: { acme: [role(1)], k: [role(2, { employer: 'Kilter' })], q: [] } });
  assert.match(stdout, /^1 boards did not say whose they are$/m);
});

test('a board discovery stored under a company the curated list has too is read for that company', () => {
  const { db } = build({
    companies: [co('Kilter', null), co('Doubled', 'd1')],
    discovered: [{ name: 'Kilter', ats: 'lever', slug: 'k', src: 'yc' }, { name: 'doubled', ats: 'lever', slug: 'd2', src: 'yc' }],
    boards: { k: [role(1, { employer: 'Kilter' })], d1: [role(2)], d2: [role(3, { employer: 'Doubled' })] },
  });
  assert.deepEqual(db.jobs.map((j) => j.company).sort(), ['Doubled', 'Doubled', 'Kilter']);
  assert.deepEqual([companyOf(db, 'Kilter').ats, companyOf(db, 'Kilter').category, companyOf(db, 'Doubled').slug], ['lever', 'fintech', 'd1']);
});

test('a feed that spells a listed company another way still gives its roles to it, and every written row has its company', () => {
  const b = build({ companies: [co('Bijakk', null), co('Zephyr AI', null)], agg: [feedRow('BIJAKK'), feedRow('Nordlicht'), feedRow('nordlicht'), feedRow('Zephyr.ai')] });
  assert.deepEqual(b.db.jobs.map((j) => j.company), ['Bijakk', 'Nordlicht', 'Nordlicht', 'Zephyr AI']);
  const data = b.data();
  assert.deepEqual(rowsOf(data).map((r) => data.meta.companies[r[0]][0]), ['Bijakk', 'Nordlicht', 'Nordlicht', 'Zephyr AI']);
});

test('build-data never writes a row without a company, and says how many it left out', () => {
  const b = build({ companies: [co('Acme', 'acme')], boards: { acme: [role(1)] } });
  writeFileSync(path.join(b.dir, 'db.json'), JSON.stringify({ ...b.db, jobs: [...b.db.jobs, { ...b.db.jobs[0], company: 'Nobody' }] }));
  const data = b.data();
  assert.equal(rowsOf(data).length, 1);
  assert.deepEqual(data.meta.counts, { GB: 1 }, 'nor counts it');
  assert.match(data.stderr, /1 roles left out/);
});

test('build-data counts the roles a job feed gave, by country', () => {
  const b = build({ companies: [co('Acme', 'acme')], boards: { acme: [role(1), role(2)] }, agg: [feedRow('Nordlicht'), feedRow('Musa', { src: 'themuse', location: 'Lyon, France' })] });
  const { meta } = b.data();
  assert.deepEqual([meta.counts, meta.feeds], [{ GB: 3, FR: 1 }, { GB: 1, FR: 1 }]);
  assert.deepEqual(build({ companies: [co('Acme', 'acme')], boards: { acme: [role(1)] } }).data().meta.feeds, {});
});

test('the country a board states for a role wins over what its place reads like, on Workday too', () => {
  const { db } = build({
    companies: [co('Acme', 'acme'), co('Workly', 'w.example|w|Ext', { ats: 'workday' })],
    boards: { acme: [role(1, { location: 'Padur, in', country: 'IN' }), role(2, { country: '' }), role(3)], 'w.example|w|Ext': [role(4, { location: '2 Locations', country: 'PL' })] },
  });
  assert.deepEqual(db.jobs.map((j) => [j.url.at(-1), j.country]), [['1', 'IN'], ['2', 'GB'], ['3', 'GB'], ['4', 'PL']]);
});

test('a row carries the day its role was posted at index 11, after the tags; one without tags or a date stays 9 long', () => {
  const plain = { title: 'Gardener', url: 'https://x.example/p' };
  const b = build({
    companies: [co('Acme', 'acme')],
    boards: { acme: [role(1, plain), role(2, { ...plain, posted: '2026-12-01' }), role(3, { title: 'Java Developer', url: 'https://x.example/j', posted: '' }), role(4, { title: 'Java Developer', url: 'https://x.example/j', posted: '2026-12-02' }), role(5, { ...plain, posted: 'yesterday' })] },
  });
  const rows = rowsOf(b.data());
  assert.deepEqual(rows.map((r) => r.length), [9, 12, 11, 12, 9]);
  assert.deepEqual(rows[1].slice(9), [[], [], '2026-12-01']);
  assert.ok(rows[3][10].includes('Java'));
  assert.equal(rows[3][11], '2026-12-02');
});

const ARBEITNOW = 'https://www.arbeitnow.com/api/job-board-api?page=1', JOBICY = 'https://jobicy.com/api/v2/remote-jobs?count=100';
const listing = (company, n = 1) => ({ company_name: company, title: 'Software Engineer', location: 'Paris', url: `https://f.example/new-${n}`, description: '', created_at: 1797911726 });

test('the build asks the job APIs again: a feed that answers replaces its stored roles, one that is down keeps them, no file is written', () => {
  const agg = [feedRow('Oldie'), feedRow('Jobical', { src: 'jobicy', location: 'USA' }), feedRow('Musa', { src: 'themuse', location: 'Lyon, France' })];
  const { db, aggFile, stdout } = build({ agg, feeds: { [ARBEITNOW]: { data: [listing('Newie', 1), listing('Newie', 2)] }, [JOBICY]: 'down' } });
  assert.deepEqual(db.jobs.map((j) => [j.company, j.country]).sort(), [['Jobical', 'US'], ['Musa', 'FR'], ['Newie', 'FR'], ['Newie', 'FR']]);
  assert.equal(db.jobs.find((j) => j.company === 'Newie').posted, '2026-12-22');
  assert.deepEqual(aggFile, agg);
  assert.match(stdout, /^job APIs: 2 roles read, jobicy gave 0 \(kept 1 of its 1 stored\), themuse gave 0 \(kept 1 of its 1 stored\)$/m);
});

test('a feed that gave under half of its stored roles gives what it has now and keeps the others', () => {
  const { db } = build({ agg: ['A', 'B', 'C'].map((n) => feedRow(n)), feeds: { [ARBEITNOW]: { data: [listing('Newie')] } } });
  assert.deepEqual(db.jobs.map((j) => j.company), ['Newie', 'A', 'B', 'C']);
  assert.equal(db.jobs[0].posted, '2026-12-22', 'with the day it was posted, which the stored ones do not have');
});

test('a company only a feed names is listed as an aggregator company, a listed one stays what it is', () => {
  const b = build({ companies: [co('Acme', null)], agg: [feedRow('Stored')], feeds: { [ARBEITNOW]: { data: [listing('Newie', 1), listing('acme', 2)] } } });
  assert.deepEqual(b.db.companies.map((c) => [c.name, c.ats, c.open]), [['Acme', null, 1], ['Newie', 'aggregator', 1]]);
  assert.equal(b.data().meta.companies.find((c) => c[0] === 'Newie')[4], 'aggregator');
  assert.equal(companyOf(build({ agg: [feedRow('Stored')] }).db, 'Stored').ats, 'aggregator', 'one that comes from the stored rows too');
});

test('a company known from a feed alone goes with its last role there, unless its careers page is known', () => {
  const known = (name) => ({ name, tier: 0, category: 'startup', hq: 'de', src: 'arbeitnow', ats: 'aggregator' });
  const { db, stdout } = build({
    discovered: [known('Hiring'), known('Quiet'), known('Portal'), co('Boardless', null)],
    careers: [{ name: 'Portal', careersUrl: 'https://portal.example/careers' }],
    feeds: { [ARBEITNOW]: { data: [listing('Hiring', 1)] } },
  });
  assert.deepEqual(db.companies.map((c) => [c.name, c.open]), [['Hiring', 1], ['Portal', 0], ['Boardless', 0]], 'before: Quiet too, with nothing to show');
  assert.ok(stdout.startsWith('3 companies, 1 roles'), stdout);
});

test('fresh feed roles of a company whose board was read are left out', () => {
  const { db } = build({ companies: [co('Acme', 'acme')], boards: { acme: [role(1)] }, feeds: { [ARBEITNOW]: { data: [listing(' ACME '), listing('Newie', 2)] } } });
  assert.deepEqual(db.jobs.map((j) => j.company), ['Acme', 'Newie']);
});

test('the roles of a feed that has been down for more than 45 days are gone from the build', () => {
  const ago = (days) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const stored = (company, days) => feedRow(company, { src: 'themuse', location: 'Lyon, France', ...(days ? { seen: ago(days) } : {}) });
  const { db } = build({ agg: [stored('Stale', 60), stored('Recent', 30), stored('Unstamped', 0)] });
  assert.deepEqual(db.jobs.map((j) => j.company), ['Recent', 'Unstamped']);
});
