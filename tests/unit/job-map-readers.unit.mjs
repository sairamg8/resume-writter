// What the Job Map keeps of each job board's answer (tools/job-map/ats.mjs): the place, the country and the employer the
// board states, the day a job was posted, whether it is remote, and every page of a long board. The real readers run
// against a fake global fetch that answers with small, made-up postings in each board's own format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ATS } from '../../tools/job-map/ats.mjs';
import { countryOf } from '../../tools/job-map/places.mjs';
import { classify } from '../../tools/job-map/lib.mjs';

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

// ---- Ashby ----------------------------------------------------------------------------------------------------

const inCountry = (addressCountry) => ({ postalAddress: { addressCountry } });
const ashbyJob = (id, over = {}) => ({ title: `Role ${id}`, location: 'San Francisco', secondaryLocations: [], isRemote: false, workplaceType: 'OnSite', isListed: true, publishedAt: '2026-02-03T02:20:02.702+00:00', address: inCountry('United States'), jobUrl: `https://jobs.ashbyhq.com/acme/${id}`, team: 'Core', descriptionPlain: 'Build things.', ...over });
const ashbyBoard = (jobs, page) => (url) => (url.startsWith('https://api.ashbyhq.com/') ? { jobs } : page);

test('Ashby: an unlisted posting is left out, the other places and the country are kept', async () => {
  const jobs = [
    ashbyJob(1, { secondaryLocations: [{ location: 'New York City', address: inCountry('United States') }, { location: 'San Francisco' }] }),
    ashbyJob(2, { isListed: false }),
    ashbyJob(3, { location: 'Lyon', address: inCountry('France, Metropolitan') }),
    ashbyJob(4, { location: 'Anywhere in the EU', address: inCountry('European Union') }),
    ashbyJob(5, { location: 'Oslo', address: null }),
  ];
  const { rows } = await withBoard(ashbyBoard(jobs, '<html><head><title>Acme &amp; Sons Jobs</title></head></html>'), () => ATS.ashby.list('acme'));
  assert.deepEqual(rows.map((r) => r.title), ['Role 1', 'Role 3', 'Role 4', 'Role 5']);
  assert.equal(rows[0].location, 'San Francisco; New York City');
  assert.deepEqual(rows.map((r) => r.country), ['US', 'FR', undefined, undefined], 'only a country the board states');
  assert.ok(!('country' in rows[2]));
  assert.ok(rows.every((r) => r.employer === 'Acme & Sons' && r.posted === '2026-02-03' && r.desc === 'Build things.'));
});

test('Ashby: remote is the workplace type; isRemote alone counts only when there is no type', async () => {
  const jobs = [
    ashbyJob(1, { isRemote: true, workplaceType: 'Hybrid' }),
    ashbyJob(2, { isRemote: true, workplaceType: 'Remote' }),
    ashbyJob(3, { isRemote: true, workplaceType: null }),
    ashbyJob(4, { isRemote: null, workplaceType: null }),
    ashbyJob(5, { isRemote: true, workplaceType: 'Remote', location: 'Remote - US' }),
  ];
  const { rows } = await withBoard(ashbyBoard(jobs, 404), () => ATS.ashby.list('acme'));
  assert.deepEqual(rows.map((r) => r.location), ['San Francisco', 'San Francisco (remote)', 'San Francisco (remote)', 'San Francisco', 'Remote - US']);
});

test('Ashby: the company page is a best effort, and is not asked for a board with no listed job', async () => {
  for (const page of [404, 500, '<title>Not found</title>', '<title>Jobs</title>', 'no title here']) {
    const { rows } = await withBoard(ashbyBoard([ashbyJob(1)], page), () => ATS.ashby.list('acme'));
    assert.equal(rows.length, 1, String(page));
    assert.ok(!('employer' in rows[0]), String(page));
  }
  const failing = (url) => { if (url.startsWith('https://jobs.')) throw new TypeError('fetch failed'); return { jobs: [ashbyJob(1)] }; };
  assert.equal((await withBoard(failing, () => ATS.ashby.list('acme'))).rows.length, 1);
  const none = await withBoard(ashbyBoard([ashbyJob(1, { isListed: false })], '<title>Acme Jobs</title>'), () => ATS.ashby.list('acme'));
  assert.deepEqual(none.rows, []);
  assert.equal(none.calls.length, 1);
  assert.equal((await withBoard(() => 404, () => ATS.ashby.list('nobody'))).rows, null);
});

