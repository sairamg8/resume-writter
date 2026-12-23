// The Job Map's job APIs (tools/job-map/aggregators.mjs). Defect: every Arbeitnow place had ", Germany" glued on, so roles in London,
// Paris, Zürich and Amsterdam were all listed under Germany. The feeds are read through a function handed in, so nothing here (nor the
// build under test) touches the network. All companies and addresses are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEDS, day, feedCountry, feedRole, healFeedRow, readFeeds } from '../../tools/job-map/aggregators.mjs';
import { assembleDiscovery, mergeAggregatorRows } from '../../tools/job-map/discovery.mjs';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** One answer per feed, in the shape the real API gives it. */
const ANSWERS = {
  arbeitnow: { data: [{ company_name: 'Nordlicht', title: 'Backend Engineer', location: 'London', remote: false, url: 'https://a.example/1', description: '&lt;p&gt;Java and Spring Boot&lt;/p&gt;', created_at: 1797911726 }] },
  remotive: { jobs: [{ company_name: 'Farwork', title: 'React Developer', candidate_required_location: 'USA', url: 'https://r.example/1', description: '<p>React</p>', publication_date: '2026-12-18T17:17:18' }] },
  remoteok: [{ legal: 'terms' }, { company: 'Okay Co', position: 'QA Engineer', location: '', url: 'https://k.example/1', description: 'QA', date: '2026-12-21T04:40:09+00:00' }],
  himalayas: { jobs: [{ companyName: 'Peak', title: 'Project Manager', locationRestrictions: ['Australia'], applicationLink: 'https://h.example/1', description: 'x', pubDate: 1797911653 }] },
  themuse: { results: [{ company: { name: 'Musa' }, name: 'Accountant', locations: [{ name: 'Paris, France' }, { name: 'Lyon, France' }], refs: { landing_page: 'https://m.example/1' }, contents: 'x' }] },
  jobicy: { jobs: [{ companyName: 'Cyto', jobTitle: 'Compliance Manager', jobGeo: 'USA', url: 'https://j.example/1', jobDescription: 'x', pubDate: '2026-12-21T10:50:41+00:00' }] },
  workingnomads: [{ company_name: 'Nomadia', title: 'Data Engineer', location: 'Europe', url: 'https://w.example/1', description: 'x', pub_date: '2026-12-21T23:42:35-05:00' }],
};
const feedOf = (url) => FEEDS.find((f) => f.urls.includes(url)).src;
/** Answers page 1 of every feed; the later pages are empty. */
const firstPages = async (url) => { const src = feedOf(url); return FEEDS.find((f) => f.src === src).urls[0] === url ? ANSWERS[src] : null; };

test('readFeeds: every feed gives its company, title, place, address and date', async () => {
  const rows = await readFeeds(firstPages);
  assert.deepEqual(rows.map((r) => [r.src, r.company, r.title, r.location, r.url, r.posted]), [
    ['arbeitnow', 'Nordlicht', 'Backend Engineer', 'London', 'https://a.example/1', '2026-12-22'],
    ['remotive', 'Farwork', 'React Developer', 'USA', 'https://r.example/1', '2026-12-18'],
    ['remoteok', 'Okay Co', 'QA Engineer', 'Remote', 'https://k.example/1', '2026-12-21'],
    ['himalayas', 'Peak', 'Project Manager', 'Australia', 'https://h.example/1', '2026-12-22'],
    ['themuse', 'Musa', 'Accountant', 'Paris, France; Lyon, France', 'https://m.example/1', ''],
    ['jobicy', 'Cyto', 'Compliance Manager', 'USA', 'https://j.example/1', '2026-12-21'],
    ['workingnomads', 'Nomadia', 'Data Engineer', 'Europe', 'https://w.example/1', '2026-12-21'],
  ]);
  assert.equal(rows[0].desc.trim(), 'Java and Spring Boot', 'the escaped tags of a description are gone too');
});

test('readFeeds: pages are read until one is empty, and a feed that throws or answers something else gives nothing and stops nothing', async () => {
  const asked = [];
  const rows = await readFeeds(async (url) => {
    asked.push(url);
    const src = feedOf(url);
    if (src === 'arbeitnow') return /page=[12]$/.test(url) ? ANSWERS.arbeitnow : { data: [] };
    if (src === 'themuse') throw new Error('Unexpected token < in JSON');
    if (src === 'jobicy') return 'a page of text';
    return null;
  });
  assert.deepEqual(rows.map((r) => r.src), ['arbeitnow', 'arbeitnow']);
  assert.equal(asked.filter((u) => feedOf(u) === 'arbeitnow').length, 3);
  assert.equal(asked.filter((u) => feedOf(u) === 'themuse').length, 1);
});

