import { ATS_PROFESSIONAL, applicationSection } from '@/constants/atsProfessional';
import { defaultSettings } from '@/utils/defaultData';
import { standardizeSectionsForAts } from '@/utils/atsChecker';
import { CONTACT_FIELDS, contactHref } from '@/utils/contacts';
import { printedEntries, sectionPrints } from '@/utils/entryPrints';
import { hasRichText, parseRichText, sanitizeRichText } from '@/utils/richText';
import { SECTION_TYPE_DEFAULTS } from '@/utils/defaultDataSectionTypes';

// Every rule here was seen on a live portal: docs/ats/live-portal-results.md.

const LABELLED_LIST = /^[^:,.]{2,40}: [^,]+,/; // "Tech: React, Node.js"

// Labels are opt-in. Preserve the original values, even for a title that
// looks like a company followed by a dash and a more familiar title.
function label(name, value) {
  if (!value || !String(value).trim() || String(value).startsWith(name + ': ')) return value;
  return name + ': ' + value;
}

// Transform decoded text runs only. Quotation marks in tags and link targets
// are markup, and a quoted passage can span several formatted runs.
function smartQuotes() {
  let previous = '';
  return (text, first) => {
    if (first) previous = '';
    const result = text.replace(/"/g, (_, at) => {
      const before = at ? text[at - 1] : previous;
      return !before || /[\s([{]/.test(before) ? '“' : '”';
    });
    if (text) previous = text.at(-1);
    return result;
  };
}

function workdayJob(item) {
  const job = { ...item, role: label('Job Title', item.role), company: label('Employer', item.company) };
  if (item.description) job.description = sanitizeRichText(item.description, smartQuotes());
  if (Array.isArray(item.bullets)) job.bullets = item.bullets.map(b => typeof b === 'string' ? smartQuotes()(b) : b);
  return job;
}

function workdaySection(section) {
  const items = section.items || [];
  // The employer leads: from a title line first, "SPX - Engineer", portals took "SPX" for the employer.
  if (section.type === 'experience') return { ...section, title: 'Work Experience', settings: { ...section.settings, alignment: 'left', titleOrder: 'company' }, items: items.map(workdayJob) };
  if (section.type === 'education') return { ...section, title: 'Education', settings: { ...section.settings, alignment: 'left' } };
  if (section.type === 'skills' && !/^\s*technical skills\s*$/i.test(section.title)) return { ...section, title: 'Skills' };
  return section;
}

// Compact only a single, explicitly international number. Never guess the
// country, remove a trunk prefix or merge a second number or extension.
function compactPhone(value) {
  const phone = String(value || '').trim();
  if (!/^\+[1-9][\d ().-]+$/.test(phone) || /\(\s*0\s*\)/.test(phone)) return value;
  const compact = phone.replace(/[ ().-]/g, '');
  return /^\+\d{7,15}$/.test(compact) ? compact : value;
}

// Portals read the text, not the link. Lever joined two bare addresses, one under the other, into one.
function wholeAddresses(personal) {
  const own = { ...personal };
  for (const { key, link } of CONTACT_FIELDS) {
    const address = link && contactHref(key, personal);
    if (address) own[key] = own[`${key}Label`] = address;
  }
  return own;
}

// SmartRecruiters read a place at the end of the degree's line as the school, or no school at all.
function schoolWithPlace(item) {
  const hidden = item.hiddenFields || [];
  if (!item.institution || !item.location || hidden.includes('institution') || hidden.includes('location')) return item;
  return { ...item, institution: `${item.institution}, ${item.location}`, location: '' };
}

// Workday drops a last line such as "Tech: React, Node.js" from the last job, but keeps it as a list item.
function listLabelledLines(item) {
  if (!item.description) return item;
  let lists = 0; // open around the tag: a list item's own paragraph stays in its item
  const description = item.description.replace(/<(\/?)[uo]l\b[^>]*>|<p(?: [^>]*)?>([^]*?)<\/p>/g, (tag, close, line) => {
    if (line === undefined) lists += close ? -1 : 1;
    else if (!lists && LABELLED_LIST.test(line.replace(/<[^>]+>/g, ''))) return `<ul><li>${line}</li></ul>`;
    return tag;
  });
  return { ...item, description };
}

function readableItems(section) {
  const items = section.items || [];
  if (section.type === 'experience') return { ...section, items: items.map(listLabelledLines) };
  if (section.type === 'education' && section.settings.showLocation !== false) return { ...section, items: items.map(schoolWithPlace) };
  if (section.type === 'certifications') return { ...section, items: items.map((item) => ({ ...item, urlLabel: '' })) }; // its address prints
  return section;
}

// Workday ends the last job at Education or Skills. It read Certifications there as more of that job.
// Bring the nearest of the two under the jobs, unless one already follows them or nothing does.
function endTheJobs(sections) {
  const known = (s) => ['education', 'skills'].includes(s.type) && sectionPrints(s);
  const jobs = sections.findLastIndex((s) => s.type === 'experience' && sectionPrints(s));
  const after = sections.slice(jobs + 1);
  const next = after.find(sectionPrints);
  const own = after.find(known) || sections.slice(0, jobs + 1).findLast(known);
  if (jobs < 0 || !next || next === own || !own) return sections;
  return sections.filter((s) => s !== own).flatMap((s) => (s === sections[jobs] ? [s, own] : [s]));
}

// Under a last job that ends in a labelled list, Workday missed the heading "Skills" of one résumé and read every skill
// into that job. "Key Skills" and "Professional Skills" cost another the list. "Technical Skills" kept all six tried whole.
function technicalSkills(sections) {
  const printed = sections.filter(sectionPrints);
  const jobs = printed.findLastIndex((s) => s.type === 'experience');
  const skills = printed[jobs + 1];
  if (jobs < 0 || skills?.type !== 'skills') return sections;
  const last = printedEntries(printed[jobs]).at(-1);
  const line = last.hiddenFields?.includes('description') ? null : parseRichText(last.description).at(-1);
  if (!line || !LABELLED_LIST.test(line.runs.map((r) => r.text).join('').trim())) return sections;
  return sections.map((s) => (s === skills ? { ...s, title: 'Technical Skills' } : s));
}

// Workday read a summary under no heading as one more job, and left the phone and email empty.
function headedSummary(personal) {
  if (!hasRichText(personal.summary) || personal.hiddenFields?.includes('summary')) return [];
  const section = SECTION_TYPE_DEFAULTS.custom('application_summary');
  return [applicationSection({ ...section, title: 'Summary', items: [{ ...section.items[0], description: personal.summary }] })];
}

/** A temporary download from any design. Keep the original photo, paper, content and preferences in the editor. */
export function applicationCopy(r, { workday = false } = {}) {
  const preset = { templatePreset: ATS_PROFESSIONAL };
  // plainText: no link targets in the PDF, which Workday pastes into the page's last job, and no "Name · Page 2", which
  // SmartRecruiters pastes into the job that crosses the page; typed bullets in Word.
  // Contacts share a line: on a line of its own, SmartRecruiters missed the city.
  const settings = { ...defaultSettings('classic', preset), ...preset, contactLayout: 'justify', keepJobTogether: true, plainText: true };
  if (r.settings?.pageSize) settings.pageSize = r.settings.pageSize;
  if (workday) settings.workday = true;
  const personal = { ...wholeAddresses(r.personal), photo: null };
  if (personal.phone) personal.phone = compactPhone(personal.phone);
  const summary = headedSummary(personal);
  if (summary.length) personal.summary = '';
  const sections = [...summary, ...technicalSkills(endTheJobs(standardizeSectionsForAts((r.sections || []).map(applicationSection)).map(readableItems)))];
  return {
    ...r, template: 'classic', settings, personal,
    sections: workday ? sections.map(workdaySection) : sections,
  };
}