// ---- Lever ----------------------------------------------------------------------------------------------------

const leverJob = (id, over = {}) => ({ id: String(id), text: `Role ${id}`, hostedUrl: `https://jobs.lever.co/acme/${id}`, categories: { location: 'Boston, MA', team: 'Core', allLocations: ['Boston, MA'] }, country: 'US', workplaceType: 'onsite', createdAt: Date.parse('2026-01-02T10:00:00Z'), descriptionPlain: 'About the role.', ...over });
const leverBoard = (jobs, page) => (url) => (url.startsWith('https://api.lever.co/') ? jobs : page);

test('Ashby and Lever: a company page that is busy is asked again, so the board keeps its company', async () => {
  for (const [ats, roles] of [['ashby', { jobs: [ashbyJob(1)] }], ['lever', [leverJob(1)]]]) {
    let busy = 1;
    const route = (url) => (url.startsWith('https://api.') ? roles : busy-- > 0 ? 503 : '<title>Acme Jobs</title>');
    const { rows, calls } = await withBoard(route, () => ATS[ats].list('acme'));
    assert.deepEqual([rows[0].employer, calls.length], ['Acme', 3], ats);
  }
});

test('Lever: the requirement lists and the closing text are read with the description', async () => {
  const jobs = [leverJob(1, { lists: [{ text: 'What you bring', content: '<li>Kubernetes and <b>Terraform</b></li>' }, { text: 'Nice to have', content: '<li>Kafka</li>' }], additionalPlain: 'Fluent German is a plus.' }), leverJob(2)];
  const { rows } = await withBoard(leverBoard(jobs, '<title>Acme</title>'), () => ATS.lever.list('acme'));
  for (const word of ['About the role.', 'What you bring', 'Kubernetes', 'Terraform', 'Kafka', 'German']) assert.ok(rows[0].desc.includes(word), word);
  assert.ok(!/<\w/.test(rows[0].desc));
  assert.equal(rows[1].desc, 'About the role.');
  const { skills, langs } = classify(rows[0]);
  assert.ok(['Kubernetes', 'Terraform', 'Kafka'].every((s) => skills.includes(s)) && langs.includes('German'));
});

test('Lever: every place, the country, remote, the employer and the day', async () => {
  const jobs = [
    leverJob(1, { categories: { location: 'Boston, MA', team: 'Core', allLocations: ['Boston, MA', 'Allston, MA'] } }),
    leverJob(2, { workplaceType: 'remote', country: null }),
    leverJob(3, { workplaceType: 'hybrid', categories: { location: 'Paris' }, country: 'FR' }),
  ];
  const { rows } = await withBoard(leverBoard(jobs, '<title>Acme</title>'), () => ATS.lever.list('acme'));
  assert.deepEqual(rows.map((r) => r.location), ['Boston, MA; Allston, MA', 'Boston, MA (remote)', 'Paris']);
  assert.deepEqual(rows.map((r) => r.country), ['US', undefined, 'FR']);
  assert.ok(rows.every((r) => r.employer === 'Acme' && r.posted === '2026-01-02'));
  const unnamed = await withBoard(leverBoard(jobs, '<title>Not found – 404 error</title>'), () => ATS.lever.list('acme'));
  assert.ok(unnamed.rows.length === 3 && unnamed.rows.every((r) => !('employer' in r)));
});

// ---- Greenhouse, Workable, Workday ------------------------------------------------------------------------------

