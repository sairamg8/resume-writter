// Public job-board adapters. list(slug) -> [{title, location, url, team, desc}] or null when the board does not exist.
// A row may also carry what the board itself says: country (ISO-2, only one we know), employer (the company's own name) and
// posted ('YYYY-MM-DD', '' when the board does not say). A remote job whose location does not say so gets " (remote)".
import { fetchRetry } from './retry.mjs';
import { countryOf, isoOf } from './places.mjs';
const UA = 'resume-writter-jobmap/1.0';
// net.retries: how often a busy host (429/502/503/504) is asked again, read at call time; the discovery probes set it to 0 (one fast miss).
export const net = { retries: 2 };
// deps = { fetchImpl, sleep, retries } only for tests; a busy host (429/5xx) is asked again, a 429 that lasts still throws like any bad status
export const get = async (url, deps = {}) => {
  const r = await fetchRetry(url, { headers: { 'user-agent': UA } }, { timeoutMs: 20000, retries: net.retries, ...deps });
  if (r.status === 404 || r.status === 410) return null;
  if (!r.ok) {
    const err = new Error(`${r.status} ${url}`);
    if (r.headers?.get?.('cf-mitigated') === 'challenge') err.botChallenge = true;
    throw err;
  }
  return r.json();
};

const strip = (h) => String(h ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');

export const post = async (url, body, deps = {}) => {
  const r = await fetchRetry(url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA }, body: JSON.stringify(body) }, { timeoutMs: 20000, retries: net.retries, ...deps });
  if (r.status === 404 || r.status === 410 || r.status === 422) return null;
  if (!r.ok) {
    const err = new Error(`${r.status} ${url}`);
    if (r.headers?.get?.('cf-mitigated') === 'challenge') err.botChallenge = true;
    throw err;
  }
  return r.json();
};
/** A board's timestamp (text or ms) -> 'YYYY-MM-DD', or '' for none, an unreadable one or a day still to come. */
const day = (v) => {
  const t = typeof v === 'number' ? v : Date.parse(v ?? '');
  return t > 0 && t <= Date.now() ? new Date(t).toISOString().slice(0, 10) : '';
};
/** What the board says about a job beyond its title and place; a country or a name it does not give is left out of the row. */
const facts = ({ country, employer, posted }) => {
  const iso = isoOf(country), name = String(employer ?? '').trim();
  return { ...(iso && { country: iso }), ...(name && { employer: name }), posted: day(posted) };
};
/** Several place names -> one text, each once. `sep` is '; ' between places, ', ' inside one. */
const joined = (list, sep = '; ') => {
  const out = [];
  for (const x of list) { const t = String(x ?? '').trim(); if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t); }
  return out.join(sep);
};
const markRemote = (location, remote) => (!remote || /\bremote\b/i.test(location) ? location : location ? `${location} (remote)` : 'Remote');

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const unescapeText = (t) => t.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => (dec || hex ? String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)) : ENTITIES[name.toLowerCase()] ?? all));
/**
 * The company's own name from the title of its board page ("Acme Jobs"): Lever and Ashby give it nowhere else. '' when it cannot be read; a busy
 * host is asked again as for the roles, or a shared board went to another company that week.
 */
async function boardName(url) {
  try {
    const r = await fetchRetry(url, { headers: { 'user-agent': UA } }, { timeoutMs: 10000, retries: net.retries });
    if (!r.ok) return '';
    const title = unescapeText(/<title[^>]*>([^<]*)<\/title>/i.exec(await r.text())?.[1] ?? '').trim();
    return /^not found|^jobs$/i.test(title) ? '' : title.replace(/\s+jobs$/i, '');
  } catch { return ''; }
}

// Workday needs a search term to page deeply, so ask for the empty search plus one term per job family.
const QUERIES = ['', 'engineer', 'developer', 'aml kyc compliance', 'risk audit', 'finance accounting', 'analyst', 'sales', 'marketing', 'operations', 'human resources', 'legal', 'data', 'product project manager', 'customer support', 'manager'];
const isCountry = (code) => /^[A-Z]{2}$/.test(code);
/** "3 Locations" names no place, but the posting's path does: /job/US-CA-Santa-Clara/Engineer_R123 -> 'US'. */
const pathCountry = ({ locationsText, externalPath }) => {
  const [, place, title] = String(externalPath ?? '').split('/').filter(Boolean);
  if (!title || !/^\d+ locations?$/i.test((locationsText ?? '').trim())) return '';
  return [place, place.replace(/-+/g, ' ')].map(countryOf).find(isCountry) ?? '';
};
/** "Posted Yesterday", "Posted 13 Days Ago" -> a time; "Posted 30+ Days Ago" says only that it is old -> null. */
const agoTime = (text) => {
  const days = /today/i.test(text) ? 0 : /yesterday/i.test(text) ? 1 : /(\d+) days? ago/i.exec(text)?.[1];
  return days === undefined ? null : Date.now() - Number(days) * 864e5;
};

// Some Greenhouse boards (Cloudflare) write how the job is done where the place belongs; the place is then in its offices.
const NO_PLACE = /^(?:hybrid|distributed|in[- ]?office|on[- ]?site|)$/i;
const greenhousePlace = (j) => {
  const stated = j.location?.name ?? '';
  if (!stated.split(';').every((part) => NO_PLACE.test(part.trim()))) return stated;
  // an office named for a team ("AMER") says where it is in its own location
  const offices = joined((j.offices ?? []).map((o) => (o.location && !isCountry(countryOf(o.name)) ? o.location : o.name)));
  return offices ? markRemote(offices, /distributed/i.test(stated)) : stated;
};

