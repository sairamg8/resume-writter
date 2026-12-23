// The Job Map's data, as the owner's accounts hold it (docs `jobmap/meta` and `jobmap/<COUNTRY>-<n>`,
// firestore.rules). Pure functions, relative imports only: Node's test runner loads this file as it is
// (tests/unit/job-map.unit.mjs). The rows are written by tools/job-map/build-data.mjs.

import { todayLocalISO } from './dates.js';
import { safeHref } from './richText.js';
import { extractTagsFromText, isKnownTag, isSpokenLanguage } from './jobMapTags.js';

/** A row's fields, by position (build-data.mjs). `skills`, `langs` and `posted` are optional (rows built earlier have 9 or 11 fields). */
export const ROW = { company: 0, fn: 1, track: 2, level: 3, title: 4, location: 5, url: 6, position: 7, careers: 8, skills: 9, langs: 10, posted: 11 };

const dayMs = (day) => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN);

/** The day a role was posted ('YYYY-MM-DD'), or '' when its row does not say (an earlier crawl, a board that gives no date). */
export const postedOn = (r) => (Number.isFinite(dayMs(r[ROW.posted])) ? r[ROW.posted] : '');

/** Whole days from `day` to `today` (both 'YYYY-MM-DD'), or null when either is no day. A day ahead (another time zone) is today. */
export function daysSince(day, today) {
  const days = (dayMs(today) - dayMs(day)) / 86400000;
  return Number.isFinite(days) ? Math.max(0, Math.round(days)) : null;
}

/** The Posted filter's choices, in days. */
export const POSTED_WITHIN = { week: 7, month: 30 };

/** `rows`, the newest first and the ones with no date last; equals stay in their order. */
export const newestFirst = (rows) => rows.map((r) => [postedOn(r), r]).sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0)).map(([, r]) => r);

/** A company entry in `meta.companies` (build-data.mjs). */
export const COMPANY = { name: 0, category: 1, tier: 2, hq: 3, ats: 4, open: 5, src: 6, careers: 7 };

/** Safe http(s) URL for a company's direct careers portal (`meta.companies` entry), else null. */
export function companyPortalHref(company) {
  return roleHref(company?.[COMPANY.careers]);
}

/**
 * Un-crawled company career portals (such as bot-challenged Workday boards or direct careers sites
 * with `open === 0` and a valid portal URL) matching `q` across name, category, HQ and ATS.
 */
