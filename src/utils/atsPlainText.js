import { parseRichText } from './richText.js';
import { formatDate, presentLabel } from './dates.js';
import { resolveSection } from '../templates/pdf/shared/templateSectionDefaults.js';
import { templateId } from '../constants/templates.js';
import { CONTACT_FIELDS, contactItems, linkOverride, namesAddress } from './contacts.js';

/**
 * The ATS plain-text export (Export → ATS Text, and the ATS tab's Copy / Download): the résumé as
 * plain text for pasting into Workday / Taleo forms. Each section prints the fields its PDF renderer
 * and the Word export print (R2-001): Interests used to print a heading over nothing, an award, a
 * reference and a custom entry their title alone, a certificate no expiry, ID or link, a project
 * no dates — and a description holding a list printed the list alone, as a one-line description
 * next to legacy bullets was dropped for them. Hidden entries and every field hidden with its eye
 * stay out (AUD-10). Dates print in Design → Date format, and Section Options → Show dates / Show
 * location and an experience section's Order apply as in the PDF (R2-064), an unset one as the
 * résumé's template prints it (resolveSection): it printed every date as stored and every date and
 * location the options hid.
 */

const RULE = '----------------------------------------';

/** The contact fields that carry a "Link URL" override (website, LinkedIn, GitHub). */
const LINK_KEYS = new Set(CONTACT_FIELDS.filter(({ link }) => link).map(({ key }) => key));

/** A paragraph typed as a bullet ("• …", "- …"), not "-5%": printed as the list item it reads as. */
const TYPED_BULLET = /^[•\-*–—◦▪▸‣⁃]\s+/;

/**
 * Rich text (a description, the summary) as the lines the PDF prints, in its order, through the
 * parse the PDF and Word use: a paragraph as typed (one line per line break), a list item as
 * "* …" — nested ones indented, a numbered one with its number ("3. …"), a paragraph inside one
 * under its text — and every entity decoded.
 */
function richTextLines(html) {
  const out = [];
  for (const block of parseRichText(html)) {
    const lines = block.runs.map((r) => r.text).join('').split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    lines.forEach((line, i) => {
      if (block.marker) {
        const pad = '  '.repeat(Math.max(0, block.indent - 1));
        out.push(i ? `${pad}  ${line}` : `${pad}${block.marker.length === 1 ? '*' : block.marker} ${line}`);
      } else if (block.inList && block.indent > 0) {
        // A paragraph inside a list item (an <li> holding two <p>) starts at that item's text, as in the
        // PDF and the Markdown, so it reads as part of the bullet, not a line of its own (R5-HUNT2).
        out.push(`${'  '.repeat(block.indent - 1)}  ${line}`);
      } else if (TYPED_BULLET.test(line)) {
        out.push(`* ${line.replace(TYPED_BULLET, '')}`);
      } else {
        out.push(line);
      }
    });
  }
  return out;
}

/** An entry's description (unless hidden), then its legacy bullets, as the PDF prints them. */
function bodyLines(item, hidden) {
  const lines = hidden.has('description') ? [] : richTextLines(item.description);
  for (const b of Array.isArray(item.bullets) ? item.bullets : []) {
    const text = String(b ?? '').replace(/\s+/g, ' ').trim();
    if (text) lines.push(`* ${text}`);
  }
  return lines;
}

const joined = (parts, sep) => parts.filter(Boolean).join(sep);

/**
 * One entry's lines, by section type; a multi-line entry ends with a blank line. `f(key)` is the
 * field, '' when its eye hides it. `settings` are the résumé's (its Date format); `opts` the
 * section's options, read as the PDF and Word read them: Show dates off prints no date, Show
 * location off no location where the section offers it, Order the company or the role first.
 */
