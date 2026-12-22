// The Job Map upload as it runs in production: tools/job-map/upload.mjs is started as a child process in a throwaway copy of the
// tool over a fake Firestore, and what it prints, which exit code it ends with and what it writes or does not write is checked:
// every upload writes documents of its own and the meta last, a refused run writes nothing. The pure helpers are in
// job-map-refresh.unit.mjs and job-map-guards.unit.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { dataToDocs } from '../../tools/job-map/docs.mjs';
import { mkTool, put, run } from './job-map-tool-dir.mjs';

// firebase-admin stand-in: collection('jobmap') -> doc(id).get/set/delete and listDocuments over a store read from FAKE_STORE
// (a json file {id: body}); every write is appended to FAKE_LOG as a json line; the first FAKE_SET_FAILS set() calls throw.
const FAKE_FIREBASE_PKG = { name: 'firebase-admin', version: '0.0.0', type: 'module', exports: { './app': './app.mjs', './firestore': './firestore.mjs' } };
const FAKE_APP = [
  "export function initializeApp() {}",
  "export function cert(x) { if (!x || x.project_id !== 'x') throw new Error('bad credential'); return x; }",
].join('\n');
const FAKE_FIRESTORE = [
  "import fs from 'node:fs';",
  "const read = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return {}; } };",
  "const store = process.env.FAKE_STORE ? read(process.env.FAKE_STORE) : {};",
  "const log = (o) => fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(o) + '\\n');",
  "let fails = Number(process.env.FAKE_SET_FAILS || 0);",
  "export function getFirestore() {",
  "  return { collection(name) {",
  "    if (name !== 'jobmap') throw new Error('unexpected collection ' + name);",
  "    return {",
  "      doc(id) { return {",
  "        async get() { const has = Object.hasOwn(store, id); return { exists: has, data: () => store[id] }; },",
  "        async set(body) { if (fails > 0) { fails--; log({ op: 'set-fail', id }); throw new Error('boom'); } log({ op: 'set', id, body }); store[id] = body; },",
  "        async delete() { log({ op: 'delete', id }); delete store[id]; },",
  "      }; },",
  "      async listDocuments() { return Object.keys(store).map((id) => ({ id })); },",
  "    };",
  "  } };",
  "}",
].join('\n');

const row = (n) => [0, 'engineering', 'java', 'senior', `Engineer ${n}`, 'London, United Kingdom', `https://x.example/${n}`, 'backend', 0];
const crow = (name, ats = 'greenhouse', open = 1) => [name, 'tech', 1, 'London', ats, open, 'curated', ''];
const dataset = ({ counts = { US: 2, GB: 1 }, companies = [crow('A'), crow('B'), crow('C')], chunks = { 'US-0': [row(1), row(2)], 'GB-0': [row(3)] } } = {}) => ({ meta: { crawled: '2026-10-14', counts, companies }, chunks });
/** The store a previous upload of `data` leaves behind. */
const storeOf = (data) => Object.fromEntries(dataToDocs(data).map(({ id, data: body }) => [id, body]));

