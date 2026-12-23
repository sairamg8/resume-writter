// Whose job board is it (tools/job-map/employers.mjs)? Defect: boards were guessed from a company's name or website and believed, so a
// board another company runs under that name gave its roles to the wrong one, or to several at once. The companies here are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardEmployer, boardKey, cleanEmployer, isInternalBoard, namesOverlap, plainName, sameEmployer } from '../../tools/job-map/employers.mjs';
import { assembleDiscovery, mergeDiscovered, probeCompany, siteLabel } from '../../tools/job-map/discovery.mjs';

test('cleanEmployer: what a board adds to its company\'s name goes, the name stays', () => {
  for (const [raw, name] of [
    ['Fleetwise Jobs', 'Fleetwise'], ['Careers at Tidal', 'Tidal'], ['Rankhacker Careers', 'Rankhacker'], ['Interno Carreiras', 'Interno'], ['Werk Karriere', 'Werk'],
    ['Acme Job Board', 'Acme'], ['Acme - Careers', 'Acme'], ['Zeitig AI (YC S24) Jobs', 'Zeitig AI'], ['Pocketry (YC W26)', 'Pocketry'], ['Cobble Energy`', 'Cobble Energy'], ['  Two   Words ', 'Two Words'],
    ['Acme - AI for Farms', 'Acme'], ['Acme Rescue – Field Leadership', 'Acme Rescue'], ['Acme | Robots', 'Acme'], ['Coca-Coda', 'Coca-Coda'], ['- Acme', '- Acme'],
    ['Clipjob', 'Clipjob'], ['Job&Talente', 'Job&Talente'], ['Greenboard', 'Greenboard'], ['Careers', 'Careers'], ['', ''], [null, ''],
  ]) assert.equal(cleanEmployer(raw), name, String(raw));
});

test('plainName: the letters of a name, however it is spaced or written; a legal form still tells two companies apart', () => {
  for (const [a, b] of [['Back Yard', 'Backyard'], ['Zephyr AI', 'zephyr.ai'], ['Würz', 'WURZ'], ['Shift-Tech', 'shifttech']]) assert.equal(plainName(a), plainName(b), `${a} / ${b}`);
  for (const [a, b] of [['Mesh', 'MESH AG'], ['Acme', 'Acme Inc'], ['!!!', '???']]) assert.notEqual(plainName(a), plainName(b), `${a} / ${b}`);
});

test('sameEmployer: case, accents, punctuation and legal forms do not matter', () => {
  for (const [a, b] of [
    ['Acme', 'ACME, Inc.'], ['Würz GmbH', 'WURZ'], ['Acme Group', 'Acme Holdings'], ['Smith & Sons', 'Smith and Sons Ltd'], ["Miller's", 'Millers'], ['Acme S.A.', 'Acme'],
    ['PayDesk', 'Pay Desk'], ['Søren Łąka', 'Soren Laka'], ['株式会社', '株式会社'],
  ]) assert.equal(sameEmployer(a, b), true, `${a} / ${b}`);
});

test('sameEmployer: the board may add generic words, nothing else', () => {
  for (const b of ['Acme Technologies', 'Acme Bank', 'Acme Group', 'Acme.ai', 'Acme Ireland', 'Acme Financial, Inc']) assert.equal(sameEmployer('Acme', b), true, b);
  for (const [a, b] of [
    ['Avia India', 'Avia'], ['Avia Liquide', 'Avia'], ['TTS', 'Thornfield Trust Services'], ['AFC Ajaccio', 'Ajaccio Systems'], ['Capital Uno', 'capitaluno.com'],
    ['Krypton AG', 'Krypton.com'], ['Agency', 'Meridian'], ['Acme', 'Acme Skis'], ['Acme', 'Acmetrics'], ['Si Bank', 'Si LLC'], ['Acme', ''], ['', ''.padEnd(3, '-')],
  ]) assert.equal(sameEmployer(a, b), false, `${a} / ${b}`);
});

test('namesOverlap: a shorter form of the same name, never one shared everyday word', () => {
  for (const [a, b] of [['Figura AI', 'Figura'], ['Abbo (Ireland)', 'Abbo'], ['Vasto Data', 'Vasto'], ['Dowe Egbert', 'JACOB DOWE EGBERT'], ['Metal International', 'Metal']]) assert.equal(namesOverlap(a, b), true, `${a} / ${b}`);
  for (const [a, b] of [['Avia India', 'Avia'], ['AFC Ajaccio', 'Ajaccio Systems'], ['Si Bank', 'Si LLC'], ['Agency', 'Meridian'], ['', '']]) assert.equal(namesOverlap(a, b), false, `${a} / ${b}`);
});

test('boardEmployer: the name most rows carry, or none', () => {
  assert.equal(boardEmployer([{ employer: 'A' }, { employer: 'B ' }, { employer: 'B' }, {}]), 'B');
  assert.equal(boardEmployer([{}, { employer: '' }, { employer: null }]), '');
  assert.equal(boardEmployer(undefined), '');
});

test('isInternalBoard and boardKey', () => {
  assert.equal(isInternalBoard('Z - Acme Internal Job Board (Approval Needed for Use)'), true);
  assert.equal(isInternalBoard('Acme International Jobs'), false);
  assert.equal(isInternalBoard(undefined), false);
  assert.equal(boardKey({ ats: 'lever', slug: ' Acme ' }), boardKey({ ats: 'lever', slug: 'acme' }));
  assert.notEqual(boardKey({ ats: 'lever', slug: 'acme' }), boardKey({ ats: 'ashby', slug: 'acme' }));
});

