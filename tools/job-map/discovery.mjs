// The rules of the monthly discovery (no file, and no network but the readers handed to probeCompany): discovery only ever ADDS and UPDATES.
//   parsePrevious        the text of a committed file as a list: a missing file is [], an unreadable one throws (never an overwrite)
//   checkSources         a run where 3 or more of the 4 sources (yc, wikipedia, wikidata, aggregators) are far below their normal
//                        size is fatal (nothing is written); a source is low when any of its stats is below its floor
//   mergeDiscovered      the committed board companies stay (a found one updates them, field by field, matched by name or by its
//                        (ats, slug) board), new ones are appended; aggregator companies are rebuilt from this run, except for
//                        sources whose rows were carried forward;
//                        a stored entry whose board turns out to be another company's becomes that company, without the old one's details
//   mergeAggregatorRows  a source that returned less than half of its previous rows (it was down) keeps the others beside what it gave;
//                        one that returned less than 90% of them is replaced but reported as shrunk. Given `today`, a row is stamped with
//                        the day its feed last returned it (`seen`), and a kept row goes 45 days after that: a feed can be down for good
//   siteLabel            the name in a website's address (new.acme.com and acme.co.uk are both "acme"), the first guess for a board
//   probeCompany         tries the guesses on each job platform; a board that names somebody else is handed back under that name
//   assembleDiscovery    the three files find-companies.mjs writes, from what is committed and what this run found
import { boardEmployer, cleanEmployer, isInternalBoard, namesOverlap, sameEmployer } from './employers.mjs';

export const SOURCE_FLOORS = { ycHiring: 700, wikipediaRows: 200, wikidataTotal: 2000, wikidataCountries: 20, aggregatorRows: 1200 };
export const SOURCE_GROUPS = { yc: ['ycHiring'], wikipedia: ['wikipediaRows'], wikidata: ['wikidataTotal', 'wikidataCountries'], aggregators: ['aggregatorRows'] };

const arr = (x) => (Array.isArray(x) ? x : []);
const keyOf = (e) => (typeof e?.name === 'string' ? e.name.trim().toLowerCase() : '');
const isAgg = (e) => e?.ats === 'aggregator';
const real = (v) => v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && Number.isNaN(v));

// A board is one (ats, slug); an entry without both has no board identity and is matched by name only.
const boardOf = (e) => { const a = typeof e?.ats === 'string' ? e.ats : '', s = typeof e?.slug === 'string' ? e.slug.trim().toLowerCase() : ''; return a && s ? `${a}\0${s}` : ''; };

// A company known only from the name on its board has no category or country yet.
const complete = (e) => (real(e.category) ? e : { ...e, tier: e.tier ?? 0, category: 'other', hq: e.hq ?? '' });

const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'gv', 'edu', 'ac', 'ne', 'or', 'go', 'nic', 'bank']);
const HOSTED = new Set(['github.io', 'gitlab.io', 'notion.site', 'webflow.io', 'vercel.app', 'netlify.app', 'herokuapp.com', 'wordpress.com', 'wixsite.com', 'blogspot.com', 'carrd.co', 'framer.website']);

/** new.acme.com, www.acme.co.uk and acme.notion.site (as full addresses) are all "acme": the part of the address its owner registered. '' when there is none. */
export function siteLabel(website) {
  let host = '';
  try { host = new URL(website).hostname.replace(/^www\./, ''); } catch { return ''; }
  const p = host.split('.').filter(Boolean);
  if (p.length < 2 || /^[\d.]+$|:/.test(host)) return '';
  const last = p.at(-1), hosted = HOSTED.has(p.slice(-2).join('.'));
  const deep = p.length > 2 && (hosted || (last.length === 2 && SECOND_LEVEL.has(p.at(-2))));
  return p.at(deep ? -3 : -2);
}

