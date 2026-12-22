// A Job Map role in the Job Tracker: the job a role is saved as, and which roles are saved already. Pure functions,
// relative imports only: Node's test runner loads this file as it is (tests/unit/job-map-track.unit.mjs).
import { COMPANY, ROW, isRemoteRow, roleHref } from './jobMapData.js';

/** The tracker job (constants/jobs.js: status, source and work mode ids) for `row`, a role of `company` (`meta.companies`' entry). */
export function roleToJob(row, company) {
  return {
    company: company?.[COMPANY.name] ?? '',
    role: row[ROW.title] ?? '',
    url: roleHref(row[ROW.url]) ?? '',
    location: row[ROW.location] ?? '',
    status: 'saved',
    // An "aggregator" company's roles were read off a job board that lists other employers' roles, not its own site.
    source: company?.[COMPANY.ats] === 'aggregator' ? 'board' : 'company',
    workMode: isRemoteRow(row) ? 'remote' : '',
  };
}

/** Says where a visitor came from, not which posting it is. */
const TRACKING_PARAM = /^(?:utm_.*|ref|source)$/i;

/**
 * A posting's address as two copies of it are compared: http or https, "www.", a trailing slash and the parameters
 * that only say where the visitor came from (utm_…, ref, source) aside. The other parameters stay, in one order:
 * some sites tell their postings apart by nothing else ("/careers?gh_jid=123"). So does a "#/…" address, which is a
 * page of its own; any other "#…" is a place on the page. '' when it is no web address.
 */
export function postingKey(url) {
  const href = roleHref(url);
  if (!href) return '';
  let u;
  try { u = new URL(href); } catch { return ''; }
  const params = [...u.searchParams].filter(([k]) => !TRACKING_PARAM.test(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.length ? `?${new URLSearchParams(params)}` : '';
  return `${u.host.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${query}${/^#!?\//.test(u.hash) ? u.hash : ''}`;
}

/** `(url) => the tracker job of that posting, or undefined`, over the tracker's `jobs`; the first when several have it. */
export function trackedByUrl(jobs) {
  const byKey = new Map();
  for (const job of jobs ?? []) {
    const key = postingKey(job?.url);
    if (key && !byKey.has(key)) byKey.set(key, job);
  }
  return (url) => byKey.get(postingKey(url));
}
