// Finds companies on its own (no hand-made list) from open sources, then probes their job boards.
//   YC "hiring" list  -> website/name -> guess Greenhouse/Lever/Ashby/SmartRecruiters/Workable board
//   Arbeitnow, Remotive, RemoteOK, Himalayas, Muse, Jobicy, WorkingNomads job APIs (aggregators.mjs) -> jobs + company names directly
//   Wikipedia unicorn list, Wikidata (largest companies of 28 countries)
// Merges into discovered.json (companies), unresolved.json and jobs-agg.json (jobs from aggregator APIs): it only ever adds and
// updates what is already there (discovery.mjs holds the rules), a source that collapsed keeps its previous rows, and a run where
// most sources are dead exits 1 before writing anything, as does a previous file that cannot be read. Usage: node find-companies.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { ATS, net } from './ats.mjs';
import { countryOf } from './lib.mjs';
import { feedRole, healFeedRow, readFeeds } from './aggregators.mjs';
import { fetchWikidata } from './wikidata.mjs';
import { fetchRetry } from './retry.mjs';
import { assembleDiscovery, parsePrevious, SOURCE_FLOORS } from './discovery.mjs';

// Thousands of probes: a miss costs nothing now that the merge keeps earlier finds, and a persistent 429 must not cost 3 requests and seconds per probe.
net.retries = 0;

const UA = { 'user-agent': 'resume-writter-jobmap/1.0' };
const j = async (u) => { try { const r = await fetchRetry(u, { headers: UA }, { timeoutMs: 40000, retries: 2 }); return r.ok ? await r.json() : null; } catch { return null; } };
// A missing file is a first run; a file that cannot be read or parsed stops the run (before any request) instead of becoming an overwrite.
const prior = (f) => {
  try {
    let text = null;
    try { text = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'); } catch (e) { if (e?.code !== 'ENOENT') throw new Error(`${f} cannot be read (${e?.message}); refusing to rewrite it from scratch`); }
    return parsePrevious(text, f);
  } catch (e) {
    console.error(e.message);
    console.log(`::error::job-map discovery: ${e.message}`);
    process.exit(1);
  }
};
const previous = { discovered: prior('discovered.json'), unresolved: prior('unresolved.json'), aggJobs: prior('jobs-agg.json').map(healFeedRow) };
const pool = async (items, n, fn) => { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = q.shift()); ) await fn(x); })); };
const known = new Set(JSON.parse(readFileSync(new URL('./companies.json', import.meta.url), 'utf8')).map((c) => c.name.toLowerCase()));
const PROBE = ['greenhouse', 'lever', 'ashby', 'workable', 'smartrecruiters'];