/**
 * Guesses `name`'s job board: the `extra` names first (its website's), then its own, on each platform of `boards` ({greenhouse: {list}, ...}).
 * Gives { board, others }: `board` is the company's entry with its `meta`, or null when no board is its own. A guess can hit a board that
 * carries another company's name; those are `others`, entries under that name with nothing of `meta` but where it came from.
 */
export async function probeCompany(name, extra, meta, boards) {
  const lower = name.toLowerCase(), others = [];
  const guesses = [...new Set([...extra, lower.replace(/[^a-z0-9]/g, ''), lower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')].filter((x) => x && x.length > 1))];
  for (const slug of guesses) for (const [ats, { list }] of Object.entries(boards)) {
    let jobs = null;
    try { jobs = await list(slug); } catch { /* a miss costs nothing: the merge keeps earlier finds */ }
    if (!jobs?.length) continue;
    const said = boardEmployer(jobs);
    if (isInternalBoard(said)) continue;
    const employer = cleanEmployer(said);
    if (!employer || sameEmployer(name, employer)) return { board: { name, tier: 0, ats, slug, ...meta }, others };
    others.push({ name: employer, ats, slug, src: meta?.src, ...(namesOverlap(name, employer) ? { category: meta?.category } : {}) });
  }
  return { board: null, others };
}

export function parsePrevious(text, name) {
  if (text === null || text === undefined) return [];
  let x;
  try { x = JSON.parse(text); } catch (e) { throw new Error(`${name} is not valid JSON (${e.message}); refusing to rewrite it from scratch`); }
  if (!Array.isArray(x)) throw new Error(`${name} is not a JSON array; refusing to rewrite it from scratch`);
  return x;
}

export function checkSources(stats, floors = SOURCE_FLOORS, groups = SOURCE_GROUPS) {
  const low = Object.keys(floors).filter((k) => !((Number(stats?.[k]) || 0) >= floors[k]));
  const sources = Object.keys(groups).filter((g) => groups[g].some((k) => low.includes(k)));
  return { low, sources, fatal: sources.length >= 3 };
}

export const KEEP_DAYS = 45;
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 864e5;

export function mergeAggregatorRows(previousRows, foundRows, { minShare = 0.5, minPrevious = 50, warnShare = 0.9, today = '', keepDays = KEEP_DAYS } = {}) {
  // A row stored before the stamp existed gets today's the first time it is kept, so its 45 days start now.
  const stamp = (r) => (today ? { ...r, seen: today } : r), kept = (r) => (today && !r.seen ? { ...r, seen: today } : r);
  const live = (r) => !today || !(daysBetween(r.seen, today) > keepDays);
  const by = (rows) => { const m = new Map(); for (const r of arr(rows)) { const s = String(r?.src ?? ''); if (!m.has(s)) m.set(s, []); m.get(s).push(r); } return m; };
  const prev = by(previousRows), found = by(foundRows), carried = {}, shrunk = {}, rows = [];
  for (const s of new Set([...found.keys(), ...prev.keys()])) {
    const p = prev.get(s) ?? [], f = found.get(s) ?? [];
    if (p.length >= minPrevious && f.length < minShare * p.length) {
      // What it gave are roles that are open now: they were thrown away for the stored ones.
      const again = new Set(f.map((r) => r.url));
      const others = p.filter((r) => !again.has(r.url)).map(kept), left = others.filter(live);
      const expired = left.length ? others.length - left.length : p.length; // none left to keep: the feed is what it gives now
      rows.push(...f.map(stamp), ...left);
      carried[s] = { previous: p.length, found: f.length, ...(expired ? { expired } : {}) };
    } else { rows.push(...f.map(stamp)); if (p.length >= minPrevious && f.length < warnShare * p.length) shrunk[s] = { previous: p.length, found: f.length }; }
  }
  return { rows, carried, shrunk };
}

export function mergeDiscovered(previous, found, carriedSrcs = []) {
  const prev = arr(previous).filter((e) => !isAgg(e));
  const boards = [], seenName = new Set(), seenBoard = new Set();
  for (const e of arr(found?.boards)) {
    const k = keyOf(e), b = boardOf(e);
    if (!k || isAgg(e) || seenName.has(k) || (b && seenBoard.has(b))) continue;
    seenName.add(k); if (b) seenBoard.add(b); boards.push(e);
  }
  // a found board takes the first unused stored entry of its name; those left take the first unused one on the same board
  const byName = new Map(), byBoard = new Map(), hit = new Map(), matched = new Set(), rest = [];
  prev.forEach((e, i) => { const k = keyOf(e), b = boardOf(e); if (k && !byName.has(k)) byName.set(k, i); if (b) { if (!byBoard.has(b)) byBoard.set(b, []); byBoard.get(b).push(i); } });
  for (const f of boards) { const i = byName.get(keyOf(f)); if (i === undefined) rest.push(f); else { hit.set(i, f); matched.add(f); } }
  for (const f of rest) { const i = (byBoard.get(boardOf(f)) ?? []).find((x) => !hit.has(x)); if (i !== undefined) { hit.set(i, f); matched.add(f); } }
  const companies = [];
  let kept = 0, updated = 0, added = 0;
  prev.forEach((e, i) => {
    const f = hit.get(i);
    if (!f) { companies.push(e); kept++; return; }
    updated++;
    // the board says it is another company's: nothing that was known about the first one (website, size, country) is true of it
    if (keyOf(e) !== keyOf(f) && !sameEmployer(e.name, f.name)) { companies.push(complete(f)); return; }
    const next = { ...e };
    for (const [field, v] of Object.entries(f)) if (real(v)) next[field] = v;
    companies.push(next);
  });
  for (const f of boards) if (!matched.has(f)) { companies.push(complete(f)); added++; }
  const board = new Set(companies.map(keyOf)), carried = new Set(carriedSrcs), agg = [], seen = new Set();
  for (const e of arr(found?.aggregators)) if (isAgg(e) && !carried.has(e.src) && !board.has(keyOf(e))) { agg.push(e); seen.add(keyOf(e)); }
  for (const e of arr(previous)) if (isAgg(e) && carried.has(e.src) && !board.has(keyOf(e)) && !seen.has(keyOf(e))) agg.push(e);
  return { companies: [...companies, ...agg], kept, updated, added };
}

export function assembleDiscovery({ previous, found, stats, today = '' }) {
  const { low, sources, fatal } = checkSources(stats);
  if (fatal) return { fatal: true, report: { low, sources, stats: { ...stats } } };
  const { rows, carried, shrunk } = mergeAggregatorRows(previous?.aggJobs, found?.aggJobs, { today });
  // a feed whose kept roles have all expired keeps no companies either
  const still = Object.keys(carried).filter((s) => carried[s].expired !== carried[s].previous);
  const merged = mergeDiscovered(previous?.discovered, { boards: found?.boards, aggregators: found?.aggregators }, still);
  const board = new Set(merged.companies.filter((e) => !isAgg(e)).map(keyOf));
  // A company whose board is read (ats set) gets its roles from the board; one kept with only a careers link has no roles but these.
  const read = new Set(merged.companies.filter((e) => !isAgg(e) && e.ats).map(keyOf));
  const aggJobs = rows.filter((r) => !read.has(keyOf({ name: r?.company })));
  const un = new Map(), loose = [];
  for (const e of [...arr(previous?.unresolved), ...arr(found?.unresolved)]) { const k = keyOf(e); if (k) un.set(k, e); else loose.push(e); }
  const unresolved = [...un].filter(([k]) => !board.has(k)).map(([, e]) => e).concat(loose);
  const { kept, updated, added } = merged;
  const report = { kept, updated, added, aggregatorCompanies: merged.companies.filter(isAgg).length, aggregatorRows: aggJobs.length, carried: Object.entries(carried).map(([src, c]) => ({ src, ...c })), shrunk: Object.entries(shrunk).map(([src, c]) => ({ src, ...c })), low, sources, unresolved: unresolved.length };
  return { fatal: false, discovered: merged.companies, unresolved, aggJobs, report };
}