// ---------------------------------------------------------------- the same guess when discovery makes it

test('siteLabel: the registered part of a website, not its first host label', () => {
  for (const [site, label] of [
    ['https://new.acme.com/en', 'acme'], ['https://corp.sheseido.com', 'sheseido'], ['https://acme.co.uk', 'acme'], ['https://www.acme.com.br/', 'acme'], ['https://careers.acme.co.jp', 'acme'], ['http://www.acme.de', 'acme'],
    ['https://acme.com', 'acme'], ['https://www.or.at', 'or'], ['https://acme.notion.site/', 'acme'], ['https://acme.bank.in', 'acme'], ['acme', ''], ['', ''], [undefined, ''], ['http://127.0.0.1/', ''], ['http://localhost/', ''],
  ]) assert.equal(siteLabel(site), label, String(site));
});

/** Job platforms that answer from {slug: rows}; what is asked is noted. */
const platforms = (greenhouse, lever = {}) => {
  const asked = [];
  const of = (name, all) => ({ list: async (slug) => { asked.push(`${name}/${slug}`); if (all[slug] === 'down') throw new Error('429'); return all[slug] ?? null; } });
  return { boards: { greenhouse: of('greenhouse', greenhouse), lever: of('lever', lever) }, asked };
};
const META = { category: 'startup', hq: 'us', src: 'yc', website: 'https://agency.example', size: 12 };

test('probeCompany: the first board that is the company\'s own, or does not say, is taken with what is known of it', async () => {
  const p = platforms({ acme: [{ employer: 'Acme Inc' }] });
  assert.deepEqual(await probeCompany('Acme', ['acme'], META, p.boards), { board: { name: 'Acme', tier: 0, ats: 'greenhouse', slug: 'acme', ...META }, others: [] });
  assert.deepEqual(p.asked, ['greenhouse/acme'], 'and nothing more is asked');
  assert.equal((await probeCompany('Acme Two', [], META, platforms({ acmetwo: [{}] }).boards)).board.slug, 'acmetwo');
});

test('probeCompany: a board that names another company is recorded under that name, without the guessed company\'s details', async () => {
  const r = await probeCompany('Agency', [], META, platforms({ agency: [{ employer: 'Meridian Jobs' }] }).boards);
  assert.deepEqual(r, { board: null, others: [{ name: 'Meridian', ats: 'greenhouse', slug: 'agency', src: 'yc' }] });
  const near = await probeCompany('Figura AI', ['figura'], META, platforms({ figura: [{ employer: 'Figura' }] }).boards);
  assert.deepEqual(near.others, [{ name: 'Figura', ats: 'greenhouse', slug: 'figura', src: 'yc', category: 'startup' }], 'a shorter form of the name keeps its category');
});

test('probeCompany: the search goes on past another company\'s board, an internal one, an empty one and one that fails', async () => {
  const p = platforms({ agency: [{ employer: 'Meridian' }], 'the-agency': 'down', theagency: [{ employer: 'X Internal Job Board (Approval Needed for Use)' }] }, { agency: [], 'the-agency': [{ employer: 'The Agency' }] });
  const r = await probeCompany('The Agency', ['agency'], META, p.boards);
  assert.deepEqual([r.board.ats, r.board.slug, r.others.length], ['lever', 'the-agency', 1]);
  assert.deepEqual(await probeCompany('Nobody', ['', 'x'], META, platforms({}).boards), { board: null, others: [] });
});

test('mergeDiscovered: a stored company whose board is another\'s becomes that company, with none of the old details', () => {
  const stored = [{ name: 'Agency', tier: 0, ats: 'greenhouse', slug: 'agency', ...META }, { name: 'Acme', tier: 0, ats: 'lever', slug: 'acme', ...META }];
  const r = mergeDiscovered(stored, { boards: [{ name: 'Meridian', ats: 'greenhouse', slug: 'agency', src: 'yc' }, { name: 'Acme Inc', ats: 'lever', slug: 'acme', src: 'yc' }, { name: 'Newfound', ats: 'lever', slug: 'n', src: 'yc' }] });
  assert.deepEqual(r.companies[0], { name: 'Meridian', ats: 'greenhouse', slug: 'agency', src: 'yc', tier: 0, category: 'other', hq: '' });
  assert.deepEqual([r.companies[1].name, r.companies[1].website, r.companies[1].category], ['Acme Inc', META.website, 'startup'], 'a new spelling of the same name keeps them');
  assert.deepEqual(r.companies[2], { name: 'Newfound', ats: 'lever', slug: 'n', src: 'yc', tier: 0, category: 'other', hq: '' });
});

test('assembleDiscovery: the guessed company goes to the unresolved list, its board to the company it names', () => {
  const stats = { ycHiring: 1495, wikipediaRows: 439, wikidataTotal: 4678, wikidataCountries: 27, aggregatorRows: 2614 };
  const previous = { discovered: [{ name: 'Agency', tier: 0, ats: 'greenhouse', slug: 'agency', ...META }], unresolved: [], aggJobs: [] };
  const out = assembleDiscovery({ previous, found: { boards: [{ name: 'Meridian', ats: 'greenhouse', slug: 'agency', src: 'yc' }], aggregators: [], unresolved: [{ name: 'Agency', tier: 0, ...META }], aggJobs: [] }, stats });
  assert.deepEqual(out.discovered.map((e) => e.name), ['Meridian']);
  assert.deepEqual(out.unresolved.map((e) => e.name), ['Agency']);
});
