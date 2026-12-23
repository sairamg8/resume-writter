// Whose job board is it? A board found by guessing ("air" for Air India) often belongs to another company, but it says its own name.
//   cleanEmployer    the name a board gives itself, without "Careers at", "Jobs", "(YC W26)" or a line about it ("Acme - AI for Farms")
//   plainName        a name by its letters alone: "Back Market" is "Backmarket"
//   sameEmployer     is the board's name the company's? ("Acme" is "ACME, Inc." and "Acme Technologies", never "Acme Skis")
//   namesOverlap     not the same name, yet clearly the same business ("Figura AI" and "Figura")
//   boardEmployer    the name most rows of a board carry (ats.mjs gives a row its `employer` where the board tells it)
//   boardKey         what makes two companies share a board
//   creditBoards     gives each board's roles to the company it belongs to
// Pure: no file, no network.

const LEGAL = new Set(('inc incorporated ltd limited llc llp lp plc gmbh ag se sa sas sarl srl spa nv bv ab as asa oy oyj co company corp corporation holding holdings group the '
  + 'pvt private kg kgaa ug eu pte pty dmcc fze aps kk kft sro bhd sdn jsc pjsc tbk').split(' '));
const PLACES = ('usa us uk india europe emea apac north south america americas asia canada deutschland germany france ireland luxembourg spain italy poland portugal netherlands belgium '
  + 'switzerland austria sweden norway denmark finland australia singapore japan brazil mexico israel').split(' ');
const TRADE = 'technologies technology tech software labs lab solutions systems services service international global worldwide careers career jobs job board page external ai io app hq team and of'.split(' ');
const GENERIC = new Set([...LEGAL, ...PLACES, ...TRADE, 'bank', 'health', 'financial']);
const LOOSE = new Set([...LEGAL, ...TRADE, 'data', 'energy']);

/** The words of a name in plain small letters: "Zürich & Söhne S.A." -> zurich and sohne sa. */
const words = (name) => String(name ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/æ/g, 'ae').replace(/&/g, ' and ').replace(/['’`]/g, '')
  .replace(/(?<![\p{L}\p{N}])(\p{L})\.(?=\p{L}(?![\p{L}\p{N}]))/gu, '$1')
  .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// A name made of such words only ("SAS Group") keeps them all.
const without = (list, drop) => { const left = list.filter((w) => !drop.has(w)); return left.length ? left : list; };
const nameKey = (name) => without(words(name), LEGAL).join('');
export const plainName = (name) => words(name).join('') || String(name ?? '').trim();

export function cleanEmployer(name) {
  const text = String(name ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
  let s = text.replace(/^careers at /i, '');
  for (let was = ''; was !== s; ) {
    was = s;
    s = s.replace(/\s*\(YC [A-Z]{1,2}\d{2}\)$/i, '').replace(/[\s|:–—-]+(careers?|jobs|job board|carreiras|karriere)$/i, '').trim();
  }
  return s.replace(/\s[|–—-]\s.*$/, '') || text;
}

export function sameEmployer(company, boardName) {
  const a = without(words(company), LEGAL), b = without(words(boardName), LEGAL);
  if (!a.length || !b.length) return String(company ?? '').trim() === String(boardName ?? '').trim();
  if (a.join('') === b.join('')) return true;
  return b.length > a.length && a.every((w, i) => b[i] === w) && b.slice(a.length).every((w) => GENERIC.has(w));
}

export function namesOverlap(company, boardName) {
  const a = without(words(String(company ?? '').replace(/\([^)]*\)/g, ' ')), LOOSE), b = without(words(boardName), LOOSE);
  if (!a.length || !b.length) return false;
  if (a.join('') === b.join('')) return true;
  // one shared word is not enough: "Air" is not Air India, "Polar" is not Polar Electro
  const [few, many] = a.length <= b.length ? [a, b] : [b, a];
  return few.length > 1 && few.every((w) => many.includes(w));
}

export function boardEmployer(rows) {
  const n = new Map();
  for (const r of rows ?? []) if (typeof r?.employer === 'string' && r.employer.trim()) n.set(r.employer.trim(), (n.get(r.employer.trim()) ?? 0) + 1);
  return [...n].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '';
}

/** One board is one (ats, slug), whatever the case of the slug; two companies with the same key are listed with the same board. */
export const boardKey = ({ ats, slug }) => `${ats}\0${String(slug ?? '').trim().toLowerCase()}`;

/** "Acme Internal Job Board (Approval Needed for Use)": roles for the people already there, not open to anyone else. */
export const isInternalBoard = (name) => /\binternal (jobs?|careers?)\b|\bapproval needed\b/i.test(String(name ?? ''));

/** The company a board named `boardName` belongs to: one of `claimants` (they were listed with it), else a known one, else a new one. */
function ownerOf(boardName, claimants, companies, byKey) {
  const name = cleanEmployer(boardName), key = nameKey(name);
  if (!name) return claimants[0]; // the board does not say: the first one listed, a curated company before a discovered one
  // `aka` is what a listed company's board calls it when that is another name ("Fin" on Intercom's)
  const own = claimants.find((c) => key && [c.name, c.aka].some((n) => n && nameKey(n) === key)) ?? claimants.find((c) => sameEmployer(c.name, name));
  const known = own ?? companies.get(name.toLowerCase()) ?? byKey.get(key);
  if (known) return known;
  const like = claimants.find((c) => namesOverlap(c.name, name));
  const fresh = { name, tier: 0, category: like?.category ?? 'other', hq: '', src: 'board', ats: null, slug: null, open: 0 };
  companies.set(name.toLowerCase(), fresh);
  if (key) byKey.set(key, fresh);
  return fresh;
}

/**
 * boards: [{ats, slug, claimants: [company], employer, jobs, open}], one per board (nothing in it when it could not be read); companies: Map of lower-cased name -> company.
 * Changes the companies (a new owner is added; one that was listed with somebody else's board stays, without it) and returns the roles,
 * each with its company's name. A board without roles says nothing about whose it is and changes nothing.
 */
export function creditBoards(boards, companies) {
  const byKey = new Map(), owned = [], roles = [];
  for (const c of companies.values()) { const k = nameKey(c.name); if (k && !byKey.has(k)) byKey.set(k, c); }
  for (const b of boards) {
    if (!b.open) continue;
    const owner = isInternalBoard(b.employer) ? null : ownerOf(b.employer, b.claimants, companies, byKey);
    for (const c of b.claimants) if (c !== owner && c.ats === b.ats && boardKey(c) === boardKey(b)) { c.ats = null; c.slug = null; }
    if (owner) owned.push([owner, b]);
  }
  // after every wrong board is taken away, so a company that loses one and is given another keeps the other
  for (const [owner, b] of owned) {
    if (!owner.ats || owner.ats === 'aggregator') { owner.ats = b.ats; owner.slug = b.slug; }
    owner.open += b.open;
    for (const { employer, ...j } of b.jobs) roles.push({ company: owner.name, ...j });
  }
  return roles;
}