// SmartRecruiters answers past offset 1000; the largest boards list about 3300 postings (SGS, Jysk). The cap only stops a runaway read.
const SMARTRECRUITERS_CAP = 5000;

export const ATS = {
  // slug = "host|tenant|site", e.g. "adobe.wd5.myworkdayjobs.com|adobe|external_experienced"
  workday: {
    async list(slug, deps = {}) {
      const [host, tenant, site] = slug.split('|');
      const seen = new Map();
      const pacing = net.retries > 0;
      const postOpts = pacing ? { retries: Math.max(net.retries, 4), base: 3000, ...deps } : deps;
      const pause = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
      let first = true;
      for (const q of QUERIES) {
        let queryTotal = 0;
        for (let off = 0; off < 200; off += 20) {
          if (pacing && !first) await pause(250);
          first = false;
          const d = await post(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, { appliedFacets: {}, limit: 20, offset: off, searchText: q }, postOpts);
          if (!d) return null;
          if (off === 0) queryTotal = d.total; // later pages can answer total: 0
          for (const j of d.jobPostings) seen.set(j.externalPath, { title: j.title, location: j.locationsText ?? '', url: `https://${host}/en-US/${site}${j.externalPath}`, team: '', ...facts({ country: pathCountry(j), posted: agoTime(j.postedOn) }) });
          if (off + 20 >= queryTotal) break;
        }
        // Unfiltered search already returned the entire board when total <= 200; skip the 15 fallback queries.
        if (q === '' && queryTotal <= 200) break;
      }
      return [...seen.values()];
    },
  },
  workable: {
    async list(slug) {
      const d = await get(`https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`);
      return d && (d.jobs ?? []).map((j) => ({ title: j.title, location: markRemote(joined([j.city, j.state, j.country], ', '), j.telecommuting), url: j.url ?? j.shortlink, team: j.department ?? '', desc: strip(j.description), ...facts({ country: j.country, employer: d.name, posted: j.published_on }) }));
    },
  },
  atlassian: {
    async list() {
      const d = await get('https://www.atlassian.com/endpoint/careers/listings');
      return d.map((j) => ({ title: j.title, location: (j.locations ?? []).join('; '), url: j.portalJobPost?.portalUrl ?? '', team: j.category ?? '', desc: strip(j.overview) }));
    },
  },
  greenhouse: {
    async list(slug) {
      const d = await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
      return d && d.jobs.map((j) => ({ title: j.title, location: greenhousePlace(j), url: j.absolute_url, team: '', desc: strip(j.content), ...facts({ employer: j.company_name, posted: j.first_published }) }));
    },
  },
  lever: {
    async list(slug) {
      const d = await get(`https://api.lever.co/v0/postings/${slug}?mode=json`);
      if (!d) return d;
      const employer = d.length ? await boardName(`https://jobs.lever.co/${slug}`) : '';
      return d.map((j) => {
        const c = j.categories ?? {};
        // the requirements ("What you bring") are in `lists`, not in the description
        const desc = [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text ?? ''} ${strip(l.content)}`), j.additionalPlain].filter(Boolean).join('\n');
        return { title: j.text, location: markRemote(joined([c.location, ...(c.allLocations ?? [])]), j.workplaceType === 'remote'), url: j.hostedUrl, team: c.team ?? '', desc, ...facts({ country: j.country, employer, posted: j.createdAt }) };
      });
    },
  },
  ashby: {
    async list(slug) {
      const d = await get(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
      if (!d) return d;
      const jobs = d.jobs.filter((j) => j.isListed !== false); // an unlisted posting is not on the company's board
      const employer = jobs.length ? await boardName(`https://jobs.ashbyhq.com/${slug}`) : '';
      return jobs.map((j) => {
        const place = joined([j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)]);
        // isRemote is also true on hybrid jobs, so it counts only when the board gives no workplace type
        const remote = j.workplaceType ? j.workplaceType === 'Remote' : j.isRemote === true;
        return { title: j.title, location: markRemote(place, remote), url: j.jobUrl, team: j.team ?? '', desc: j.descriptionPlain ?? '', ...facts({ country: j.address?.postalAddress?.addressCountry, employer, posted: j.publishedAt }) };
      });
    },
  },
  smartrecruiters: {
    async list(slug) {
      // by id: a posting added while the pages are read pushes an earlier one onto the next page
      const out = new Map();
      for (let off = 0; off < SMARTRECRUITERS_CAP; off += 100) {
        const d = await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=${off}`);
        if (!d || !d.content?.length) return off === 0 && !d?.totalFound ? null : [...out.values()];
        for (const j of d.content) {
          const l = j.location ?? {};
          // "Kuala Lumpur, , Malaysia": a part the board leaves empty is dropped, as is a region named like its city
          const place = joined(l.fullLocation ? l.fullLocation.split(',') : [l.city, l.region, l.country?.toUpperCase()], ', ');
          out.set(j.id, { title: j.name, location: markRemote(place, l.remote), url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`, team: j.department?.label ?? '', ...facts({ country: l.country, employer: j.company?.name, posted: j.releasedDate }) });
        }
        if (off + 100 >= d.totalFound) break;
      }
      return [...out.values()];
    },
  },
};