test('Greenhouse: "Hybrid" or "Distributed" is not a place, the offices are; the employer and the day are kept', async () => {
  const office = (name, location = null) => ({ name, location });
  const job = (id, name, offices) => ({ title: `Role ${id}`, location: { name }, offices, absolute_url: `https://boards.greenhouse.io/acme/jobs/${id}`, content: '&lt;p&gt;Python&lt;/p&gt;', company_name: 'Acme ', first_published: '2026-02-15T11:14:49-05:00' });
  const jobs = [
    job(1, 'Hybrid', [office('Austin, TX', 'Austin, TX, United States'), office('Lisbon, Portugal')]),
    job(2, 'Distributed', [office('Remote India')]),
    job(3, 'Distributed; Hybrid', [office('AMER', 'United States')]),
    job(4, 'In-Office', []),
    job(5, 'Oslo, Norway', [office('Austin, TX')]),
    job(6, 'Remote', [office('Austin, TX')]),
  ];
  const { rows } = await withBoard(() => ({ jobs }), () => ATS.greenhouse.list('acme'));
  assert.deepEqual(rows.map((r) => r.location), ['Austin, TX; Lisbon, Portugal', 'Remote India', 'United States (remote)', 'In-Office', 'Oslo, Norway', 'Remote']);
  assert.ok(rows.every((r) => r.employer === 'Acme' && r.posted === '2026-02-15' && !('country' in r)));
});

test('Workable: the country, the employer, remote and the day are kept', async () => {
  const job = { title: 'ML Engineer', city: 'Paris', state: 'Île-de-France', country: 'France', url: 'https://apply.workable.com/j/AB12', department: 'Open Source', description: '<p>PyTorch</p>', published_on: '2026-02-20', telecommuting: true };
  const { rows } = await withBoard(() => ({ name: 'Acme', jobs: [job, { ...job, telecommuting: false }] }), () => ATS.workable.list('acme'));
  assert.deepEqual(rows[0], { title: 'ML Engineer', location: 'Paris, Île-de-France, France (remote)', url: 'https://apply.workable.com/j/AB12', team: 'Open Source', desc: ' PyTorch ', country: 'FR', employer: 'Acme', posted: '2026-02-20' });
  assert.equal(rows[1].location, 'Paris, Île-de-France, France');
});

const WORKDAY = 'acme.wd5.myworkdayjobs.com|acme|Careers';
const wdJob = (path, locationsText, postedOn) => ({ title: 'Engineer', externalPath: path, locationsText, postedOn });

test('Workday: a later page that says total 0 does not end the search', async () => {
  const pages = (_url, { offset }) => ({ total: offset ? 0 : 50, jobPostings: Array.from({ length: offset === 40 ? 10 : 20 }, (_, i) => wdJob(`/job/Oslo/Engineer_R${offset + i}`, 'Oslo, Norway', 'Posted Today')) });
  const { rows, calls } = await withBoard(pages, () => ATS.workday.list(WORKDAY, { sleep: async () => {} }));
  assert.equal(rows.length, 50);
  assert.equal(calls.length, 3);
});

test('Workday: "3 Locations" takes its country from the posting path, and the posted text becomes a day', async () => {
  const jobPostings = [
    wdJob('/job/US-CA-Santa-Clara/Engineer_R1', '3 Locations', 'Posted 13 Days Ago'),
    wdJob('/job/India-Pune/Engineer_R2', '2 Locations', 'Posted Yesterday'),
    wdJob('/job/Kuala-Lumpur/Engineer_R3', '2 Locations', 'Posted Today'),
    wdJob('/job/Main-Campus/Engineer_R4', '2 Locations', 'Posted 30+ Days Ago'),
    wdJob('/job/Oslo/Engineer_R5', 'Oslo, Norway', undefined),
    wdJob('/job/Berlin-Engineer_R6', '2 Locations', 'Posted 1 Day Ago'),
  ];
  const before = Date.now();
  const { rows } = await withBoard(() => ({ total: 6, jobPostings }), () => ATS.workday.list(WORKDAY, { sleep: async () => {} }));
  assert.deepEqual(rows.map((r) => r.country), ['US', 'IN', 'MY', undefined, undefined, undefined]);
  assert.equal(rows[0].location, '3 Locations');
  const ago = (n) => [isoDay(before - n * DAY), isoDay(Date.now() - n * DAY)]; // two, should midnight pass meanwhile
  [13, 1, 0, null, null, 1].forEach((n, i) => (n === null ? assert.equal(rows[i].posted, '') : assert.ok(ago(n).includes(rows[i].posted), `${i}: ${rows[i].posted}`)));
});
