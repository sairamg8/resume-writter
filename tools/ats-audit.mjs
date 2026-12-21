// Export diagnostics only. Uses fictional data, writes JSON to stdout, never contacts a job site.
// Run from the repository root with Node, installed project dependencies and Poppler's pdftotext.
import { pathToFileURL } from 'node:url';
import { setup, teardown, resume, section, experience, render, readDocx, loadModule, TEMPLATES } from '../tests/pdf/harness.mjs';
import { hasPdftotext, pdftotext } from '../tests/pdf/extractors.mjs';
import { fieldProblems, scoreFields, truthFields } from '../tests/pdf/ats-fields.mjs';
import { truthBlocks, score, problems } from '../tests/pdf/ats-parse.mjs';
import { TEMPLATE_PRESETS } from '../src/constants/templatePresets.js';
import { pdfLines, docxLines } from '../src/utils/importFile.js';
import { resumeFromText } from '../src/utils/importText.js';
import { jobFields, readPdfLines } from '../src/utils/parserText.js';
import { dateRange, formatDate, parseMonthYear } from '../src/utils/dates.js';
import { generateAtsPlainText } from '../src/utils/atsPlainText.js';

const personal = {
  name: 'Avery Quinn', title: 'Platform Engineer', email: 'avery.quinn@example.com',
  phone: '+1 503 555 0142', location: 'Portland, OR', linkedin: 'linkedin.com/in/avery-quinn-example',
};
const jobs = [
  { role: 'Senior Platform Engineer', company: 'Northwind Systems', location: 'Portland, OR',
    startDate: 'Apr 2023', endDate: '', current: true, description: '<ul><li>Reduced queue latency by 35%.</li></ul>' },
  { role: 'Software Developer', company: 'Northwind Systems', location: 'Portland, OR',
    startDate: 'Feb 2020', endDate: 'Mar 2023', description: '<ul><li>Automated service deployments.</li></ul>' },
  { role: 'Data Analyst', company: 'Lakeside Analytics', location: 'Seattle, WA',
    startDate: 'Jul 2018', endDate: 'Jan 2020', description: '<ul><li>Built financial dashboards.</li></ul>' },
];
const schools = [
  { institution: 'Evergreen University', degree: 'M.S.', fieldOfStudy: 'Data Science', startDate: 'Sep 2016', endDate: 'Jun 2018' },
  { institution: 'Harbor College', degree: 'B.S.', fieldOfStudy: 'Computer Science', startDate: 'Aug 2012', endDate: 'May 2016' },
];
const skills = [
  { category: 'Languages', skills: 'Python, C++, C#, SQL' },
  { category: 'Tools', skills: '.NET, Git, Docker, AWS' },
];
const single = { roleFirst: true, settings: { contactStyle: 'bar', contactLayout: 'single', dateFormat: 'MMM YYYY' } };

function fixture({ settings, grouped = false, long = false, international = false, roleFirst = false } = {}) {
  const history = jobs.map((job, i) => ({
    ...job,
    ...(international && i < 2 ? { company: 'Fabrikam Technologies, Ltd.', location: 'Hyderabad, India' } : {}),
    ...(long ? { description: '<ul>' + Array.from({ length: 14 }, (_, k) =>
      `<li>Implemented data quality checks for service ${i + 1} in release ${k + 1}, documenting recovery steps for operators.</li>`).join('') + '</ul>' } : {}),
  }));
  return resume({
    personal: international ? { ...personal, name: 'Renée D’Souza', phone: '+91 90000 00000', location: 'Hyderabad, India' } : personal,
    settings,
    sections: [
      experience(history, { groupRoles: grouped, ...(roleFirst ? { titleOrder: 'role' } : {}) }),
      section('education', schools), section('skills', skills),
      section('certifications', [{ name: 'Cloud Developer', issuer: 'Example Academy', date: 'Jun 2024', expiry: 'Jun 2027', credentialId: 'DEV-0142' }]),
    ],
  });
}

const norm = (s) => String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
const date = (v) => {
  const parsed = parseMonthYear(v);
  return parsed ? [parsed.y, parsed.m].join('-') : norm(v);
};
const body = (s) => norm(String(s ?? '').replace(/<[^>]*>/g, ' '));
const items = (cv, type) => cv.sections.filter((s) => s.type === type).flatMap((s) => s.items);
const skillList = (cv) => items(cv, 'skills').flatMap((x) => (x.skills || '').split(',')).map(norm).sort();

