// The Job Map's data is uploaded weekly while pages may be open on it. A role row names its company by position in the
// companies list, and an upload wrote the new rows and the new companies over the old ones, document by document: a page
// open meanwhile, and everybody after an upload that stopped half way, saw roles under other employers' names. Every
// upload now writes documents of its own (`<build>_US-0`), and the meta, written last, names the build
// (tools/job-map/docs.mjs, src/utils/jobMapIo.js). The page's own code runs here on the fake Firestore.
// Run: node --test tests/pdf/640-job-map-builds.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { fakeFirestore } from './fake-firestore.mjs';
import { buildId, dataToDocs, staleIds } from '../../tools/job-map/docs.mjs';

// No Firebase in this build, whatever .env holds. Read when setup() starts Vite.
for (const key of ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID']) process.env[key] = '';

let mod;
before(async () => {
  await setup();
  mod = await loadModule('/src/utils/jobMapIo.js');
});
after(teardown);

const role = (company, title) => [company, 'engineering', 'ui', 'senior', title, 'Boston, MA', `https://jobs.example/${title}`, '', 0];
const company = (name) => [name, 'tech', 1, 'us', 'greenhouse', 1, 'curated', ''];
const file = (names, rows) => ({ meta: { crawled: '2026-12-21', counts: { US: rows.length }, companies: names.map(company) }, chunks: { 'US-0': rows } });

const MONDAY = file(['Acme', 'Globex'], [role(0, 'acme-dev'), role(1, 'globex-dev')]);
// A week later a company joined ahead of the others, so every position moved by one.
const NEXT_MONDAY = file(['Aardvark', 'Acme', 'Globex'], [role(0, 'aardvark-dev'), role(1, 'acme-dev'), role(2, 'globex-dev')]);
NEXT_MONDAY.meta.feeds = { US: 1 };

/** The page's calls on a Firestore holding `docs` ({id: data}); setDoc is a commit of one, as the SDK's is. */
function open(docs = {}, now = undefined) {
  const cloud = fakeFirestore(Object.fromEntries(Object.entries(docs).map(([id, v]) => [`jobmap/${id}`, v])));
  const setDoc = (ref, value) => { const b = cloud.fs.writeBatch(); b.set(ref, value); return b.commit(); };
  return { cloud, io: mod.jobMapIoOver({ ...cloud.fs, setDoc }, cloud.db, now) };
}
/** What tools/job-map/upload.mjs leaves of `data`, uploaded as `build` ('' as before builds had names). */
const uploaded = (data, build) => Object.fromEntries(dataToDocs(data, build).map(({ id, data: body }) => [id, body]));
/** The tool's upload of `data` over what `cloud` holds: the documents, then the clean-up. */
function upload(cloud, data, build) {
  const replaced = cloud.doc('jobmap/meta')?.build ?? '';
  const docs = dataToDocs(data, build);
  for (const { id, data: body } of docs) cloud.data.set(`jobmap/${id}`, body);
  const stored = [...cloud.data.keys()].map((p) => p.slice('jobmap/'.length));
  for (const id of staleIds(stored, docs, replaced)) cloud.data.delete(`jobmap/${id}`);
}
const names = (meta, rows) => rows.map((r) => `${meta.companies[r[0]][0]}: ${r[4]}`);

for (const build of ['20261221T031700Z', '']) {
  it(`the page reads what the tool uploaded (${build ? 'a named build' : 'data from before builds had names'})`, async () => {
    const { io } = open(uploaded(MONDAY, build));
    const meta = await io.loadMeta();
    assert.deepEqual(meta, { crawled: '2026-12-21', counts: { US: 2 }, companies: MONDAY.meta.companies, build });
    const rows = await io.loadCountry('US', meta.counts.US, meta.build);
    assert.deepEqual(names(meta, rows), ['Acme: acme-dev', 'Globex: globex-dev']);
  });

  it(`a page open while the next upload runs keeps each role with its employer (${build || 'no build name'})`, async () => {
    const { cloud, io } = open(uploaded(MONDAY, build));
    const meta = await io.loadMeta();
    upload(cloud, NEXT_MONDAY, '20261228T031700Z');
    const rows = await io.loadCountry('US', meta.counts.US, meta.build);
    assert.deepEqual(names(meta, rows), ['Acme: acme-dev', 'Globex: globex-dev'], 'the build it opened on, whole');
    const fresh = await io.loadMeta();
    assert.deepEqual(names(fresh, await io.loadCountry('US', fresh.counts.US, fresh.build)), ['Aardvark: aardvark-dev', 'Acme: acme-dev', 'Globex: globex-dev']);
  });
}

it('a build that is gone says so (jobmap/stale); it is not an empty country', async () => {
  const { cloud, io } = open(uploaded(MONDAY, '20261221T031700Z'));
  const meta = await io.loadMeta();
  upload(cloud, NEXT_MONDAY, '20261228T031700Z');
  upload(cloud, NEXT_MONDAY, '20270104T031700Z');
  await assert.rejects(io.loadCountry('US', meta.counts.US, meta.build), (e) => e.code === mod.STALE && mod.STALE === 'jobmap/stale');
  cloud.data.delete('jobmap/20270104T031700Z_companies-0');
  await assert.rejects(io.loadMeta(), (e) => e.code === mod.STALE, 'companies missing: names would be blank or wrong');
});

it('a data file loaded in the page writes the documents the tool would, the meta last', async () => {
  const at = new Date('2026-12-28T09:30:15.250Z');
  const { cloud, io } = open(uploaded(MONDAY, ''), () => at);
  const seen = [];
  await io.saveData(NEXT_MONDAY, (done, total) => seen.push(`${done}/${total}`));
  const written = cloud.commits.flat().map(([, path]) => path.slice('jobmap/'.length));
  assert.deepEqual(written, dataToDocs(NEXT_MONDAY, buildId(at)).map((d) => d.id));
  assert.equal(written.at(-1), 'meta');
  assert.deepEqual(seen, ['1/2', '2/2']);
  for (const { id, data } of dataToDocs(NEXT_MONDAY, buildId(at))) assert.deepEqual(cloud.doc(`jobmap/${id}`), data, id);
});

it('a data file whose saving stops half way leaves the stored data whole', async () => {
  const { cloud, io } = open(uploaded(MONDAY, ''));
  cloud.refuse = (ops) => (ops[0][1].endsWith('companies-0') ? Object.assign(new Error('Quota exceeded.'), { code: 'resource-exhausted' }) : null);
  await assert.rejects(io.saveData(NEXT_MONDAY), /Quota exceeded/);
  const meta = await io.loadMeta();
  assert.deepEqual(names(meta, await io.loadCountry('US', meta.counts.US, meta.build)), ['Acme: acme-dev', 'Globex: globex-dev']);
});
