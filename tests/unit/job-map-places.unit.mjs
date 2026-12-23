// Which country a Job Map role is in (tools/job-map/places.mjs): place names count only as whole words, a town with a
// state or province code is read with it, a country code works in any case, and a posting that names several places
// goes to the first of them in the fixed country order. Every line below is a location format real job boards use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countryOf, isoOf, EUROPE } from '../../tools/job-map/places.mjs';
import * as lib from '../../tools/job-map/lib.mjs';

const check = (table) => { for (const [text, code] of Object.entries(table)) assert.equal(countryOf(text), code, text); };

test('countryOf: a lower-case country code after the town is a country, not a US state', () => {
  check({ 'Berlin, de': 'DE', 'Ludwigshafen, de': 'DE', 'Mississauga, ca': 'CA', 'Padur, in': 'IN', 'Medellín, co': 'CO', 'Cikarang Selatan, id': 'ID', 'Córdoba, ar': 'AR', 'Tunis, tn': 'TN', 'Callao, pe': 'PE', 'Schelle, be': 'BE', 'Fresno, us': 'US', 'Leeds, uk': 'GB' });
});

test('countryOf: a place name inside another word or name does not count', () => {
  check({
    'Sydney, New South Wales': 'AU', 'New South Wales': 'AU', 'Bucharest, Romania': 'RO', Romania: 'RO', 'Indianapolis, IN': 'US', Indiana: 'US',
    'Romeoville, IL': 'US', 'Roseville, CA': 'US', 'Porto Alegre': 'BR', 'Porto Seguro, Bahia': 'BR', 'Santa Fe, New Mexico': 'US', 'US-CA-Dublin': 'US',
    'Lake Zurich, IL': 'US', 'Hitachinaka, jp': 'JP', 'Grimbergen, be': 'BE', 'Bergen op Zoom': 'NL', 'Manchester, New Hampshire': 'US',
  });
  // the real places those names hide are still found
  check({ 'Cardiff, Wales': 'GB', Roma: 'IT', Mumbai: 'IN', Porto: 'PT', 'Mexico City': 'MX', Dublin: 'IE', Zurich: 'CH', Bergen: 'NO' });
});

test('countryOf: a US state in full or as an upper-case code is the US', () => {
  check({
    'Milpitas, California': 'US', 'McLean, Virginia': 'US', Ohio: 'US', 'Virtual - Texas': 'US', 'Wilmington, DE': 'US', 'San Jose, CA': 'US', 'Cambridge, MA': 'US', 'Dublin, OH': 'US',
    'Paris, TX': 'US', 'Vancouver, WA': 'US', 'Long Beach CA': 'US', 'IL Chicago': 'US', 'US > Arizona > Phoenix': 'US', 'Washington, D.C.': 'US', 'San Francisco (CA), Denver (CO), New York (NY)': 'US',
    'Atlanta, Georgia': 'US', 'Remote - Georgia': 'US', 'Ontario, CA': 'US', 'Jamaica, NY': 'US', 'Lebanon, OH': 'US',
  });
});

test('countryOf: a code that is the town\'s own country or province is not a US state', () => {
  check({ 'Berlin, DE': 'DE', 'Hyderabad, IN': 'IN', 'Toronto, CA': 'CA', 'Bogotá, CO': 'CO', 'IL - Tel Aviv': 'IL', 'CA - Toronto': 'CA', 'München (DE)': 'DE', 'Perth, WA': 'AU', 'Bern, BE': 'CH', 'Amsterdam, NL': 'NL' });
  check({ 'Toronto, ON, CA': 'CA', 'London, ON': 'CA', 'London, Ontario, CA': 'CA', 'Winnipeg, MB': 'CA', 'Gatineau, Quebec': 'CA', 'Tbilisi, Georgia': 'GE' });
});

test('countryOf: a country is read in its own language, with or without accents', () => {
  check({ Nederland: 'NL', Schweiz: 'CH', Suisse: 'CH', 'Österreich': 'AT', 'Türkiye': 'TR', Deutschland: 'DE', 'España': 'ES', 'Belfast, Northern Ireland': 'GB', 'Den Haag, Zuid-Holland, Nederland': 'NL', 'London, United Kingdom': 'GB' });
});

test('countryOf: a region or a town with no country beside it', () => {
  check({
    'Parsdorf, Bavaria': 'DE', 'München, Bayern': 'DE', 'Köln, Nordrhein-Westfalen': 'DE', 'Heemstede, Noord-Holland': 'NL', 'Palaiseau, Île-de-France': 'FR', 'Birr, Aargau': 'CH', 'Root, Lucerne': 'CH',
    Bern: 'CH', Lausanne: 'CH', Baden: 'CH', Opfikon: 'CH', Nyon: 'CH', Lucerne: 'CH', 'Zürich': 'CH', Karlsruhe: 'DE', Mannheim: 'DE', Bremen: 'DE', Aachen: 'DE', Dortmund: 'DE',
    Rennes: 'FR', Strasbourg: 'FR', Breda: 'NL', Leiden: 'NL', "'s-Hertogenbosch": 'NL', 'Croydon Office': 'GB',
  });
  assert.equal(countryOf('Cambridge'), 'OTHER', 'a town in two countries is not guessed');
});