test('readFeeds: one row of an unexpected shape costs that row only', async () => {
  const rows = await readFeeds(async (url) => (/offset=0$/.test(url) ? { jobs: [{ companyName: 'Odd', locationRestrictions: 'Peru' }, null, ANSWERS.himalayas.jobs[0]] } : null));
  assert.deepEqual(rows.map((r) => r.company), ['Peak']);
});

test('arbeitnow: a role is in the country its place names, never in Germany by default', () => {
  const at = (location, remote = false) => {
    const row = FEEDS[0].row({ ...ANSWERS.arbeitnow.data[0], location, remote });
    return feedRole({ ...row, src: 'arbeitnow' });
  };
  assert.deepEqual(['London', 'Paris', 'Zürich', 'Amsterdam', 'Berlin', 'Munich, Bavaria'].map((l) => at(l).country), ['GB', 'FR', 'CH', 'NL', 'DE', 'DE']);
  assert.equal(at('London').location, 'London', 'and the place is stored as the feed gave it');
  assert.equal(at('Berlin', true).location, 'Berlin (remote)');
  assert.equal(at('Berlin', true).country, 'DE');
});

test('arbeitnow: a place nobody knows, or none at all, is Europe; only "remote" is remote', () => {
  assert.equal(feedCountry('arbeitnow', 'Kleinkleckersdorf'), 'EUROPE');
  assert.equal(feedCountry('arbeitnow', 'Kleinkleckersdorf (remote)'), 'EUROPE');
  assert.equal(feedCountry('arbeitnow', ''), 'EUROPE');
  assert.equal(feedCountry('arbeitnow', undefined), 'EUROPE');
  for (const l of ['Remote', '(remote)', 'Remote job', 'Homeoffice (remote)', 'Remote (remote)', 'Remote/Home Based']) assert.equal(feedCountry('arbeitnow', l), 'REMOTE', l);
  assert.equal(feedCountry('arbeitnow', 'Kleinkleckersdorf, DE'), 'DE', 'not Delaware');
  assert.equal(feedCountry('remotive', 'Kleinkleckersdorf'), 'OTHER', 'the other feeds are worldwide');
});

test('feedRole: a classified role with its feed and its date; a row with no company, title or address is none', () => {
  const role = feedRole({ company: 'Nordlicht', title: 'Senior Java Developer', location: 'Paris', url: 'https://a.example/2', desc: 'Kafka', posted: '2026-12-01', src: 'arbeitnow' });
  assert.deepEqual([role.company, role.fn, role.track, role.level, role.country, role.src, role.posted], ['Nordlicht', 'engineering', 'java', 'senior', 'FR', 'arbeitnow', '2026-12-01']);
  assert.ok(role.skills.includes('Kafka'));
  assert.equal('desc' in role, false, 'the description is not stored');
  assert.equal('posted' in feedRole({ company: 'A', title: 'T', url: 'https://a.example/3', posted: '', src: 'remotive' }), false);
  for (const missing of ['company', 'title', 'url']) assert.equal(feedRole({ company: 'A', title: 'T', url: 'https://a.example/3', src: 'remotive', [missing]: undefined }), null, missing);
});

test('day: epoch seconds and ISO texts, anything else is no date', () => {
  assert.match(day(1797911726), ISO_DAY);
  assert.equal(day('1797911726'), day(1797911726));
  assert.equal(day('2026-12-21'), '2026-12-21');
  for (const v of [null, undefined, '', 'yesterday', '2026-13-45', 0, {}]) assert.equal(day(v), '', String(v));
});

test('day: one still to come is no date, but for tomorrow, which is today further east', () => {
  const ahead = (days) => new Date(Date.now() + days * 864e5);
  for (const days of [2, 40, 400]) {
    assert.equal(day(ahead(days).toISOString()), '', `${days} days ahead`);
    assert.equal(day(Math.round(ahead(days) / 1000)), '', `${days} days ahead, in seconds`);
  }
  for (const days of [1, 0, -3]) assert.equal(day(ahead(days).toISOString()), ahead(days).toISOString().slice(0, 10), `${days} days ahead`);
});

/** A role as an earlier version stored it: ", Germany" on every place, no `seen` day. */
const old = (location, extra = {}) => ({ company: 'Nordlicht', fn: 'other', track: 'other-eng', how: '-', level: 'unspecified', title: 'Senior Java Developer', location, url: 'https://a.example/1', country: 'DE', src: 'arbeitnow', ...extra });