// Compare by position. Swapping two roles, losing a month or reassigning a bullet must be visible.
function compare(source, lines) {
  const got = resumeFromText(lines);
  const differences = [];
  function check(field, expected, actual, normalize = norm) {
    if (normalize(expected) !== normalize(actual)) differences.push({ field, expected, actual: actual ?? null });
  }
  for (const key of Object.keys(personal)) {
    const clean = key === 'phone' ? (v) => norm(v).replace(/\D/g, '')
      : key === 'linkedin' ? (v) => norm(v).replace(/^https?:\/\//, '').replace(/\/$/, '') : norm;
    check('personal.' + key, source.personal[key], got.personal[key], clean);
  }
  for (const [type, keys] of [
    ['experience', ['role', 'company', 'location', 'startDate', 'endDate', 'current', 'description']],
    ['education', ['institution', 'degree', 'fieldOfStudy', 'startDate', 'endDate']],
    ['certifications', ['name', 'issuer', 'date', 'expiry', 'credentialId']],
  ]) {
    const want = items(source, type);
    const found = items(got, type);
    check(type + '.count', want.length, found.length);
    want.forEach((item, i) => {
      for (const key of keys) {
        const clean = ['startDate', 'endDate', 'date', 'expiry'].includes(key) ? date : key === 'description' ? body : norm;
        check(`${type}[${i}].${key}`, item[key], found[i]?.[key], clean);
      }
    });
  }
  check('skills', skillList(source), skillList(got), JSON.stringify);
  return differences;
}

async function audit(cv, { pdfjs, renderResumeDocx, analyzeAtsScore, printedJobs }) {
  const pdf = await render(cv);
  const word = new Uint8Array(await (await renderResumeDocx(cv)).arrayBuffer());
  const { xml, texts } = readDocx(word);
  const pages = await readPdfLines(pdf.slice(), { lib: pdfjs });
  const truth = truthFields(cv);
  // The raw text check uses the selected display format. The structured check above
  // compares against stored months, so deliberate year-only formatting is visible too.
  const ranges = [...items(cv, 'experience'), ...items(cv, 'education')].map((item) =>
    dateRange(item.startDate, item.current ? 'Present' : item.endDate, cv.settings));
  const credentials = items(cv, 'certifications').flatMap((item) =>
    [item.credentialId, formatDate(item.date, cv.settings), formatDate(item.expiry, cv.settings)]);
  const blocks = [...truthBlocks(cv), { id: 'dates-and-id', atoms: [...ranges, ...credentials] }];
  const readers = pdftotext(pdf);
  return {
    appScore: analyzeAtsScore(cv).totalScore, pages: pages.length, pdfBytes: pdf.length, wordBytes: word.length,
    tables: (xml.match(/<w:tbl[\s>]/g) || []).length, drawings: (xml.match(/<w:drawing[\s>]/g) || []).length,
    preview: jobFields(pages, printedJobs(cv)),
    poppler: readers.flatMap(([label, text]) => fieldProblems(label, scoreFields(truth, text))),
    rawText: [...readers, ['Word body', texts.join('\n')]].flatMap(([label, text]) =>
      problems(label, score(blocks, text), { order: false })),
    pdf: compare(cv, await pdfLines(pdf.slice(), pdfjs)),
    docx: compare(cv, await docxLines(word)),
    text: compare(cv, generateAtsPlainText(cv)),
  };
}

export async function auditCases(professional = false, names) {
  if (!hasPdftotext) throw new Error('Install Poppler pdftotext to include the independent PDF readers.');
  const { pdfjs } = await setup();
  const { withTemplate } = await loadModule('/src/utils/templateSwitch.js');
  const { renderResumeDocx } = await loadModule('/src/utils/wordExport.js');
  const { analyzeAtsScore, printedJobs } = await loadModule('/src/utils/atsChecker.js');
  const cases = {
    ...Object.fromEntries(TEMPLATES.map((id) => [id, withTemplate(fixture(), id)])),
    ...Object.fromEntries(Object.entries(TEMPLATE_PRESETS).map(([id, p]) => [id, withTemplate(fixture(), p.engine, id)])),
    'sidebar-single': withTemplate(fixture({ settings: { sidebarSingleColumn: true } }), 'sidebar'),
    'sidebar-mixed': withTemplate(fixture({ settings: { layoutColumns: 'mixed' } }), 'sidebar'),
    'classic-grouped': fixture({ grouped: true }),
    'classic-long': fixture({ long: true }),
    'classic-international': fixture({ international: true }),
    'classic-numeric': fixture({ settings: { dateFormat: 'MM/YYYY' } }),
    'classic-year-only': fixture({ settings: { dateFormat: 'YYYY' } }),
    'classic-role-first': fixture({ roleFirst: true }),
    'classic-bar': fixture({ settings: { contactStyle: 'bar' } }),
    'classic-single': fixture(single),
    'classic-single-long': fixture({ ...single, long: true }),
    'classic-single-international': fixture({ ...single, international: true }),
  };
  const { applicationCopy } = professional ? await loadModule('/src/utils/applicationCopy.js') : {};
  const results = {};
  for (const [name, cv] of Object.entries(cases)) {
    if (names && !names.includes(name)) continue;
    results[name] = await audit(professional ? applicationCopy(cv) : cv, { pdfjs, renderResumeDocx, analyzeAtsScore, printedJobs });
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await auditCases(process.argv.includes('--professional')), null, 2));
  } finally {
    await teardown();
  }
}