const SA = '{"project_id":"x"}';
function uploadDir(data, store) {
  const dir = mkTool();
  put(dir, 'jobmap-data.json', data);
  put(dir, 'node_modules/firebase-admin/package.json', FAKE_FIREBASE_PKG);
  put(dir, 'node_modules/firebase-admin/app.mjs', FAKE_APP);
  put(dir, 'node_modules/firebase-admin/firestore.mjs', FAKE_FIRESTORE);
  if (store) put(dir, 'store.json', store);
  return {
    dir,
    go: (args = [], { sa = SA, fails = 0 } = {}) => run(dir, 'upload.mjs', args, {
      FAKE_LOG: path.join(dir, 'log.ndjson'), ...(store ? { FAKE_STORE: path.join(dir, 'store.json') } : {}),
      ...(sa ? { FIREBASE_SERVICE_ACCOUNT: sa } : {}), ...(fails ? { FAKE_SET_FAILS: String(fails) } : {}),
    }),
    log: () => (existsSync(path.join(dir, 'log.ndjson')) ? readFileSync(path.join(dir, 'log.ndjson'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []),
  };
}
const ids = (log, op) => log.filter((o) => o.op === op).map((o) => o.id);

/** The build an upload wrote, as its meta names it. */
const buildOf = (log) => log.find((o) => o.op === 'set' && o.id === 'meta').body.build;

test('upload: a normal upload writes documents of its own, the meta last, and removes older builds only after all writes', () => {
  const data = dataset();
  const OLD = '20261221T031700Z', OLDER = '20261214T031700Z';
  const old = Object.fromEntries(dataToDocs(data, OLD).map(({ id, data: body }) => [id, body]));
  const u = uploadDir(data, { ...old, [`${OLDER}_US-0`]: { json: '[]' }, 'FR-0': { json: '[]' } });
  const r = u.go();
  assert.equal(r.status, 0, r.stderr);
  const log = u.log();
  const sets = log.filter((o) => o.op === 'set');
  const build = buildOf(log);
  assert.match(build, /^\d{8}T\d{6}Z$/);
  const docs = dataToDocs(data, build);
  assert.deepEqual(sets.map((o) => o.id), docs.map((d) => d.id));
  assert.equal(sets.at(-1).id, 'meta');
  for (const { id, data: body } of docs) assert.deepEqual(sets.find((o) => o.id === id).body, body);
  assert.deepEqual(sets.map((o) => o.id).filter((id) => id !== 'meta' && Object.hasOwn(old, id)), [], 'no document of the stored build is written over');
  assert.deepEqual(ids(log, 'delete').sort(), [`${OLDER}_US-0`, 'FR-0'], 'the build it replaces stays for the pages open on it');
  const lastSet = log.map((o) => o.op).lastIndexOf('set');
  const firstDelete = log.map((o) => o.op).indexOf('delete');
  assert.ok(firstDelete > lastSet, 'stale documents go only after the meta is written');
});

test('upload: over data stored before builds had names, nothing of it is written over or removed', () => {
  const data = dataset();
  const u = uploadDir(data, storeOf(data));
  const r = u.go();
  assert.equal(r.status, 0, r.stderr);
  const log = u.log();
  assert.deepEqual(ids(log, 'set').filter((id) => id !== 'meta' && Object.hasOwn(storeOf(data), id)), []);
  assert.deepEqual(ids(log, 'delete'), []);
});

test('upload: a first upload (nothing stored) writes everything and deletes nothing', () => {
  const data = dataset();
  const u = uploadDir(data);
  const r = u.go();
  assert.equal(r.status, 0, r.stderr);
  const log = u.log();
  assert.deepEqual(ids(log, 'set'), dataToDocs(data, buildOf(log)).map((d) => d.id));
  assert.equal(ids(log, 'delete').length, 0);
});

test('upload: the guard reads the companies of the build the stored meta names', () => {
  const OLD = '20261221T031700Z';
  const stored = Array.from({ length: 40 }, (_, i) => crow(`S${i}`));
  const u = uploadDir(dataset({ counts: { US: 1000 }, companies: stored.slice(0, 4) }), {
    meta: { crawled: '2026-12-21', counts: { US: 1000 }, companyChunks: 1, build: OLD }, [`${OLD}_companies-0`]: { json: JSON.stringify(stored) },
  });
  const r = u.go();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /Refusing to upload: 4 companies against 40/);
  assert.deepEqual(u.log(), []);
});

test('upload: --dry writes and deletes nothing, even with a stale document stored, and exits 0', () => {
  const data = dataset();
  const u = uploadDir(data, { ...storeOf(data), 'FR-0': { json: '[]' } });
  const r = u.go(['--dry']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(u.log(), []);
});

test('upload: --dry still refuses a crawl that shrank (exit 1, no writes)', () => {
  const u = uploadDir(dataset({ counts: { US: 100 } }), { meta: { crawled: '2026-01-01', counts: { US: 10000 } } });
  const r = u.go(['--dry']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Refusing to upload/);
  assert.deepEqual(u.log(), []);
});

test('upload: a crawl with far fewer roles than stored is refused: exit 1, the reason on stderr, not one write', () => {
  const u = uploadDir(dataset({ counts: { US: 100 } }), { meta: { crawled: '2026-01-01', counts: { US: 10000 } }, 'US-0': { json: '[]' } });
  const r = u.go();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Refusing to upload/);
  assert.deepEqual(u.log(), []);
});

test('upload: --force uploads that same smaller crawl', () => {
  const data = dataset({ counts: { US: 100 } });
  const u = uploadDir(data, { meta: { crawled: '2026-01-01', counts: { US: 10000 } } });
  const r = u.go(['--force']);
  assert.equal(r.status, 0, r.stderr);
  const log = u.log();
  assert.deepEqual(ids(log, 'set'), dataToDocs(data, buildOf(log)).map((d) => d.id));
  assert.equal(ids(log, 'set').at(-1), 'meta');
});

test('upload: one big country losing most of its roles is refused even when the total is within its limit', () => {
  // US 4000 -> 1000 (75% fewer), GB the same; total 12000 -> 9000 (25% fewer)
  const u = uploadDir(dataset({ counts: { US: 1000, GB: 8000 } }), { meta: { crawled: '2026-01-01', counts: { US: 4000, GB: 8000 } } });
  const r = u.go();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Refusing to upload:.*\bUS\b/);
  assert.deepEqual(u.log(), []);
});

