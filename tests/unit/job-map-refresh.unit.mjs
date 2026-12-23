// The Job Map refresh (tools/job-map): the documents it writes are the ones the page reads, and a crawl
// that lost most of the roles is refused instead of replacing good data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMPANY_CHUNK, buildId, dataToDocs, docId, shrinkProblems, staleIds, shrunkTooFar, total } from '../../tools/job-map/docs.mjs';
import { chunkIds } from '../../src/utils/jobMapData.js';

const data = (companies, counts, chunks = {}) => ({ meta: { crawled: '2026-10-08', counts, companies: Array.from({ length: companies }, (_, i) => [`C${i}`]) }, chunks });

test('the company chunk size is the one the page reads with', () => {
  const io = readFileSync(new URL('../../src/utils/jobMapIo.js', import.meta.url), 'utf8');
  assert.equal(Number(/const COMPANY_CHUNK = (\d+)/.exec(io)[1]), COMPANY_CHUNK);
});

test('dataToDocs: role chunks, then company chunks, the meta document last', () => {
  const docs = dataToDocs(data(COMPANY_CHUNK + 1, { US: 2 }, { 'US-0': [[0, 'engineering', 'ui', 'senior', 'T', 'L', 'u', '', 0]] }));
  assert.deepEqual(docs.map((d) => d.id), ['US-0', 'companies-0', 'companies-1', 'meta']);
  assert.equal(JSON.parse(docs[0].data.json).length, 1);
  assert.equal(JSON.parse(docs[1].data.json).length, COMPANY_CHUNK);
  assert.equal(JSON.parse(docs[2].data.json).length, 1);
  assert.deepEqual(docs[3].data, { crawled: '2026-10-08', counts: { US: 2 }, companyChunks: 2 });
});

test('the role chunk ids written are the ones the page asks for', () => {
  const rows = Array.from({ length: 1201 }, () => [0]);
  const chunks = { 'US-0': rows.slice(0, 1200), 'US-1': rows.slice(1200) };
  const ids = dataToDocs(data(1, { US: 1201 }, chunks)).map((d) => d.id);
  for (const id of chunkIds('US', 1201)) assert.ok(ids.includes(id), id);
});

test('staleIds: documents the new data does not write any more', () => {
  const docs = dataToDocs(data(1, { US: 1 }, { 'US-0': [[0]] }));
  assert.deepEqual(staleIds(['US-0', 'US-1', 'IN-0', 'companies-0', 'companies-1', 'meta'], docs), ['US-1', 'IN-0', 'companies-1']);
});

test('buildId: the time of the upload, to the second, in letters a document id may hold', () => {
  assert.equal(buildId(new Date('2026-12-28T03:17:05.123Z')), '20261228T031705Z');
  assert.equal(docId('20261228T031705Z', 'US-0'), '20261228T031705Z_US-0');
  assert.equal(docId('', 'US-0'), 'US-0', 'data uploaded before builds had names');
  assert.equal(docId(undefined, 'US-0'), 'US-0');
});

test('dataToDocs: a named build writes documents of its own, and only the meta, last, names it', () => {
  const docs = dataToDocs(data(1, { US: 1 }, { 'US-0': [[0]] }), '20261228T031705Z');
  assert.deepEqual(docs.map((d) => d.id), ['20261228T031705Z_US-0', '20261228T031705Z_companies-0', 'meta']);
  assert.deepEqual(docs[2].data, { crawled: '2026-10-08', counts: { US: 1 }, companyChunks: 1, build: '20261228T031705Z' });
  const stored = dataToDocs(data(1, { US: 1 }, { 'US-0': [[0]] }), '20261221T031700Z').map((d) => d.id);
  assert.deepEqual(docs.map((d) => d.id).filter((id) => stored.includes(id)), ['meta'], 'nothing the stored meta names is written over');
});

test('staleIds: the replaced build stays for the pages open on it; older and half-written builds go', () => {
  const NEW = '20261228T031705Z', OLD = '20261221T031700Z', HALF = '20261224T090000Z', OLDER = '20261214T031700Z';
  const docs = dataToDocs(data(1, { US: 1 }, { 'US-0': [[0]] }), NEW);
  const stored = [...docs.map((d) => d.id), `${OLD}_US-0`, `${OLD}_companies-0`, `${HALF}_US-0`, `${OLDER}_US-0`, 'US-0', 'companies-0'];
  assert.deepEqual(staleIds(stored, docs, OLD), [`${HALF}_US-0`, `${OLDER}_US-0`, 'US-0', 'companies-0']);
  assert.deepEqual(staleIds(stored, docs, ''), [`${OLD}_US-0`, `${OLD}_companies-0`, `${HALF}_US-0`, `${OLDER}_US-0`], 'data without a build name is a build too');
});

test('dataToDocs: the meta says how many of a country\'s roles came from a job feed, when the data does', () => {
  const file = data(1, { CH: 700 });
  file.meta.feeds = { CH: 600 };
  assert.deepEqual(dataToDocs(file).at(-1).data, { crawled: '2026-10-08', counts: { CH: 700 }, feeds: { CH: 600 }, companyChunks: 1 });
});

test('shrinkProblems: a job feed that ends does not block the upload; the companies\' own boards of a country still count', () => {
  const side = (ch, feeds) => ({ counts: { US: 30000, CH: ch }, companies: [], ...(feeds === undefined ? {} : { feeds: { CH: feeds } }) });
  assert.deepEqual(shrinkProblems({ previous: side(800, 600), next: side(200, 0) }), [], 'the 200 of the boards are all still there');
  assert.deepEqual(shrinkProblems({ previous: side(1300, 600), next: side(900, 600) }), []);
  const bad = shrinkProblems({ previous: side(1300, 600), next: side(900, 600 + 1) });
  assert.deepEqual([bad.length, bad[0].slice(0, 41)], [1, 'CH has 299 roles against 700 stored (more'], 'a feed that holds does not hide it');
  assert.equal(shrinkProblems({ previous: side(800), next: side(200, 0) }).length, 1, 'stored before feeds were counted: compared as a whole');
});

test('shrunkTooFar: a 40% drop or worse is refused, growth and a first upload are not', () => {
  assert.equal(total({ US: 3, IN: 2 }), 5);
  assert.equal(shrunkTooFar({ US: 100 }, { US: 61 }), false);
  assert.equal(shrunkTooFar({ US: 100 }, { US: 59 }), true);
  assert.equal(shrunkTooFar({ US: 100 }, { US: 500 }), false);
  assert.equal(shrunkTooFar(undefined, { US: 1 }), false);
  assert.equal(shrunkTooFar({ US: 100 }, {}), true);
});
