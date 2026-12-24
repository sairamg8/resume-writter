// A résumé read from text (R2-148): what a PDF, a Word file, a Markdown or a plain-text résumé says,
// as lines (importFile.js gets them out of the file), turned into a résumé of the app's. It is a
// best-effort read — a page of text does not say which line is a company and which a job title — so
// the rule is that nothing is lost: the name, the job title, the contacts and the summary go to the
// header; each known heading (the app's own titles and every alias the ATS check knows) starts a
// section of its type, whose entries are found by their dates; any other heading starts a custom
// section; and every line the reading cannot place lands in a custom section, as text to review.
//
// Pure: no DOM, no file reading, relative imports only, so Node's test runner loads it as it is.
import { newId } from './ids.js';
import { BASE_COVER_LETTER } from './defaultDataContent.js';
import { SECTION_TYPE_DEFAULTS } from './defaultDataSectionTypes.js';
import { getStarterSettings } from './starterSettings.js';
import { DATA_VERSION } from './dataVersion.js';
import { ATS_STANDARD_SECTIONS } from './atsChecker.js';
import { contactHref } from './contacts.js';

// ── Headings ─────────────────────────────────────────────────────────────────

/** A heading's letters alone, lower case, "&" read as "and": "WORK  EXPERIENCE:" → "workexperience". */
const headingKey = (text) => String(text).toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');

/**
 * The headings the import knows, by their key: the ATS check's aliases for each type, the title
 * each section type gets in the editor, and the common others. `summary` and `contact` are the
 * header's; publications and references keep their heading in a custom section.
 */
const HEADING_TYPES = (() => {
  const map = new Map();
  const add = (type, titles) => titles.forEach((t) => { if (!map.has(headingKey(t))) map.set(headingKey(t), type); });
  for (const [type, { canonical, aliases }] of Object.entries(ATS_STANDARD_SECTIONS)) {
    add(SECTION_TYPE_DEFAULTS[type] ? type : 'custom', [canonical, ...aliases]);
  }
  // References keep their heading in a custom section: the import cannot tell a referee's lines apart.
  for (const [type, make] of Object.entries(SECTION_TYPE_DEFAULTS)) if (type !== 'custom' && type !== 'references') add(type, [make('x').title]);
  add('summary', ['Summary', 'Professional Summary', 'Profile', 'Professional Profile', 'About', 'About Me', 'Objective',
    'Career Objective', 'Career Summary', 'Executive Summary', 'Personal Statement', 'Overview', 'Personal Profile']);
  add('contact', ['Contact', 'Contacts', 'Contact Information', 'Contact Info', 'Contact Details', 'Personal Details', 'Personal Information']);
  add('experience', ['Employment', 'Professional Background', 'Internships', 'Internship Experience', 'Work', 'Experiences', 'Professional History']);
  add('education', ['Education and Training', 'Academic Qualifications', 'Educational Qualifications']);
  // More English headings people use, the singular too ("Academic Qualification"): a heading the import did not know began a
  // custom section, and the school's or the job's entries under it were no education or experience. Not "Notable Projects":
  // a label inside an entry (tests/unit/r5-hunt11-titlecase-unknown-heading) is no section.
  add('education', ['Academic Qualification', 'Educational Qualification', 'Qualifications', 'Qualification', 'Education Qualification', 'Education Qualifications',
    'Education Details', 'Educational Details', 'Academic Details', 'Academic Credentials', 'Education and Qualifications', 'Education History', 'Academics']);
  add('experience', ['Employment Experience', 'Job Experience', 'Career Experience', 'Related Experience', 'Relevant Work Experience', 'Practical Experience',
    'Industry Experience', 'Professional Employment', 'Employment Record', 'Work Background', 'Work Experience and Internships', 'Professional Work Experience']);
  add('skills', ['Skill Set', 'Skillset', 'Core Skills', 'Tech Stack', 'Technologies', 'Tools', 'Tools and Technologies', 'Expertise', 'Technical Expertise',
    'Professional Skills', 'Key Competencies', 'Core Competency', 'Technical Competencies', 'Technical Summary', 'Skills Summary', 'Skills and Abilities', 'Skills and Expertise',
    'Computer Skills', 'IT Skills', 'Software Skills', 'Soft Skills', 'Hard Skills', 'Relevant Skills', 'Additional Skills', 'Other Skills']);
  add('projects', ['Project Experience', 'Side Projects', 'Open Source Projects', 'Open Source Contributions']);
  add('awards', ['Honours', 'Honours and Awards', 'Awards and Honours', 'Awards and Achievements', 'Achievements and Awards', 'Awards and Recognition', 'Accomplishments', 'Scholarships and Awards']);
  add('languages', ['Language']);
  add('certifications', ['Certification', 'Licenses', 'Licenses and Certificates', 'Certificates and Licenses', 'Training and Certifications', 'Courses and Certifications', 'Certifications and Training']);
  add('volunteering', ['Volunteer', 'Volunteer Work', 'Volunteering and Leadership', 'Volunteering Experience', 'Volunteer Activities', 'Community Work']);
  add('interests', ['Hobbies', 'Hobbies and Interests', 'Personal Interests', 'Interests and Hobbies']);
  add('custom', ['References', 'Referees', 'Publications']);
  return map;
})();

/** The section type a heading names, or null for one the import does not know. */
export function headingType(text) {
  return HEADING_TYPES.get(headingKey(text)) ?? null;
}

// ── Lines ────────────────────────────────────────────────────────────────────

/** A list item's mark at the start of a line: •, -, *, 1., a), iv. … */
const BULLET = /^\s*(?:[•◦▪▫▸►‣⁃●○■□✓✔➢➤*+\-–—]|\(?\d{1,2}[.)]|\(?[a-z][.)]|\(?[ivx]{1,4}[.)])\s+/i;
const NUMBERED = /^\s*\(?(?:\d{1,2}|[a-z]|[ivx]{1,4})[.)]\s+/i;
/** A line of dashes, equals or underscores under a heading (the ATS text's rule). */
const RULE = /^\s*[-=_─━—–]{3,}\s*$/;

const clean = (s) => String(s ?? '').replace(/[   ]/g, ' ').replace(/[​­]/g, '').replace(/[^\S\t\n]+/g, ' ').replace(/ *\t[\t ]*/g, '\t').trim();

/** A line that starts at a tab, has no other, and has a character that is no white space after it (not /^\t[^\t]*\S[^\t]*$/, which tried every split of a long line). */
const startsAtTab = (text) => text[0] === '\t' && text.indexOf('\t', 1) === -1 && /\S/.test(text);

/** How far a list item is indented, in columns (a tab four): a nested item's is more than its parent's. */
const indentOf = (text) => {
  const lead = /^[ \t]*/.exec(String(text ?? ''))[0];
  return BULLET.test(String(text ?? '')) ? lead.replace(/\t/g, '    ').length : 0;
};

/**
 * Lines as the parser reads them: `{ text, hint, depth }`. `hint` is what the file itself says a line
 * is, where it says so — 'name', 'heading' (a Word Heading style, a Markdown ##) or 'entry' (###).
 * `depth`: a list item's nesting, where the file says it (Markdown's and a text file's indent, Word's
 * list level), 0 else — clean() takes the indent off (R4-LO-02).
 */
function toLines(input) {
  const raw = Array.isArray(input) ? input : String(input ?? '').split(/\r\n|\r|\n/);
  return raw.flatMap((l) => {
    // Its links (a Markdown, Word or PDF line's, R4-LO-05) go with each of its lines: richText finds each by its text.
    // A line after a break that starts at a tab with nothing before it is set at the right tab stop, as
    // Word's entry header sets a location under its date ("⇥ Porto"): at the line's end, hint 'end'.
    // Only under a first line set with a tab (a title and its date), and a place's words, not a school's,
    // a degree's or a role's (an indented "⇥University of Porto" is a second field).
    if (l && typeof l === 'object') {
      const lines = String(l.text ?? '').split('\n');
      const atEnd = (text) => lines[0].includes('\t') && startsAtTab(text) && ![SCHOOL, DEGREE, ROLE].some((re) => re.test(text));
      return lines.map((text, i) => ({
        text: clean(text), hint: i ? (atEnd(text) ? 'end' : undefined) : l.hint, depth: i ? 0 : (l.depth || 0), ...(l.links?.length ? { links: l.links } : {}),
        ...(l.fields && !i ? { fields: l.fields } : {}),
        ...(l.loose && !i ? { loose: true } : {}),
      }));
    }
    return [{ text: clean(l), depth: indentOf(l) }];
  });
}

/** An address as a résumé prints it, to tell a link's label from its address: "https://www.x.com/" → "x.com". */
const bareAddress = (s) => {
  const bare = String(s).trim().toLowerCase().replace(/^(?:mailto:|tel:)/, '').replace(/^https?:\/\//, '').replace(/^www\./, '');
  // The slashes at the end, by index: /\/+$/ tried a long run of slashes again from each of them when a letter followed it.
  let end = bare.length;
  while (end > 0 && bare.charCodeAt(end - 1) === 47) end -= 1;
  return bare.slice(0, end);
};

/**
 * A link as its label and, where the label does not show it, the address it goes to: ["My profile",
 * "https://linkedin.com/in/pat"]; ["pat@example.com"] for a mailto: link that prints its address. A
 * link that goes nowhere a résumé can (a page anchor) is its label alone.
 */
function linkParts(label, href) {
  const text = String(label ?? '').trim();
  const to = String(href ?? '').trim();
  if (!/^(?:https?:\/\/|mailto:|tel:)\S+$/i.test(to) && !WEB.test(to)) return [text || to];
  // Always with its scheme, as the PDF follows it: "(linkedin.com/in/pat)" is not told apart from
  // a project's "(Next.js)" by the readers of linkText's form (LINKED).
  if (!/^[a-z]+:/i.test(to)) return linkParts(text, `https://${to}`);
  if (!text) return [to];
  if (bareAddress(text) === bareAddress(to)) return [text];
  // A phone is its text when the link dials the digits it shows, or is the link the app's exports write
  // for it: "+1 555 010 0000 / +1 555 010 0001" → tel:+15550100000, "+44 (0) 20 7946 0958" →
  // tel:+442079460958. Before, those came back as the link's bare digits — the typed text, its second
  // number and its format lost (R5-HUNT12-REVIEW-IMPORT-PHONE-OWN-TEL-LINK).
  if (/^tel:/i.test(to) && (text.replace(/\D/g, '') === to.replace(/\D/g, '') || contactHref('phone', { phone: text }) === to)) return [text];
  return [text, to];
}

/**
 * A link's text as the parser reads it: "LinkedIn (https://linkedin.com/in/pat)" — the header reads
 * the address in brackets as the contact (takeContacts), an entry as its URL. A PDF's and a Word
 * file's links come this way too (importFile.js). Before, only the label was kept: a contact shown as
 * "My profile" was dropped as a bare label, its address nowhere (R4-IMP-02, R4-IMP-10).
 */
export function linkText(label, href) {
  const [text, to] = linkParts(label, href);
  return to ? `${text} (${to})` : text;
}

// ── Markdown's inline marks, read in one pass over a line ───────────────────────
// Each of these was a regex that tried every "[", "*", "_" or "~~" of a line again to the line's end when it had
// no partner: a pasted run of 20 000 of them took half a second, 100 000 twelve (time squared). Every one reads
// the same text the same way, with each position looked at once (typing-freeze 7b).

const HAS_LINE_END = /[\n\r\u2028\u2029]/; // never global: a global one keeps its place between calls, and a later call read from there
const isLineEnd = (c) => c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029';
const isSpace = (c) => c !== undefined && /\s/.test(c);

/**
 * A search that only moves forward, asked again and again: `find(from)` is the first place at or after `from`,
 * and an answer holds for every later `from` up to it, so a run of misses is read once.
 */
function forwardSearch(find) {
  let lo = 0;
  let hit = -2; // -2: nothing asked yet; -1: nothing from `lo` on
  return (from) => {
    if (hit !== -2 && from >= lo && (hit === -1 || from <= hit)) return hit;
    lo = from;
    hit = find(from);
    return hit;
  };
}

/**
 * For each index of `text`, where the first "]" that no backslash escapes is (a backslash takes the next character
 * with it, but not a line end), or -1: where (?:\\.|[^\]\\])* ends.
 */
function bracketEnds(text) {
  const ends = new Int32Array(text.length + 2).fill(-1);
  for (let i = text.length - 1; i >= 0; i -= 1) {
    const c = text[i];
    if (c === ']') ends[i] = i;
    else if (c === '\\') ends[i] = i + 1 < text.length && !isLineEnd(text[i + 1]) ? ends[i + 2] : -1;
    else ends[i] = ends[i + 1];
  }
  return ends;
}

/** `text` with each image, "![alt](url)", as its alt text: /!\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, replaced by "$1". */
function imagesOff(text) {
  if (!text.includes('![')) return text;
  const ends = bracketEnds(text);
  const lastParen = text.lastIndexOf(')');
  let out = '';
  let from = 0; // text before it is in `out`
  let next = 0; // where to look for the next "!["
  for (let at = text.indexOf('![', next); at !== -1; at = text.indexOf('![', next)) {
    const close = ends[at + 2];
    const end = close >= 0 && text[close + 1] === '(' && lastParen >= close + 2 ? text.indexOf(')', close + 2) : -1;
    if (end === -1) { next = at + 1; continue; }
    out += text.slice(from, at) + text.slice(at + 2, close);
    from = next = end + 1;
  }
  return out + text.slice(from);
}

/**
 * `text` with each link, "[label](url "title")", replaced by `replace(label, url)`: the pattern
 * /\[((?:\\.|\[(?:\\.|[^\]\\])*\]|[^\]\\[])*)\]\(([^)\s]*)[^)]*\)/g. A label holds escapes, pairs of brackets
 * and other characters but "[", "]" and "\"; where one scan of a label meets another's, they end alike, so it
 * is read from each place once.
 */
function linksReplace(text, replace) {
  if (!text.includes('](')) return text;
  const ends = bracketEnds(text);
  const lastParen = text.lastIndexOf(')');
  const labelEnd = new Int32Array(text.length + 2).fill(-2); // from an item's start: the "]" ending the label, -1 for none
  const readLabel = (start) => {
    const path = [];
    let pos = start;
    let end;
    for (;;) {
      if (labelEnd[pos] !== -2) { end = labelEnd[pos]; break; }
      path.push(pos);
      const c = text[pos];
      if (c === ']') { end = pos; break; }
      if (c === undefined) { end = -1; break; }
      if (c === '\\') {
        if (pos + 1 < text.length && !isLineEnd(text[pos + 1])) pos += 2;
        else { end = -1; break; }
      } else if (c === '[') {
        if (ends[pos + 1] < 0) { end = -1; break; }
        pos = ends[pos + 1] + 1;
      } else pos += 1;
    }
    for (const at of path) labelEnd[at] = end;
    return end;
  };
  let out = '';
  let from = 0;
  let next = 0;
  for (let at = text.indexOf('[', next); at !== -1; at = text.indexOf('[', next)) {
    const close = readLabel(at + 1);
    if (close < 0 || text[close + 1] !== '(' || lastParen < close + 2) { next = at + 1; continue; }
    let hrefEnd = close + 2;
    while (hrefEnd < text.length && text[hrefEnd] !== ')' && !isSpace(text[hrefEnd])) hrefEnd += 1;
    const end = text.indexOf(')', hrefEnd);
    out += text.slice(from, at) + replace(text.slice(at + 1, close), text.slice(close + 2, hrefEnd));
    from = next = end + 1;
  }
  return out + text.slice(from);
}

/** `text` with each "<https://…>" or "<mailto:…>" replaced by `replace(address)`: /<((?:https?:\/\/|mailto:)[^>]+)>/g. */
function anglesReplace(text, replace) {
  const scheme = /https?:\/\/|mailto:/y;
  const lastGt = text.lastIndexOf('>');
  let out = '';
  let from = 0;
  let next = 0;
  for (let at = text.indexOf('<', next); at !== -1; at = text.indexOf('<', next)) {
    scheme.lastIndex = at + 1;
    const found = scheme.exec(text);
    const body = found ? at + 1 + found[0].length : -1; // the address's first character after its scheme
    if (!found || body >= text.length || text[body] === '>') { next = at + 1; continue; }
    if (lastGt <= body) break; // no ">" ahead for this one or any later
    const end = text.indexOf('>', body + 1);
    out += text.slice(from, at) + replace(text.slice(at + 1, end));
    from = next = end + 1;
  }
  return out + text.slice(from);
}

/**
 * `text` with each emphasised run's marks off: `marker`, the run, `marker`, replaced by the run. The run starts
 * where its first character is no space, and is as short as it can be, ending at the first `marker` that
 * `closes` accepts. `opens(c)`: whether the character before the opening mark may stand there (the text's start
 * may too); it is kept; null where none is wanted. This is what
 *   /(^|[^\w*\\])\*(?!\s)(.+?)(?<![\s\\])\*(?![\w*])/g (italic with *), the same with _, and
 *   /~~(?!\s)(.+?)(?<![\s\\])~~/g (strike-through)
 * did, and each tried every opening mark that had no closing one against the rest of the line again.
 */
function emphasisOff(text, marker, opens, closes) {
  if (!text.includes(marker)) return text;
  const closer = forwardSearch((from) => {
    let hit = text.indexOf(marker, from);
    while (hit !== -1 && !closes(text[hit - 1], text[hit + marker.length])) hit = text.indexOf(marker, hit + 1);
    return hit;
  });
  const lineEnd = forwardSearch((from) => { for (let i = from; i < text.length; i += 1) if (isLineEnd(text[i])) return i; return -1; });
  const hasLineEnd = HAS_LINE_END.test(text);
  let out = '';
  let from = 0;
  let matched = 0; // where the last run ended
  let next = 0;
  for (let at = text.indexOf(marker, next); at !== -1; at = text.indexOf(marker, next)) {
    next = at + 1;
    // The character before the opening mark is part of the match, so it comes after the last run; with none
    // wanted (`opens` null) the mark itself does.
    if (opens ? at > 0 && (at - 1 < matched || !opens(text[at - 1])) : at < matched) continue;
    const start = at + marker.length;
    if (start >= text.length || isSpace(text[start])) continue;
    const end = closer(start + 1);
    if (end === -1) break; // no closing mark ahead for this opening mark or any later one
    if (hasLineEnd) { const stop = lineEnd(start); if (stop !== -1 && stop < end) continue; }
    out += text.slice(from, at) + text.slice(start, end);
    from = matched = next = end + marker.length;
  }
  return out + text.slice(from);
}

/**
 * Markdown's inline marks off: bold and italics, links to their text (linkText; `as` 'label' the
 * label alone; an array, the label, each address pushed to it — an entry's title line gives them as
 * fields of their own at its end), escapes, inline code. `found`: each link's label and address pushed
 * to it, for the rich text to link (richText).
 */
function unmark(text, as, found) {
  // A link's address is no text to format: kept aside, as written, from the passes over the rest (R5-IMP-01).
  const kept = [];
  const keep = (address) => `\uE001${kept.push(address) - 1}\uE001`;
  const withLinks = linksReplace(imagesOff(String(text)), (label, href) => {
    // A label may hold escaped brackets ("\[draft\]", the export's) and a pair of its own ("[v2]").
    if (as === 'label') return label || keep(href);
    const [t, to] = linkParts(label, href);
    if (found) {
      const url = to || linkParts('', href)[0];
      // Its label as the line prints it, its marks off too: "[**Bold**](url)" is found as "Bold" (R4-SW-I-04).
      if (/^(?:https?:|mailto:|tel:)/i.test(url)) found.push({ label: inlineOff(t), url });
    }
    if (!to) return t;
    if (Array.isArray(as)) { as.push(to); return t; }
    return `${t} (${keep(to)})`;
  });
  const marked = inlineOff(anglesReplace(withLinks, keep), kept);
  // A closing run of two spaces or more (a Markdown line break) goes; one space stays. (/ {2,}$/ read each
  // space of a long run again to its end: time squared.)
  let end = marked.length;
  while (end > 0 && marked[end - 1] === ' ') end -= 1;
  return marked.length - end >= 2 ? marked.slice(0, end) : marked;
}
/**
 * An address written out in Markdown text: "https://x.com/_a_/b", "www.…", "mailto:…". It ends before
 * a closing emphasis mark or an escape ("**https://x.com**", the export's "https://x.com/\\_a\\_"), and
 * never takes in an address already kept aside (unmark), nor a backtick: an address in a code span
 * ("`https://x.com/a`") leaves both its backticks to the code pass, which takes them off (R5-IMP-01).
 */
const MD_ADDRESS = /\b(?:https?:\/\/|mailto:|www\.)[^\s<>()"`\uE001]*[^\s<>()"`.,;:!?'’*_\\\uE001]/gi;
/**
 * Inline code, bold, italics and strike-through, and backslash escapes off a run of Markdown text. An address in it is
 * kept as written: "https://x.com/_foo_" is not "https://x.com/foo" (R5-IMP-01). `kept`: addresses
 * unmark set aside, each written in the text as its index between two U+E001s (a private-use
 * character, never a résumé's), put back here.
 */
const noSpaceOrEscape = (c) => !isSpace(c) && c !== '\\';
const inlineOff = (text, kept = []) => {
  const noCode = String(text)
    .replace(MD_ADDRESS, (address) => `\uE001${kept.push(address.replace(/\\([\\`*_{}[\]()#+\-.!|<>~=&])/g, '$1')) - 1}\uE001`)
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1');
  // GFM strike-through, the export's for struck text; then italics with * and with _.
  const struck = emphasisOff(noCode, '~~', null, (before) => noSpaceOrEscape(before));
  const starred = emphasisOff(struck, '*', (c) => !/[\w*\\]/.test(c), (before, after) => noSpaceOrEscape(before) && !/[\w*]/.test(after ?? ''));
  return emphasisOff(starred, '_', (c) => !/[\w\\]/.test(c), (before, after) => noSpaceOrEscape(before) && !/\w/.test(after ?? ''))
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>~=&])/g, '$1')
    .replace(/\uE001(\d+)\uE001/g, (_, i) => kept[i]);
};

/**
 * A "|" the Markdown escapes ("\|", the export's for one the user typed: "R&D \| Ops"), held as this
 * character through the parse, so no split at " | " parts it from its field (R4-SW-I-05); resumeFromText
 * gives it back as "|". A Unicode noncharacter: no file holds one. An unescaped " | " (the one the export
 * writes between a meta line's parts) still parts fields; a text or PDF file has no escapes.
 */
const TYPED_PIPE = '\uFDD0';
const typed = (text) => text.replace(/\\([\\|])/g, (m, c) => (c === '|' ? TYPED_PIPE : m));
/** `value` with each TYPED_PIPE back as "|": a string, or every string in an array or object. */
function untyped(value) {
  if (typeof value === 'string') return value.replaceAll(TYPED_PIPE, '|');
  if (Array.isArray(value)) return value.map(untyped);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, untyped(v)]));
  return value;
}

