// What the Job Map keeps of each job board's answer (tools/job-map/ats.mjs): the place, the country and the employer the
// board states, the day a job was posted, whether it is remote, and every page of a long board. The real readers run
// against a fake global fetch that answers with small, made-up postings in each board's own format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ATS } from '../../tools/job-map/ats.mjs';
import { countryOf } from '../../tools/job-map/places.mjs';

/** Runs `fn` with a global fetch that answers from `route(url, body)`: an object is JSON, a string a page, a number a bare status. */
async function withBoard(route, fn) {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    const a = await route(String(url), init?.body ? JSON.parse(init.body) : null);
    if (typeof a === 'number') return new Response('', { status: a });
    return new Response(typeof a === 'string' ? a : JSON.stringify(a), { status: 200 });
  };
  try { return { rows: await fn(), calls }; } finally { globalThis.fetch = real; }
}
const DAY = 864e5;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

// ---- SmartRecruiters ----------------------------------------------------------------------------------------

const srJob = (id, location, over = {}) => ({ id: String(id), name: `Role ${id}`, company: { identifier: 'acmegroup', name: ' Acme Group ' }, releasedDate: '2026-03-04T05:06:07.000Z', location, department: { label: 'Labs' }, ...over });
const srBoard = (jobs) => (url) => {
  const off = Number(new URL(url).searchParams.get('offset'));
  return { totalFound: jobs.length, content: jobs.slice(off, off + 100) };
};

test('SmartRecruiters: the place, country, employer and day come from the board', async () => {
  const jobs = [
    srJob(1, { city: 'Berlin', country: 'de', remote: false, fullLocation: 'Berlin, , Germany' }),
    srJob(2, { city: 'Fresno', region: 'CA', country: 'us', remote: true, fullLocation: 'Fresno, CA, United States' }),
    srJob(3, { city: 'Singapore', country: 'sg', fullLocation: 'Singapore, , Singapore' }),
    srJob(4, { city: 'Pune', region: 'MH', country: 'in' }),
  ];
  const { rows } = await withBoard(srBoard(jobs), () => ATS.smartrecruiters.list('acmegroup'));
  assert.deepEqual(rows.map((r) => r.location), ['Berlin, Germany', 'Fresno, CA, United States (remote)', 'Singapore', 'Pune, MH, IN']);
  assert.deepEqual(rows.map((r) => r.country), ['DE', 'US', 'SG', 'IN']);
  assert.deepEqual(rows.map((r) => countryOf(r.location)), ['DE', 'US', 'SG', 'IN'], 'the text alone gives the same country');
  assert.deepEqual(rows[0], { title: 'Role 1', location: 'Berlin, Germany', url: 'https://jobs.smartrecruiters.com/acmegroup/1', team: 'Labs', country: 'DE', employer: 'Acme Group', posted: '2026-03-04' });
});

test('SmartRecruiters: a board over 1000 postings is read to its end, a posting seen on two pages counts once', async () => {
  const jobs = Array.from({ length: 2143 }, (_, i) => srJob(i, { city: 'Oslo', country: 'no', fullLocation: 'Oslo, , Norway' }));
  jobs[100] = jobs[99]; // the list moved by one while it was read
  const { rows, calls } = await withBoard(srBoard(jobs), () => ATS.smartrecruiters.list('acmegroup'));
  assert.equal(rows.length, 2142);
  assert.equal(calls.length, 22);
});

test('SmartRecruiters: a runaway total stops at 5000 postings; an unknown board is null', async () => {
  let id = 0;
  const endless = () => ({ totalFound: 1e6, content: Array.from({ length: 100 }, () => srJob(id++, { country: 'fr', fullLocation: 'Lyon, , France' })) });
  assert.equal((await withBoard(endless, () => ATS.smartrecruiters.list('acmegroup'))).rows.length, 5000);
  assert.equal((await withBoard(() => ({ totalFound: 0, content: [] }), () => ATS.smartrecruiters.list('nobody'))).rows, null);
});

test('posted: an unreadable, missing or future day is an empty one', async () => {
  const at = { country: 'fr', fullLocation: 'Lyon, , France' };
  const jobs = [srJob(1, at, { releasedDate: new Date(Date.now() + 3 * DAY).toISOString() }), srJob(2, at, { releasedDate: null }), srJob(3, at, { releasedDate: 'soon' })];
  const { rows } = await withBoard(srBoard(jobs), () => ATS.smartrecruiters.list('acmegroup'));
  assert.deepEqual(rows.map((r) => r.posted), ['', '', '']);
});