// ---- 1. Y Combinator companies that are hiring ----
const yc = (await j('https://yc-oss.github.io/api/companies/hiring.json')) ?? [];
console.error(`YC hiring: ${yc.length}`);
const discovered = [], unresolved = [];
const seenNames = new Set(known);
async function probe(name, extra, meta) {
  const base = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cands = [...new Set([...extra, base, name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')].filter((x) => x && x.length > 1))];
  for (const slug of cands) for (const ats of PROBE) {
    try {
      const jobs = await ATS[ats].list(slug);
      if (jobs && jobs.length) { discovered.push({ name, tier: 0, ats, slug, ...meta }); return true; }
    } catch {}
  }
  unresolved.push({ name, tier: 0, ...meta });
  return false;
}
await pool(yc, 14, async (c) => {
  if (seenNames.has(c.name.toLowerCase())) return;
  seenNames.add(c.name.toLowerCase());
  const host = (() => { try { return new URL(c.website).hostname.replace(/^www\./, '').split('.')[0]; } catch { return ''; } })();
  await probe(c.name, [host, c.slug], { category: 'startup', hq: countryOf(c.all_locations).toLowerCase().replace(/remote|other/, 'us'), src: 'yc', website: c.website, size: Number(c.team_size) || null, blurb: c.one_liner });
});
console.error(`YC companies with a readable board: ${discovered.length}`);

// ---- 1b. Wikipedia unicorn list: company + country, so India / Germany / Canada / Europe are covered by name ----
const wiki = await j('https://en.wikipedia.org/w/api.php?action=parse&page=List_of_unicorn_startup_companies&prop=wikitext&format=json&formatversion=2');
const wt = wiki?.parse?.wikitext ?? '';
const CC = { india: 'in', germany: 'de', canada: 'ca', 'united states': 'us', usa: 'us' };
const EUROPE = /united kingdom|^uk$|france|netherlands|sweden|switzerland|ireland|spain|poland|denmark|finland|norway|estonia|lithuania|austria|belgium|italy|portugal|czech|luxembourg|latvia|romania/i;
const wikiRows = [];
for (const row of wt.slice(wt.indexOf('!Company')).split('\n|-')) {
  const cells = row.split('\n|').map((x) => x.trim());
  const name = cells[1]?.match(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/)?.[1] ?? cells[1]?.replace(/[\[\]']/g, '');
  const country = (row.match(/\{\{flag\|([^}|]+)/i) ?? [])[1]?.toLowerCase();
  if (!name || !country || name.length > 40) continue;
  const hq = CC[country] ?? (EUROPE.test(country) ? 'eu' : null);
  if (hq) wikiRows.push({ name, hq });
}
console.error(`Wikipedia unicorns in IN/US/CA/DE/EU: ${wikiRows.length}`);
const before = discovered.length;
await pool(wikiRows, 14, async (w) => {
  if (seenNames.has(w.name.toLowerCase())) return;
  seenNames.add(w.name.toLowerCase());
  await probe(w.name, [], { category: 'unicorn', hq: w.hq, src: 'wikipedia' });
});
console.error(`Wikipedia companies with a readable board: ${discovered.length - before}`);

// ---- 1c. Wikidata: the largest companies of 28 countries, with their own website and industry ----
const wdReport = {};
const wd = await fetchWikidata(250, (m) => console.error('wikidata', m), wdReport);
console.error(`Wikidata companies: ${wd.length}`);
const beforeWd = discovered.length;
await pool(wd, 14, async (w) => {
  if (seenNames.has(w.name.toLowerCase())) return;
  seenNames.add(w.name.toLowerCase());
  const host = (() => { try { return new URL(w.website).hostname.replace(/^www\./, '').split('.')[0]; } catch { return ''; } })();
  const { name, ...meta } = w;
  await probe(name, [host], meta);
});
console.error(`Wikidata companies with a readable board: ${discovered.length - beforeWd}`);

// ---- 2. Aggregator APIs: jobs come with company names ----
const agg = await readFeeds(j); // {company, title, location, url, desc, posted, src}
console.error(`aggregator rows: ${agg.length}`);
const have = new Set([...known, ...discovered.map((d) => d.name.toLowerCase())]);
const aggJobs = [], aggCos = new Map();
for (const a of agg) {
  if (!a.company || have.has(a.company.toLowerCase())) continue;
  const role = feedRole(a);
  if (!role) continue;
  aggJobs.push(role);
  if (!aggCos.has(a.company)) aggCos.set(a.company, { name: a.company, category: 'startup', tier: 0, hq: role.country.toLowerCase().replace('europe', 'eu'), src: a.src, ats: 'aggregator' });
}
const stats = { ycHiring: yc.length, wikipediaRows: wikiRows.length, wikidataTotal: wd.length, wikidataCountries: Object.values(wdReport.countries ?? {}).filter((n) => n > 0).length, aggregatorRows: agg.length };
const out = assembleDiscovery({ previous, found: { boards: discovered, aggregators: [...aggCos.values()], unresolved, aggJobs }, stats });
if (out.fatal) {
  console.error(`discovery refused: ${out.report.sources.length} of 4 sources (${out.report.sources.join(', ')}) are far below their normal size, nothing was written (${out.report.low.map((k) => `${k} ${stats[k] ?? 0}`).join(', ')})`);
  console.log(`::error::job-map discovery: most sources are dead (${out.report.sources.join(', ')}: ${out.report.low.join(', ')}); nothing was written`);
  process.exit(1);
}
writeFileSync(new URL('./discovered.json', import.meta.url), JSON.stringify(out.discovered, null, 1));
writeFileSync(new URL('./unresolved.json', import.meta.url), JSON.stringify(out.unresolved, null, 1));
writeFileSync(new URL('./jobs-agg.json', import.meta.url), JSON.stringify(out.aggJobs));
const r = out.report;
console.log(`discovered ${discovered.length} board companies + ${aggCos.size} aggregator companies (${aggJobs.length} roles)`);
console.log(`merged: ${r.kept} kept, ${r.updated} updated, ${r.added} added; now ${out.discovered.length - r.aggregatorCompanies} board companies + ${r.aggregatorCompanies} aggregator companies (${r.aggregatorRows} roles), ${r.unresolved} unresolved`);
for (const k of r.low) console.log(`::warning::job-map discovery: source ${k} was low this run (${stats[k] ?? 0}, normal is at least ${SOURCE_FLOORS[k]})`);
for (const c of r.carried) console.log(`::warning::job-map discovery: ${c.src} returned ${c.found} rows (was ${c.previous}); its previous rows and companies were kept`);
for (const c of r.shrunk) console.log(`::warning::job-map discovery: ${c.src} returned ${c.found} rows (was ${c.previous})`);
for (const cc of wdReport.failed ?? []) console.log(`::warning::job-map discovery: Wikidata country ${cc} never answered; its companies from the last run were kept`);
