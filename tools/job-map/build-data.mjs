// db.json -> jobmap-data.json (git-ignored): the file the Job Map page loads into the owner's own account.
//   { meta: {crawled, counts: {US: 1234, ...}, feeds: {US: 56, ...}, companies: [[name, category, tier, hq, ats, open, src, careers], ...]},
//     chunks: {"US-0": [[company, fn, track, level, title, location, url, position, careers, skills, langs, posted], ...], ...} }
// skills and langs (lists of tags) and posted ('YYYY-MM-DD', the day the role was published) are only there when known: a row with neither
// tags nor a date has 9 fields, one with tags has 11, one with a date has 12 (its tag lists may be empty).
// feeds: how many of a country's roles came from a job API, not from a company's own board (docs.mjs shrinkProblems leaves them out).
// A chunk is at most CHUNK rows so each stays well under Firestore's 1 MiB document limit.
import { readFileSync, writeFileSync } from 'node:fs';
import { position } from './lib.mjs';

const CHUNK = 1200;
const db = JSON.parse(readFileSync(new URL('./db.json', import.meta.url), 'utf8'));
const idx = new Map(db.companies.map((c, i) => [c.name, i]));
const byCountry = {}, feeds = {};
let homeless = 0; // roles whose company is not in the list: a row without a company cannot be shown, so it is not written
for (const j of db.jobs) {
  const company = idx.get(j.company);
  if (company === undefined) { homeless++; continue; }
  const row = [company, j.fn, j.track, j.level, j.title, j.location, j.url, j.fn === 'engineering' ? position(j) : '', j.careers ? 1 : 0];
  const posted = /^\d{4}-\d{2}-\d{2}$/.test(j.posted ?? '') ? j.posted : '';
  if (posted || j.skills?.length || j.langs?.length) row.push(j.skills ?? [], j.langs ?? []);
  if (posted) row.push(posted);
  (byCountry[j.country] ??= []).push(row);
  if (j.src) feeds[j.country] = (feeds[j.country] ?? 0) + 1;
}
const chunks = {}, counts = {};
for (const [cc, rows] of Object.entries(byCountry)) {
  counts[cc] = rows.length;
  for (let i = 0; i * CHUNK < rows.length; i++) chunks[`${cc}-${i}`] = rows.slice(i * CHUNK, (i + 1) * CHUNK);
}
function portalUrl(c) {
  if (c.careers) return c.careers;
  if (c.ats === 'workday' && c.slug) {
    const [host, , site] = c.slug.split('|');
    if (host && site) return `https://${host}/en-US/${site}`;
  }
  return '';
}

const meta = { crawled: db.crawled, counts, feeds, companies: db.companies.map((c) => [c.name, c.category, c.tier, c.hq, c.ats ?? '', c.open ?? 0, c.src ?? 'curated', portalUrl(c)]) };
writeFileSync(new URL('./jobmap-data.json', import.meta.url), JSON.stringify({ meta, chunks }));
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}:${v}`).join(' '));
if (homeless) console.error(`${homeless} roles left out: their company is not in db.json's list`);