export function filterPortals(companies = [], { q = '', workdayOnly = false } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return (companies || []).filter((c) => {
    if (!Array.isArray(c) || (Number(c[COMPANY.open]) || 0) > 0) return false;
    if (workdayOnly && c[COMPANY.ats] !== 'workday') return false;
    if (!companyPortalHref(c)) return false;
    if (!words.length) return true;
    const hay = `${c[COMPANY.name] ?? ''} ${c[COMPANY.category] ?? ''} ${c[COMPANY.hq] ?? ''} ${c[COMPANY.ats] ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Job boards that put the employer's own board name first in the path: "greenhouse.io/databricks/jobs/1". */
const BOARD_HOST = /(?:^|\.)(?:greenhouse\.io|ashbyhq\.com|lever\.co|smartrecruiters\.com|workable\.com)$/i;
const WORKDAY_HOST = /(?:^|\.)myworkdayjobs\.com$/i;

/**
 * The words of a posting's address that describe the role: its path, decoded, with spaces for separators. The host,
 * the query and the parts of the path that name the employer (a job board's first part, the one after "companies",
 * all but the last on Workday) are left out: with them every role of Databricks, MongoDB or Figma was tagged with
 * its employer's name as a skill, and every role on a ".ai" site as AI / ML. '' for no address. The crawler
 * (tools/job-map) reads an address by the same rule.
 */
export function roleWords(url) {
  let address;
  try { address = new URL(String(url ?? '').trim()); } catch { return ''; }
  let parts = address.pathname.split('/').filter(Boolean);
  if (WORKDAY_HOST.test(address.hostname)) parts = parts.slice(-1);
  else {
    if (BOARD_HOST.test(address.hostname)) parts = parts.slice(1);
    const at = parts.indexOf('companies');
    if (at >= 0) parts.splice(at + 1, 1);
  }
  return parts.map(safeDecode).join(' ').replace(/[-_/+\s]+/g, ' ').trim();
}

const REMOTE_RX = /\b(remote|anywhere|worldwide|work from home|wfh)\b/i;

/** True when a row's location or title marks it as remote-friendly. */
export function isRemoteRow(r) {
  return REMOTE_RX.test(`${r[ROW.location] ?? ''} ${r[ROW.title] ?? ''}`);
}

const tagCache = new WeakMap();

/**
 * Extracted `{ skills, langs, progLangs, spokenLangs, slug, searchText, tagSet }` for a row, cached per row object.
 * Merges pre-extracted tags (`r[ROW.skills]`, `r[ROW.langs]` from `build-data.mjs`) with live extraction
 * from title, the words of the address (roleWords), track and position so 9-field rows in Firestore work seamlessly too.
 */
export function rowTags(r) {
  const hit = tagCache.get(r);
  if (hit) return hit;

  const slug = roleWords(r[ROW.url]);
  const extracted = extractTagsFromText({
    title: r[ROW.title] ?? '',
    slug,
    track: r[ROW.track] ?? '',
    position: r[ROW.position] ?? '',
  });

  const storedSkills = Array.isArray(r[ROW.skills]) ? r[ROW.skills] : [];
  const storedLangs = Array.isArray(r[ROW.langs]) ? r[ROW.langs] : [];
  const skills = [...new Set([...storedSkills, ...extracted.skills])];
  const langs = [...new Set([...storedLangs, ...extracted.langs])];
  const progLangs = langs.filter((l) => !isSpokenLanguage(l));
  const spokenLangs = langs.filter((l) => isSpokenLanguage(l));
  const searchText = `${r[ROW.title] ?? ''} ${r[ROW.location] ?? ''} ${slug} ${r[ROW.track] ?? ''} ${r[ROW.position] ?? ''} ${skills.join(' ')} ${langs.join(' ')}`.toLowerCase();

  const tagSet = new Set([...skills, ...langs].map((t) => t.toLowerCase()));

  const result = { skills, langs, progLangs, spokenLangs, slug, searchText, tagSet };
  tagCache.set(r, result);
  return result;
}

export const FUNCTION_LABELS = {
  compliance: 'Compliance / AML / KYC', legal: 'Legal', data: 'Data & analytics', engineering: 'Engineering', design: 'Design',
  product: 'Product & projects', risk: 'Risk, audit & insurance', finance: 'Finance & banking', hr: 'HR & recruiting',
  sales: 'Sales & business development', marketing: 'Marketing & comms', support: 'Customer support', ops: 'Operations & admin', other: 'Other',
};

/**
 * Where a role's link goes: its posting's http(s) address ("company.com/jobs/1" gets https://), else null and the
 * row is not a link. The rows come from crawled job boards and are shared by every allowed account, so a posting
 * address of javascript:, data:, vbscript: or file: must not reach an href.
 */
export function roleHref(url) {
  const href = safeHref(url);
  return href && /^https?:\/\//i.test(href) ? href : null;
}

/**
 * The country the page opens on: India when the data has roles there (the owner's first market), else the
 * country with the most roles. A fixed 'IN' left the Country select with no matching option and an empty
 * list, until a country was picked, when the data had none. `counts` is meta.counts ({ CODE: rows }).
 */
export function startCountry(counts) {
  if (counts?.IN > 0) return 'IN';
  const [best] = Object.entries(counts ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return best ? best[0] : 'IN';
}

/**
 * The most roles one country holds (500 chunks of 1200) and the most chunks of companies (200). The counts are
 * written by whoever loads a data file, and every allowed account reads them: one past these (a typo, a file
 * that is not the build tool's) had every page ask for the 800 000 documents it names and stall.
 */
export const MAX_COUNTRY_ROWS = 600000;
export const MAX_COMPANY_CHUNKS = 200;

/** `n` as a count of chunks: a whole number from 0 to `max`; anything else (text, NaN, past `max`) is 0 or `max`. */
export const chunkCount = (n, max) => (Number.isFinite(n) ? Math.min(Math.max(0, Math.ceil(n)), max) : 0);

/** The document ids of one country's chunks: `US-0` … `US-<n-1>` for `count` rows of CHUNK each. */
export function chunkIds(country, count, chunk = 1200) {
  const rows = Number.isFinite(count) ? Math.min(Math.max(0, count), MAX_COUNTRY_ROWS) : 0;
  return Array.from({ length: Math.ceil(rows / chunk) }, (_, i) => `${country}-${i}`);
}

/** What a file must hold to be loaded: meta with counts and companies, and chunks of rows. Returns an error text, or '' when fine. */
export function checkData(data) {
  if (!data || typeof data !== 'object') return 'This is not a Job Map data file.';
  const { meta, chunks } = data;
  if (!meta || typeof meta !== 'object' || !meta.counts || !Array.isArray(meta.companies)) return 'The file has no meta (counts and companies).';
  if (Object.values(meta.counts).some((n) => !Number.isInteger(n) || n < 0 || n > MAX_COUNTRY_ROWS)) return `The counts in the file are not numbers of roles (0 to ${MAX_COUNTRY_ROWS}).`;
  if (!chunks || typeof chunks !== 'object') return 'The file has no chunks of roles.';
  for (const [id, rows] of Object.entries(chunks)) {
    if (!/^[A-Z]+-\d+$/.test(id)) return `"${id}" is not a chunk id like US-0.`;
    if (!Array.isArray(rows) || rows.some((r) => !Array.isArray(r) || r.length < 9)) return `Chunk ${id} holds a row that is not a role.`;
  }
  return '';
}

/**
 * `f` as it applies to `rows`: a function, level or stack that none of the rows has is dropped. The
 * selects list only the values of the rows shown, so one chosen in another country matched nothing, drew
 * as "Any …" (a select with no matching option shows its first), and the page said "0 roles" under it.
 */
export function filtersFor(rows, f) {
  const out = { ...f };
  for (const [key, field] of [['fn', ROW.fn], ['level', ROW.level], ['track', ROW.track]]) {
    if (f[key] && !rows.some((r) => r[field] === f[key])) out[key] = '';
  }
  if (f.posted && !rows.some(postedOn)) out.posted = ''; // no date to go by: the page has no such select then
  return out;
}

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * What a picked or typed language or skill asks of a row's tags (rowTags). One of the known labels (jobMapTags) is
 * matched against the tags alone: looked for in the text as well, "Go" was in "good" and "Mongo", "R" in nearly
 * every title, and a chip that said "Go 5" listed 2,265 roles. Anything else the user typed ("Catalan") has no tag
 * of its own to go by, so it also matches as whole words of the role's text.
 */
function termTest(term) {
  const t = String(term).trim().toLowerCase();
  if (!t) return () => false;
  if (isKnownTag(t)) return (tags) => tags.tagSet.has(t);
  const words = new RegExp(`(?<![\\p{L}\\p{N}])${t.split(/\s+/).map(escapeRx).join('\\s+')}(?![\\p{L}\\p{N}])`, 'u');
  return (tags) => tags.tagSet.has(t) || words.test(tags.searchText);
}

/** `terms` as one test of a row's tags: any of them, or with `match` 'all' every one; null when there are none. */
function termsTest(terms, match) {
  if (!Array.isArray(terms) || terms.length === 0) return null;
  const tests = terms.map(termTest);
  return match === 'all' ? (tags) => tests.every((has) => has(tags)) : (tags) => tests.some((has) => has(tags));
}

/**
 * Rows that pass the filters.
 * `q` matches every word across title, company, location, the words of the address, stack, position, skills and languages.
 * `skills` and `langs` filter by selected/custom skills and languages (`match`: `'any'` | `'all'` within each group, combined with AND).
 * `posted` ('week' | 'month') keeps the roles posted that recently before `today`; one with no date is not known to be.
 */
export function filterRows(rows, companies, { fn = '', level = '', track = '', q = '', skills = [], langs = [], remote = false, match = 'any', posted = '', today = todayLocalISO() } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hasSkills = termsTest(skills, match);
  const hasLangs = termsTest(langs, match);
  const within = POSTED_WITHIN[posted];

  return rows.filter((r) => {
    if (fn && r[ROW.fn] !== fn) return false;
    if (level && r[ROW.level] !== level) return false;
    if (track && r[ROW.track] !== track) return false;
    if (remote && !isRemoteRow(r)) return false;
    if (within && (daysSince(postedOn(r), today) ?? Infinity) > within) return false;

    const needTags = hasSkills || hasLangs || words.length > 0;
    if (!needTags) return true;
    const tags = rowTags(r);
    if (hasSkills && !hasSkills(tags)) return false;
    if (hasLangs && !hasLangs(tags)) return false;
    if (!words.length) return true;
    const companyName = (companies[r[ROW.company]]?.[0] ?? '').toLowerCase();
    return words.every((w) => tags.searchText.includes(w) || companyName.includes(w));
  });
}

/** The distinct values of one row field, most common first. */
export function distinct(rows, field) {
  const n = new Map();
  for (const r of rows) n.set(r[field], (n.get(r[field]) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v).filter(Boolean);
}

/**
 * Distinct skills and languages across `rows`, sorted by role count descending (then label).
 * Returns `{ skills: [{ value, label, count }], languages: [{ value, label, kind, count }] }`.
 */
export function distinctTags(rows) {
  const skillCounts = new Map();
  const langCounts = new Map();
  for (const r of rows) {
    const { skills, langs } = rowTags(r);
    for (const s of skills) skillCounts.set(s, (skillCounts.get(s) ?? 0) + 1);
    for (const l of langs) langCounts.set(l, (langCounts.get(l) ?? 0) + 1);
  }
  const sortEntries = (m) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    skills: sortEntries(skillCounts).map(([label, count]) => ({ value: label, label, count })),
    languages: sortEntries(langCounts).map(([label, count]) => ({
      value: label,
      label,
      kind: isSpokenLanguage(label) ? 'spoken' : 'programming',
      count,
    })),
  };
}
