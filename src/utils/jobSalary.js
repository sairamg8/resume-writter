// Reading the free text of a job's salary ('$150k – $200k', '₹30 LPA', '€60.000') as a number to sort by, for jobQuery.js.
// No React and no path aliases: Node's test runner loads it as it is (tests/unit/job-salary.unit.mjs, job-query.unit.mjs).

const UNIT = '(k|mn|m|lpa|lakhs?|lacs?|l|crores?|cr)';
// A number: digits grouped in thousands by a comma, dot, space or apostrophe ('120,000', '€60.000',
// '120 000 €', "CHF 120'000", the lakh grouping '1,20,000'), maybe with decimals; or digits with one
// decimal point or comma ('65.5', '2,5 LPA').
const SEP = "[.,'’ \\u00a0\\u202f]";
const NUM = `\\d{1,3}(?:${SEP}\\d{2,3})*${SEP}\\d{3}(?!\\d)(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?`;
// A currency by its letters, gross or net: what stands between a number and how often it is paid.
const MONEY = '(?:usd|eur|euros?|gbp|inr|rs|cad|aud|nzd|chf|sgd|hkd|jpy|sek|nok|dkk|kr|pln|zł|gross|net|brutto|netto)';
// Words that may touch the number they belong to: how often it is paid ('£40,000pa', '$45hr'), its currency ('€60kbrutto'), 'DOE'.
const PAID_IN = `(?:p\\.?[amhdw]|pcm|hrs?|hour|doe|ote|${MONEY})`;
const ENDS = `(?=${PAID_IN}?(?![a-z]))`;
// One amount: the number, then its unit. Other letters touching it end it only when the number is long enough to be a salary
// ('85.000PLN'), so '3rd party, $90,000' is 90,000. It never stops inside a number: '£40,000pa' was read as 40, '120000USD' as 12,000.
const AMOUNT = `(${NUM})(?![.,'’]?\\d)\\s*(?:${UNIT}(?:${ENDS}|(?=yr))|${ENDS}|(?<=\\d{4}|\\d[.,'’]\\d{3}))`;
// An amount, then maybe a range's second one ('-', '–', 'to', a currency sign): '$120-150k' writes the unit once, after the
// second number (the first read as 120).
const SALARY = new RegExp(`${AMOUNT}(?:\\s*(?:-|–|—|to)\\s*[^\\d\\s]{0,3}\\s*${AMOUNT})?`, 'i');
const SALARY_UNIT = { k: 1e3, m: 1e6, mn: 1e6, lpa: 1e5, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5, cr: 1e7, crore: 1e7, crores: 1e7 };

/**
 * A number as SALARY matched it. Spaces and apostrophes only group thousands. With both a dot and a
 * comma, the last one is the decimal point ('1.234,5', '1,234.5'); with one of them, it groups
 * thousands when it repeats or has three digits after it ('€60.000', '$120,000'), else it is the
 * decimal point ('65.5k', '2,5 LPA'). Every comma was dropped and every dot kept: '€60.000' read as
 * 60 and '2,5 LPA' as 25 LPA (R5-HUNT2). With a unit after it (`scaled`), a lone dot stays the
 * decimal point, as it always was: '$1.125M' is 1,125,000, not a thousand times that (R5-HUNT2 review).
 */