test('healFeedRow: a stored Arbeitnow role loses the glued ", Germany" and gets its real country, function and level', () => {
  const r = healFeedRow(old('London, Germany'));
  assert.deepEqual([r.location, r.country, r.fn, r.track, r.level], ['London', 'GB', 'engineering', 'java', 'senior']);
  assert.deepEqual(['Paris, Île-de-France, France, Germany', ', Germany', 'Remote job (remote), Germany', 'Berlin (remote), Germany'].map((l) => healFeedRow(old(l))).map((x) => [x.location, x.country]),
    [['Paris, Île-de-France, France', 'FR'], ['', 'EUROPE'], ['Remote job (remote)', 'REMOTE'], ['Berlin (remote)', 'DE']]);
});

test('healFeedRow: a place that says Germany itself keeps it', () => {
  for (const [was, is] of [['Hallstadt, Germany, Germany', 'Hallstadt, Germany'], ['Germany, Germany', 'Germany'], ['Remote (Germany), Germany', 'Remote (Germany)']]) {
    const r = healFeedRow(old(was));
    assert.deepEqual([r.location, r.country], [is, 'DE'], was);
  }
  const fresh = healFeedRow(old('Hallstadt, Germany', { seen: '2026-12-01' }));
  assert.deepEqual([fresh.location, fresh.country], ['Hallstadt, Germany', 'DE'], 'a row stored since (it has its day) was never glued');
});

test('healFeedRow: stored tags, the date and a track read from the description stay; other feeds keep their place', () => {
  const r = healFeedRow(old('Paris, Germany', { title: 'Software Engineer', fn: 'engineering', track: 'node', how: 'jd', skills: ['Kafka'], langs: ['Go'], posted: '2026-11-30' }));
  assert.deepEqual([r.track, r.how, r.skills, r.langs, r.posted], ['node', 'jd', ['Kafka'], ['Go'], '2026-11-30']);
  const muse = healFeedRow(old('Munich, Germany', { src: 'themuse', country: 'OTHER' }));
  assert.deepEqual([muse.location, muse.country], ['Munich, Germany', 'DE']);
  assert.deepEqual(healFeedRow({ company: 'No title' }), { company: 'No title' });
});

// ---------------------------------------------------------------- how long a feed that is down keeps its roles
const muse = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ company: `Musa ${i}`, title: 'T', url: `https://m.example/${i}`, src: 'themuse', ...extra }));
const seenOf = (rows) => [...new Set(rows.map((r) => r.seen))];

test('mergeAggregatorRows: a returned row is stamped with today, a kept one keeps its day, one without a day gets today\'s', () => {
  const today = '2026-12-22';
  assert.deepEqual(seenOf(mergeAggregatorRows(muse(60), muse(60), { today }).rows), [today]);
  assert.deepEqual(seenOf(mergeAggregatorRows(muse(60, { seen: '2026-12-01' }), [], { today }).rows), ['2026-12-01']);
  assert.deepEqual(seenOf(mergeAggregatorRows(muse(60), [], { today }).rows), [today]);
  assert.deepEqual(seenOf(mergeAggregatorRows(muse(60), []).rows), [undefined], 'no day given, no stamp');
});

test('mergeAggregatorRows: kept rows go 45 days after the feed last returned them, not a day sooner', () => {
  const prev = muse(60, { seen: '2026-11-01' });
  assert.equal(mergeAggregatorRows(prev, [], { today: '2026-12-16' }).rows.length, 60);
  const gone = mergeAggregatorRows(prev, [], { today: '2026-12-17' });
  assert.deepEqual([gone.rows.length, gone.carried], [0, { themuse: { previous: 60, found: 0, expired: 60 } }]);
  const few = mergeAggregatorRows(prev, muse(3), { today: '2026-12-17' });
  assert.deepEqual([few.rows.length, seenOf(few.rows)], [3, ['2026-12-17']], 'the little the feed gives now takes their place');
});

test('assembleDiscovery: a feed whose roles have all expired keeps no companies; the stamp is stored', () => {
  const stats = { ycHiring: 1495, wikipediaRows: 439, wikidataTotal: 4678, wikidataCountries: 27, aggregatorRows: 2614 };
  const discovered = muse(60).map((r) => ({ name: r.company, tier: 0, category: 'startup', hq: 'us', src: 'themuse', ats: 'aggregator' }));
  const run = (today) => assembleDiscovery({ previous: { discovered, unresolved: [], aggJobs: muse(60, { seen: '2026-11-01' }) }, found: {}, stats, today });
  assert.deepEqual([run('2026-12-01').discovered.length, run('2026-12-01').aggJobs[0].seen], [60, '2026-11-01']);
  assert.deepEqual([run('2027-01-01').discovered.length, run('2027-01-01').aggJobs.length], [0, 0]);
});