test('upload: OTHER and REMOTE shrinking alone are not a refusal', () => {
  // OTHER and REMOTE 3000 -> 300 each, US the same; total 18000 -> 12600 (30% fewer)
  const data = dataset({ counts: { US: 12000, OTHER: 300, REMOTE: 300 } });
  const u = uploadDir(data, { meta: { crawled: '2026-01-01', counts: { US: 12000, OTHER: 3000, REMOTE: 3000 } } });
  const r = u.go();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(ids(u.log(), 'set').at(-1), 'meta');
});

function perAts(next) {
  const stored = [crow('A', 'greenhouse', 100), crow('W1', 'workday', 10000), crow('W2', 'workday', 10000), crow('D', 'lever', 50)];
  const data = dataset({ counts: { US: 900 }, companies: next });
  const store = { meta: { crawled: '2026-01-01', counts: { US: 1000 }, companyChunks: 1 }, 'companies-0': { json: JSON.stringify(stored) } };
  return uploadDir(data, store);
}

test('upload: one board family collapsing (workday 20000 -> 2000 open) is refused although totals and countries are within limits', () => {
  const u = perAts([crow('A', 'greenhouse', 100), crow('W1', 'workday', 1000), crow('W2', 'workday', 1000), crow('D', 'lever', 50)]);
  const r = u.go();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Refusing to upload:.*workday/);
  assert.deepEqual(u.log(), []);
});

test('upload: the same companies with workday only a little lower (20000 -> 18000) are uploaded', () => {
  const u = perAts([crow('A', 'greenhouse', 100), crow('W1', 'workday', 9000), crow('W2', 'workday', 9000), crow('D', 'lever', 50)]);
  const r = u.go();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(ids(u.log(), 'set').at(-1), 'meta');
});

test('upload: far fewer companies than stored (40 -> 4) is refused', () => {
  const stored = Array.from({ length: 40 }, (_, i) => crow(`S${i}`));
  const data = dataset({ counts: { US: 900 }, companies: stored.slice(0, 4) });
  const u = uploadDir(data, { meta: { crawled: '2026-01-01', counts: { US: 1000 }, companyChunks: 1 }, 'companies-0': { json: JSON.stringify(stored) } });
  const r = u.go();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Refusing to upload:.*compan/);
  assert.deepEqual(u.log(), []);
});