/**
 * An entry heading's fields where its marks show where each ends: the export's "**primary** — *secondary*",
 * or either alone. A dash typed inside one is the user's, not a field's edge: "**Deloitte - Consulting**
 * — *Engineer*" is the company "Deloitte - Consulting" and the role "Engineer", where splitting its
 * text at every " - " and " — " made three fields (R5-IMP-02). `{ fields }` only for a heading whose
 * fields hold such a dash, so every other line reads as before; a heading without these marks (a
 * hand-written "### Acme — Engineer", a text or PDF file's) is split at its dashes as it always was.
 */
function headingFields(raw, hint) {
  if (hint !== 'entry' && hint !== 'role') return {};
  const m = /^\*\*((?:\\.|[^*\\])+)\*\*(?:\s+—\s+\*((?:\\.|[^*\\])+)\*)?$|^\*((?:\\.|[^*\\])+)\*$/.exec(raw.trim());
  if (!m) return {};
  const fields = [m[1], m[2], m[3]].filter(Boolean).map((f) => unmark(f, []).trim());
  if (!fields.every(Boolean) || !fields.some((f) => fieldsOf(f).length > 1)) return {};
  // "**Acme - Engineer** — *Leeds, UK*": a place in the italic run is a hand-written heading's, company
  // and role bold and the place after them; the export's italic run is a role, a school or an issuer,
  // never a place. Split at its dashes as before, or the place became the company (IMP-REV-1).
  if (m[2] && PLACE.test(fields[1]) && !ROLE.test(fields[1]) && !SCHOOL.test(fields[1])) return {};
  // One bold or italic run alone is the export's only when the file shows it (markdownLines): people
  // and AI tools also bold a whole "### **Software Engineer — Google**", role and company in one.
  return { fields, ...(m[2] ? {} : { lone: true }) };
}

/**
 * A heading wholly bold or italic (headingFields' `lone`) is one field only where the file is the
 * export's: a grouped employer (a role heading under it with no date between, as roleEntries reads a
 * group) or a role under one, or a file whose entry headings use the export's "**primary** —
 * *secondary*" — its single-field entries print one run. Else it is hand-written, "### **Software
 * Engineer — Google**" with its date under it (and maybe a "#### Highlights"), and split at its dashes
 * as it always was.
 */
function loneFields(out) {
  const exported = out.some((l) => (l.hint === 'entry' || l.hint === 'role') && /^\*\*(?:\\.|[^*\\])+\*\*\s+—\s+\*(?:\\.|[^*\\])+\*$/.test(l.raw));
  let group = false; // whether the entry heading in force is a grouped employer
  out.forEach((l, k) => {
    if (l.hint === 'entry') {
      let next = k + 1;
      while (next < out.length && !out[next].hint) next += 1;
      group = out[next]?.hint === 'role' && !out.slice(k + 1, next).some(dated);
    } else if (l.hint && l.hint !== 'role') group = false;
    if (l.lone) {
      if (!exported && !group) delete l.fields;
      delete l.lone;
    }
    delete l.raw;
  });
  return out;
}

