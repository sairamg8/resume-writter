// The Job Map's data, as the owner's accounts hold it (docs `jobmap/meta` and `jobmap/<COUNTRY>-<n>`,
// firestore.rules). Pure functions, relative imports only: Node's test runner loads this file as it is
// (tests/unit/job-map.unit.mjs). The rows are written by tools/job-map/build-data.mjs.

import { safeHref } from './richText.js';

/** A row's fields, by position (build-data.mjs). */
export const ROW = { company: 0, fn: 1, track: 2, level: 3, title: 4, location: 5, url: 6, position: 7, careers: 8 };

/** A company row's fields in meta.companies (build-data.mjs). */
export const CO = { name: 0, category: 1, tier: 2, hq: 3, ats: 4, open: 5, src: 6, careers: 7 };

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
  return out;
}

/** Rows that pass the filters. `q` matches the title, company and location, every word of it. */
export function filterRows(rows, companies, { fn = '', level = '', track = '', q = '' } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (fn && r[ROW.fn] !== fn) return false;
    if (level && r[ROW.level] !== level) return false;
    if (track && r[ROW.track] !== track) return false;
    if (!words.length) return true;
    const hay = `${r[ROW.title]} ${companies[r[ROW.company]]?.[0] ?? ''} ${r[ROW.location]}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** The distinct values of one row field, most common first. */
export function distinct(rows, field) {
  const n = new Map();
  for (const r of rows) n.set(r[field], (n.get(r[field]) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v).filter(Boolean);
}

/**
 * Companies without crawled job rows (e.g. Workday and careers-link-only boards) that carry a safe
 * http(s) careers URL, filtered by optional `ats`, `country` (2-letter HQ code), and search `q`.
 */
export function careerLinks(companies = [], { country = '', ats = '', q = '' } = {}) {
  const cc = country && !['ALL', 'OTHER', 'REMOTE'].includes(country) ? country.toLowerCase() : '';
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (const c of companies) {
    if (!Array.isArray(c) || (Number(c[CO.open]) || 0) > 0) continue;
    const href = roleHref(c[CO.careers]);
    if (!href) continue;
    if (ats && c[CO.ats] !== ats) continue;
    if (cc && String(c[CO.hq] ?? '').toLowerCase() !== cc) continue;
    if (words.length) {
      const hay = `${c[CO.name] ?? ''} ${c[CO.category] ?? ''} ${c[CO.hq] ?? ''} ${c[CO.ats] ?? ''}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) continue;
    }
    out.push({
      name: c[CO.name] ?? '',
      category: c[CO.category] ?? '',
      tier: Number(c[CO.tier]) || 0,
      hq: String(c[CO.hq] ?? '').toUpperCase(),
      ats: c[CO.ats] ?? '',
      href,
    });
  }
  return out.sort((a, b) => (b.tier || 0) - (a.tier || 0) || a.name.localeCompare(b.name));
}