function entryLines(type, item, f, hidden, settings, opts) {
  const body = () => bodyLines(item, hidden);
  const date = (key) => (opts.showDates !== false ? formatDate(f(key), settings) : '');
  const place = () => (opts.showLocation !== false ? f('location') : '');
  // "Present" for a current job, education, project or volunteering role (R2-150).
  const end = hidden.has('endDate') || opts.showDates === false ? '' : (item.current ? presentLabel(settings) : date('endDate'));
  const range = () => joined([date('startDate'), end], ' - ');
  switch (type) {
    case 'experience':
    case 'volunteering': {
      // Experience's "Group roles by company" (R2-147) is left out here on purpose: every role keeps its
      // own "Company - Role" line, the form an ATS parser reads a job in — a role under an employer
      // heading would read as a job without a company.
      const org = f('company') || f('org');
      if (type === 'experience' && settings.workday) return [
        joined([org, range()], '\t'), joined([f('role'), place()], '\t'), ...body(), '',
      ];
      return [
        type === 'experience' && opts.titleOrder !== 'role' ? joined([org, f('role')], ' - ') : joined([f('role'), org], ' - '),
        joined([range(), place()], ' | '),
        ...body(), '',
      ];
    }
    case 'education':
      if (settings.workday) return [
        joined([f('institution'), range()], '\t'),
        joined([joined([f('degree'), f('fieldOfStudy')], ', '), place(), f('gpa') ? `GPA: ${f('gpa')}` : ''], '\t'),
        ...body(), '',
      ];
      return [
        // "BSc, Computer Science - MIT", the PDF's and the Markdown's form; with no degree, "Computer
        // Science - MIT". It printed "BSc - in Computer Science - MIT".
        joined([joined([f('degree'), f('fieldOfStudy')], ', '), f('institution')], ' - '),
        joined([range(), place(), f('gpa') ? `GPA: ${f('gpa')}` : ''], ' | '),
        ...body(), '',
      ];
    case 'skills':
      return [f('category') && f('skills') ? `${f('category')}: ${f('skills')}` : (f('skills') || f('category'))];
    case 'languages':
      return [f('language') && f('proficiency') ? `${f('language')}: ${f('proficiency')}` : f('language')];
    case 'interests':
      return [String(f('interests')).split(',').map((s) => s.trim()).filter(Boolean).join(', ')];
    case 'projects':
      return [
        joined([f('name'), f('technologies') ? `(${f('technologies')})` : ''], ' '),
        range(),
        f('url') ? `Link: ${f('url')}` : '',
        ...body(), '',
      ];
    case 'certifications':
      return [
        joined([f('name') || f('title'), f('issuer'), date('date')], ' - '),
        joined([date('expiry') ? `Expires: ${date('expiry')}` : '', f('credentialId') ? `ID: ${f('credentialId')}` : ''], ' | '),
        f('url') ? `Link: ${f('url')}` : '',
        '',
      ];
    case 'awards':
      return [joined([f('title'), f('issuer')], ' - '), date('date'), ...body(), ''];
    case 'references':
      return [
        f('name'),
        joined([f('jobTitle'), f('company')], ', '),
        f('relationship'),
        joined([f('email'), f('phone')], ' | '),
        '',
      ];
    default: // custom, and any type this build does not know; the PDF prints its location whatever the options
      return [
        joined([f('title') || f('name'), f('subtitle')], ' - '),
        joined([date('date'), f('location')], ' | '),
        ...body(), '',
      ];
  }
}

/**
 * A section's lines under its heading: each shown entry's, the empty ones left out. Interests print
 * as one list, as the PDF prints every entry's interests as one row of chips.
 */
function sectionLines(section, items, settings, template) {
  const lines = [];
  for (const item of items) {
    const hidden = new Set(item.hiddenFields || []);
    const f = (k) => (hidden.has(k) ? '' : (item[k] || ''));
    const own = entryLines(section.type, item, f, hidden, settings, resolveSection(section, templateId(template)).settings);
    lines.push(...own.filter((line, i) => line || (i === own.length - 1 && own.some(Boolean))));
  }
  if (section.type === 'interests') return [lines.filter(Boolean).join(', ')].filter(Boolean);
  return lines;
}

/**
 * Generates ATS-optimized Plain Text (perfect for pasting into Workday / Taleo forms)
 */
export function generateAtsPlainText(resume) {
  if (!resume) return '';
  const lines = [];
  const p = resume.personal || {};
  const hiddenPersonal = new Set(p.hiddenFields || []);

  // Header
  if (p.name) lines.push(p.name.toUpperCase());
  if (p.title) lines.push(p.title);

  // Contacts line: the fields contactItems prints, in its order (CONTACT_FIELDS) — the PDF, Word and
  // Markdown order — with each value as typed, not its "Display label" or bare domain: plain text
  // carries no links, so the full URL is what a parser or recruiter can still follow (R4-DOUT-13). A
  // website / LinkedIn / GitHub with a "Link URL" override prints that address instead — the one the
  // PDF, Word and Markdown link to — so a handle typed in the field does not lose it; one the PDF would
  // not follow (a javascript: address) is not printed (R5-HUNT4-ATS-TEXT-IGNORES-LINK-URL-OVERRIDE). One
  // typed as just a scheme ("https://", "www.", "https://www") names no address: it prints its Display
  // label, as every other export does, not the bare scheme (R5-HUNT12-ATS-TEXT-BARE-SCHEME-UNDER-LABEL,
  // R5-HUNT12-REVIEW-ATS-HOSTLESS-WWW-UNDER-LABEL).
  const contacts = contactItems(p).map(({ key, value, href }) => {
    const url = LINK_KEYS.has(key) && href ? linkOverride(key, p) : '';
    const typed = String(p[key]).trim();
    return url || (LINK_KEYS.has(key) && !namesAddress(typed) ? value : typed);
  });
  if (contacts.length) lines.push(contacts.join(' | '));
  lines.push('');

  // Summary
  const summary = hiddenPersonal.has('summary') ? [] : richTextLines(p.summary);
  if (summary.length) lines.push('PROFESSIONAL SUMMARY', RULE, ...summary, '');

  // Sections: a heading only over something printed under it.
  const sections = Array.isArray(resume.sections) ? resume.sections : [];
  for (const s of sections) {
    if (!s || s.visible === false) continue;
    const items = (Array.isArray(s.items) ? s.items : []).filter((item) => item && item.visible !== false);
    const body = sectionLines(s, items, resume.settings || {}, resume.template);
    if (!body.some(Boolean)) continue;
    // A title the user cleared prints only the rule, as the PDF does: it printed the type's internal
    // key ('CUSTOM'). A section with no title at all (never normalized) keeps its type.
    const title = s.title == null ? s.type : String(s.title).trim();
    lines.push(...(title ? [String(title).toUpperCase()] : []), RULE, ...body, '');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