test('upload: stored companies that cannot be read (a chunk missing) skip the company and per-ATS checks with a note, and a healthy upload goes on', () => {
  // companies-1 is missing; the readable companies-0 alone (1500 workday rows) would make the new 3 companies look like a collapse
  const bigStored = Array.from({ length: 1500 }, (_, i) => crow(`S${i}`, 'workday', 20));
  const data = dataset({ counts: { US: 1000 } });
  const u = uploadDir(data, { meta: { crawled: '2026-01-01', counts: { US: 1000 }, companyChunks: 2 }, 'companies-0': { json: JSON.stringify(bigStored) } });
  const r = u.go();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /not readable/i);
  assert.doesNotMatch(r.stderr, /Refusing/);
  assert.equal(ids(u.log(), 'set').at(-1), 'meta');
});

test('upload: an unreadable stored companies list does not hide a collapse of the roles themselves', () => {
  const data = dataset({ counts: { US: 100 } });
  const u = uploadDir(data, { meta: { crawled: '2026-01-01', counts: { US: 10000 }, companyChunks: 2 } });
  const r = u.go();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Refusing to upload/);
  assert.deepEqual(u.log(), []);
});

// a chunk whose json is about 950 kB: over the 900000 bytes a document may have
const huge = () => dataset({ counts: { US: 1 }, chunks: { 'US-0': [['x'.repeat(950000)]] } });

for (const args of [[], ['--force'], ['--dry'], ['--dry', '--force']]) {
  test(`upload: a document over the size limit stops the run with exit 1 and no write (${args.join(' ') || 'no flags'})`, () => {
    const u = uploadDir(huge(), { meta: { crawled: '2026-01-01', counts: { US: 1 } } });
    const r = u.go(args);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /US-0/);
    assert.deepEqual(u.log(), []);
  });
}

for (const args of [[], ['--dry']]) {
  test(`upload: the size check comes before the credential check (${args.join(' ') || 'no flags'}, FIREBASE_SERVICE_ACCOUNT unset)`, () => {
    const u = uploadDir(huge());
    const r = u.go(args, { sa: '' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /US-0/);
    assert.doesNotMatch(r.stderr, /FIREBASE_SERVICE_ACCOUNT/);
    assert.deepEqual(u.log(), []);
  });
}

test('upload: no FIREBASE_SERVICE_ACCOUNT => exit 1 with the instruction, nothing written', () => {
  const u = uploadDir(dataset());
  const r = u.go([], { sa: '' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /FIREBASE_SERVICE_ACCOUNT/);
  assert.deepEqual(u.log(), []);
});

test('upload: no FIREBASE_SERVICE_ACCOUNT with --dry => exit 0, nothing written', () => {
  const u = uploadDir(dataset());
  const r = u.go(['--dry'], { sa: '' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(u.log(), []);
});

test('upload: a write that fails twice is tried again and the upload completes (exit 0)', () => {
  const data = dataset();
  const u = uploadDir(data);
  const r = u.go([], { fails: 2 });
  assert.equal(r.status, 0, r.stderr);
  const log = u.log();
  const docs = dataToDocs(data, buildOf(log));
  assert.deepEqual(ids(log, 'set-fail'), [docs[0].id, docs[0].id]);
  assert.deepEqual(ids(log, 'set'), docs.map((d) => d.id));
  assert.equal(ids(log, 'set').at(-1), 'meta');
});

test('upload: a write that fails three times ends the upload: non-zero exit, the meta never written', () => {
  const u = uploadDir(dataset());
  const r = u.go([], { fails: 3 });
  assert.notEqual(r.status, 0);
  const log = u.log();
  assert.equal(ids(log, 'set-fail').length, 3);
  assert.ok(!ids(log, 'set').includes('meta'));
  assert.equal(ids(log, 'delete').length, 0);
});