function amount(text, scaled) {
  const digits = text.replace(/['’\s]/g, '');
  const point = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  if (point < 0) return Number.parseFloat(digits);
  const mark = digits[point];
  const both = digits.includes('.') && digits.includes(',');
  const grouping = !both && (digits.indexOf(mark) !== point
    || (digits.length - point - 1 === 3 && !(scaled && mark === '.')));
  const whole = digits.slice(0, grouping ? digits.length : point).replace(/[.,]/g, '');
  return Number.parseFloat(grouping ? whole : `${whole}.${digits.slice(point + 1)}`);
}

const PER = '(?:p?\\/\\s*|(?:per|an?|each|every|pro|par|im)\\s+)';
// How many times a year a salary is paid, and how that is written: after the amount ('/hr', 'an hour', 'ph', '€/Monat'), or as
// an adverb on either side of it ('Hourly: $45').
const PAY_PERIODS = [
  [1, `${PER}(?:y|yrs?|years?|a|annum|jahr|an)|yr|p\\.?\\s?a`, 'annual(?:ly)?|yearly'],
  // '40 hrs/week' says how long the work is, not what it pays.
  [2080, `${PER}(?:h|hrs?|hours?|std|stunde|heure)|hrs?(?!\\s*${PER}?w(?:ee)?k)|p\\.?\\s?h`, 'hourly'],
  [260, `${PER}(?:d|days?|tag|jour)|p\\.?\\s?d`, 'daily|day(?= rate)'],
  [52, `${PER}(?:w|wk|week|woche)|p\\.?\\s?w`, 'weekly'],
  [26, `${PER}(?:fortnight|(?:two|2) weeks)`, 'bi-?weekly|fortnightly'],
  [24, 'twice a month', 'semi-?monthly'],
  [12, `${PER}(?:m|mon?|mth|month|monat|mois|mån(?:ad)?)|p\\.?\\s?m|pcm`, 'monthly|monatlich'],
].map(([perYear, after, adverb]) => {
  // Only right beside the amount, its currency and the like between them: in '£50,000 p.a. paid monthly' and '$120k - 40 hours per
  // week' it is a yearly salary. The word ends there too: '/ H1B sponsorship', '/ day shift' and '/ M-F' are no periods.
  const between = `(?:\\s|\\p{Sc}|\\(|\\/-|(?:${MONEY}\\.?|in[ -]hand)(?![\\p{L}\\p{N}]))*`;
  const ends = '(?![\\p{L}\\p{N}&]|-(?:\\p{L}|1b)|\\s+shift)';
  return [perYear, new RegExp(`^${between}(?:${after}|${adverb})${ends}`, 'iu'),
    new RegExp(`(?<!\\p{L})(?:${adverb})(?:\\s+(?:rate|pay|wages?|salary|income))*\\s*[:=–-]?${between}$`, 'iu')];
});

/** How many times a year the amount `match` found in `text` is paid; 1 when the words beside it do not say. */
function timesAYear(text, match) {
  const after = text.slice(match.index + match[0].length);
  const before = text.slice(0, match.index);
  return (PAY_PERIODS.find(([, says]) => says.test(after)) ?? PAY_PERIODS.find(([,, said]) => said.test(before)))?.[0] ?? 1;
}

/**
 * The first amount in a salary as the user wrote it, for a year — '$150k – $200k' → 150000, '$120,000' →
 * 120000, '₹30 LPA' → 3000000, '$120-150k' → 120000 (a range's one unit), '$45/hr' → 93600 — or null when it names
 * none ('Competitive'). Pay by the hour or month sorted below every yearly salary. Currencies are not
 * converted: it orders a list, it does not compare offers.
 */
export function salaryValue(text) {
  const words = String(text ?? '').slice(0, 500); // a salary, not a page: some of the patterns are slow on a very long text
  const m = SALARY.exec(words);
  if (!m) return null;
  const scale = SALARY_UNIT[(m[2] || m[4] || '').toLowerCase()];
  const n = amount(m[1], Boolean(scale));
  if (!Number.isFinite(n)) return null;
  return (scale ? n * scale : n * sharedGrouping(m[1], m[3])) * timesAYear(words, m);
}

/**
 * How much a range's bare first number is scaled by the thousands written only on its second:
 * '$90-120,000' is 90,000, '€40-50.000' 40,000, '1-1,500,000' a million. It read as 90, below every
 * real salary (R5-HUNT6-SALARY-RANGE-SHARED-THOUSANDS). The first number takes the second's grouped
 * digits (120,000 → × 1000); 1 when the first is written in full or the scaled amount would pass
 * the second ('90000-120,000' stays 90,000).
 */
function sharedGrouping(first, second) {
  if (!second || !/^\d+$/.test(first)) return 1;
  const top = amount(second, false);
  const lead = second.match(/^\d+/)[0];
  const digits = String(Math.trunc(top)).length - lead.length;
  if (!Number.isFinite(top) || digits <= 0) return 1;
  const factor = 10 ** digits;
  return Number(first) * factor <= top ? factor : 1;
}