/** A link reference definition: "[li]: https://…", "[li]: <https://…> "Title"". */
const REF_DEF = /^\s{0,3}\[((?:\\.|[^\]\\])+)\]:\s*(?:<([^>\s]*)>|(\S+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/;
/** A reference's label as CommonMark matches it: case and runs of spaces aside. */
const refKey = (label) => label.trim().replace(/\s+/g, ' ').toLowerCase();
/**
 * `line` with each reference link it defines ("[text][id]", "[text][]", "[text]") as an inline one
 * ("[text](url)"), for unmark to read; a reference with no definition stays as written.
 */
function refsOff(line, defs) {
  if (!line.includes('[')) return line;
  // "[text][id]" and "[text] [id]" ("[text][]" as well): /(!?)\[((?:\\.|[^\]\\])*)\]\s?\[((?:\\.|[^\]\\])*)\]/g
  const ends = bracketEnds(line);
  let out = '';
  let from = 0;
  let next = 0;
  for (let at = line.indexOf('[', next); at !== -1; at = line.indexOf('[', next)) {
    next = at + 1;
    const close = ends[at + 1];
    if (close < 0) continue;
    const second = line[close + 1] === '[' ? close + 1 : isSpace(line[close + 1]) && line[close + 2] === '[' ? close + 2 : -1;
    const end = second < 0 ? -1 : ends[second + 1];
    if (end < 0) continue;
    const bang = at > from && line[at - 1] === '!' ? '!' : '';
    const text = line.slice(at + 1, close);
    const id = line.slice(second + 1, end);
    const url = defs.get(refKey(id || text));
    out += line.slice(from, at - bang.length) + (url === undefined ? line.slice(at - bang.length, end + 1) : `${bang}[${text}](${url})`);
    from = next = end + 1;
  }
  const paired = out + line.slice(from);
  if (!paired.includes('[')) return paired;
  // "[text]" alone, not before "(", "[" or ":" and not after "]" or "\": /(!?)(?<![\]\\])\[((?:\\.|[^\]\\])+)\](?![([:])/g
  const endsOf = bracketEnds(paired);
  out = '';
  from = 0;
  next = 0;
  for (let at = paired.indexOf('[', next); at !== -1; at = paired.indexOf('[', next)) {
    next = at + 1;
    const bang = at > from && paired[at - 1] === '!' ? '!' : '';
    if (!bang && at > 0 && (paired[at - 1] === ']' || paired[at - 1] === '\\')) continue;
    const close = endsOf[at + 1];
    if (close < at + 2 || '([:'.includes(paired[close + 1] ?? '\0')) continue;
    const text = paired.slice(at + 1, close);
    const url = defs.get(refKey(text));
    out += paired.slice(from, at - bang.length) + (url === undefined ? paired.slice(at - bang.length, close + 1) : `${bang}[${text}](${url})`);
    from = next = close + 1;
  }
  return out + paired.slice(from);
}

/**
 * An ATX heading, "## Experience ##": [whole, its #s, its text], else null. The same as
 * /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/, which read a long run of spaces after its text again from each of
 * them (time squared). A closing run of #s counts only after a space ("## C#" is the heading "C#", R4-LO-07).
 */
function atxHeading(line) {
  let at = 0;
  while (at < line.length && /\s/.test(line[at])) at += 1;
  if (at > 3) return null;
  let hashes = 0;
  while (line[at + hashes] === '#') hashes += 1;
  at += hashes;
  if (hashes < 1 || hashes > 6 || !/\s/.test(line[at] ?? '')) return null;
  while (/\s/.test(line[at] ?? '')) at += 1;
  const rest = line.slice(at);
  const trimmed = rest.trimEnd();
  let end = trimmed.length;
  if (trimmed.endsWith('#')) { // a closing run of #s, with a space before it
    let hash = end;
    while (hash > 0 && trimmed[hash - 1] === '#') hash -= 1;
    let gap = hash;
    while (gap > 0 && /\s/.test(trimmed[gap - 1])) gap -= 1;
    if (gap < hash) end = gap;
  }
  const text = rest.slice(0, end);
  return /[\u2028\u2029]/.test(text) ? null : [line, '#'.repeat(hashes), text];
}

/**
 * A Markdown résumé as the parser's lines: "# " the name, "## " a heading, "### " an entry's title,
 * a list item a "• " line (a numbered one keeps its number), the rest as text with its marks off. A
 * deeper heading under an entry's is a 'role' of it: Experience's "Group roles by company" exports the
 * employer as "### Acme" and each role under it as "#### Senior Engineer" (R4-IMP-09).
 */
export function markdownLines(md) {
  const out = [];
  let named = false;
  let entryLevel = 0; // the level of the entry heading in force, 0 under none
  const all = String(md ?? '').split(/\r\n|\r|\n/);
  // Reference-style links ("[LinkedIn][li]" with a "[li]: https://…" line, CommonMark's): each read as
  // the inline link it stands for, its definition line no text of the résumé. Before, the contacts lost
  // their addresses, the labels went to "Additional Information" and the definitions into the last
  // entry's description (R5-HUNT8-MD-REFERENCE-LINKS).
  const defs = new Map();
  const lines = all.filter((line) => {
    const d = REF_DEF.exec(line);
    const url = d && (d[2] !== undefined ? d[2] : d[3]);
    // Only an address: "[Note]: see below" is the résumé's own text.
    if (!d || !/^(?:[a-z][a-z\d+.-]*:|www\.|[/#]|\S*\.[a-z]{2,}(?:[/?#]|$))/i.test(url)) return true;
    const key = refKey(d[1]);
    if (!defs.has(key)) defs.set(key, url);
    return false;
  });
  for (const raw of lines) {
    const line = defs.size ? refsOff(raw, defs) : raw;
    // A closing run of #s only after a space: "## C#" is the heading "C#" (R4-LO-07).
    const h = atxHeading(line);
    if (h) {
      const level = h[1].length;
      let hint = level === 1 && !named ? 'name' : (level <= 2 ? 'heading' : 'entry');
      if (hint === 'entry') {
        if (entryLevel && level > entryLevel) hint = 'role';
        else entryLevel = level;
      } else entryLevel = 0;
      // An entry's linked title keeps its address, as a field of its own at the line's end: a project's
      // URL; a linked company's address (in its description), never its role (R4-IMP-02).
      const links = [];
      const text = unmark(typed(h[2]), hint === 'entry' || hint === 'role' ? links : 'label') + links.map((u) => ` | ${u}`).join('');
      if (hint === 'name') named = true;
      out.push({ text, hint, raw: typed(h[2]).trim(), ...headingFields(typed(h[2]), hint) });
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push({ text: '' }); continue; } // a thematic break
    const item = /^\s*(?:[-*+]|(\d{1,3}[.)]))\s+(.*)$/.exec(line);
    // Its links' labels and addresses, for the rich text (R4-LO-05).
    const links = [];
    const withLinks = (l) => (links.length ? { ...l, links } : l);
    if (item) { out.push(withLinks({ text: `${item[1] ? `${item[1]} ` : '• '}${unmark(typed(item[2]), undefined, links)}`, ...(indentOf(line) ? { depth: indentOf(line) } : {}) })); continue; }
    out.push(withLinks({ text: unmark(typed(line.replace(/^\s*>\s?/, '')), undefined, links) }));
  }
  return loneFields(out);
}

// ── Dates ────────────────────────────────────────────────────────────────────

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const SEASON = '(?:spring|summer|fall|autumn|winter)';
/** One date as the app's Date formats print it, or as people type it: "Mar 2021", "03/2021", "2021-03", "2021". */
const DAY = `(?:${MONTH},?\\s+\\d{4}|${SEASON}\\s+\\d{4}|\\d{1,2}\\s*[/.]\\s*\\d{4}|\\d{1,2}-\\d{4}|\\d{4}\\s*[/.-]\\s*(?:0?[1-9]|1[0-2])(?!\\d)|(?:19|20)\\d{2})`;
const NOW = '(?:present|current|currently|now|today|ongoing|till date|to date)';
// A hyphen typed as Unicode's own, the non-breaking one ("2019‑2021" in a PDF of a Word file, text
// pasted from one) or the minus sign, is a dash too.
const DASHES = '\\u2010\\u2011\\u2012\\u2212';
const SEP = `\\s*(?:[-${DASHES}–—~]|to|until|through)\\s*`;
// "Expected May 2025", "Anticipated graduation date: 2025", "May 2025 (Expected)": a date still to
// come is when the entry ends, alone or after its start ("Aug 2021 – Expected May 2025"). So is one
// past: "Graduated May 2021", "Graduation: 2020", "Class of 2020", "May 2020 (Graduated)". Before,
// those were no date, and the education took them as its degree.
const AHEAD = '(?:(?:expected|anticipated)(?:\\s+(?:graduation|completion))?(?:\\s+date)?|graduated|graduation(?:\\s+date)?|class\\s+of)\\s*:?\\s*';
const AHEAD_AFTER = '\\s*\\(?\\s*(?:expected|anticipated|graduated)\\s*\\)?';
// "(4 years 9 months)", "· 3 yrs 2 mos": how long it lasted, after the range as LinkedIn's PDF prints it.
const LENGTH = '(?:less than (?:a|one) (?:year|month)|\\d+\\+?\\s*(?:years?|yrs?|months?|mos?)\\.?(?:,?\\s*(?:and\\s+)?\\d+\\s*(?:months?|mos?)\\.?)?)';
const LENGTH_AFTER = `(?:\\s*\\(\\s*${LENGTH}\\s*\\)?|\\s+[·•]\\s+${LENGTH})`;
const RANGE = new RegExp(`^(since\\s+)?(${DAY})(?:${SEP}(?:${AHEAD})?(${DAY}|${NOW}|\\d{2}(?!\\d)))?(${AHEAD_AFTER})?(?:${LENGTH_AFTER})?$`, 'i');
const LENGTH_ONLY = new RegExp(`^${LENGTH}$`, 'i');
const END_ONLY = new RegExp(`^(?:(?:[-${DASHES}–—]|to|until)\\s*(?:${AHEAD})?|${AHEAD})(${DAY}|${NOW})(?:${AHEAD_AFTER})?$`, 'i');
const IS_NOW = new RegExp(`^${NOW}$`, 'i');
// "Jun – Aug 2021", "May to August 2020": a range inside one year prints the year once, at its end.
// The first month takes the end's year (the year before when it comes later in the year: "Dec – Feb
// 2021"). Before, "Jun" was no date: it became the job's role and "Aug 2021" its start.
const SAME_YEAR = new RegExp(`^(${MONTH})(?=${SEP}(${MONTH}),?\\s+(\\d{4})(?!\\d))`, 'i');
const MONTH_AT = (m) => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m.slice(0, 3).toLowerCase());
const withYear = (t) => t.replace(SAME_YEAR, (first, _, end, year) => `${first} ${MONTH_AT(first) > MONTH_AT(end) ? Number(year) - 1 : year}`);

/**
 * `text` without the opening brackets, stars and underscores at its start and the closing ones at its end:
 * what /^[(*_[]+|[)*_\]]+$/g cut, which read a long closing run again from each of its characters when
 * something else ended the text (time squared in the run).
 */
function trimMarks(text) {
  let from = 0;
  while (from < text.length && '(*_['.includes(text[from])) from += 1;
  let to = text.length;
  while (to > from && ')*_]'.includes(text[to - 1])) to -= 1;
  return text.slice(from, to);
}

/** A whole piece of text read as a date or a range: { start, end, current, text }, else null. */
export function readDateRange(text) {
  let t = trimMarks(String(text ?? '').trim()).trim();
  if (!t) return null;
  const tidy = (d) => d.replace(/\s+/g, ' ').replace(/(\d)\s*([/.-])\s*(?=\d)/g, '$1$2');
  let m = RANGE.exec(withYear(t));
  // "May 2025 (Expected)" lost its closing bracket with the trim above: the text as written.
  if (t.lastIndexOf('(') > t.lastIndexOf(')')) t = `${t})`; // a "(" with no ")" after it (a pattern read each "(" to the end)
  // An academic year, "2019–21", "2019-21": the end year's last two digits, after the start year's.
  // "2011-12" is read as December 2011 above (the app's YYYY-MM Date format), so only a hyphen with
  // two digits over 12, or another dash, gets here.
  if (m && /^\d{2}$/.test(m[3] || '')) {
    if (!/^\d{4}$/.test(m[2]) || Number(m[3]) <= Number(m[2].slice(2))) m = null;
    else m[3] = m[2].slice(0, 2) + m[3];
  }
  if (m) {
    // "May 2025 (Expected)", "May 2020 (Graduated)": one date so marked is the end, not the start.
    if (m[4] && !m[3] && !m[1]) return { start: '', end: tidy(m[2]), current: false, text: t };
    // "Since 2019" is a range still running, as "2019 – Present" is.
    const now = m[3] ? IS_NOW.test(m[3]) : Boolean(m[1]);
    return { start: tidy(m[2]), end: m[3] && !now ? tidy(m[3]) : '', current: now, text: t };
  }
  m = END_ONLY.exec(t);
  if (m) {
    const now = IS_NOW.test(m[1]);
    return { start: '', end: now ? '' : tidy(m[1]), current: now, text: t };
  }
  return null;
}

/** A date at the end of a piece of text, after a dash, a comma or in brackets: "Name - Issuer - Jun 2022". */
function trailingDate(text, education = false) {
  if (text.length > 120) return null;
  // The earliest split whose rest is a date: "Role - Mar 2021 - Present" keeps the whole range.
  const seps = [...text.matchAll(/\s[-–—|]\s|,\s|\(/g)];
  for (const sep of seps) {
    const before = text.slice(0, sep.index);
    const after = text.slice(sep.index + sep[0].length);
    if ((before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length) {
      // A split inside brackets: "Dean’s List (2018, 2019)" is no "Dean’s List (2018" dated 2019 — its
      // years stay in its title, as written (R5-HUNT8-AWARD-MULTI-YEAR-PAREN). But "Acme (Remote, Jan
      // 2020 – Present)" is dated, its bracket closed over what it says before its date: "Acme (Remote)".
      const inner = before.slice(before.lastIndexOf('(') + 1);
      if (!/\)\s*$/.test(after) || inner.split(/,\s|\s[-–—|]\s/).some((p) => readDateRange(p.trim()))) continue;
      const date = readDateRange(after.replace(/\)\s*$/, ''));
      if (date) return { date, rest: `${before.trim()})` };
      continue;
    }
    const rest = after.replace(/\)\s*$/, '');
    const date = readDateRange(rest);
    if (date) return { date, rest: before.trim() };
  }
  // An education line that ends in a year after a plain space, no dash or comma before it — "University of Leeds 2015",
  // "BSc Physics, University of Leeds 2015": that year is when it began (a lone date reads as a start, as "2015" alone
  // does). Only where it is unambiguous: the text before it names a school or a degree, does not end in a word that
  // takes a year after it ("Class of 2015") or in another number, and the year is one of the 1900s or 2000s.
  if (education) {
    const m = /^(.*\S)\s+((?:19|20)\d{2})$/.exec(text);
    if (m && (SCHOOL.test(m[1]) || DEGREE.test(m[1])) && !/(?:\b(?:of|in|since|from|until|to|and|the|class)|[-–—,;:(\d])$/i.test(m[1])) {
      return { date: { start: m[2], end: '', current: false, text: m[2] }, rest: m[1].trim() };
    }
  }
  return null;
}

/**
 * Several dates in brackets at a text's end — "Dean’s List (2018, 2019)", "(Fall 2018, Spring 2019)" —
 * which trailingDate leaves in the title: no one date of the entry, but its line an entry's, dated as
 * the line of a certificate or an award with one date is. Else, not dated, it went into the entry above.
 * Only there (entriesOf): under a job or a school, such a line is its entry's text.
 */
function bracketDates(text) {
  const m = /\(([^()]+)\)\s*$/.exec(text);
  const dates = m ? m[1].split(/\s*[,;&]\s*|\s+and\s+/) : [];
  return dates.length > 1 && dates.every((d) => readDateRange(d));
}

/**
 * A certificate's or an award's line with several dates after it, not in brackets — "Dean’s List ⇥
 * 2014, 2015, 2016", "Dean’s List, 2014 and 2015" — with them in brackets, as bracketDates reads them:
 * "Dean’s List (2014, 2015, 2016)". Before, trailingDate took the last year for its date and the
 * others for its issuer (R5-HUNT10-AWARD-UNBRACKETED-YEARS-AS-ISSUER). Else the text as it is.
 */
function bracketYears(text) {
  // A line of this kind is a title and its years: a longer one is a paragraph, and testing each of its separators
  // against the rest of it took time squared (a run of 12 000 characters of commas, half a second).
  if (text.length > 1000) return text;
  for (const sep of text.matchAll(/\t|\s[-–—|]\s|,\s/g)) {
    const before = text.slice(0, sep.index).trim();
    const after = text.slice(sep.index + sep[0].length).trim();
    // Not inside brackets: "Dean’s List (2017, 2018, 2019)" is bracketed already.
    if (/[()]/.test(after) || (before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length) continue;
    const dates = after.split(/\s*[,;&]\s*|\s+and\s+/);
    if (before && dates.length > 1 && dates.every((d) => readDateRange(d))) return `${before} (${after})`;
  }
  return text;
}

// ── Contacts ─────────────────────────────────────────────────────────────────

const EMAIL = /^(?:mailto:)?[^\s@|,;:<>()]+@[^\s@|,;:<>()]+\.[a-z]{2,}$/i;
const URL_LIKE = /^(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#]\S*)?$/i;
const PHONE = /^(?:tel:)?\+?[\d\s().\-/\u2010\u2011\u2012\u2212]{7,}$/;
/**
 * A phone with its extension after it: "+1 (555) 123-4567 ext. 890", "(555) 123-4567, x12", "… (ext 12)"
 * — the number before it. Before, the letters failed PHONE, so the export's own phone with an extension
 * imported as no phone at all (R5-HUNT12-REVIEW-IMPORT-PHONE-EXTENSION).
 */
const PHONE_EXT = /^(.*?\d[\s.)\]-]*),?\s*[([]?\s*(?:ext(?:ension)?\.?|x|#)[\s:]*\d{1,6}[)\]]?$/i;
/**
 * "Portland, OR", "Leeds, United Kingdom", "Remote": a place as a header prints one. With its postcode
 * too ("Chicago, IL 60601", "Toronto, ON M5V 2T6"), and then its street before it ("123 Main St,
 * Chicago, IL 60601"): before, the digits failed the test, and the place printed as "Additional Information".
 */
const TOWN = "[\\p{L}][\\p{L}.'’\\- ]{0,40},\\s*[\\p{L}][\\p{L}.'’\\- ]{0,40}(?:,\\s*[\\p{L}][\\p{L}.'’\\- ]{0,30})?";
const POSTCODE = `,?\\s+(?:\\d{5}(?:-\\d{4})?|[a-z]\\d[a-z] ?\\d[a-z]\\d|[a-z]{1,2}\\d[a-z\\d]? ?\\d[a-z]{2})(?:,\\s*[\\p{L}][\\p{L}.'’\\- ]{0,30})?`;
const STREET = "\\d{1,6}[a-z]?\\s+[\\p{L}\\d.'’#\\- ]{1,40},\\s*";
const ONE_PLACE = new RegExp(`^(?:${TOWN}|(?:${STREET})?${TOWN}${POSTCODE}|remote|hybrid)$`, 'iu');
/** A part of a place with a "|" typed in it: "London" in "London | Remote". */
const PLACE_PART = /^[\p{L}][\p{L}.,'’\- ]{0,60}$/u;
/**
 * A place: ONE_PLACE, or places with a "|" the user typed between them (TYPED_PIPE, the Markdown's
 * "\|"): "Boston, MA | Remote", "London | Remote", one of them a place and the rest words. Before, the
 * typed "|" failed the test, so the export's own contact line gave no location — the whole of it went
 * to "Additional Information" — and a grouped employer's or an undated entry's place its description.
 */
const PLACE = {
  test(text) {
    const s = String(text);
    if (ONE_PLACE.test(s)) return true;
    const parts = s.split(TYPED_PIPE).map((p) => p.trim());
    return parts.length > 1 && parts.every((p) => PLACE_PART.test(p)) && parts.some((p) => ONE_PLACE.test(p));
  },
};
/**
 * A place's last part, a state, province or country: "…, SC", "…, Ohio", "…, United Kingdom". A job title
 * with a comma ("Product Manager, Payments", "Engineer, QA") ends in none (the header's title test).
 */
const REGION_END = {
  CODE: /,\s*(?:A[BKLRZ]|C[AOT]|D\.?C\.?|DE|FL|GA|HI|I[ADLN]|KS|KY|LA|M[ABDEINOST]|N[BCDEHJLMSTUVY]|O[HKNR]|P[AE]|QC|RI|S[CDK]|T[NX]|UT|V[AT]|W[AIVY]|YT|NSW|VIC|QLD|TAS|ACT|UK|USA?|UAE)\.?$/,
  NAME: /,\s*(?:alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|ontario|quebec|british columbia|alberta|united states(?: of america)?|united kingdom|england|scotland|wales|ireland|canada|australia|new zealand|india|germany|france|spain|italy|netherlands|portugal|poland|sweden|switzerland|singapore|japan|china|brazil|mexico|south africa|nigeria|kenya|pakistan|philippines|united arab emirates)$/i,
  test(text) { return this.CODE.test(text) || this.NAME.test(text); },
};
/** A contact's name before it: "Email: …", "LinkedIn - …". */
const LABEL = /^(?:e-?mail|mail|phone|tel|telephone|mobile|cell|linkedin|github|website|web|site|portfolio|url|location|address|based in)\s*[:\-–]\s*/i;

/** A contact's name on a line of its own, over its value: the Sidebar template's "EMAIL", "PHONE". */
const BARE_LABEL = /^(?:e-?mail|mail|phone|tel|telephone|mobile|cell|linkedin|github|website|web|site|portfolio|url|location|address)$/i;

/** What stands under a "Location" label: a short value, no digit, no @, no sentence's end ("Walnut Creek", "Greater Boston"). */
const LABEL_VALUE = {
  test(text) {
    const s = String(text).trim();
    return s.length <= 60 && s.split(/\s+/).length <= 6 && /^\p{L}/u.test(s) && !/[@\d]|[.!?:;]$/.test(s) && !NOT_A_PLACE.test(s);
  },
};

const digits = (s) => s.replace(/\D/g, '').length;

/** A link as linkText writes it: "LinkedIn (https://linkedin.com/in/pat)" → its label and address. */
const LINKED = /^(.*?)\s*\(((?:https?:\/\/|mailto:|tel:)[^()\s]+|www\.[^()\s]+|[^()\s]+\.[a-z]{2,}\/[^()\s]*)\)$/i;
/** An address alone, with its scheme: a link's (linkText, an entry title's field). */
const ADDRESS = /^(?:https?:\/\/|mailto:)[^\s()]+$/i;
/** The contacts a Display label can stand for (contacts.js: the `link` fields). */
const LABELLED_KEYS = new Set(['website', 'linkedin', 'github']);

/**
 * A town named alone, with no state or country after a comma: "London", "Singapore", "Frankfurt am
 * Main", LinkedIn's "San Francisco Bay Area". Each word capitalised (a small linking word between), no
 * job title's word and none a work status or a contact's label says ("US Citizen", "Portfolio").
 * Of more words than one, only what names a place: a known town, state or country of more words ("San
 * Francisco", "Hong Kong"), one with a town's linking word ("Frankfurt am Main"), or LinkedIn's "… Area".
 * Before, any capitalised words were: "Eagle Scout", "Spanish Speaker", "Green Card Holder" or "Kaggle
 * Grandmaster" beside the email became the location (R5-HUNT12 review). A single word is a town unless
 * it is a word a contact line prints for something else ("Bilingual", "Freelance", "Kaggle").
 * The known list cannot hold every town, so a town of more words is one too by what its words say
 * (PLACE_END, PLACE_START): "Walnut Creek", "Mount Pleasant Heights", "Santa Rosa", a place's own word at
 * its end or a place's prefix with one more word; never "Eagle Scout", "Los Angeles Native" or "Smart City"
 * (R5-HUNT13-HEADER-TOWN-SHAPE).
 */
const TOWN_OF_WORDS = new RegExp(`^(?:${[
  'new york(?: city)?', 'los angeles', 'san francisco', 'san diego', 'san jose', 'san antonio', 'san juan', 'santa clara', 'santa monica',
  'santa barbara', 'santa cruz', 'santa fe', 'palo alto', 'mountain view', 'menlo park', 'redwood city', 'foster city', 'sunnyvale',
  'las vegas', 'salt lake city', 'kansas city', 'oklahoma city', 'jersey city', 'new orleans', 'st\\.? louis', 'saint louis', 'st\\.? paul',
  'fort worth', 'fort lauderdale', 'el paso', 'long beach', 'long island', 'baton rouge', 'des moines', 'ann arbor', 'grand rapids',
  'colorado springs', 'virginia beach', 'washington,? d\\.?c\\.?', 'research triangle', 'silicon valley', 'new delhi', 'navi mumbai',
  'hong kong', 'kuala lumpur', 'tel aviv', 'buenos aires', 'mexico city', 'são paulo', 'sao paulo', 'rio de janeiro', 'cape town',
  'abu dhabi', 'ho chi minh city', 'quezon city', 'st\\.? petersburg', 'saint petersburg', 'the hague', 'den haag', 'isle of man',
  'milton keynes', 'newcastle upon tyne', 'kuwait city', 'panama city', 'guatemala city', 'port louis', 'addis ababa', 'dar es salaam',
  'phnom penh', 'san salvador', 'santo domingo', 'costa rica', 'puerto rico', 'sri lanka', 'saudi arabia', 'south korea', 'north carolina',
  'south carolina', 'north dakota', 'south dakota', 'west virginia', 'new jersey', 'new mexico', 'new hampshire', 'rhode island',
  'british columbia', 'nova scotia', 'new south wales', 'new zealand', 'united kingdom', 'united states(?: of america)?',
  'united arab emirates', 'south africa', 'czech republic', 'hong kong sar',
  // LinkedIn's metros that print with no "Area": "Greater Boston", not "Greater Good".
  `greater (?:${['boston', 'philadelphia', 'atlanta', 'chicago', 'seattle', 'houston', 'dallas', 'denver', 'minneapolis', 'pittsburgh', 'detroit', 'cleveland', 'phoenix', 'nashville', 'orlando', 'miami', 'tampa', 'london', 'manchester', 'toronto', 'vancouver', 'montreal', 'sydney', 'melbourne', 'auckland', 'new york', 'los angeles', 'san diego', 'portland', 'sacramento', 'cincinnati', 'columbus', 'charlotte', 'baltimore', 'st\\.? louis', 'kansas city', 'salt lake city', 'las vegas'].join('|')})`,
].join('|')})$`, 'iu');
/** A place's own word at the end of a town of more words: "Walnut Creek", "Mount Pleasant Heights", "Dallas-Fort Worth Metroplex". */
const PLACE_END = /\s(?:creek|springs?|beach|falls|heights|hills?|valley|lakes?|city|harbou?r|bay|ridge|islands?|rapids|grove|village|junction|point|mountains?|forest|woods|oaks|mesa|prairie|meadows|shores|landing|crossing|mills|ferry|haven|coast|canyon|forks|glen|park|metroplex|metropolitan)$/i;
/**
 * A place's prefix and exactly one more word ("Fort Collins", "Mt. Pleasant", "Santa Rosa", "Los Altos",
 * "Costa Mesa"), or "Rancho" and one or two ("Rancho Santa Margarita"). Of one more word only: "Los
 * Angeles Native" is not a town. Not "New", "North", "Port", "Lake" or "Greater" ("New Grad", "Port
 * Operations", "Greater Good": the metros are TOWN_OF_WORDS's).
 */
const PLACE_START = /^(?:(?:fort|ft\.?|mount|mt\.?|saint|st\.?|san|santa|santo|los|las|el|costa)\s+\S+|rancho(?:\s+\S+){1,2})$/i;
/** A field's own word before a place's word, no town's name: "Smart City", "Random Forest", "Tech Park". */
const GENERIC_HEAD = /^(?:smart|digital|random|decision|data|tech|technology|science|business|innovation|enterprise|software|cloud|virtual|machine|applied|product|creative|connected)\s/i;
/** A town's own role-like words ("Hilton Head Island", "Lead Hill"): not a job title in a name that ends in a place's word. */
const PLACE_ROLE_WORD = /\b(?:head|lead|chief|mentor)\b/gi;
/** What a contact line prints for something else than a place: a work status, a pronoun, a title's affix. */
const NOT_A_PLACE = /\b(?:citizen|citizenship|clearance|visa|available|availability|immediately|relocat\w*|authori[sz]ed|permit|resident|pronouns?|he|she|they|him|her|them|twitter|blog|resume|cv|references?|mr|mrs|ms|dr|phd|mba|md|jr|sr)\b/i;
/** A word a contact line prints for something else than a town: a language, a work status, a profile site, a trade ("Dentist", "Electrician", "Cardiology"). */
const NOT_A_TOWN_WORD = /^(?:bi|tri|multi)lingual$|^\p{L}*(?:ist|ology|ician|ographer)$|^(?:fluent|native|freelanc\w*|contract(?:or|ing)?|consulting|self-employed|onsite|on-site|nationwide|worldwide|global|international|anywhere|flexible|negotiable|veteran|student|graduate|undergraduate|alumn\w*|kaggle|behance|dribbble|medium|substack|youtube|instagram|facebook|mastodon|bluesky|threads|leetcode|hackerrank|codepen|gitlab|bitbucket|stackoverflow|orcid|researchgate|skype|telegram|whatsapp|discord|signal|wechat|linktree|x)$/iu;
const BARE_TOWN = {
  /** Capitalised words, a town's linking word between, no title's word, no work status, no contact's label. */
  shaped(text) {
    const s = String(text).trim();
    return s.length <= 40 && /^[\p{Lu}][\p{L}.'’\-]*(?:\s+(?:[\p{Lu}][\p{L}.'’\-]*|[dD]['’]\p{Lu}[\p{L}.\-]*|am|an|de|del|der|di|do|da|la|le|les|on|upon|sur|en|of))*$/u.test(s)
      && s.split(/\s+/).length <= 5 && !BARE_LABEL.test(s) && !headingType(s) && !NOT_A_PLACE.test(s);
  },
  /** A town of more words that says it is a place, whether it stands beside a contact or alone. */
  named(text) {
    const s = String(text).trim();
    if (!/\s/.test(s) || !this.shaped(s)) return false;
    const role = ROLE.test(s);
    if (PLACE_END.test(s)) return !GENERIC_HEAD.test(s) && (!role || !ROLE.test(s.replace(PLACE_ROLE_WORD, ' ')));
    return !role && (TOWN_OF_WORDS.test(s) || PLACE_START.test(s) || /\s(?:am|an der|upon|sur|de|del|di|do|da|la|le|les|en)\s|\s[dD]['’]\p{Lu}/u.test(s) || /\s(?:Area|Region)$/u.test(s));
  },
  test(text) {
    const s = String(text).trim();
    return /\s/.test(s) ? this.named(s)
      : this.shaped(s) && !ROLE.test(s)
        && !NOT_A_TOWN_WORD.test(s);
  },
};

/**
 * A place with no comma in it, as a header prints one: a town of one to three capitalised words and its
 * state, province or country ("Walnut Creek CA", "Austin Texas", "Guildford United Kingdom") and/or its
 * postcode ("Walnut Creek CA 94596", "Guildford GU1 4AB", "Walnut Creek 94596"), or a five-digit
 * postcode first ("10115 Berlin"). Before, only "Town, Region" was a place, so these went to "Additional
 * Information". It takes more proof than the comma form, whose any two words are a place: "Family Medicine
 * MD", "Orthopedic Surgery PA", "Navy Veteran TX", "Licensed Electrician Texas", "Machine Learning India"
 * are headlines, "Open To Work IN" a status, "12345 Followers" a count. So, by its parts (placeParts):
 *  - regionPlace, a place wherever it stands, even right under the name: a postcode with a region, or
 *    after a town of one word or one that says it is ("Walnut Creek 94596", "10115 Berlin"), or a region
 *    after a town that says it is one by its words ("Walnut Creek CA");
 *  - weakPlace, one beside a contact only: a region after one word ("Austin TX") or after a town the job
 *    lines name ("Round Rock TX") — "Dentist Ohio" alone on a line may be a headline.
 * The region is hard evidence: a state's code in capitals only ("or", "in", "me" are words), no small
 * word in the town's ("Open To Work IN") and no job title's.
 */
const CAPITALISED = /^[\p{Lu}][\p{L}.'’\-]*(?:\s+[\p{Lu}][\p{L}.'’\-]*)*$/u;
const SMALL_WORD = /\b(?:to|in|and|for|at|with|the|or|of|on|as|by|from)\b/i;
const POSTCODE_END = /\s*(?:\d{5}(?:-\d{4})?|[a-z]\d[a-z] ?\d[a-z]\d|[a-z]{1,2}\d[a-z\d]? ?\d[a-z]{2})$/i;
/**
 * The town a job line's field names right before its region, lower-cased: "round rock" in "Dell, Round
 * Rock, TX", "austin" in "Austin, Texas, USA", else null. Only that segment: the role or the company
 * before it ("Photographer, Studio X, Austin, TX") is no town.
 */
function townBeforeRegion(field) {
  const parts = field.replace(POSTCODE_END, '').split(/\s*,\s*/);
  const isRegion = (p) => REGION_END.test(`, ${p}`);
  if (parts.length < 2 || !isRegion(parts[parts.length - 1])) return null;
  while (parts.length > 1 && isRegion(parts[parts.length - 1])) parts.pop();
  return parts[parts.length - 1].toLowerCase();
}
/** A town's own words, one to three: capitalised, no small word, no work status. */
const townWords = (text) => CAPITALISED.test(text) && text.split(/\s+/).length <= 3 && !SMALL_WORD.test(text) && !NOT_A_PLACE.test(text);
/** What a count prints after its five digits ("12345 Followers", "50000 Hours"): no postcode's town. */
const COUNT_WORD = /^(?:followers|connections|subscribers|views|hours|likes|users|downloads|stars|points|miles|steps|members|visitors|customers|clients|employees|commits|repos|projects|students|people|reviews|ratings|posts|articles|impressions|installs|sales|years|days|months|weeks|minutes)$/i;
/** A place with no comma in its parts: the town's words, and whether a state or country (region) and a postcode end it. */
function placeParts(text) {
  const s = String(text).trim();
  // No comma: "Town, Region" is PLACE's. A dash between the town and its region is only a separator.
  if (s.length > 50 || s.includes(',') || ROLE.test(s) || BARE_LABEL.test(s) || headingType(s)) return null;
  const words = s.replace(/\s+[-–—]\s+/, ' ').split(/\s+/);
  if (/^\d{5}\s/.test(s)) {
    const head = words.slice(1).join(' ');
    return words.length <= 3 && townWords(head) && !COUNT_WORD.test(words[words.length - 1]) ? { head, region: false, postcode: true } : null;
  }
  for (let k = 1; k <= 3 && k < words.length; k += 1) {
    const tail = words.slice(k).join(' ');
    const bare = tail.replace(POSTCODE_END, '');
    const head = words.slice(0, k).join(' ');
    // What is left of the end is a state or a country, or nothing: it was the postcode.
    if (townWords(head) && (bare === '' || REGION_END.test(`, ${bare}`))) return { head, region: bare !== '', postcode: bare !== tail };
  }
  return null;
}
/** A no-comma place that holds its own proof (see above): a headline's words with a region are not one. */
function regionPlace(text) {
  const p = placeParts(text);
  if (!p) return false;
  return p.postcode ? p.region || BARE_TOWN.test(p.head) : p.region && BARE_TOWN.named(p.head);
}
/** A region after one word or after a town the job lines name (`jobTown`): "Austin TX" — beside a contact only. */
function weakPlace(text, jobTown) {
  const p = placeParts(text);
  return Boolean(p && p.region && !p.postcode && (/\s/.test(p.head) ? jobTown(p.head) : BARE_TOWN.test(p.head)));
}
/** A street's start, "123 Main St, ": its number, its words, a street's word, the comma. */
const STREET_START = /^\d{1,6}[a-z]?\s+(?:[\p{L}\d.'’#\-]+\s+){0,4}(?:st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|pl|place|way|hwy|pkwy|sq|square|terrace|cir|circle|trl|trail)\.?,\s*/iu;
/** A place after a street ("123 Main St, Walnut Creek", "…, Walnut Creek CA"), or one of the region forms. */
function headerPlace(text) {
  const s = String(text).trim();
  if (s.length > 80) return false;
  const street = STREET_START.exec(s);
  if (!street) return regionPlace(s);
  const rest = s.slice(street[0].length);
  return PLACE.test(rest) || regionPlace(rest) || townWords(rest);
}

/** What a piece of header text is: { key, value } for a contact, else null. */
function contactOf(segment) {
  const labelled = LABEL.exec(segment);
  const s = segment.replace(LABEL, '').trim();
  if (!s) return null;
  if (EMAIL.test(s)) return { key: 'email', value: s.replace(/^mailto:/i, '') };
  if (URL_LIKE.test(s) && !/^\d/.test(s)) {
    if (/(^|\.|\/)linkedin\.com\//i.test(s)) return { key: 'linkedin', value: s };
    if (/(^|\.|\/)github\.com\//i.test(s)) return { key: 'github', value: s };
    return { key: 'website', value: s };
  }
  const number = (PHONE_EXT.exec(s) || [s, s])[1].trim();
  if (PHONE.test(number) && digits(number) >= 7 && digits(number) <= 15) return { key: 'phone', value: s.replace(/^tel:/i, '') };
  // "Based in Walnut Creek" with no colon: the words say it is a place, and the prefix is no part of it.
  const based = labelled ? null : /^based in\s+/i.exec(s);
  if (based) {
    const rest = s.slice(based[0].length);
    if (PLACE.test(rest) || headerPlace(rest) || (BARE_TOWN.shaped(rest) && !ROLE.test(rest))) return { key: 'location', value: rest };
  }
  if (PLACE.test(s) || headerPlace(s) || (labelled && /^(location|address|based in)/i.test(labelled[0]))) return { key: 'location', value: s };
  return null;
}

/** The words a document titles itself with over the name: "Curriculum Vitae", "Résumé", "CV" (resumeFromText). */
const DOCUMENT_TITLE = /^(?:curriculum\s+vit(?:ae|a)|r[eé]sum[eé]|cv|c\.v\.)\s*[:.]?$/iu;

/**
 * Contacts set one after another on a line with only a space between them — "Tel: 0113 496 0123 Email:
 * a@b.co" — as pieces, split before each label that follows. Only when every piece is a labelled contact: a
 * sentence that mentions "email:" stays whole. Left whole, the line read as the job title (or went to
 * "Additional Information"), and neither contact was kept.
 */
const NEXT_LABEL = /(?<=\S) (?=(?:e-?mail|mail|phone|tel|telephone|mobile|cell|linkedin|github|website|web|portfolio|url|address|location)\s*:)/i;
const labelled = (piece) => {
  const parts = piece.split(NEXT_LABEL);
  // Each of a different kind: "Email: a@b.co Email: c@d.co" is not a run of contacts.
  const keys = parts.map((p) => contactOf(p)?.key);
  return parts.length > 1 && parts.every((p) => LABEL.test(p)) && keys.every(Boolean) && new Set(keys).size === keys.length ? parts : [piece];
};

/** A header line's pieces: split at tabs (a PDF's wide gaps, Word's tab stops) and at | • · ◆ ⋅ marks. */
const headerPieces = (text) => text.split(/\t|\s+[|•·◆⋅∙▪]\s+|\s{3,}/).map((s) => s.trim()).filter(Boolean).flatMap(labelled);
const WRAPPED = /\s[|•·◆⋅∙▪]\s*$/;

/**
 * A header piece without a list mark before it: contacts set as a bulleted list ("• jane@x.com", the
 * Markdown's "- Email: …", a Word list) are read as contacts. Before, the mark stayed on the piece, so
 * none was: the email became the job title, the rest went to "Additional Information", and a link's
 * Display label began "• " (R5-HUNT7-BULLETED-HEADER-CONTACTS). Numbering ("1.") is no such mark here.
 */
const unbulleted = (piece) => piece.replace(/^[•◦▪▫▸►‣⁃●○■□✓✔➢➤*+\-–—]\s+/, '');

/** Whether a header piece is a contact: one alone, or a link as linkText writes it, "GitHub (https://…)". */
const isContact = (piece) => Boolean(contactOf(piece) || (LINKED.exec(piece) && contactOf(LINKED.exec(piece)[2])));

/**
 * A header piece that is contacts set apart at dashes, slashes or commas ("alex@kim.dev — (206)
 * 555-0100 — Seattle, WA", "a@b.com, (206) 555-0100, Seattle, WA"), as its pieces — a place's own
 * comma kept ("Seattle, WA") — else null. Two contacts at least, one of them no place, and any other
 * piece short ("Backend Engineer"): a sentence with a dash in it stays whole. Before, headerPieces
 * split only at | • · and tabs, so such a line gave no contact and printed as "Additional Information".
 * `town`: whether a piece that is no contact is a town that says it is one ("Walnut Creek") — it counts
 * as the second, so "jane@x.com — Walnut Creek" is a run.
 */
function contactRun(piece, town = (p) => BARE_TOWN.named(p)) {
  if (isContact(piece)) return null;
  const out = [];
  for (const part of piece.split(/\s+[—–/-]\s+/)) {
    if (isContact(part)) { out.push(part); continue; }
    const cells = part.split(/\s*,\s+/);
    for (let k = 0; k < cells.length;) {
      // The longest run of cells from here that is one contact: a place is two or three ("Austin, TX, USA").
      let j = Math.min(cells.length, k + 3);
      while (j > k + 1 && !isContact(cells.slice(k, j).join(', '))) j -= 1;
      out.push(cells.slice(k, j).join(', '));
      k = j;
    }
  }
  const found = out.filter((p) => isContact(p) || town(p));
  const ok = out.length > 1 && found.length >= 2 && found.some((p) => isContact(p) && (contactOf(p) || {}).key !== 'location')
    && out.every((p) => isContact(p) || (p.length <= 40 && !/[.!?]$/.test(p)));
  return ok ? out : null;
}

// ── Entries ──────────────────────────────────────────────────────────────────

/** The pieces of an entry's header line: tabs and | · • marks. */
const pieces = (text) => text.split(/\t|\s+[|·•]\s+/).map((s) => s.trim()).filter(Boolean)
  // A range's length set apart at "·" ("Jan 2020 – Present · 3 yrs 2 mos") is part of its date.
  .reduce((out, p) => {
    if (out.length && LENGTH_ONLY.test(p) && readDateRange(out[out.length - 1])) out[out.length - 1] += ` · ${p}`;
    else out.push(p);
    return out;
  }, []);
/** Whether a line holds a date: an entry heading with one under it is no grouped employer (loneFields, roleEntries). */
const dated = (l) => pieces(l.text).some((p) => readDateRange(p) || trailingDate(p));
/** A header piece's fields: "Company — Role", "Company - Role". */
const fieldsOf = (text) => text.split(/\s+[—–]\s+|\s+-\s+/).map((s) => s.trim()).filter(Boolean);

/**
 * A certification's level, which a dash sets after its name: "AWS Certified Solutions Architect – Associate",
 * "AWS Certified Data Analytics – Specialty". It is part of the name, not the issuer the dash otherwise
 * parts it from ("PMP – Project Management Institute"); it was the issuer, and the name lost its level.
 */
const CERT_LEVEL = /^(?:associate|professional|specialty|speciality|foundational|foundation|practitioner|expert|advanced|intermediate|fundamentals?|essentials?|entry[- ]level)$/i;
/** What may follow a certification's issuer after another dash: its number ("Credential 1234567"), a named field or its address. */
const certTail = (p) => /\d{3}/.test(p) || WEB.test(p) || ADDRESS.test(p) || Boolean(metaOf(p));
/**
 * `fieldsOf`, for a certification's line: a level after the name stays with it, and so does any other dash
 * of the name. The exports print "Name — Issuer", so of three fields or more the last is the issuer:
 * "Cloud Foundations — Data Track — Northwind Academy" gave the issuer "Data Track", and the real one went
 * to "Additional Information".
 */
function certFields(text) {
  const f = fieldsOf(text);
  let named = f.length > 1 && CERT_LEVEL.test(f[1]) ? 2 : 1;
  if (named === 1) {
    let last = f.length - 1;
    while (last > 1 && certTail(f[last])) last -= 1;
    if (last > 1) named = CERT_LEVEL.test(f[last]) ? last + 1 : last;
  }
  if (named === 1) return f;
  // The name as written, its own dashes in it.
  const end = f.slice(0, named).reduce((at, p) => text.indexOf(p, at) + p.length, 0);
  return [text.slice(0, end), ...f.slice(named)];
}

/**
 * Is `header` a certification with its name, its issuer and its date a line each, as the Sidebar prints it?
 * A dash in the name is then the name's own: the line under it is the issuer.
 */
const stackedCert = (header) => {
  const text = header.slice(0, 3).map((l) => l.text.trim());
  const date = (t) => readDateRange(t) || trailingDate(t)?.rest === '';
  return text.length === 3 && Boolean(date(text[2])) && text.slice(0, 2).every((t, i) => pieces(t).length === 1
    && !dated(header[i]) && !metaOf(t) && !WEB.test(t) && !ADDRESS.test(t));
};

/** "GPA: 3.8", "ID: X", "Link: …", "Technologies: …", "Expires: …": a field an export prints by name. */
const META = /^(gpa|cgpa|grade|id|credential id|credential|license|link|url|website|technologies|tech stack|tech|stack|tools|built with|expires|expiry|expiration|valid until|location)\s*:?\s+(.+)$/i;
const META_KEYS = { cgpa: 'gpa', grade: 'gpa', 'credential id': 'id', credential: 'id', license: 'id', url: 'link', website: 'link', 'tech stack': 'technologies', tech: 'technologies', stack: 'technologies', tools: 'technologies', 'built with': 'technologies', expiry: 'expires', expiration: 'expires', 'valid until': 'expires' };
function metaOf(piece) {
  const m = META.exec(piece);
  if (!m || (!piece.includes(':') && !/^(gpa|id)\b/i.test(piece))) return null;
  const key = m[1].toLowerCase();
  return { key: META_KEYS[key] || key, value: m[2].trim() };
}
/** A dated line's text fields, its date left out: "Acme Corp ⇥ Jan 2020 – Present", "Acme Corp, 2020" → ["Acme Corp"]. */
const datedFields = (text) => pieces(text).flatMap((p) => (readDateRange(p) ? [] : [trailingDate(p)?.rest ?? p])).filter(Boolean);
const isMetaLine = (text) => { const p = pieces(text); return p.length > 0 && p.every((x) => metaOf(x)); };

/** Words a job title holds, and a company's name rarely does: which of two fields is the role. */
const ROLE = /\b(engineer|developer|programmer|manager|director|lead|head|intern|analyst|designer|consultant|specialist|scientist|officer|assistant|associate|coordinator|architect|administrator|admin|president|vp|founder|co-founder|owner|teacher|professor|lecturer|researcher|nurse|technician|accountant|writer|editor|producer|representative|supervisor|executive|advisor|adviser|strategist|principal|chief|cto|ceo|cfo|coo|partner|fellow|trainee|apprentice|volunteer|tutor|mentor|chair|secretary|treasurer|clerk|agent|operator|instructor|coach|counselor|therapist|physician|attorney|paralegal|sales|marketer|recruiter|contractor|freelancer|freelance)s?\b/i;
/** Every role word in a text, for whether each is plural (sectionLeads). */
const ROLE_ALL = new RegExp(ROLE.source, 'gi');
const DEGREE = /\b(b\.?\s?[ase]\.?|b\.?sc|bsc|b\.?tech|b\.?eng|beng|bba|bfa|bcom|m\.?\s?[ase]\.?|m\.?sc|msc|m\.?tech|m\.?eng|meng|mba|mfa|ph\.?\s?d|phd|doctor(?:ate)?|bachelor'?s?|master'?s?|associate'?s?|diploma|certificate|high school|a-?levels?|gcse|degree|hnd|llb|llm|md|jd)\b/i;
/** A subject a degree is in, as a field of study names one: "Computer Science", "Business Administration". */
const SUBJECT = /\b(science|sciences|engineering|studies|mathematics|maths?|statistics|economics|business|administration|finance|accounting|marketing|management|psychology|biology|chemistry|physics|history|literature|english|philosophy|law|medicine|nursing|architecture|arts?|music|informatics|communications?|journalism|politics|political|sociology|linguistics|humanities|design|geography|anthropology|development|software|web|data|computing|technology|programming|stack)\b/i;
/** A GPA after a comma, a semicolon or in brackets, and an honour right after it: "…, GPA: 3.9/4.0, Cum Laude". */
const GPA_AFTER = /\s*(?:[,;]|\()\s*c?gpa\s*:?\s*(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*\)?(?:\s*[,;]\s*((?:(?:summa|magna)\s+)?cum laude|with (?:high(?:est)?\s+)?(?:honou?rs|distinction)|(?:first[- ]class\s+)?honou?rs|distinction))?(?=\s*(?:[,;(]|$))/i;
/** What may follow a degree after its comma and is no school: "First Class Honours", "Minor in Math". */
const HONOURS = /\b(honou?rs|distinction|merit|cum laude|summa|magna|first|second|third|class|minor|major|concentration|speciali[sz]ation|track|option|gpa|grade)\b/i;
/** A degree's own name, which is no subject it is in: the "of Science" of "Bachelor of Science". */
const DEGREE_NAME = /\b(?:bachelor|master|doctor|associate)'?s?\s+of\s+(?:fine\s+|applied\s+|liberal\s+)?(?:science|arts?|engineering|business\s+administration|laws?|philosophy|education|technology|commerce|music|nursing|medicine|social\s+work|public\s+(?:health|policy|administration)|architecture|design|computer\s+applications)\b/i;
const SCHOOL = /\b(university|universit[äéà]t?|college|institute|institut|school|academy|polytechnic|conservatory|seminary|lyc[ée]e|gymnasium)\b/i;
const WEB = /^(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#]\S*)?$/i;

/**
 * A company's legal ending after its comma: "Acme, Inc.", "Blue Bottle, LLC" — a name, not a place.
 * No two-letter code a place shares: "Denver, CO", "Adelaide, SA", "Calgary, AB", "Reno, NV".
 */
const CORPORATE = /,\s*(?:inc|incorporated|llc|l\.l\.c|llp|pllc|ltd|limited|corp|corporation|gmbh|plc|pty\.?\s+ltd|pte\.?\s+ltd|s\.a|s\.r\.l|sarl|b\.v|n\.v)\.?$/i;
/** Types whose header has a second line under the title in the PDF and Word: the role, the degree. */
const SECOND_LINE = new Set(['experience', 'education', 'volunteering', 'custom']);
/** Types whose entries carry a location. */
const PLACED = new Set(['experience', 'education', 'volunteering', 'custom']);
/** Types whose header names a role and an organisation: a job, a volunteering post. */
const JOB = new Set(['experience', 'volunteering']);

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A web or mail address written out in body text: "https://…", "www.…", "mailto:…". */
const BARE_LINK = /\b(?:https?:\/\/|mailto:|www\.)[^\s<>()"]*[^\s<>()".,;:!?'’]/gi;

/**
 * A line's text as rich text, its links as links (R4-LO-05): each link the file gave (`links`, its
 * label and address — a Markdown [label](url), a Word hyperlink, a PDF's link box), read as linkText
 * wrote it, "label (url)", or as its label alone where that is its address; then every address written
 * out ("see https://…") outside them. Before, all of it was plain text.
 */
function linkedHtml(text, links = []) {
  const anchor = (url, label) => `<a href="${escapeHtml(url).replace(/"/g, '&quot;')}">${label}</a>`;
  let html = escapeHtml(text);
  let from = 0;
  for (const { label, url } of links) {
    const shown = escapeHtml(label);
    const withUrl = `${shown} (${escapeHtml(url)})`;
    let at = html.indexOf(withUrl, from);
    let length = withUrl.length;
    // The label alone (a link whose label is its address): a whole word of the text, not part of one ("Go" in "Google").
    for (let k = at < 0 ? html.indexOf(shown, from) : -1; k >= 0 && at < 0; k = html.indexOf(shown, k + 1)) {
      if (!/\w/.test(html[k - 1] || '') && !/\w/.test(html[k + shown.length] || '')) { at = k; length = shown.length; }
    }
    if (!shown || at < 0) continue;
    const a = anchor(url, shown);
    html = html.slice(0, at) + a + html.slice(at + length);
    from = at + a.length;
  }
  // Then every address written out, outside the links placed: on a line with a link of the file's
  // too, "… and https://b.com" is a link as it is on a line with none (R4-SW-I-03).
  return html.split(/(<a\b[^>]*>.*?<\/a>)/).map((part, i) => (i % 2 ? part : part.replace(BARE_LINK, (shown) => {
    const url = shown.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    return anchor(/^www\./i.test(url) ? `https://${url}` : url, shown);
  }))).join('');
}

/**
 * Body lines as the editor's rich text: a run of list items as a list (numbered ones as <ol>),
 * every other line a paragraph of its own. A line is its text, or `{ text, links }` (linkedHtml).
 */
function richText(lines) {
  let html = '';
  let list = null;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const line of lines) {
    const { text: raw, links } = typeof line === 'string' ? { text: line } : line;
    const text = String(raw ?? '').replace(/\t+/g, ' ').trim();
    if (!text) continue;
    if (BULLET.test(text)) {
      const kind = NUMBERED.test(text) && !/^\s*[-–—*+•]/.test(text) ? 'ol' : 'ul';
      if (list !== kind) { close(); html += `<${kind}>`; list = kind; }
      html += `<li>${linkedHtml(text.replace(BULLET, ''), links)}</li>`;
    } else {
      close();
      html += `<p>${linkedHtml(text, links)}</p>`;
    }
  }
  close();
  return html;
}

/**
 * A label a job or a school prints over a part of it — "Key Responsibilities", "Highlights", "Selected
 * Clients", "Technologies Used", "Relevant Coursework", "Activities", "Promoted to Senior Engineer" — a
 * sub-heading inside its entry, no entry of its own (entriesOf's undatedEntry).
 */
const SUBHEADING = /^(?:(?:key|main|major|core|notable|selected|relevant|select|other|additional|related)\s+)?(?:responsibilities|duties|highlights|achievements|accomplishments|contributions|results|impact|clients|customers|projects|technologies(?:\s+used)?|tools(?:\s+used)?|tech(?:nology)?\s+stack|skills(?:\s+used)?|course\s*work|courses|modules|subjects|activities|societies|honou?rs|awards)$|^promoted\s+to\b/i;

/** Title Case for a line typed in capitals ("PROFESSIONAL EXPERIENCE", "AVERY QUINN"); others as they are. */
const SMALL = new Set(['and', 'of', 'the', 'in', 'for', 'at', 'on', 'to', 'a', 'an', 'or', '&']);
/** A name's own words in lower case: "Universidad de Chile", "Banco do Brasil", "Ludwig van Beethoven". */
const PARTICLE = new Set(['de', 'del', 'della', 'der', 'den', 'di', 'da', 'do', 'dos', 'das', 'du', 'des', 'la', 'le', 'les', 'y', 'e', 'et', 'und', 'van', 'von', 'zu', 'am', 'im', 'sans', 'al', 'el', 'bin', 'ibn']);
/**
 * Whether a line can be a name (an employer's): no word in lower case but "of", "the" or a name's
 * particle, and none of those first. "Leading the storage team" or "and Kubernetes" (a paragraph's last
 * line) is a role's text; "Bank of America" and "Universidad de Chile" are names.
 */
const nameLike = (text) => {
  const words = String(text).trim().split(/\s+/);
  return !SMALL.has(words[0]) && !PARTICLE.has(words[0]) && !words.some((w) => /^\p{Ll}+$/u.test(w) && !SMALL.has(w) && !PARTICLE.has(w));
};
function tamed(text) {
  if (!/\p{Lu}/u.test(text) || /\p{Ll}/u.test(text)) return text;
  return text.toLowerCase().split(/(\s+)/).map((w, i) => (i && SMALL.has(w) ? w : w.replace(/^(\p{L})/u, (c) => c.toUpperCase()).replace(/([-'’.])(\p{L})/gu, (_, a, c) => a + c.toUpperCase()))).join('');
}
const isCaps = (text) => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);
/** The word a section's title ends in, where the import does not know the title: "Research Experience". */
const SECTION_WORD = /\b(?:experiences?|research|teaching|leadership|involvement|service|publications|presentations|talks|conferences|grants|fellowships|patents|affiliations|memberships|appointments|outreach|employment|projects|activities)$/i;
/** Title Case: each word from a capital, but the small ones ("Tools and Technologies", "Education & Training"). */
const titleCase = (text) => /\p{Ll}/u.test(text) && text.split(/\s+/).every((w, k) => !/\p{L}/u.test(w) || /^[^\p{L}]*\p{Lu}/u.test(w) || (k > 0 && SMALL.has(w.toLowerCase())));

/** A blank entry of `type`, the editor's own, with `fields` over it. */
function itemOf(type, fields) {
  const blank = (SECTION_TYPE_DEFAULTS[type] || SECTION_TYPE_DEFAULTS.custom)('x').items[0];
  return { ...blank, ...fields, id: newId('item') };
}

/** A section of `type` titled `title`, with the editor's settings for it. */
function sectionOf(type, title, items) {
  const base = (SECTION_TYPE_DEFAULTS[type] || SECTION_TYPE_DEFAULTS.custom)(newId('sec'));
  return { ...base, title, visible: true, items };
}

/**
 * An entry's header lines read as its fields: `parts` its text fields in order, `date`, `location`
 * and the fields it names (`meta`). On a line with the date, what follows the date is the location
 * ("Mar 2021 – Present | Portland, OR"); on the line under the title, what sits at the right tab is
 * ("Senior Engineer ⇥ Portland, OR", the PDF's and Word's layout). A place alone on a line of its own
 * under the title is too: at the right margin (hint 'end', Executive's "Inline" jobs), or, for a job,
 * right under a line that held both the role and the company (the Timeline's jobs: "Role ⇥ Company",
 * "Role — Company", "Role, Company", R2-148).
 */
function readHeader(type, header) {
  const out = { parts: [], date: null, location: '', meta: {}, named: [] };
  // "2019 - present ⇥ Audit Manager, Hargreaves & Co, Leeds": a line that opens with its dates and holds
  // the title after them, with no title line anywhere over it — how UK CVs set their jobs and schools
  // (dates in the left column). What follows the date is the entry's title there, not its place; it
  // went to the Location, and the company and role (or school and degree) came out empty. Only where
  // this line is the header's first, with no title over it, and the text names a role, a degree or a
  // school. Lines under it (its named fields, "GPA: 3.8"; the company or school of a date column's
  // title) do not change that: a degree after the date is no place, with or without them.
  const titleAfterDate = (p, alone) => alone && (ROLE.test(p) || (type === 'education' && (DEGREE.test(p) || SCHOOL.test(p))));
  const field = (p) => {
    // An address alone is the entry's link (a Markdown title's, R4-IMP-02): a project's or a
    // certificate's URL; another type's description keeps it.
    const meta = metaOf(p) || (ADDRESS.test(p) ? { key: 'link', value: p } : null);
    if (meta) out.meta[meta.key] = out.meta[meta.key] ? `${out.meta[meta.key]}, ${meta.value}` : meta.value;
    if (meta) out.named.push({ key: meta.key, text: p });
    return Boolean(meta);
  };
  const place = (p) => {
    if (!PLACED.has(type) || out.location) return false;
    out.location = p;
    return true;
  };
  // The text fields the line above gave: two when it held the role and the company ("Role ⇥ Company",
  // "Role — Company", a job's "Role, Company"); one a line when they are stacked (the Sidebar's school).
  let above = 0;
  const stacked = type === 'certifications' && stackedCert(header);
  header.forEach((line, k) => {
    const ps = pieces(line.text);
    // A Markdown heading's own fields (headingFields), kept whole where its text is still theirs.
    const whole = line.fields?.join(' — ');
    // The text fields found on the lines above this one: a title line came before it when there are any.
    const titled = out.parts.length;
    let at = -1;
    if (!out.date) {
      at = ps.findIndex((p) => readDateRange(p) || trailingDate(p, type === 'education'));
      if (at >= 0) {
        const whole = readDateRange(ps[at]);
        const trail = whole ? null : trailingDate(ps[at], type === 'education');
        out.date = whole || trail.date;
        ps[at] = whole ? '' : trail.rest;
      }
    }
    ps.forEach((p, j) => {
      if (!p || field(p)) return;
      // After the date on its line; or at the right tab of the line under the title. Under a date
      // alone ("Mar 2021 – Present" over "Role ⇥ Company", the Timeline's) that tab parts two fields.
      if (at >= 0 && j > at && !titleAfterDate(p, k === 0 && at === 0 && titled === 0) && place(p)) return;
      if (at < 0 && k > 0 && j > 0 && j === ps.length - 1 && line.text.includes('\t') && titled && place(p)) return;
      // A place alone on its line: at the right margin, or a job's, right under the line that held its
      // role and company. Not any place under two fields: the Sidebar's school stacks its degree, school,
      // field of study and place a line each, and that place is read by the education's own rule (entryOf).
      if (at < 0 && k > 0 && ps.length === 1 && (line.hint === 'end' || (JOB.has(type) && above >= 2 && PLACE.test(p) && !ROLE.test(p))) && place(p)) return;
      // A labelled value may itself contain a spaced dash (a team or grade
      // before the job title). Keep the entire value until we read its label.
      if ((type === 'experience' && /^(?:Job Title|Employer): .+/i.test(p))
        || (type === 'education' && /^(?:Degree|Major): .+/i.test(p))) {
        out.parts.push(p);
        return;
      }
      out.parts.push(...(p === whole ? line.fields : stacked && k < 2 ? [p] : type === 'certifications' ? certFields(p) : fieldsOf(p)));
    });
    const gave = out.parts.slice(titled);
    above = (JOB.has(type) ? inlinePair(gave) : gave).length;
  });
  return out;
}

/**
 * `parts` with a lone "Role, Company" split in two: Title "Inline" with an italic sub prints the role
 * and the company as one run joined by a comma (Executive's jobs: "Senior Data Engineer, Northwind
 * Analytics"). Split at the first comma with a job title's word on one side alone, so a company's own
 * comma ("Acme, Inc.") and a place ("Portland, OR") stay whole. Other parts as they are.
 */
function inlinePair(parts) {
  if (parts.length !== 1) return parts;
  const [text] = parts;
  // "Software Engineer at Acme Corp", "Data Analyst @ Globex": the role, then its employer. Before, the
  // whole line was the role and the company empty (R5-HUNT7-ROLE-AT-COMPANY). Only with a job title's
  // word before it, and none after but a firm's plural ("Engineer at Summit Partners"): a company
  // "Made at Home" alone stays whole. Before a comma: "Engineer, Payments at Acme" is role, then Acme.
  const at = /\s+(?:at|@)\s+/i.exec(text);
  if (at) {
    const a = text.slice(0, at.index).trim();
    const b = text.slice(at.index + at[0].length).trim();
    const firm = [...b.matchAll(ROLE_ALL)].every((m) => m[0].length > m[1].length);
    // Its order is the line's own: the role is what comes before "at". Marked (roleLeads) so entryOf
    // keeps it; a firm's plural role word ("Gensler Architects") left the words telling nothing, and a
    // company-first section swapped them: the role "Gensler Architects", the company "Senior Engineer".
    if (a && b && ROLE.test(a) && firm) return Object.assign([a, b], { roleLeads: true });
  }
  // Where the job title's words are, read once: a title is in the text before a comma when one ends by it, and
  // after it when one starts past it. (Testing each side of each comma took time squared in the commas.)
  const titles = [...text.matchAll(ROLE_ALL)];
  const firstEnd = titles.length ? titles[0].index + titles[0][0].length : Infinity;
  const lastStart = titles.length ? titles[titles.length - 1].index : -1;
  const firstWord = text.search(/\S/);
  const lastWord = text.trimEnd().length - 1;
  for (const m of text.matchAll(/,\s+/g)) {
    const after = m.index + m[0].length;
    if (firstWord < 0 || firstWord >= m.index || after > lastWord) continue; // one side is empty
    if ((firstEnd <= m.index) !== (lastStart >= after)) return [text.slice(0, m.index).trim(), text.slice(after).trim()];
  }
  return parts;
}

/**
 * "Google, Mountain View, CA" → ["Google", "Mountain View, CA"]: a name, then its city and state or country after a comma; else null.
 * `company`: the text is known to be a company ("Role at Company"), so a firm's role word ("Gensler Architects") does not stop it.
 */
function placeAfterComma(text, company = false) {
  const m = /^(.+?),\s*([^,]+),(\s*[^,]+)$/.exec(text);
  // "Google, Inc., CA": a legal ending is the company's, no city ("Inc., CA" was the job's location).
  if (!m || CORPORATE.test(`, ${m[2].trim()}`)) return null;
  const place = `${m[2]},${m[3]}`;
  return PLACE.test(place) && REGION_END.test(place) && (company || !ROLE.test(m[1])) && !ROLE.test(place) ? [m[1].trim(), place.trim()] : null;
}

/** Whether of two fields the first is the role: true, false, or null when neither's words say. */
function roleLeadsOf(a, b) {
  if (ROLE.test(a) !== ROLE.test(b)) return ROLE.test(a);
  // With no role word on either side, a company's legal ending names the company: "Barista — Blue Bottle, LLC".
  if (CORPORATE.test(a) !== CORPORATE.test(b)) return CORPORATE.test(b);
  return null;
}

/** Two fields in the order the file printed them, `roleLeads` whether the role comes first when neither's words say. */
function roleFirst(a, b, roleLeads) {
  if (!b) return ROLE.test(a || '') ? [a, ''] : ['', a];
  return (roleLeadsOf(a, b) ?? roleLeads) ? [a, b] : [b, a];
}

/**
 * Whether a section's jobs lead with the role. A résumé prints every job in a section in one order:
 * the role first on Sidebar, Executive and Timeline, or where Design's Order says so, else the company.
 * The jobs whose words tell which field is the role say it for those where nothing does ("Sous Chef —
 * Chez Panisse" under "Kitchen Manager — Nopa"). Before, those always read company first, so a
 * role-first résumé's own export came back with the two swapped. None telling: the type's default.
 * A field whose role words are all plural ("Summit Partners", "Gensler Architects") names a firm, not
 * a job, so it tells nothing: it made "Summit Partners — Receptionist" swap "Starbucks — Barista" too.
 */
function sectionLeads(type, entries) {
  const firm = (t) => { const ms = [...t.matchAll(ROLE_ALL)]; return ms.length > 0 && ms.every((m) => m[0].length > m[1].length); };
  let score = 0;
  for (const e of entries) {
    if (e.header[0]?.group) continue;
    const [a = '', b = ''] = inlinePair(headerOf(type, e.header).parts);
    const lead = b ? roleLeadsOf(a, b) : null;
    if (lead !== null && !firm(lead ? a : b)) score += lead ? 1 : -1;
  }
  return score ? score > 0 : type === 'volunteering';
}

/** An entry's header lines read as entryOf reads them: readHeader's, with a job's place taken out of its title fields. */
function headerOf(type, header) {
  const h = readHeader(type, header);
  if (type === 'experience' && !header[0]?.group) {
    const [first = '', second = ''] = h.parts;
    const role = /^Job Title: (.+)$/i.exec(first) || /^Job Title: (.+)$/i.exec(second);
    const employer = /^Employer: (.+)$/i.exec(first) || /^Employer: (.+)$/i.exec(second);
    if ((role && employer) || (h.parts.length === 1 && (role || employer))) {
      h.parts = Object.assign([role?.[1] || '', employer?.[1] || '', ...h.parts.slice(2)], { roleLeads: true });
      return h;
    }
  }
  // "Google — Mountain View, CA" over "Software Engineer": a place after the company on its line is
  // the job's location, not its role; the title under it is. Only when neither names a role and a
  // field is left for the role: "Senior Engineer — Acme, Inc." keeps its company, and so does a title
  // with no role word ("Barista — Blue Bottle, LLC"): a company's legal ending is no place.
  if (JOB.has(type) && !header[0]?.group && !h.location && !h.meta.location && h.parts.length >= 3
    && !ROLE.test(h.parts[0]) && PLACE.test(h.parts[1]) && !ROLE.test(h.parts[1]) && !CORPORATE.test(h.parts[1])) h.location = h.parts.splice(1, 1)[0];
  // "Product Manager, Google — Mountain View, CA", "Software Engineer | Google | Mountain View, CA":
  // the role, its company, then a place is the job's location too. Before, the place became the
  // company (the role kept "Google"), or a paragraph of the description.
  if (JOB.has(type) && !header[0]?.group && !h.location && !h.meta.location && h.parts.length >= 2) {
    const place = h.parts[h.parts.length - 1];
    const pair = h.parts.length === 2 ? inlinePair(h.parts.slice(0, 1)) : h.parts.slice(0, -1);
    // A "Role at Company" pair (inlinePair's roleLeads) is one whatever the company's words: "Senior
    // Engineer at Gensler Architects | Chicago, IL" gave the company "Chicago, IL" before.
    if (pair.length === 2 && (pair.roleLeads || (ROLE.test(pair[0]) && !ROLE.test(pair[1]))) && PLACE.test(place) && !ROLE.test(place) && !CORPORATE.test(place)) {
      h.location = place;
      h.parts = pair;
    }
  }
  // "Google, Mountain View, CA" beside "Software Engineer": a company with its place after a comma,
  // the city and a state or country, gives the job its location. Only beside a field that names the
  // role, so a place alone ("Portland, Oregon, USA") is not cut. Before, the company kept the place.
  if (JOB.has(type) && !header[0]?.group && !h.location && !h.meta.location) {
    const pair = inlinePair(h.parts);
    const at = pair.roleLeads ? 1 : pair.length >= 2 ? [0, 1].find((k) => ROLE.test(pair[1 - k]) && !ROLE.test(pair[k])) : undefined;
    const placed = at === undefined ? null : placeAfterComma(pair[at], pair.roleLeads);
    if (placed) {
      h.location = placed[1];
      h.parts = Object.assign(pair.map((p, k) => (k === at ? placed[0] : p)), { roleLeads: pair.roleLeads });
    }
  }
  return h;
}

/**
 * One entry of `type` from its header and body lines. `aside(title, texts)`: text the entry has no
 * field for and no description to hold it — a certificate's — kept in "Additional Information" under
 * its name (R4-IMP-01); a description the app never shows would hide it. `roleLeads`: whether a job
 * whose words do not tell leads with its role (sectionLeads).
 */
function entryOf(type, header, body, aside = () => {}, roleLeads = type === 'volunteering') {
  const h = headerOf(type, header);
  const ordered = JOB.has(type) ? inlinePair(h.parts) : h.parts;
  const [p0 = '', p1 = '', ...rest] = ordered;
  const d = h.date || { start: '', end: '', current: false, text: '' };
  const lead = rest.length ? [rest.join(' — ')] : [];
  // A field named on its line ("Technologies: …", "Link: …") that this type has a place for, taken;
  // one it has none for (a job's technologies) leads its description, as written (R4-IMP-07).
  const used = new Set();
  const take = (key) => { used.add(key); return h.meta[key] || ''; };
  const unnamed = () => h.named.filter((n) => !used.has(n.key)).map((n) => n.text);
  const description = (extra = []) => richText([...unnamed(), ...extra, ...body]);
  const dates = { startDate: d.start, endDate: d.end, current: d.current };
  switch (type) {
    case 'experience':
    case 'volunteering': {
      // A role under its employer (roleEntries): the employer and its place are the group's.
      const group = header[0]?.group;
      const [role, org] = group ? [[p0, p1].filter(Boolean).join(' — '), group.company] : ordered.roleLeads ? [p0, p1] : roleFirst(p0, p1, roleLeads);
      const more = group ? group.lead.map((l) => l.text) : [];
      const location = h.location || take('location') || (group ? group.place : '');
      return itemOf(type, { [type === 'experience' ? 'company' : 'org']: org, role, location, ...dates, description: description([...more, ...lead]) });
    }
    case 'education': {
      const fields = { institution: '', degree: '', fieldOfStudy: '', gpa: take('gpa') };
      const left = [];
      const honours = [];
      for (let part of h.parts) {
        if (/^Degree: .+/i.test(part) && !fields.degree) {
          const [degree, ...major] = part.slice(8).split(/, Major: /i);
          fields.degree = degree;
          if (major.length) fields.fieldOfStudy = major.join(', Major: ');
          continue;
        }
        if (/^Major: .+/i.test(part) && !fields.fieldOfStudy) {
          fields.fieldOfStudy = part.slice(7);
          continue;
        }
        const gpa = /^(?:c?gpa|grade)\s*:?\s*(.+)$/i.exec(part);
        // "B.S. Computer Science, GPA 3.8", "…; GPA: 3.9/4.0, Cum Laude", "… (GPA 3.9)": a GPA after the
        // degree or the school on its line is the GPA, an honour right after it the description's. Before,
        // it became the field of study (or stayed in the degree or the school) and the GPA was empty
        // (R5-HUNT8-EDU-GPA-AFTER-COMMA).
        const inner = !gpa && GPA_AFTER.exec(part);
        if (inner) {
          if (!fields.gpa) fields.gpa = inner[1].replace(/\s+/g, '');
          if (inner[2]) honours.push(inner[2]);
          part = `${part.slice(0, inner.index)}${part.slice(inner.index + inner[0].length)}`.trim();
        }
        const field = /^in\s+(.+)$/i.exec(part);
        if (gpa && !fields.gpa) fields.gpa = gpa[1];
        else if (field && !fields.fieldOfStudy) fields.fieldOfStudy = field[1];
        else if (!fields.institution && SCHOOL.test(part) && !DEGREE.test(part.split(',')[0])) {
          // "Massachusetts Institute of Technology, BSc Computer Science": the school, then its degree.
          const pair = /^([^,]+),\s*(.+)$/.exec(part);
          // Not "Harvard University, Cambridge, MA": a place after the school, its state no degree ("MA", "MD").
          if (pair && !fields.degree && SCHOOL.test(pair[1]) && DEGREE.test(pair[2]) && !SCHOOL.test(pair[2])
            && (!PLACE.test(pair[2]) || (DEGREE.test(pair[2].split(',')[0]) && SUBJECT.test(pair[2].split(',')[1] || '')))) [fields.institution, fields.degree] = [pair[1].trim(), pair[2].trim()];
          else fields.institution = part;
        }
        else if (!fields.degree && DEGREE.test(part)) fields.degree = part;
        // LinkedIn's "Bachelor of Science - BS, Computer Science": the degree's short form after its name,
        // then its field. Before, the field of study was empty, and "BS, Computer Science" became the
        // description (R5-HUNT12-LINKEDIN-DEGREE-ABBR-FIELD). The short form alone ("… - MBA") is the degree's too.
        else if (fields.degree && DEGREE_NAME.test(fields.degree) && /^[\p{Lu}][\p{L}.]{0,7}(?:,\s*(.+))?$/u.test(part)
          && DEGREE.test(part.split(',')[0]) && !/\s/.test(part.split(',')[0])) {
          const rest = part.split(',').slice(1).join(',').trim();
          if (rest && !fields.fieldOfStudy) fields.fieldOfStudy = rest;
          else if (rest) left.push(rest);
        }
        else left.push(part);
      }
      // A place on a line of its own (a side column's stacked fields): the location.
      let location = h.location || take('location');
      // Not "Bootcamp, Full Stack" nor "B.F.A., Graphic Design": a subject after the comma is a field.
      const placeAt = location ? -1 : left.findIndex((p) => PLACE.test(p) && !DEGREE.test(p) && !SUBJECT.test(p.split(',').slice(1).join(',')));
      if (placeAt >= 0) location = left.splice(placeAt, 1)[0];
      // No degree named: a subject alone is the field of study — the exports print "Computer Science -
      // MIT" for an entry with no degree — and the one field left beside it the school (R4-LO-06). Not
      // "B.F.A., Graphic Design": what leads a comma is a degree.
      const subjectAt = fields.degree || fields.fieldOfStudy ? -1 : left.findIndex((p) => SUBJECT.test(p.split(',')[0]) && !SCHOOL.test(p));
      if (subjectAt >= 0) fields.fieldOfStudy = left.splice(subjectAt, 1)[0];
      if (subjectAt < 0 || fields.institution || left.length > 1) {
        // Of two fields with no degree word, the one with a comma is the degree ("Bootcamp, Full Stack"),
        // wherever it prints (the PDF puts the school first).
        const commaAt = !fields.degree && left.length > 1 ? left.findIndex((p) => /,\s/.test(p) && !SCHOOL.test(p)) : -1;
        if (commaAt > 0) left.unshift(...left.splice(commaAt, 1));
        if (!fields.degree && left.length) fields.degree = left.shift();
      }
      if (!fields.institution && left.length) fields.institution = left.shift();
      // "B.S., Computer Science": the degree and its field, as the exports print them — a degree the
      // import does not know too ("Bootcamp, Full Stack"): the exports print a degree and its field so.
      const comma = /^([^,]+),\s*(.+)$/.exec(fields.degree);
      // "BSc Computer Science, Stanford University", "B.S. Computer Science, Georgia Tech": with no
      // school found, what follows a degree that names its subject is the school — a school's name,
      // or one that is no subject nor a grade ("Master of Science, Computer Science" is a field). A
      // degree's own name names no subject ("Bachelor of Science, Biochemistry" is a field), and a
      // grade ("2:1", "3.8/4.0") or a place ("Boston, MA") after the comma is no school.
      const school = comma && !fields.institution && DEGREE.test(comma[1]) && !DEGREE.test(comma[2])
        && (SCHOOL.test(comma[2]) || (SUBJECT.test(comma[1].replace(DEGREE_NAME, '').replace(DEGREE, '')) && !SUBJECT.test(comma[2])
          && !HONOURS.test(comma[2]) && /^\p{L}\D*$/u.test(comma[2]) && !PLACE.test(comma[2])));
      if (school) { fields.degree = comma[1].trim(); fields.institution = comma[2].trim(); }
      else if (comma && !fields.fieldOfStudy && (DEGREE.test(comma[1]) || !DEGREE.test(fields.degree))) { fields.degree = comma[1].trim(); fields.fieldOfStudy = comma[2].trim(); }
      // The degree and the school found, one field over, on a line of its own: the field of study.
      if (placeAt >= 0 && !fields.fieldOfStudy && left.length === 1) fields.fieldOfStudy = left.shift();
      return itemOf(type, { ...fields, location, ...dates, description: description([...left, ...honours]) });
    }
    case 'projects': {
      // "Name (https://…)": a linked name, its address the URL (linkText); "Name (Rust, Kafka)" its stack.
      const linked = LINKED.exec(p0);
      const named = !linked && /^(.*?)\s*\(([^()]+)\)$/.exec(p0);
      const fields = linked
        ? { name: linked[1], technologies: take('technologies'), url: linked[2] }
        : { name: named ? named[1] : p0, technologies: named ? named[2] : take('technologies'), url: take('link') };
      const left = [];
      for (const part of h.parts.slice(1)) {
        if (!fields.url && WEB.test(part)) fields.url = part;
        else if (!fields.technologies) fields.technologies = part;
        else left.push(part);
      }
      return itemOf(type, { ...fields, ...dates, description: description(left) });
    }
    case 'certifications': {
      const fields = { name: p0, issuer: '', url: take('link'), credentialId: take('id'), date: d.start || d.end, expiry: take('expires') || (d.start ? d.end : '') };
      // Its link: an address, or a label with its address (linkText: "View Certificate (https://…)", the
      // Markdown export's link line under the entry) — the link's label kept as the Link label (R4-IMP-02).
      const link = (text, bare) => {
        const m = LINKED.exec(text);
        if (m && m[1] && /^https?:/i.test(m[2])) return { url: m[2], urlLabel: m[1] };
        // A header field may be a bare domain, as before; a line under it only an address with its
        // scheme or www. — "Node.js" there is no link.
        return (bare ? WEB.test(text) : /^(?:https?:\/\/|www\.)\S+$|^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/\S+$/i.test(text)) ? { url: text } : null;
      };
      const left = [];
      for (const part of h.parts.slice(1)) {
        const l = !fields.url && link(part, true);
        if (l) Object.assign(fields, l);
        else if (!fields.issuer) fields.issuer = part;
        else left.push(part);
      }
      const rest = body.filter((l) => {
        const found = !fields.url && link(l.text.replace(BULLET, '').trim());
        if (found) Object.assign(fields, found);
        return !found;
      });
      const extra = [...unnamed(), ...left, ...rest];
      if (extra.length) aside(fields.name || 'Certification', extra);
      return itemOf(type, fields);
    }
    case 'awards':
      return itemOf(type, { title: p0, issuer: p1, date: d.text ? (d.start || d.end) : '', description: description(lead) });
    default:
      return itemOf('custom', { title: p0, subtitle: [p1, ...rest].filter(Boolean).join(' — '), date: d.text ? d.text.replace(/\s+-\s+/, ' – ') : '', location: h.location || take('location'), description: description() });
  }
}

/**
 * A section's lines as entries of `type`. An entry is found by its date: a line with text and a
 * date is its title line ("Company ⇥ Mar 2021 – Present", the PDF's and Word's), with the role or
 * degree on the line under it; a line that starts with the date is its meta line ("Mar 2021 –
 * Present | Portland, OR", the ATS text's and Markdown's), under the title line(s) before it — or,
 * a date alone with none before it, over them (the Timeline's). A Markdown "### " line starts an
 * entry too. What follows up to the next entry is its body. With no dates at all, a line after a gap
 * or a list starts the next one.
 */
function entriesOf(type, lines, aside) {
  lines = roleEntries(type, lines);
  // Only an entry's own line: a line of a list of them (below), or one not in a list. The text under
  // an entry ("• Placed first of 200 teams, 2019, 2020") stays as typed (R5-HUNT10 review).
  if (type === 'certifications' || type === 'awards') {
    const listed = lines.length > 0 && BULLET.test(lines[0].text);
    const itemOf = (l) => (listed ? BULLET.test(l.text) && !((l.depth || 0) > (lines[0].depth || 0)) : !BULLET.test(l.text));
    lines = lines.map((l) => (l.fields || !itemOf(l) ? l : { ...l, text: bracketYears(l.text) }));
  }
  // A certificate or an award a list item each (R4-IMP-01): a section that opens with a list item is a
  // list of them, each with its date at its end ("• AWS Certified Solutions Architect – 2022"). A line
  // under an item is its own: its date or named fields, else its text. Before, the first item was the
  // one entry, and the others went into its description, which a certificate never shows.
  if ((type === 'certifications' || type === 'awards') && lines.length && BULLET.test(lines[0].text)) {
    const list = [];
    // A list item nested under another (an award's "◦ For the tapir parser") is its entry's text, not an
    // entry of its own: each became one (R4-LO-02).
    const top = lines[0].depth || 0;
    for (const l of lines) {
      const last = list[list.length - 1];
      if (BULLET.test(l.text) && !((l.depth || 0) > top)) list.push({ header: [{ ...l, text: l.text.replace(BULLET, '') }], body: [] });
      else if (!last.body.length && (isMetaLine(l.text) || readDateRange(l.text))) last.header.push(l);
      else last.body.push(l);
    }
    return list.map((e) => entryOf(type, e.header, e.body, aside));
  }
  // Several years in brackets date only a certificate's or an award's line: a line under a job or a
  // school with them ("Named top seller (2019 and 2021)", "Dean’s List (Fall 2018, Spring 2019)") is its
  // text. Before, it started a blank entry of its own (R5-HUNT9-BODY-LINE-BRACKET-YEARS-NEW-ENTRY).
  // A job's or a project's own title with them, first in its section or over its list ("Chat App (2021,
  // 2022)" over "• Realtime chat"), still starts its entry: it went into the next entry's text.
  const heads = (index) => index === 0 || Boolean(lines[index + 1] && !lines[index + 1].gap && BULLET.test(lines[index + 1].text));
  const bracketed = (p, index) => (type === 'certifications' || type === 'awards'
    || (type !== 'education' && heads(index))) && bracketDates(p);
  const info = lines.map((l, index) => {
    const bullet = BULLET.test(l.text);
    let date = null;
    if (!bullet) {
      const ps = pieces(l.text);
      const at = ps.findIndex((p) => readDateRange(p) || trailingDate(p, type === 'education') || bracketed(p, index));
      if (at >= 0) {
        // Starts with its date: every piece before it is a date or a field by name ("Technologies: …").
        const first = ps.slice(0, at).every((p) => metaOf(p)) && Boolean(readDateRange(ps[at]));
        date = { first };
      }
    }
    return { ...l, index, bullet, date };
  });
  const entries = [];
  const preamble = [];
  let cur = null;
  const pool = () => (cur ? cur.body : preamble);
  const start = (header) => { cur = { header, body: [] }; entries.push(cur); };

  // Experience's "Group roles by company" in the PDF and Word (R4-LO-01; Markdown's: roleEntries): the
  // employer on a line of its own with no date — its place at its right ("Acme ⇥ Portland, OR") or on
  // the line under it (Word's) — then each role with its dates and one field, the role. Before, the
  // employer line went into the job above as text, and each role had no company.
  let group = null;
  let lengthGroup = null; // LinkedIn's employer over its roles, its total length under it (below)
  /** The employer lines right over a dated line, taken out of the text above: { company, place }, or null. */
  const employerOver = (L, timeline = false) => {
    const body = pool();
    const titleish = (n) => n && !n.bullet && !n.date && n.hint !== 'entry' && n.text.length <= 80 && !/[.!?:;,]$/.test(n.text) && !isMetaLine(n.text);
    const over = (n, m) => n.index === m.index - 1 && !m.gap; // n on the line right over m
    // It starts a block: after a gap, first in the section, or right after a list (the job above's).
    const starts = (n) => n.gap || !info[n.index - 1] || info[n.index - 1].bullet;
    const one = (n) => titleish(n) && pieces(n.text).length === 1;
    const [a, b] = body.slice(-2).length === 2 ? body.slice(-2) : [null, body[body.length - 1]];
    if (!titleish(b) || !over(b, L)) return null;
    // "Senior Engineer" over "Acme Corp ⇥ Jan 2020 – Present": a job title over its company's dated
    // line is that job's own title (entriesOf), no employer over grouped roles. Before, the title
    // became the company and the company the role, and the next job took the same company.
    const [field = ''] = datedFields(L.text);
    if (!timeline && pieces(b.text).length === 1 && ROLE.test(b.text) && !ROLE.test(field)) return null;
    let found = null;
    // Word's: the employer, and its place on the line under it.
    // (Not over a Timeline role's date: there "Acme Corp" / "Senior Engineer" over a date is one job's title.)
    if (!timeline && one(a) && one(b) && over(a, b) && starts(a)) found = { n: 2, company: a.text, place: b.text };
    // Right after a list, only a line that is plainly an employer and its place: not a sentence ending the job above.
    else if ((b.gap || !info[b.index - 1] || pieces(b.text).length === 2) && starts(b) && pieces(b.text).length <= 2 && !(timeline && titleish(a) && over(a, b))) {
      // The PDF's: the employer, its place at the line's right end.
      const [company, place = ''] = pieces(b.text);
      found = { n: 1, company, place };
    }
    // "Google — Mountain View, CA" over "Software Engineer ⇥ Jan 2020 – Present": the employer and its
    // place on one line, split at its dash — neither names a role, and the second is a place.
    const [co, at, ...more] = found ? fieldsOf(found.company) : [];
    if (found && !found.place && at && !more.length && !ROLE.test(co) && !ROLE.test(at) && PLACE.test(at) && !CORPORATE.test(at)) found = { ...found, company: co, place: at };
    // "Acme Corp, Austin, TX": the place after a comma, as a city and its state or country.
    const placed = found && !found.place && placeAfterComma(found.company);
    if (placed) found = { ...found, company: placed[0], place: placed[1] };
    // One field: "Acme - Engineer" (the ATS text's job) is a job's title, not an employer over roles.
    if (!found || fieldsOf(found.company).length !== 1) return null;
    body.splice(body.length - found.n);
    return { company: found.company, place: found.place, lead: [] };
  };
  /** A dated `header` read as a role of `group` — or of a group whose employer is right over it — else no group. */
  const roleOfGroup = (header, active) => {
    const h = readHeader('experience', header);
    // A role's own place on the line under it, where it differs from the employer's (Word's).
    const placed = h.parts.length === 2 && header.length === 2 && pieces(header[1].text).length === 1 && PLACE.test(h.parts[1]);
    if (h.parts.length !== 1 && !placed) return null;
    const next = employerOver(header[0]) || (active && cur?.header[0]?.group?.company === active.company ? active : null);
    if (!next) return null;
    if (placed) header[header.length - 1] = { ...header[header.length - 1], hint: 'end' };
    header[0] = { ...header[0], group: next };
    return next;
  };

  // The title printed on the line over its dated line, one field before its date ("Bachelor of Science"
  // over "University of Oregon ⇥ 2014 – 2018", "Senior Engineer" over "Acme Corp ⇥ …"). A line is one
  // where it starts a block (first in the section or after a gap); right after the entry above (its
  // list or its title), only where it plainly names the role (or the degree) its dated line does not:
  // not the job above's last line ("Promoted twice in two years").
  const KIND = JOB.has(type) ? ROLE : type === 'education' ? DEGREE : null;
  // A school with its place at the right tab ("Harvard University ⇥ Cambridge, MA" over "Bachelor of
  // Arts in Economics ⇥ May 2025", the most common US student layout) is such a line too, as an employer
  // with its place is over a role (employerOver). Before, it was none: the school went into the
  // description, and the next school (or a "Relevant Coursework: …" line) became this degree's
  // (R5-HUNT11-EDU-SCHOOL-TAB-PLACE-OVER-DEGREE-DATE).
  const schoolPlaced = (b) => {
    const ps = pieces(b.text);
    return type === 'education' && ps.length === 2 && SCHOOL.test(ps[0]) && !DEGREE.test(ps[0]) && PLACE.test(ps[1]);
  };
  const titleLine = (b) => !b.bullet && !b.date && b.hint !== 'entry' && b.text.length <= 100 && !/[.!?:;,]$/.test(b.text)
    && !isMetaLine(b.text) && (pieces(b.text).length === 1 || schoolPlaced(b));
  const oneField = (L) => Boolean(L.date && !L.date.first && !L.bullet && L.hint !== 'entry' && SECOND_LINE.has(type) && datedFields(L.text).length === 1);
  // How `b` names its entry over `L`: 'kind' for the role (or degree) its dated line does not name;
  // for a school, 'school' for the school over a dated line that names the degree ("Stanford
  // University" over "MBA ⇥ 2013 – 2015"), the mirror of the degree over its school. Else null.
  const way = (b, L) => {
    const [field = ''] = datedFields(L.text);
    // A school with its place: the school's name alone ("…, MA" is no degree), over any dated line that
    // names no school ("Study Abroad Program ⇥ Jan 2024 – May 2024" names no degree either).
    // A "High School Diploma" names a degree, no school: "Boston Latin School ⇥ Boston, MA" over it was
    // no title, the diploma left with no school and the school in the entry above's text (R5-HUNT11 review).
    const school = SCHOOL.test(field.replace(/\bhigh\s+school\b/gi, ''));
    if (schoolPlaced(b)) return !school ? 'school' : null;
    if (KIND && KIND.test(b.text) && !KIND.test(field)) return 'kind';
    if (type === 'education' && SCHOOL.test(b.text) && !DEGREE.test(b.text) && DEGREE.test(field) && !school) return 'school';
    return null;
  };
  const names = (b, L) => Boolean(way(b, L));
  // A school right after the entry above is this entry's only where that entry's school is over its
  // dated line too: its header ends at its date (and named fields). Under "MBA ⇥ 2013 – 2015" over
  // "Stanford University", a line such as "Exchange semester at University of Tokyo" is that entry's
  // description, not the next degree's school (which is under the next degree's dated line).
  const schoolFirstAbove = () => {
    const last = cur?.header.filter((h) => !isMetaLine(h.text) && !h.over).at(-1); // a school's place over it aside (schoolPlaced)
    return !cur || Boolean(last?.date);
  };
  /** That line over `L`, or null. */
  const titleOver = (L) => {
    const body = pool();
    const b = body[body.length - 1];
    const before = b && info[b.index - 1];
    return oneField(L) && b && b.index === L.index - 1 && !L.gap && titleLine(b)
      && (b.gap || !before || ((before.bullet || cur?.header.includes(before) || way(b, L) === 'school') && names(b, L)
        && (way(b, L) !== 'school' || schoolFirstAbove()))) ? b : null;
  };
  // A school over its degree's dated line is its entry's title: the line under that dated line is no
  // second line of its header (a school the degree already has), but its place alone, or its text
  // ("Relevant Coursework: …"), or the next school's. Before, it became the degree's school.
  const schoolOver = (L) => {
    const b = type === 'education' && titleOver(L);
    return Boolean(b && (way(b, L) === 'school' || ((b.gap || !info[b.index - 1]) && SCHOOL.test(pieces(b.text)[0]) && !DEGREE.test(pieces(b.text)[0]))));
  };
  // The line under a dated line that is the next entry's title over its own dated line (the next degree
  // over the next school), where this entry's is over it too and names its degree (or role) the same
  // way: that entry's, not this one's second line. Before, "Bachelor of Science" under "Stanford
  // University ⇥ 2018 – 2020" became Stanford's degree, Stanford's own ("Master of Science", over it)
  // went into its description, and the University of Oregon had none. So with each school over its
  // "Degree ⇥ dates" line: the next school became this entry's, and this one's its description.
  const titleOfNext = (L, n) => {
    const b = titleOver(L);
    const m = info[n.index + 1];
    return Boolean(b && names(b, L) && m && !m.gap && oneField(m) && titleLine(n) && way(n, m) === way(b, L));
  };

  // A block with no date — first in the section, or after a blank line, up to the next one — whose
  // first line reads as a title, where the section's other entries are dated: an entry of its own (an
  // undated project, a freelance job, a certificate with no date: the ATS text's own). Before, it went
  // into the dated entry next to it, its title that entry's text, and a certificate "Additional
  // Information" (R5-HUNT8-UNDATED-ENTRY-MERGED). Not in a Markdown file's sections, whose entries are
  // its "###" headings and whose blank lines part an entry's paragraphs; nor in a custom section.
  const datedSection = type !== 'custom' && !info.some((l) => l.hint === 'entry') && info.some((l) => l.date);
  // No title but a sentence: three words or more in lower case that are no "of", "the"… (bracketed
  // words aside: "Resume Builder (react, node)").
  const sentence = (text) => text.replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((w) => /^\p{Ll}/u.test(w) && !SMALL.has(w)).length >= 3;
  const undatedEntry = (L) => {
    if (!datedSection || L.bullet || L.date || L.hint || (!L.gap && L.index > 0)) return false;
    if (L.text.length > 100 || /[.!?:;,]$/.test(L.text) || isMetaLine(L.text) || sentence(L.text)) return false;
    const block = [];
    for (let k = L.index + 1; k < info.length && !info[k].gap; k += 1) {
      if (info[k].date || info[k].hint === 'entry') return false;
      block.push(info[k]);
    }
    // A sentence run on to the next line ("…, cutting deploy" over "time by 80%"): a paragraph.
    if (block[0] && !block[0].bullet && /^\p{Ll}/u.test(block[0].text)) return false;
    // Right after a dated entry with nothing under it yet — its title, a blank line, then this — the
    // block is that entry's text ("Relevant Coursework" over its list, a paragraph), as it was before:
    // unless it is a line alone (with its named fields: the ATS text's next entry, after one with no
    // description), or it names a role (a degree, a school) as the section's entries do, or the entry
    // above has no text to hold (a certificate).
    if (cur && !cur.body.length && type !== 'certifications' && !block.every((b) => isMetaLine(b.text))
      && !(KIND && KIND.test(L.text)) && !(type === 'education' && SCHOOL.test(L.text))) return false;
    // A label over a part of the entry above, with text of its own or not ("Key Responsibilities",
    // "Highlights", "Relevant Coursework", "Activities", "Promoted to Senior Engineer"): that entry's
    // text, not an entry. Before, it became a blank entry of its own, its list taken from its entry
    // (R5-HUNT9-SUBHEADING-BECOMES-ENTRY).
    if (cur && SUBHEADING.test(L.text)) return false;
    return true;
  };

  for (let i = 0; i < info.length;) {
    const L = info[i];
    // Explicitly paired headings need no date or vocabulary clues. The employer
    // can end in "Inc." and a hidden date still starts a new job.
    const pair = type === 'experience' && `${L.text}\n${info[i + 1]?.text || ''}`;
    if (pair && (/^Employer: .+\nJob Title: ./i.test(pair) || /^Job Title: .+\nEmployer: ./i.test(pair))) {
      start([L, info[i + 1]]);
      group = null;
      i += 2;
      continue;
    }
    if (undatedEntry(L)) {
      // Its named fields under it ("Link: …", "Expires: … | ID: …") its own, as a dated entry's are:
      // they went into its description, which a certificate never shows.
      const header = [L];
      i += 1;
      while (i < info.length && !info[i].bullet && !info[i].gap && isMetaLine(info[i].text)) header.push(info[i++]);
      start(header);
      continue;
    }
    if (L.hint === 'entry') {
      const header = [L];
      i += 1;
      // Its date and named fields under it — a line of their own marked an entry too (a Word heading one
      // level deeper: Heading 3 "Mar 2021 – Present" under Heading 2 "Senior Engineer | Acme Corp").
      const under = (n) => (n.hint !== 'entry' ? Boolean(n.date) : Boolean(n.date?.first)) || isMetaLine(n.text);
      // Past a blank line too, a line of its dates ("### Senior Engineer — Acme Corp", a blank line, "Jan
      // 2020 – Present": Markdown with a blank line around each heading). Before, the date line began an
      // untitled entry of its own, with the entry's place and text, the titled one left undated
      // (R5-HUNT10-MD-BLANK-LINE-AFTER-ENTRY-HEADING-SPLITS-ENTRY). Not a sentence of its text.
      const dateLine = (n) => Boolean(n.date && (n.date.first || pieces(n.text).length > 1));
      // An undated heading's second field on the line under it, over its date line ("### Amazon", then
      // "**Senior Engineer**", then "*Jan 2020 – Present*"; "### University of Washington", "B.S. Computer
      // Science", "2012 – 2016"): the role or the degree, the entry's own. Before, it ended the header,
      // and the date line took it into an untitled entry of its own, the company left alone in the
      // titled one (R5-HUNT11-MD-ENTRY-HEADING-ROLE-LINE-SPLITS-ENTRY).
      const second = (n) => Boolean(n && !n.bullet && !n.date && !n.hint && n.text.length <= 100 && !/[.!?:;,]$/.test(n.text)
        && !isMetaLine(n.text) && pieces(n.text).length <= 2 && !sentence(n.text));
      const m = info[i + 1];
      // A place alone there ("### Amazon", "Seattle, WA", "*Jan 2020 – Present*") is the entry's location,
      // not its role or degree: the role read "Seattle, WA" (R5-HUNT11 review).
      const placeLine = (n) => pieces(n.text).length === 1 && PLACE.test(n.text) && !ROLE.test(n.text);
      const plain = (n) => n && !n.bullet && !n.gap && n.hint !== 'entry';
      let cap = 3;
      if (!L.date && second(info[i]) && m && !m.bullet && m.hint !== 'entry' && dateLine(m)) {
        const n = info[i++];
        header.push(placeLine(n) ? { ...n, hint: 'end' } : n);
      } else if (!L.date && second(info[i]) && plain(m) && second(m) && placeLine(info[i]) !== placeLine(m)
        && plain(info[i + 2]) && dateLine(info[i + 2])) {
        // Its role and its place a line each ("### Google", "Software Engineer", "Mountain View, CA",
        // "2017 – 2021"; a school's degree over its place): both the entry's, the place its location.
        // Before, the place ended the header, and the date line took the role into an untitled entry
        // of its own (R5-HUNT12-STACKED-PLACE-LINE-LOSES-COMPANY).
        for (const n of [info[i], m]) header.push(placeLine(n) ? { ...n, hint: 'end' } : n);
        i += 2;
        cap = 4;
      }
      while (i < info.length && !info[i].bullet && (!info[i].gap || dateLine(info[i])) && header.length < cap && under(info[i])) header.push(info[i++]);
      start(header);
      continue;
    }
    if (L.date && !L.bullet) {
      const header = [L];
      i += 1;
      // The Timeline's grouped roles: the employer, then each role's date alone over the role (R4-LO-01).
      const n = info[i];
      if (type === 'experience' && L.date.first && pieces(L.text).length === 1 && n && !n.bullet && !n.gap && !n.date && n.hint !== 'entry'
        && pieces(n.text).length === 1 && fieldsOf(n.text).length === 1 && n.text.length <= 60 && !/[.!?]$/.test(n.text)
        && !PLACE.test(n.text) && (ROLE.test(n.text) || pieces(pool()[pool().length - 1]?.text || '').length === 2)) {
        const g = employerOver(L, true) || (group && cur?.header[0]?.group?.company === group.company ? group : null);
        if (g) {
          group = g;
          header[0] = { ...L, group: g };
          header.push(info[i++]);
          if (info[i] && info[i].hint === 'end' && !info[i].gap) header.push(info[i++]);
          start(header);
          continue;
        }
      }
      if (L.date.first) {
        if (type === 'experience') group = null; // not a role of the group above
        // Its title line(s): the text lines right before it, not the previous entry's list.
        // A school in a side column stacks each field on a line of its own over its dates (Sidebar's
        // degree, school, field and place): up to four lines.
        const body = pool();
        // LinkedIn's "Save to PDF": an employer with several roles prints its name, then its total length
        // alone on a line ("5 years 2 months"), then each role over its dates and its place. The employer
        // is each role's company. Before, the length (or the role above's place) became the company, and
        // the employer went into the job above's text (R5-HUNT11-LINKEDIN-GROUPED-ROLES-COMPANY).
        const run = (ns) => ns.every((n, k) => n && !n.bullet && !n.date && (info[n.index + 1] === (ns[k + 1] || L)) && !(ns[k + 1] || L).gap);
        const one = (n) => n && !n.hint && n.text.length <= 80 && !/[.!?:;,]$/.test(n.text) && pieces(n.text).length === 1 && !isMetaLine(n.text);
        const [co, length, role] = body.slice(-3);
        const onRole = (n) => { header.unshift({ ...n, group: lengthGroup }); };
        if (type === 'experience' && body.length >= 3 && run([co, length, role]) && one(co) && LENGTH_ONLY.test(length.text) && one(role)) {
          body.splice(-3);
          lengthGroup = { company: co.text, place: '', lead: [] };
          onRole(role);
        } else if (type === 'experience' && lengthGroup && cur?.header[0]?.group === lengthGroup && run(body.slice(-1)) && one(body.at(-1))
          // The next role, over its dates: not a next employer's job, its company over its role ("Microsoft" over "Senior Engineer").
          // A role's text over it is no employer: "Leading the storage team" has words in lower case a
          // name has none of (R5-HUNT12-LINKEDIN-GROUPED-ROLE-DESC-BECOMES-COMPANY: it was the next role's company).
          // A name's particle is no such word: "Universidad de Chile" is the next employer (R5-HUNT12 review:
          // it went into the role above's text, and its role joined the group).
          && !(run(body.slice(-2)) && body.length >= 2 && one(body.at(-2)) && !PLACE.test(body.at(-2).text)
            && nameLike(body.at(-2).text))) {
          onRole(body.pop());
        } else {
          lengthGroup = null;
          let next = L;
          while (header.length < (type === 'education' ? 5 : 3) && body.length) {
            const prev = body[body.length - 1];
            if (prev.bullet || prev.index !== next.index - 1 || next.gap || prev.date) break;
            header.unshift(body.pop());
            next = prev;
          }
          // A job printed as its company, its role and its place a line each over its dates ("Google",
          // "Software Engineer", "Mountain View, CA", "2017 – 2021", in any order): the place is its
          // location, and the line over the two is its title's other field. Before, three lines were
          // the most, so the place became the company, and the company went into the job above's text
          // (R5-HUNT12-STACKED-PLACE-LINE-LOSES-COMPANY).
          const lone = (n) => n && !n.hint && pieces(n.text).length === 1 && fieldsOf(n.text).length === 1 && n.text.length <= 80 && !/[.!?:;,]$/.test(n.text) && !isMetaLine(n.text);
          const placeLine = (n) => lone(n) && PLACE.test(n.text) && !ROLE.test(n.text) && !CORPORATE.test(n.text);
          const titles = header.slice(0, -1);
          const at = titles.findIndex(placeLine);
          const prev = body[body.length - 1];
          if (JOB.has(type) && titles.length === 2 && at >= 0 && lone(titles[1 - at])) {
            // The line over them a name, not the job above's text: "Mentored junior engineers" or
            // "Kubernetes migration" stays there (R5-HUNT12 review: it became this job's role or company).
            if (prev && lone(prev) && !placeLine(prev) && !prev.bullet && !prev.date && prev.index === header[0].index - 1
              && !header[0].gap && !sentence(prev.text) && nameLike(prev.text)) {
              header[at] = { ...header[at], hint: 'end' };
              header.unshift(body.pop());
            } else if ((REGION_END.test(titles[at].text) || /^(?:remote|hybrid)$/i.test(titles[at].text)) && !placeAfterComma(titles[at].text)) {
              // None over them: the place ("Mountain View, CA", "Remote") is still the job's location, not
              // its company. Not "Google, Mountain View, CA": the company with its place, which entryOf parts.
              header[at] = { ...header[at], hint: 'end' };
            }
          }
        }
        // None over it, and the date alone on its line: the date prints above its entry's title (the
        // Timeline's rail: "Mar 2021 – Present", then "Role ⇥ Company", then the location). Its title is
        // the line under it, and for a type with a second line (a role, a degree) the one under that
        // when it holds two fields or a place. Before, such an entry had no title, and its title and
        // company went into its description (R2-148).
        // The one piece of the line that is not its dates names a role (or, for a school, a degree or a school),
        // and that alone: "Audit Manager, Hargreaves & Co, Leeds" has its company already, and the line under
        // it is the description's.
        const titleLine2 = (line) => {
          const rest = pieces(line.text).filter((p) => !readDateRange(p));
          return rest.length === 1 && (ROLE.test(rest[0]) || (type === 'education' && (DEGREE.test(rest[0]) || SCHOOL.test(rest[0]))))
            && inlinePair([rest[0]]).length === 1
            // A "High School Diploma" names a degree and no school (way() strips "high school" before SCHOOL too): the school under it is its own.
            && !(type === 'education' && DEGREE.test(rest[0]) && SCHOOL.test(rest[0].replace(/\bhigh\s+school\b/gi, '')));
        };
        const titleLike = (n) => n && !n.bullet && !n.gap && !n.date && n.hint !== 'entry' && n.text.length <= 100 && (!/[.!?]$/.test(n.text) || CORPORATE.test(n.text)) && !isMetaLine(n.text); // "Inc." ends a name, not a sentence
        if (header.length === 1 && pieces(L.text).length === 1 && titleLike(info[i])) {
          header.push(info[i++]);
          const n = info[i];
          if (SECOND_LINE.has(type) && titleLike(n) && (pieces(n.text).length > 1 || PLACE.test(n.text))) header.push(info[i++]);
        }
        // A date column set beside its title ("Jan 2020 – Present ⇥ Senior Engineer", Europass and CV-table
        // layouts): the line under it, a name or a place, is the title's second field (the company, the school).
        // Not a sentence of the description, which a name has no lower-case words in; not a label over its list
        // ("Key Responsibilities", "Main duties:"); not a place alone ("Remote", "Portland, OR"), which a
        // typed "Date | Role" over it names no company with (a school with its region code, "Boston University, MA",
        // is a school); and only where the entry's text follows it: a list, a gap, the next entry, a named field
        // ("GPA: 3.8", "Location: …", which the lines below take), the section's end or a sentence. (The sentence test
        // reads the first 300 characters: its pattern is time squared in a long run of "(".)
        else if (header.length === 1 && pieces(L.text).length === 2 && SECOND_LINE.has(type) && titleLine2(L) && titleLike(info[i])
          && pieces(info[i].text).length === 1 && !sentence(info[i].text) && !SUBHEADING.test(info[i].text) && !info[i].text.endsWith(':')
          && !/^(?:remote|hybrid)$/i.test(info[i].text)
          && !(REGION_END.test(info[i].text) && !placeAfterComma(info[i].text) && !(type === 'education' && SCHOOL.test(info[i].text)))
          && (nameLike(info[i].text) || PLACE.test(info[i].text) || CORPORATE.test(info[i].text))
          && (!info[i + 1] || info[i + 1].bullet || info[i + 1].gap || info[i + 1].date || info[i + 1].hint === 'entry'
            || isMetaLine(info[i + 1].text) || sentence(info[i + 1].text.slice(0, 300)))) header.push(info[i++]);
        // A job's place alone on the line under its dates, its title over them (LinkedIn's: "San
        // Francisco, California, United States"): its location. Before, it went into the description, or
        // became the next role's company.
        // Not the next job's company over its dates, or over its role over them ("Globex, Inc." or "Smith,
        // Jones" reads as a place): it became this job's location, the next job left with none (R5-HUNT11
        // review). A group's next role right under the place is the group's (LinkedIn's "Mountain View,
        // California" over "Software Engineer" over its dates).
        const n = info[i];
        const dated = (k) => Boolean(info[k] && !info[k].gap && info[k].date);
        const nextTitle = n && !header[0].group && (dated(i + 1)
          || (info[i + 1] && !info[i + 1].gap && !info[i + 1].bullet && !info[i + 1].date && dated(i + 2)));
        if (JOB.has(type) && header[0] !== L && n && !n.bullet && !n.gap && !n.date && !n.hint && pieces(n.text).length === 1
          && PLACE.test(n.text) && !ROLE.test(n.text) && !nextTitle && !readHeader(type, header).location) header.push({ ...info[i++], hint: 'end' });
      } else if (SECOND_LINE.has(type) && i < info.length) {
        const n = info[i];
        // A table row's or a paragraph's spacing can set the title's second line off by a blank line (Word's
        // two-cell "Company ⇥ dates" row over "Role"): still its second line when it names a role or a
        // degree and a list follows it right away.
        const spaced = n.gap && n.loose && pieces(n.text).length === 1 && (ROLE.test(n.text) || (type === 'education' && DEGREE.test(n.text)))
          && (info[i + 1] ? info[i + 1].bullet : type === 'education');
        if (!n.bullet && (!n.gap || spaced) && !n.date && n.hint !== 'entry' && n.text.length <= 100 && !/[.!?]$/.test(n.text)
          && !titleOfNext(L, n) && !(schoolOver(L) && !(pieces(n.text).length === 1 && PLACE.test(n.text)))) { header.push(n); i += 1; }
      }
      while (i < info.length && !info[i].bullet && !info[i].gap && isMetaLine(info[i].text)) header.push(info[i++]);
      if (type === 'experience' && !L.date.first) group = roleOfGroup(header, group);
      // Nothing under it but its named fields ("GPA: 3.9"), and its title over it (titleOver). Before,
      // that line went into the description, or the job above's.
      if (!header[0].group && header.slice(1).every((h) => isMetaLine(h.text)) && titleOver(L)) {
        const t = pool().pop();
        // A school with its place at the right tab: the school, and the place its location (the right tab's).
        if (schoolPlaced(t)) {
          const [school, place] = pieces(t.text);
          header.unshift({ ...t, text: school });
          header.push({ ...t, text: place, hint: 'end', over: true });
        } else header.unshift(t);
      }
      start(header);
      continue;
    }
    pool().push(L);
    i += 1;
  }

  if (!entries.length) {
    // No dates and no entry titles: an entry per line after a gap or a list (one line each for a
    // certificate or an award); a custom section's text stays one entry, as written.
    if (type === 'custom') return preamble.length ? [itemOf('custom', { description: richText(preamble) })] : [];
    for (const L of preamble) {
      const prev = cur?.body.length ? cur.body[cur.body.length - 1] : cur?.header[cur.header.length - 1];
      const starts = !L.bullet && (!cur || L.gap || prev?.bullet || type === 'certifications' || type === 'awards');
      if (starts) start([L]);
      else if (cur) cur.body.push(L);
      else start([{ ...L, text: L.text.replace(BULLET, '') }]);
    }
  } else if (preamble.length) {
    entries[0].body.unshift(...preamble);
  }
  const leads = JOB.has(type) ? sectionLeads(type, entries) : undefined;
  return entries.map((e) => entryOf(type, e.header, e.body, aside, leads));
}

/**
 * `lines` with Markdown's 'role' lines (markdownLines) as entries. A job's employer over its roles
 * (Experience's "Group roles by company": "### Acme", its place, then "#### Senior Engineer" and its
 * dates for each role) is no entry of its own: each role is one, `group` giving it the employer and
 * the place; a line under the employer that is no place leads the first role's description. Before,
 * the employer was an entry with no role and no dates, and each role one with no company (R4-IMP-09).
 * An entry with a date under it is no employer: a heading under it is an entry of its own.
 */
function roleEntries(type, lines) {
  if (!lines.some((l) => l.hint === 'role')) return lines;
  const out = [];
  let group = null;
  for (let k = 0; k < lines.length; k += 1) {
    const l = lines[k];
    if (l.hint === 'entry') {
      let next = k + 1;
      while (next < lines.length && !lines[next].hint) next += 1;
      const under = lines.slice(k + 1, next);
      const hasDate = under.some(dated);
      // Not an entry whose title holds a role and a company ("### Acme — Engineer" over "#### Highlights").
      const whole = (l.fields || fieldsOf(l.text)).length > 1 || pieces(l.text).length > 1;
      if (JOB.has(type) && lines[next]?.hint === 'role' && !hasDate && !whole) {
        const placeAt = under.findIndex((x) => PLACE.test(x.text));
        group = { company: l.text, place: placeAt >= 0 ? under[placeAt].text : '', lead: under.filter((x, i) => i !== placeAt), first: true };
        k = next - 1;
        continue;
      }
      group = null;
      out.push(l);
    } else if (l.hint === 'role') {
      out.push({ ...l, hint: 'entry', group: group && { ...group, lead: group.first ? group.lead : [] } });
      if (group) group.first = false;
    } else out.push(l);
  }
  return out;
}

/** Skills lines: "Category: a, b" as a group; a short line alone over a list as its category. */
function skillsOf(lines) {
  // Skills set apart at | • · as the editor writes them, at commas: "Python • SQL" is two skills, as
  // Tags, Bars and the Sidebar's Stacked print them. Before, each such line was one skill. A cell with
  // two categories in it ("Languages: Go | Tools: Git") is two groups.
  const NAMED = /^[^:,]{1,60}?\s*:/;
  const commas = (cell) => {
    const parts = cell.split(/\s+[|•·]\s+/).map((s) => s.trim()).filter(Boolean);
    const named = parts.filter((p) => NAMED.test(p)).length > 1;
    return parts.reduce((out, p) => (out.length && !(named && NAMED.test(p)) ? [...out.slice(0, -1), `${out[out.length - 1]}, ${p}`] : [...out, p]), []);
  };
  const texts = lines.map((l) => l.text.replace(BULLET, '').trim().split('\t').flatMap(commas).join('\t')).filter(Boolean);
  const items = [];
  for (let i = 0; i < texts.length; i += 1) {
    const cells = texts[i].split('\t').map((s) => s.trim()).filter(Boolean);
    // A label and its list set a tab (a gap in the PDF) apart, as a Word table or a tabbed line prints
    // "Languages:  Python, Go": the label alone is a category, not a skill. Without a colon the list must
    // have a comma, else "Python  SQL" is two skills of a grid row.
    // Without a colon the label must look like one (up to three capitalised words) and the list start with a letter.
    const label = cells.length === 2 && /^([^:,]{1,40}?)\s*(:?)$/.exec(cells[0]);
    const named = label && (label[2] || (/^\p{Lu}[\p{L}&/+#-]*(?: [\p{Lu}&][\p{L}&/+#-]*){0,2}$/u.test(label[1]) && /^\p{L}[^,]*,/u.test(cells[1])));
    if (named && !/:/.test(cells[1])) {
      items.push(itemOf('skills', { category: label[1], skills: cells[1] }));
      continue;
    }
    for (const t of cells) {
      const m = /^([^:,]{1,60}?)\s*:\s*(.+)$/.exec(t);
      if (m) { items.push(itemOf('skills', { category: m[1], skills: m[2] })); continue; }
      const next = texts[i + 1];
      if (cells.length === 1 && next && !/[,:]/.test(t) && t.length <= 40 && /,/.test(next) && !/:/.test(next)) {
        items.push(itemOf('skills', { category: t, skills: next }));
        i += 1;
        continue;
      }
      items.push(itemOf('skills', { category: '', skills: t }));
    }
  }
  return items;
}

const LEVEL = /\b(native|bilingual|fluent|proficient|professional|full professional|working|limited|conversational|intermediate|advanced|basic|beginner|elementary|upper[- ]intermediate|mother tongue|[abc][12])\b.*$/i;

/**
 * `text` split at each comma and semicolon that is not inside brackets: that is, not followed by a ")" before any
 * "(" or ")" — what text.split(/[,;](?![^()]*\))/) did, reading to the next bracket from each one (time squared in
 * a run of commas).
 */
function splitOutsideBrackets(text) {
  const closes = new Uint8Array(text.length + 1); // 1: the first bracket at or after the index is ")"
  for (let i = text.length - 1; i >= 0; i -= 1) {
    const c = text[i];
    closes[i] = c === ')' ? 1 : c === '(' ? 0 : closes[i + 1];
  }
  const parts = [];
  let from = 0;
  for (let i = 0; i < text.length; i += 1) {
    if ((text[i] === ',' || text[i] === ';') && !closes[i + 1]) { parts.push(text.slice(from, i)); from = i + 1; }
  }
  parts.push(text.slice(from));
  return parts;
}

/** Language lines: "English: Native", "English — Native", "English (Native)", two to a row in a grid. */
function languagesOf(lines) {
  const items = [];
  for (const line of lines) {
    let bare = null; // the language before on this line, with no level yet
    let last = null; // the language before on this line
    // Cells: at tabs and | • ·, and at commas and semicolons outside brackets — "English, Spanish,
    // French" is three languages, "English (Native), Spanish (Fluent)" two (R4-IMP-11).
    const cells = line.text.replace(BULLET, '').split(/\t|\s+[|•·]\s+/).flatMap(splitOutsideBrackets);
    const filled = cells.map((s) => s.trim()).filter(Boolean);
    for (const cell of filled) {
      const m = /^(.+?)\s*(?::|\s[—–-]\s|\()\s*(.+?)\)?$/.exec(cell);
      if (m) { last = itemOf('languages', { language: m[1], proficiency: m[2] }); items.push(last); bare = null; continue; }
      const level = LEVEL.exec(cell);
      // A level alone, set apart from its language ("English ⇥ Native", a PDF's grid cells two to a
      // row): the level of the language before it; a second one ("English: Full professional, C2") joins it.
      if (level && level.index === 0 && bare) { bare.proficiency = cell; bare = null; continue; }
      // So does a cell in lower case after a level ("Spanish: Working knowledge, written"): the level's rest.
      // (only the line's last cell: "Native, german, french" are languages).
      const rest = /^\p{Ll}/u.test(cell) && cell === filled.at(-1);
      if (last?.proficiency && ((level && level.index === 0) || rest)) { last.proficiency = `${last.proficiency}, ${cell}`; continue; }
      if (level && level.index === 0 && last) { last.proficiency = cell; continue; }
      if (level && level.index > 0) { last = itemOf('languages', { language: cell.slice(0, level.index).trim(), proficiency: level[0].trim() }); items.push(last); bare = null; continue; }
      bare = itemOf('languages', { language: cell, proficiency: '' });
      last = bare;
      items.push(bare);
    }
  }
  return items;
}

// ── The résumé ───────────────────────────────────────────────────────────────

/**
 * A résumé of the app's from the text of one: `input` is the text (a string) or its lines (strings,
 * or `{ text, hint }` from markdownLines and importFile.js). Classic, in the starter settings a JSON
 * Resume import gets; the store gives it its id and runs normalizeResume over it, as for any import.
 */
export function resumeFromText(input) {
  const all = toLines(input);

  // Blank lines and rules: a gap before the next line, and a rule marks the line over it a heading.
  const lines = [];
  let gap = false;
  let loose = false; // the gap is only a little wider than a line step (a PDF's table row or paragraph spacing): pdfLinesOfPages marks it
  for (const l of all) {
    if (!l.text) { loose = l.loose === true && (!gap || loose); gap = true; continue; }
    if (RULE.test(l.text)) {
      if (lines.length) lines[lines.length - 1].ruled = true;
      gap = true;
      loose = false;
      continue;
    }
    lines.push(gap && loose ? { ...l, gap, loose } : { ...l, gap });
    gap = false;
    loose = false;
  }

  // A title over the name — "Curriculum Vitae", "Résumé", "CV", how most UK and European CVs open — names
  // no one: it was the name, and the real one the job title. It is the document's own, and goes.
  while (lines.length > 1 && DOCUMENT_TITLE.test(lines[0].text)) lines.shift();

  // The name: the file's own, else the first line.
  const nameAt = Math.max(0, lines.findIndex((l) => l.hint === 'name'));
  // Only a heading after the name counts: a Word résumé whose name alone is styled Heading 1, its
  // section titles bold Normal text, marks no heading (R4-IMP-08).
  const hinted = lines.some((l, i) => i > nameAt && l.hint === 'heading');

  // Headings. A file that marks its headings (Word's Heading styles, Markdown's ##) is taken at its word;
  // and a known title in capitals or over a rule is one there too, as it is in a file with no marks (a
  // Word résumé with some sections styled as headings and the others typed in bold capitals).
  const headingAt = new Map();
  let seen = false;
  // In a file that marks its headings, an unmarked one in capitals must be of a type the file does not
  // mark itself; and inside an entry the file marks, not a part of that entry: "SKILLS" or "PROJECTS"
  // with another entry after it before the next heading (a job's own), or a title an entry uses for a
  // part of it anywhere ("KEY ACHIEVEMENTS", "OVERVIEW"). Any other title ("AWARDS", "EDUCATION", and
  // "SKILLS" after the last entry) starts its section: it stayed inside the last job (R4-LO-04).
  const marked = new Set(lines.filter((l, i) => i > nameAt && l.hint === 'heading').map((l) => headingType(l.text.replace(/\s*:$/, '').trim())));
  const entryAfter = (i) => {
    for (let j = i + 1; j < lines.length && lines[j].hint !== 'heading'; j += 1) if (lines[j].hint === 'entry' || lines[j].hint === 'role') return true;
    return false;
  };
  const ownPart = (text, i) => (['skills', 'projects'].includes(headingType(text)) && entryAfter(i)) || headingType(text) === 'summary'
    || /^(?:key)?achievements$|^recognitions$/.test(headingKey(text));
  let inEntry = false;
  // The type of the section a line is in, and whether the line under it holds a date: an employer or a
  // school typed in capitals over its entry's dated line ("ACME CORP" over "Senior Engineer ⇥ Jan 2020
  // – Present") is that entry's, not a section of its own. Before, it started a custom section named
  // after it, and the Experience or Education heading over it, left empty, was dropped.
  // Only first in its section (right under the heading), or where the section's first entry printed
  // its employer so: a line in capitals right after a job's list, over a dated line, in a section
  // whose entries do not ("TEACHING" over "Lecturer ⇥ Stanford ⇥ 2016 – 2017", with no blank line
  // between them: Word's spacing before a bold heading is none) still starts a section of its own.
  let within = null;
  let capsOver = false; // this section's first entry printed its employer or school in capitals over it
  const entriesIn = (t) => t && !['custom', 'summary', 'contact', 'skills', 'languages', 'interests'].includes(t);
  const overDate = (i) => {
    const n = lines[i + 1];
    return Boolean(n && !n.gap && !BULLET.test(n.text) && pieces(n.text).some((p) => readDateRange(p) || trailingDate(p)));
  };
  const capsEntry = (l, i) => entriesIn(within) && !l.gap && overDate(i) && (headingAt.has(i - 1) || capsOver);
  // In a file with no marks, a title in Title Case (no capitals, no rule) that a job or a project uses
  // for a part of it ("Key Achievements", "Tech Stack", "Tools"), inside a section of dated entries,
  // with another dated entry after it before the next heading: that entry's part, as ownPart is in a
  // marked file. Before, it started a section, and every later job or project went into it as awards
  // or skills (R5-HUNT9-TITLECASE-SUBHEADING-STARTS-SECTION). An achievement is dated by one year, so
  // only a job's range ("2018 – 2020") after "Key Achievements" keeps it a part: a Title-Case awards
  // section of dated awards is still one.
  const headingLike = (n) => {
    const t = n.text.replace(/\s*:$/, '').trim();
    if (n.ruled || BULLET.test(n.text) || t.length > 48) return false;
    return Boolean(headingType(t) && (isCaps(t) || n.gap || n.text.endsWith(':'))) || (isCaps(t) && n.gap && !/\d/.test(t)) || titleHeading(t);
  };
  // A known title in Title Case with no blank line before it ("Education", "Skills", "Experience"): a
  // Word résumé with no Heading styles sets its sections apart by a paragraph's space before, no empty
  // paragraph, and a compact text file by nothing. It is a heading too — not the header's (summary,
  // contact) nor a label a job or a school prints over a part of it (SUBHEADING: "Projects", "Awards",
  // "Technologies"; a "Skills" one is such a part only with another dated entry after it, partInEntry).
  // Before, it stayed in the section above, and every later section with it: the schools became jobs
  // and the skills a job's text (R5-HUNT11-TITLECASE-HEADING-NO-BLANK-LINE).
  const titleHeading = (t, skills = false) => {
    const known = headingType(t);
    return Boolean(known && titleCase(t) && known !== 'summary' && known !== 'contact' && (!SUBHEADING.test(t) || (skills && known === 'skills')));
  };
  const isAchievement = (text) => /^(?:key)?achievements$|^recognitions$/.test(headingKey(text));
  // Such a label itself: Title Case, not over a rule, of an achievement or skills title.
  const subLabel = (n) => {
    const t = n.text.replace(/\s*:$/, '').trim();
    return !n.ruled && !isCaps(t) && headingLike(n) && (isAchievement(t) || headingType(t) === 'skills');
  };
  const partInEntry = (l, text, i) => {
    if (!entriesIn(within) || l.ruled || isCaps(text) || headingAt.has(i - 1)) return false;
    const achievement = isAchievement(text);
    if (!achievement && headingType(text) !== 'skills') return false;
    // Only a line past the label's own block (after a blank line or a list) that is no "Label: value"
    // line: a next entry's. A dated line of the section's own ("Technical Skills" over "Languages:
    // Python" and "Certified: AWS Solutions Architect, 2021") kept it no section, the skills a bogus job.
    // Another such label on the way ("Key Achievements", then "Tech Stack") is the same entry's part and
    // does not end the search: it stopped there, and the next job, behind it, went into an Awards
    // section (R5-HUNT10-TITLECASE-SUBHEADING-PAIR-SWALLOWS-JOBS). Past it only a job's range counts: a
    // "Skills" section's own, then a "Key Achievements" one of awards dated by a year, is two sections.
    // Such a label's own block (the lines right under it) is its own, as the first label's is: a range
    // there ("Achievements" over "President, CS Club ⇥ 2014 – 2016") makes it a section of its own
    // entries, so this one too. Before, it read as a next job, and a "Skills" section over it went into
    // the last job's text, or became a job called "Technical Skills" (R5-HUNT10 review).
    let past = false;
    let own = false;
    let range = achievement;
    for (let j = i + 1; j < lines.length && (!headingLike(lines[j]) || subLabel(lines[j])) && !lines[j].ruled; j += 1) {
      const n = lines[j];
      if (subLabel(n)) { range = true; past = false; own = true; continue; }
      if (n.gap) { past = true; own = false; }
      if (BULLET.test(n.text)) { past = true; own = false; continue; }
      if ((!past && !own) || /^[^:\t]{1,40}:\s/.test(n.text)) continue;
      const dates = pieces(n.text).map((p) => readDateRange(p) || trailingDate(p)?.date).filter(Boolean);
      if (dates.some((d) => !range || (d.start && (d.end || d.current)))) return !own;
    }
    return false;
  };
  lines.forEach((l, i) => {
    if (i <= nameAt) return;
    if (l.hint === 'heading') inEntry = false;
    else if (l.hint === 'entry' || l.hint === 'role') inEntry = true;
    const text = l.text.replace(/\s*:$/, '').trim();
    const plain = !BULLET.test(l.text) && !/\t|\s\|\s|@/.test(text) && text.length <= 48 && !/[.!?,;]$/.test(text);
    let type = null;
    if (hinted) {
      if (l.hint === 'heading') type = headingType(text) || 'custom';
      else if (!l.hint && plain && !(inEntry && ownPart(text, i)) && (isCaps(text) || l.ruled) && !marked.has(headingType(text))) type = headingType(text);
    } else if (plain) {
      const known = headingType(text);
      // In Title Case with no gap (titleHeading): of another type than the section it is in, and in a
      // skills section no "Languages" over a list of them (skillsOf's category); not an entry's own line
      // right under its dated one, nor a role over it ("Volunteer" under "Red Cross ⇥ 2019 – 2020").
      const underDate = i > 0 && pieces(lines[i - 1].text).some((p) => readDateRange(p) || trailingDate(p));
      // Nor a hobby in an interests list a line each ("Hiking", "Volunteering", "Photography"): it
      // started a Volunteering section, the hobbies under it its entries (R5-HUNT11 review).
      const titled = titleHeading(text, true) && known !== within && !(within === 'skills' && known === 'languages')
        && !(within === 'interests' && known === 'volunteering')
        && !(ROLE.test(text) && (underDate || overDate(i)));
      if (known && (l.ruled || isCaps(text) || l.gap || l.text.endsWith(':') || i === nameAt + 1 || headingAt.size === 0 || titled)
        && !partInEntry(l, text, i)) type = known;
      else if (l.ruled && !/\d/.test(text)) type = 'custom';
      // An unknown title in Title Case after a blank line, named as a section is ("Research Experience",
      // "Teaching Experience", "Leadership Experience", "Community Involvement"): a custom section, as it
      // is in capitals. Before, it became a blank entry of the section above (a fake degree), and that
      // section's entries took its jobs (R5-HUNT11-TITLECASE-UNKNOWN-HEADING-BECOMES-ENTRY). No role
      // ("Head of Customer Experience"), nor a label inside an entry (SUBHEADING: "Selected Projects").
      // Nor an entry's own title right over its lines: a firm or a project named so ("Microsoft
      // Research" over "Research Intern ⇥ Jun 2019", "Internal Revenue Service" over "Analyst",
      // "Customer Churn Research" over its list) became a section of its own, its section's other
      // entries left behind (R5-HUNT11 review). Only "…Experience" is a section's name whatever is under
      // it; another such title is one with a blank line under it (or nothing).
      else if (seen && l.gap && titleCase(text) && SECTION_WORD.test(text) && !ROLE.test(text) && !SUBHEADING.test(text)
        && !/\d/.test(text) && text.split(/\s+/).length <= 5 && (/experiences?$/i.test(text) || !lines[i + 1] || lines[i + 1].gap)) type = 'custom';
      else if (seen && isCaps(text) && !capsEntry(l, i) && !/\d/.test(text) && text.replace(/[^\p{L}]/gu, '').length >= 4 && text.split(/\s+/).length <= 5 && !BARE_LABEL.test(text)) type = 'custom';
      if (!type && isCaps(text) && capsEntry(l, i)) capsOver = true;
    }
    if (type) { headingAt.set(i, { type, title: text }); seen = true; inEntry = false; within = type; capsOver = false; }
  });

  const firstHeading = [...headingAt.keys()][0] ?? lines.length;
  const personal = { name: '', title: '', email: '', phone: '', location: '', website: '', linkedin: '', github: '', summary: '', photo: null, hiddenFields: [] };
  const summary = [];
  const other = [];
  const asides = []; // entries' text with nowhere to go in them (entryOf's `aside`)

  // A town of more words that the job lines name with its region ("Round Rock" in "Dell, Round Rock, TX")
  // is a place whatever its words: the same town bare beside a contact in the header is the location (a
  // list of towns cannot hold them all). Never alone on a line or under the name, where it may be a
  // headline, and never one word: "Photographer" in "Photographer, Studio X, Austin, TX" is a title.
  let jobTowns = null;
  const jobTown = (s) => {
    if (!/\s/.test(s) || !BARE_TOWN.shaped(s) || ROLE.test(s)) return false;
    jobTowns ||= new Set(lines.flatMap((l) => l.text.split(/\t|\s+[|•·◆⋅∙▪—–-]\s+|\s{3,}/).map(townBeforeRegion)));
    return jobTowns.has(s.toLowerCase());
  };
  /** A town of more words, by its words or by the job lines, or one word with its region: for a piece with a contact beside it. */
  const knownTown = (s) => BARE_TOWN.named(s) || jobTown(s) || weakPlace(s, jobTown);
  const runOf = (piece) => contactRun(piece, knownTown);

  /**
   * Header lines: contacts to their fields, the rest to the summary (sentences) or aside. `alone`: a town
   * of several words that says it is one may be the location alone on a line (the header's, a "Contact"
   * heading's), not only beside a contact.
   */
  const takeContacts = (all, { spill, alone = false }) => {
    // A contact line that wrapped ends in the mark before its next field ("jane@x.com | Austin, TX |", then
    // "+1 512 555 0100"): the mark is no part of the last one. Only between two contact lines.
    const wrapped = (l, next) => next && WRAPPED.test(l.text) && headerPieces(l.text).some(isContact) && isContact(headerPieces(next.text)[0] || '');
    const ls = all.map((l, i) => (wrapped(l, all[i + 1]) ? { ...l, text: l.text.replace(WRAPPED, '') } : l));
    // A place a later line gives in full ("New York, NY") is the location, not a bare town above it.
    const placeAt = ls.map((l) => headerPieces(l.text).flatMap((p) => runOf(unbulleted(p)) || [p]).some((p) => contactOf(unbulleted(p))?.key === 'location'));
    // Whether a later line has one, for each line: asking each line to scan all the lines after it took time squared in the lines.
    const placeAfter = Array(ls.length + 1).fill(false);
    for (let i = ls.length - 1; i >= 0; i -= 1) placeAfter[i] = placeAfter[i + 1] || placeAt[i];
    let labelled = false; // the piece before said "Location" (the Sidebar's label over its value)
    for (const [k, l] of ls.entries()) {
      const leftover = [];
      let found = false;
      for (const listed of headerPieces(l.text).flatMap((p) => runOf(unbulleted(p)) || [p])) {
        const piece = unbulleted(listed);
        // The name over a contact: its value says what it is — and what is under "Location" is the place.
        if (BARE_LABEL.test(piece)) { labelled = /^(?:location|address)$/i.test(piece); continue; }
        const afterLabel = labelled;
        labelled = false;
        // A link shown as its label, "LinkedIn (https://…)": the address is the contact, and the label
        // it was shown as its Display label (R4-IMP-02).
        const linked = LINKED.exec(piece);
        const lc = linked && contactOf(linked[2]);
        if (lc && lc.key !== 'location') {
          if (personal[lc.key]) { leftover.push(listed); continue; }
          personal[lc.key] = lc.value;
          if (LABELLED_KEYS.has(lc.key) && linked[1]) personal[`${lc.key}Label`] = linked[1];
          continue;
        }
        const c = contactOf(piece);
        if (c) found = true;
        if (c && !personal[c.key]) personal[c.key] = c.value;
        // Under "Location" a short value with no digit or @ is the place, whatever its words ("Walnut Creek").
        else if (!c && afterLabel && !personal.location && LABEL_VALUE.test(piece)) { personal.location = piece; found = true; }
        else leftover.push(listed); // not a contact, or a second one of a kind
      }
      // A town with no region after it ("London", "Singapore", "San Francisco Bay Area") beside a contact
      // on its line, or LinkedIn's "… Area" alone on a line of the header: the location. Before, it went
      // to "Additional Information", the location left empty, even from the app's own exports
      // (R5-HUNT12-HEADER-ONE-WORD-CITY-LOST). One such piece only: two tell nothing. A town of several
      // words that says it is one ("Walnut Creek", "Greater Boston") is the location alone on its line too
      // (R5-HUNT13-HEADER-TOWN-SHAPE).
      const towns = personal.location || placeAfter[k + 1] ? [] : leftover.filter((p) => BARE_TOWN.test(unbulleted(p)) || (found && knownTown(unbulleted(p))));
      if (towns.length === 1 && (found || (alone && leftover.length === 1 && BARE_TOWN.named(unbulleted(towns[0]))))) {
        personal.location = unbulleted(towns[0]);
        leftover.splice(leftover.indexOf(towns[0]), 1);
      }
      if (leftover.length) spill(leftover.join(' | '), l.links);
    }
  };

  // The header: the name, then the job title unless the next line is a contact line.
  const head = lines.slice(0, firstHeading);
  if (head.length) {
    const nameLine = head[Math.min(nameAt, head.length - 1)];
    const [name, ...more] = headerPieces(nameLine.text);
    personal.name = tamed(name || '');
    const rest = [...head.slice(0, nameAt), ...(more.length ? [{ text: more.join('\t') }] : []), ...head.slice(nameAt + 1)];
    // The job title is the next line, or the one field set beside the name on its line (Compact's
    // Inline layout, "Name ⇥ Job Title"); a name line with more fields than that is a contact line.
    // Without a list mark before it: a bulleted contact list's first line is no job title.
    const t = rest[0] && more.length <= 1 ? { ...rest[0], text: unbulleted(rest[0].text) } : null;
    // A contact line set apart at dashes or commas is none either; one led by a field that is no
    // contact ("Backend Engineer — alex@kim.dev — Seattle, WA") gives the job title that field.
    const run = t && headerPieces(t.text).length === 1 ? runOf(t.text) : null;
    // A job title with a comma in it ("Product Manager, Payments") reads as a place: a role word says
    // it is the title, as the entries' rules check. Before, it became the location, and the real one
    // on the contact line went to "Additional Information".
    // Not a town with a role word in its name ("Hilton Head, SC", "Mentor, Ohio", "Lead, SD") alone under
    // the name: one that ends in a state or country is the title only when the header has its place elsewhere.
    const contact = t && contactOf(t.text);
    const placeElsewhere = () => rest.slice(1).some((l) => headerPieces(l.text).flatMap((p) => runOf(p) || [p]).some((p) => contactOf(p)?.key === 'location'));
    const role = contact?.key === 'location' && !LABEL.test(t.text) && ROLE.test(t.text) && (!REGION_END.test(t.text) || placeElsewhere());
    // Nor a contact's label ("EMAIL", the Sidebar's, over its value), nor a town that says it is one by
    // its words ("Walnut Creek" right under the name, no headline) unless a place is on a later line:
    // then it may be the headline after all.
    const placeLater = () => rest.slice(1).some((l) => headerPieces(l.text).flatMap((p) => runOf(p) || [p]).some((p) => contactOf(p)?.key === 'location' || BARE_TOWN.test(p)));
    const notTitle = t && (BARE_LABEL.test(t.text) || (BARE_TOWN.named(t.text) && !placeLater()));
    if (t && headerPieces(t.text).length === 1 && (!contact || role) && !notTitle && !run && t.text.length <= 80 && !/[.!?]$/.test(t.text)) {
      personal.title = t.text;
      rest.shift();
    } else if (run && !isContact(run[0])) {
      // A town first ("Walnut Creek — jane@x.com") is the location, no title: the line stays whole for
      // takeContacts. The field after it that is neither a contact nor a town ("Walnut Creek — Senior
      // Engineer — jane@x.com") is the title.
      const at = knownTown(run[0]) ? 1 : 0;
      if (run[at] && !isContact(run[at]) && !knownTown(run[at])) {
        personal.title = run[at];
        rest[0] = { ...t, text: run.filter((_, i) => i !== at).join('\t') };
      }
    }
    takeContacts(rest, {
      alone: true,
      spill: (text, links) => ((text.length >= 60 || /[.!?]$/.test(text)) ? summary : other).push({ text, links }),
    });
  }

  // The sections, each heading to the next.
  const sections = [];
  const starts = [...headingAt.keys()];
  starts.forEach((at, k) => {
    const { type, title } = headingAt.get(at);
    const body = lines.slice(at + 1, starts[k + 1] ?? lines.length);
    const name = tamed(title);
    if (type === 'summary') { summary.push(...body); return; }
    if (type === 'contact') {
      takeContacts(body, { alone: true, spill: (text, links) => other.push({ text, links }) });
      return;
    }
    // A heading with nothing under it keeps its words (R4-IMP-03): an unknown one is no section of its own.
    if (!body.length) { if (type === 'custom') other.push(title); return; }
    let items;
    if (type === 'skills') items = skillsOf(body);
    else if (type === 'languages') items = languagesOf(body);
    else if (type === 'interests') {
      const all = body.map((l) => l.text.replace(BULLET, '')).join(', ').split(/\s*[,;\t•·|]\s*/).filter(Boolean);
      items = [itemOf('interests', { interests: all.join(', ') })];
    } else items = entriesOf(type, body, (heading, texts) => asides.push(itemOf('custom', { title: heading, description: richText(texts) })));
    if (items.length) sections.push(sectionOf(type, name, items));
  });

  personal.summary = richText(summary);
  const extra = [...(other.length ? [itemOf('custom', { description: richText(other) })] : []), ...asides];
  if (extra.length) sections.push(sectionOf('custom', 'Additional Information', extra));

  return {
    id: newId('resume'),
    // The name the Dashboard shows, with a "|" the user typed in theirs back (untyped), as in personal.
    name: personal.name ? `${untyped(personal.name)} Resume` : 'Imported Resume',
    updatedAt: Date.now(),
    dataVersion: DATA_VERSION, // built now: no migration applies
    template: 'classic',
    settings: getStarterSettings('classic'),
    personal: untyped(personal),
    sections: untyped(sections),
    coverLetter: { ...BASE_COVER_LETTER },
  };
}
