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
const companyOf = (db, name) => db.companies.find((c) => c.name === name);

test('a stored feed role is read again with today\'s rules: the glued Germany goes, function and country are right', () => {
  const { db, aggFile } = build({ agg: [feedRow('Nordlicht')] });
  assert.deepEqual(db.jobs.map((j) => [j.company, j.location, j.country, j.fn]), [['Nordlicht', 'London', 'GB', 'engineering']]);
  assert.equal(aggFile[0].location, 'London, Germany', 'the committed file is not written by the weekly build');
});