test('countryOf: the small towns of a feed that names no country', () => {
  check({
    Lampertheim: 'DE', // "perth" inside it once made it Australian
    Perth: 'AU', Ebersberg: 'DE', Erkrath: 'DE', 'Föhren': 'DE', 'Weßling': 'DE', 'Wyk auf Föhr': 'DE', 'Bad Wörishofen': 'DE', 'Hückelhoven': 'DE', 'Marbach am Neckar': 'DE',
    Aesch: 'CH', 'Büren an der Aare': 'CH', 'Wängi': 'CH', Klundert: 'NL', Denekamp: 'NL', 'Châteaubriant': 'FR', "Berre-l'Étang": 'FR',
  });
  // a name that two countries share, or that is no place at all, stays unknown: the feed decides what to do with it
  check({ Halle: 'OTHER', Emmen: 'OTHER', Cham: 'OTHER', Laufenburg: 'OTHER', 'Welcome Building': 'OTHER' });
});

test('countryOf: British and Italian towns a board lists on their own, not the towns elsewhere that share the name', () => {
  check({ Chester: 'GB', 'Stonehouse, Gloucester': 'GB', 'Ross-on-Wye': 'GB', Plymouth: 'GB', Grassobbio: 'IT', 'Reggio Emilia': 'IT', Venezia: 'IT' });
  check({ 'Chester, PA': 'US', 'West Chester': 'OTHER', 'Plymouth, MN': 'US', 'Plymouth Meeting': 'OTHER', 'New Plymouth, nz': 'NZ', 'Peterborough, ON': 'CA', 'Taunton, MA': 'US' });
  check({ 'Valencia, CA': 'US', 'Valencia, Spain': 'ES', 'Málaga, MA': 'ES' });
});

test('countryOf: a code between slashes is a state of the country named after it', () => {
  check({ 'Aracaju / SE / Brazil': 'BR', 'Vitoria / ES / Brazil': 'BR', 'Mexico City / CDMX / Mexico; Salvador / BA / Brazil': 'BR', 'Paris / London': 'GB' });
});

test('countryOf: codes before a dash or in brackets', () => {
  check({ 'NL-Delft': 'NL', 'IT-Florence Lavagnini': 'IT', 'Ancarano (IT)': 'IT', 'Rennes (FR)': 'FR', 'KOHO (CAN)': 'CA', 'GB-London': 'GB', 'UK-Remote': 'GB' });
});

test('countryOf: several places, the fixed order decides and the US comes last', () => {
  check({ 'San Francisco, CA; Toronto, ON': 'CA', 'San Francisco, CA | London': 'GB', 'Remote (United States | Canada)': 'CA', 'Poland OR Romania': 'PL', 'Bogota D.C. / DC / Colombia': 'CO', 'Austin, TX or Remote': 'US', 'Berlin; Bengaluru': 'IN' });
});

test('countryOf: no country named gives EUROPE, REMOTE or OTHER', () => {
  check({ Europe: 'EUROPE', 'Remote - EMEA': 'EUROPE', 'Remote (EU)': 'EUROPE', Remote: 'REMOTE', Anywhere: 'REMOTE', Hybrid: 'OTHER', '3 Locations': 'OTHER', '': 'OTHER', 'Europe or US': 'US' });
  assert.equal(countryOf(), 'OTHER');
  assert.equal(countryOf(null), 'OTHER');
});

test('isoOf: a board\'s own country value, as a code in any case or as a name', () => {
  const table = { us: 'US', DE: 'DE', uk: 'GB', UK: 'GB', 'United States': 'US', USA: 'US', 'United States of America': 'US', 'Czech Republic': 'CZ', 'France, Metropolitan': 'FR', Korea: 'KR', 'Ivory Coast': 'CI', 'Hong Kong': 'HK', hk: 'HK', Georgia: 'GE', ' India ': 'IN' };
  for (const [value, code] of Object.entries(table)) assert.equal(isoOf(value), code, value);
  for (const value of ['', null, undefined, 'European Union', 'zz', 'N/A']) assert.equal(isoOf(value), '', String(value));
});

test('lib.mjs still gives countryOf and EUROPE to the scripts that import them from there', () => {
  assert.equal(lib.countryOf, countryOf);
  assert.equal(lib.isoOf, isoOf);
  assert.equal(lib.EUROPE, EUROPE);
  assert.ok(EUROPE.has('DE') && EUROPE.has('SK') && !EUROPE.has('US'));
});
