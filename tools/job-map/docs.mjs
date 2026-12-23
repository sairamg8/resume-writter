// Pure helpers for the refresh: how a built data file (build-data.mjs) becomes the `jobmap/*` documents
// src/utils/jobMapIo.js reads, and when a new crawl is too small to be trusted. No Firebase import, so a
// node test loads it as it is (tests/unit/job-map-refresh.unit.mjs).

// Must equal COMPANY_CHUNK in src/utils/jobMapIo.js (the test pins both).
export const COMPANY_CHUNK = 1500;

/**
 * The name of one upload, from its time: "20261222T031700Z". Every document of the upload but `meta` starts with it, so an upload
 * never writes over the documents the stored `meta` names: a role row points at its company by position, and writing over them in place
 * put other employers' names on the roles of a page that was open, or for good when the upload stopped half way.
 */
export const buildId = (now = new Date()) => now.toISOString().replace(/[-:]|\.\d+/g, '');

/** The id a document is stored under: "<build>_US-0"; data uploaded before builds had names has no prefix. Same rule in src/utils/jobMapIo.js. */
export const docId = (build, id) => (build ? `${build}_${id}` : id);

const buildOf = (id) => /^(\d{8}T\d{6}Z)_/.exec(id)?.[1] ?? '';

/** The documents saveData() writes, in its order: the role chunks, the company chunks, the meta last (it names the build). */
export function dataToDocs({ meta, chunks }, build = '') {
  const docs = Object.entries(chunks).map(([id, rows]) => ({ id: docId(build, id), data: { json: JSON.stringify(rows) } }));
  const companyChunks = Math.ceil(meta.companies.length / COMPANY_CHUNK);
  for (let i = 0; i < companyChunks; i++) docs.push({ id: docId(build, `companies-${i}`), data: { json: JSON.stringify(meta.companies.slice(i * COMPANY_CHUNK, (i + 1) * COMPANY_CHUNK)) } });
  docs.push({ id: 'meta', data: { crawled: meta.crawled, counts: meta.counts, ...(meta.feeds ? { feeds: meta.feeds } : {}), companyChunks, ...(build ? { build } : {}) } });
  return docs;
}

/**
 * Ids in `existing` that nothing needs once `docs` are written: neither one of them nor part of the build they replace (`replaced`, '' for
 * data without a build name). That one stays until the next upload, for the pages that opened on it; older and half-written builds go.
 */
export function staleIds(existing, docs, replaced) {
  const keep = new Set(docs.map((d) => d.id));
  return existing.filter((id) => !keep.has(id) && buildOf(id) !== replaced);
}

export const total = (counts = {}) => Object.values(counts).reduce((a, n) => a + n, 0);

/** A crawl that lost more than `maxDrop` of the stored roles is a failed crawl (a blocked board, an outage), not news. */
export function shrunkTooFar(previousCounts, nextCounts, maxDrop = 0.4) {
  const before = total(previousCounts);
  return before > 0 && total(nextCounts) < before * (1 - maxDrop);
}

// ---- upload guards: a crawl that is only partly there must not replace good data ----

const pct = (x) => `${Math.round(x * 100)}%`;
// More than `limit` of `before` is gone. Dividing keeps an exact 40% / 50% / 20% drop on the safe side of the line.
const dropped = (before, after, limit) => before > 0 && (before - after) / before > limit;
// Companies only a job feed names come and go with that feed (Arbeitnow alone has 1,372 of the 3,733 stored): they say nothing about the crawl.
const crawled = (companies) => companies.filter((row) => row[4] !== 'aggregator').length;
const openByAts = (companies) => {
  const sums = {};
  for (const row of companies) { const ats = row[4]; if (ats && ats !== 'aggregator') sums[ats] = (sums[ats] ?? 0) + (Number(row[5]) || 0); }
  return sums;
};

/**
 * What is wrong with `next` against what is stored (`previous`)? Each side is { counts: {US: n, ...}, feeds: {US: n, ...}, companies: rows | null },
 * a row being [name, category, tier, hq, ats, open, src, careers]; stored companies of null skip the ATS and company checks. [] means fine.
 * Looks at the total, each big country, each big ATS (the total alone misses one board family collapsing), and the number of companies.
 * skipCountries (OTHER, REMOTE) are pseudo-countries a pattern change in lib.mjs can move: they count in the total, not in the per-country rule.
 * What a job feed gives comes and goes with it: the number of companies leaves out the ones only a feed names (ats 'aggregator'), and a country
 * is compared without the roles of its feeds (`feeds`), once the stored data says how many they were. Most Swiss roles come from one feed: were
 * it to end, every later upload would have been refused.
 * skipAts (e.g. ['workday'] on automated weekly refresh) excludes best-effort/bot-challenged ATSs from the per-ATS floor check.
 */
export function shrinkProblems({ previous, next }, { maxDrop = 0.4, countryDrop = 0.5, countryMin = 500, atsDrop = 0.3, atsMin = 500, companyDrop = 0.15, skipCountries = ['OTHER', 'REMOTE'], skipAts = [] } = {}) {
  const out = [];
  const before = total(previous?.counts), after = total(next?.counts);
  if (!(before > 0)) return out;
  if (dropped(before, after, maxDrop)) out.push(`${after} roles against ${before} stored (more than ${pct(maxDrop)} fewer)`);
  const own = (side, cc) => (side?.counts?.[cc] ?? 0) - (previous.feeds && next?.feeds ? side.feeds[cc] ?? 0 : 0);
  for (const cc of Object.keys(previous.counts)) {
    const was = own(previous, cc), now = own(next, cc);
    if (!skipCountries.includes(cc) && was >= countryMin && dropped(was, now, countryDrop)) out.push(`${cc} has ${now} roles against ${was} stored (more than ${pct(countryDrop)} fewer)`);
  }
  if (Array.isArray(previous.companies) && Array.isArray(next?.companies)) {
    const was = openByAts(previous.companies), now = openByAts(next.companies);
    for (const [ats, n] of Object.entries(was)) if (!skipAts.includes(ats) && n >= atsMin && dropped(n, now[ats] ?? 0, atsDrop)) out.push(`${ats} has ${now[ats] ?? 0} open roles against ${n} stored (more than ${pct(atsDrop)} fewer)`);
    const wasCompanies = crawled(previous.companies), nowCompanies = crawled(next.companies);
    if (dropped(wasCompanies, nowCompanies, companyDrop)) out.push(`${nowCompanies} companies against ${wasCompanies} stored (more than ${pct(companyDrop)} fewer)`);
  }
  return out;
}

/** The documents over Firestore's 1 MiB limit (with room to spare): [{id, bytes}]. Such a document cannot be written at all. */
export function oversizedDocs(docs, maxBytes = 900000) {
  return docs.map(({ id, data }) => ({ id, bytes: Buffer.byteLength(JSON.stringify(data)) })).filter((d) => d.bytes > maxBytes);
}

/** Too many job boards failed to be read (more than the larger of `floor` and `share` of those tried): the crawl is not to be trusted. */
export function failedTooMany(failed, attempted, share = 0.02, floor = 10) {
  return failed > Math.max(floor, attempted * share);
}
