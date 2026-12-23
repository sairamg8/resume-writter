// Reads every company's job board and classifies each role -> db.json (git-ignored).
// A board's roles go to the company the board names (employers.mjs), not to whoever was listed with it.
//   companies.json + discovered.json (a board found) + careers-results.json (a board found by the browser crawl) + jobs-agg.json (job APIs)
// The job APIs are asked again here; jobs-agg.json (written by the monthly discovery) stands in for one that is down. No committed file is written.
// Usage: node build-db.mjs   (about 15 minutes; a board that fails is skipped and listed, never fatal)
import { readFileSync, writeFileSync } from 'node:fs';
import { ATS, get } from './ats.mjs';
import { classify, countryOf } from './lib.mjs';
import { failedTooMany } from './docs.mjs';
import { feedRole, healFeedRow, readFeeds } from './aggregators.mjs';
import { mergeAggregatorRows } from './discovery.mjs';
import { boardEmployer, boardKey, cleanEmployer, creditBoards, isInternalBoard, plainName } from './employers.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'));
const pool = async (items, n, fn) => { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = q.shift()); ) await fn(x); })); };

const companies = new Map();
for (const c of read('companies.json')) companies.set(c.name.toLowerCase(), { ...c, src: c.src ?? 'curated' });
// Discovery can find a board that names a company listed above (a guess for another one hit it): that company gets it as well.
const second = [];
for (const c of read('discovered.json')) {
  const listed = companies.get(c.name.toLowerCase());
  if (!listed) companies.set(c.name.toLowerCase(), c);
  else second.push([listed, c]);
}
for (const c of read('careers-results.json')) {
  const k = c.name.toLowerCase();
  if (companies.has(k)) { const h = companies.get(k); h.careers ??= c.careersUrl; continue; }
  companies.set(k, { name: c.name, tier: 0, category: 'other', hq: '', src: 'careers', ats: c.ats ?? null, slug: c.slug ?? null, careers: c.careersUrl });
}

const today = new Date().toISOString().slice(0, 10);
const failed = [];
let gone = 0; // boards the host says do not exist (list gave null)
let gated = 0; // boards gated behind an anti-bot challenge (skipped best-effort, never fail the whole build)
const list = [...companies.values()];
for (const c of list) c.open = 0;
// Several companies can be listed with one board (it was guessed from a name or a website): it is read once, and creditBoards() finds its owner.
const boards = new Map();
for (const [c, { ats, slug }] of [...list.map((c) => [c, c]), ...second]) {
  if (!ats || ats === 'aggregator' || !ATS[ats]) continue;
  if (ats === 'workday' && !slug) continue;
  const k = boardKey({ ats, slug });
  if (!boards.has(k)) boards.set(k, { ats, slug, claimants: [], employer: '', jobs: [], open: 0 });
  if (!boards.get(k).claimants.includes(c)) boards.get(k).claimants.push(c);
}
const plain = [...boards.values()].filter((b) => b.ats !== 'workday');
const workday = [...boards.values()].filter((b) => b.ats === 'workday');
const attempted = plain.length;
let classified = 0;
/** Classifies the rows at once: with their descriptions, the rows of every board would not fit in memory. */
const keep = (b, raw) => {
  for (const r of raw) {
    const j = classify(r, 'any');
    // the board's own country field where ats.mjs has one ("Padur, in" is India, not Indiana), else what the place says
    if (j) b.jobs.push({ ...j, country: j.country || countryOf(j.location) });
  }
  b.employer = boardEmployer(raw);
  b.open = raw.length;
  classified += b.jobs.length;
};
await pool(plain, 12, async (b) => {
  try {
    const listed = await ATS[b.ats].list(b.slug);
    if (listed == null) gone++;
    keep(b, listed ?? []);
  } catch (e) {
    if (e?.botChallenge) gated++;
    else failed.push(`${b.claimants[0].name}: ${e.message}`);
  }
  if (classified % 500 < 20) process.stderr.write(`${classified} roles\r`);
});
// Workday boards that do not gate behind a bot challenge are read best-effort (low concurrency);
// challenge-gated / rate-limited boards stay at open: 0 and never trip the main failed-board abort guard.
let workdayOk = 0, workdaySkipped = 0;
await pool(workday, 2, async (b) => {
  try {
    keep(b, (await ATS.workday.list(b.slug)) ?? []);
    if (b.open > 0) workdayOk++;
  } catch {
    workdaySkipped++;
  }
});
const jobs = creditBoards([...boards.values()], companies);
// A company whose own board was read has those roles already; the feeds would list them a second time, under the name it is listed by or the
// one its board gives ("Nebius" for the Nebius Group), however they space it ("Backmarket").
const onBoard = new Set();
for (const c of companies.values()) if (c.open > 0) onBoard.add(plainName(c.name));
for (const b of boards.values()) if (b.open && !isInternalBoard(b.employer)) onBoard.add(plainName(cleanEmployer(b.employer)));
const boardless = (rows) => rows.filter((r) => !onBoard.has(plainName(r.company)));
const fresh = boardless((await readFeeds(get)).map(feedRole).filter(Boolean));
// minPrevious 1: a small feed that is down keeps its few rows too
const feeds = mergeAggregatorRows(boardless(read('jobs-agg.json').map(healFeedRow)), fresh, { minPrevious: 1, today });
const byName = new Map([...companies.values()].reverse().map((c) => [plainName(c.name), c])); // reversed: the first one listed under a name stays
for (const a of feeds.rows) {
  let c = byName.get(plainName(a.company));
  if (!c) {
    c = { name: a.company, tier: 0, category: 'other', hq: '', src: a.src, ats: 'aggregator', open: 0 };
    companies.set(a.company.toLowerCase(), c);
    byName.set(plainName(a.company), c);
  }
  c.open += 1;
  jobs.push({ ...a, company: c.name }); // the feed may spell it "ACME": build-data.mjs finds a role's company by its listed name
}
// A company known from a feed alone goes with its last role there: it has no board and no careers page, so there is nothing of it to show.
for (const [k, c] of companies) if (c.ats === 'aggregator' && !c.open && !c.careers) companies.delete(k);
console.log(`${companies.size} companies, ${jobs.length} roles, ${failed.length} boards failed, ${gone} boards gone${gated ? `, ${gated} boards bot-gated` : ''} (workday: ${workdayOk} read, ${workdaySkipped} gated/skipped)`);
console.log(`job APIs: ${fresh.length} roles read${Object.entries(feeds.carried).map(([src, c]) => `, ${src} gave ${c.found} (kept ${c.previous - (c.expired ?? 0)} of its ${c.previous} stored)`).join('')}`);
const nameless = plain.filter((b) => b.open && !b.employer).length; // they go to the first company listed with them (employers.mjs)
if (nameless) console.log(`${nameless} boards did not say whose they are`);
if (failed.length) console.error(failed.slice(0, 30).join('\n'));
// Too many boards unreadable (a host blocking us): stop before db.json is written, so the upload never sees a partial crawl.
if (failedTooMany(failed.length, attempted)) {
  console.error(`${failed.length} of ${attempted} boards failed (more than 2% and more than 10): not writing db.json.`);
  process.exit(1);
}
writeFileSync(new URL('./db.json', import.meta.url), JSON.stringify({ crawled: today, companies: [...companies.values()], jobs }));
