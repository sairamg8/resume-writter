import { ATS_PROFESSIONAL, applicationSection } from '@/constants/atsProfessional';
import { defaultSettings } from '@/utils/defaultData';
import { standardizeSectionsForAts } from '@/utils/atsChecker';
import { sanitizeRichText } from '@/utils/richText';

// Workday trials are opt-in. Preserve the original values, even for a title
// that looks like a company followed by a dash and a more familiar title.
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
  if (section.type === 'experience') return { ...section, title: 'Work Experience', settings: { ...section.settings, alignment: 'left' }, items: items.map(workdayJob) };
  if (section.type === 'education') return { ...section, title: 'Education', settings: { ...section.settings, alignment: 'left' }, items: items.map(item => ({
    ...item, degree: label('Degree', item.degree), fieldOfStudy: label('Major', item.fieldOfStudy),
  })) };
  if (section.type === 'skills') return { ...section, title: 'Skills' };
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

/** A temporary download from any design. Keep the original photo, paper, content and preferences in the editor. */
export function applicationCopy(r, { workday = false } = {}) {
  const preset = { templatePreset: ATS_PROFESSIONAL };
  const settings = { ...defaultSettings('classic', preset), ...preset, keepJobTogether: true };
  if (r.settings?.pageSize) settings.pageSize = r.settings.pageSize;
  const personal = { ...r.personal, photo: null };
  const sections = standardizeSectionsForAts((r.sections || []).map(applicationSection));
  if (workday) {
    settings.workday = true;
    if (personal.phone) personal.phone = compactPhone(personal.phone);
  }
  return {
    ...r, template: 'classic', settings, personal,
    sections: workday ? sections.map(workdaySection) : sections,
  };
}
