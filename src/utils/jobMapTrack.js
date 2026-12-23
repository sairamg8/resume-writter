// A Job Map role in the Job Tracker: the job a role is saved as, and which roles are saved already. Pure functions,
// relative imports only: Node's test runner loads this file as it is (tests/unit/job-map-track.unit.mjs).
import { COMPANY, ROW, isRemoteRow, roleHref } from './jobMapData.js';

/** The sites that list other employers' roles and that the crawler reads (tools/job-map/aggregators.mjs). */
const JOB_BOARD_HOST = /(?:^|\.)(?:arbeitnow\.(?:co\.)?[a-z]+|remotive\.com|remoteok\.com|himalayas\.app|jobicy\.com|workingnomads\.com|themuse\.com)$/;

/**
 * Whether a role was read off a job board, not its employer's own site: its company is known from such a board alone
 * ('aggregator'), or its posting is on one. A company with a site of its own has roles from a board as well while that
 * site lists none; they were saved as found on the company's site.
 */
function isBoardRole(href, company) {
  if (company?.[COMPANY.ats] === 'aggregator') return true;
  try { return JOB_BOARD_HOST.test(new URL(href).hostname); } catch { return false; }
}

/** The tracker job (constants/jobs.js: status, source and work mode ids) for `row`, a role of `company` (`meta.companies`' entry). */
export function roleToJob(row, company) {
  const url = roleHref(row[ROW.url]) ?? '';
  return {
    company: company?.[COMPANY.name] ?? '',
    role: row[ROW.title] ?? '',
    url,
    location: row[ROW.location] ?? '',
    status: 'saved',
    source: isBoardRole(url, company) ? 'board' : 'company',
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
