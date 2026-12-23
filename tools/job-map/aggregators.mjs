// The public job APIs ("feeds") that give a role together with the company it is at. No network and no file in here: readFeeds asks
// through the function it is handed, so a test (and the weekly build) can pass its own.
//   FEEDS          one entry per feed: its pages, where the rows are in an answer, and one answer row -> {company, title, location, url, desc, posted}
//   readFeeds      every feed, page by page until one is empty or fails; a feed that is down gives no rows and stops nothing
//   feedRole       one such row -> the classified role jobs-agg.json holds
//   healFeedRow    a role stored by an earlier version -> the same role under today's rules
import { classify, countryOf } from './lib.mjs';

const strip = (h = '') => String(h ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, ' ');
const pages = (n, url) => Array.from({ length: n }, (_, i) => url(i));

/**
 * A feed's date as 'YYYY-MM-DD': epoch seconds, or an ISO text whose own day is kept (no time-zone shift). Anything else is '', and so is a
 * day still to come, which the page would call "today" (one day ahead can be another time zone's today).
 */
export function day(v) {
  const text = String(v ?? '').trim();
  const iso = /^\d{9,10}$/.test(text) ? new Date(Number(text) * 1000).toISOString().slice(0, 10) : /^(\d{4}-\d{2}-\d{2})(?!\d)/.exec(text)?.[1];
  return Date.parse(iso) <= Date.now() + 864e5 ? iso : '';
}

export const FEEDS = [
  {
    // Not a German feed: it lists London, Paris, Zürich and Amsterdam as well, so the place is passed on as it came.
    src: 'arbeitnow', urls: pages(12, (i) => `https://www.arbeitnow.com/api/job-board-api?page=${i + 1}`), rows: (d) => d?.data,
    row: (x) => ({ company: x.company_name, title: x.title, location: [x.location, x.remote && !/remote/i.test(x.location ?? '') ? '(remote)' : ''].filter(Boolean).join(' '), url: x.url, desc: strip(x.description), posted: day(x.created_at) }),
  },
  {
    src: 'remotive', urls: ['https://remotive.com/api/remote-jobs?category=software-dev&limit=500'], rows: (d) => d?.jobs,
    row: (x) => ({ company: x.company_name, title: x.title, location: x.candidate_required_location || 'Remote', url: x.url, desc: strip(x.description), posted: day(x.publication_date) }),
  },
  {
    // the first element is the feed's terms of use, not a job
    src: 'remoteok', urls: ['https://remoteok.com/api'], rows: (d) => (Array.isArray(d) ? d.slice(1) : null),
    row: (x) => ({ company: x.company, title: x.position, location: x.location || 'Remote', url: x.url, desc: strip(x.description), posted: day(x.date) }),
  },
  {
    src: 'himalayas', urls: pages(20, (i) => `https://himalayas.app/jobs/api?limit=20&offset=${i * 20}`), rows: (d) => d?.jobs,
    row: (x) => ({ company: x.companyName, title: x.title, location: (x.locationRestrictions ?? []).join(', ') || 'Remote', url: x.applicationLink || x.guid, desc: strip(x.description), posted: day(x.pubDate) }),
  },
  {
    src: 'themuse', urls: pages(15, (i) => `https://www.themuse.com/api/public/jobs?page=${i + 1}`), rows: (d) => d?.results,
    row: (x) => ({ company: x.company?.name, title: x.name, location: (x.locations ?? []).map((l) => l.name).join('; ') || 'Remote', url: x.refs?.landing_page, desc: strip(x.contents), posted: day(x.publication_date) }),
  },
  {
    src: 'jobicy', urls: ['https://jobicy.com/api/v2/remote-jobs?count=100'], rows: (d) => d?.jobs,
    row: (x) => ({ company: x.companyName, title: x.jobTitle, location: x.jobGeo || 'Remote', url: x.url, desc: strip(x.jobDescription), posted: day(x.pubDate) }),
  },
  {
    src: 'workingnomads', urls: ['https://www.workingnomads.com/api/exposed_jobs/'], rows: (d) => d,
    row: (x) => ({ company: x.company_name, title: x.title, location: x.location || 'Remote', url: x.url, desc: strip(x.description), posted: day(x.pub_date) }),
  },
];

/** Every feed's rows, in the order of FEEDS, each with its `src`. `getJson(url)` gives the parsed answer; null or a throw ends that feed. */
export async function readFeeds(getJson, feeds = FEEDS) {
  const read = async (f) => {
    const out = [];
    for (const url of f.urls) {
      let rows = null;
      try { rows = f.rows(await getJson(url)); } catch { /* a feed that is down: what it gave so far is kept */ }
      if (!Array.isArray(rows) || !rows.length) break;
      for (const x of rows) try { out.push({ ...f.row(x), src: f.src }); } catch { /* one row of an unexpected shape costs that row only */ }
    }
    return out;
  };
  return (await Promise.all(feeds.map(read))).flat();
}

// What is left of a location once the words for "from anywhere" are gone: a place, or nothing.
const placeIn = (loc) => /\p{L}/u.test(String(loc).replace(/\b(fully|remote|jobs?|home ?-?office|home[ -]?based|work from home|anywhere|worldwide|hybrid|only|or|and)\b/gi, ' '));

/** The country of a feed row. Arbeitnow is a European feed, so a place the rules do not know is EUROPE there, not OTHER. */
export function feedCountry(src, location = '') {
  if (src === 'arbeitnow' && /, ?DE$/.test(location ?? '')) return 'DE'; // "Darmstadt, DE" is not in Delaware
  const c = countryOf(location ?? '');
  if (src !== 'arbeitnow' || (c !== 'OTHER' && c !== 'REMOTE')) return c;
  return c === 'REMOTE' && !placeIn(location) ? 'REMOTE' : 'EUROPE';
}

/** One row of readFeeds as the classified role that is stored, or null when it names no company, title or address. */
export function feedRole({ company, title, location, url, desc, posted, src }) {
  if (typeof company !== 'string' || !company.trim() || typeof title !== 'string' || !title || !url) return null;
  const k = classify({ title, location: location ?? '', url, desc }, 'any');
  return k && { company: company.trim(), ...k, country: feedCountry(src, location), src, ...(posted ? { posted } : {}) };
}

/**
 * A stored role read again with today's rules (function, level, track, country): jobs-agg.json is rewritten once a month at most, and a feed
 * that is down keeps its rows for longer, so a rule that was wrong when a row was stored would stay wrong. Rows stored before the feeds were
 * read by this file have a ", Germany" glued onto every Arbeitnow place; they are the ones without a `seen` day. One is taken off, so a
 * place that says Germany itself ("Munich, Germany, Germany") still does.
 */
export function healFeedRow(row) {
  if (typeof row?.title !== 'string') return row;
  const text = row.location ?? '';
  const location = row.src === 'arbeitnow' && !row.seen ? text.replace(/,\s*Germany\s*$/, '').trim() : text;
  const k = classify({ title: row.title, location, url: row.url }, 'any');
  if (!k) return { ...row, location };
  // The description is not stored: a track that was read from it cannot be read again, so it stays.
  const { track, how } = row.how === 'jd' && k.how === '-' && k.fn === 'engineering' ? row : k;
  return { ...row, location, fn: k.fn, level: k.level, track, how, skills: row.skills ?? k.skills, langs: row.langs ?? k.langs, country: feedCountry(row.src, location) };
}
