// A short résumé in the Sidebar design (one job, one bullet) was read across its two columns: too few lines stand
// alone on a side for isTwoColumns, so "CERTIFICATIONS" and the job's bullet came out as one line. A section heading
// at the left edge of each side says there are two columns. The pages are hand-built text items; all names are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pdfLinesOfPages } from '../../src/utils/importFile.js';
import { resumeFromText } from '../../src/utils/importText.js';

const BOLD = 'g_d0_f1';
const line = (y, ...parts) => parts.map(([str, x, w, h = 10, font = 'g_d0_f2']) => ({ str, x, y, w, h, font }));
const texts = (items) => pdfLinesOfPages([items]).map((l) => l.text).filter(Boolean);

test('a short page with a section heading on each side is read a column at a time', () => {
  const lines = pdfLinesOfPages([[
    ...line(780, ['PROFESSIONAL EXPERIENCE', 220, 150]),
    ...line(770, ['Avery Quinn', 30, 90, 18]),
    ...line(752, ['Data Engineer', 30, 70], ['Engineer', 220, 50], ['Apr 2023 – Present', 480, 85]),
    ...line(738, ['Portland, OR', 30, 60], ['Northwind Systems', 220, 90]),
    ...line(724, ['CERTIFICATIONS', 30, 90], ['• Built services.', 220, 80]),
    ...line(706, ['Cloud Foundations — Data Track', 30, 140, 10, BOLD]),
    ...line(694, ['Northwind Academy', 30, 90]),
    ...line(682, ['Jun 2022', 30, 45]),
  ]]);
  const { sections } = resumeFromText(lines);
  const items = (type) => sections.filter((s) => s.type === type).flatMap((s) => s.items);
  assert.deepEqual(items('certifications').map((c) => [c.name, c.issuer, c.date]), [['Cloud Foundations — Data Track', 'Northwind Academy', 'Jun 2022']], JSON.stringify(lines));
  assert.deepEqual(items('experience').map((j) => [j.role, j.company, j.description]), [['Engineer', 'Northwind Systems', '<ul><li>Built services.</li></ul>']], JSON.stringify(lines));
});

test('one column with fields at the right, or with a grid of skills, is still read across', () => {
  assert.deepEqual(texts([
    ...line(780, ['Avery Quinn', 30, 90, 18]),
    ...line(752, ['EXPERIENCE', 30, 70]),
    ...line(738, ['Engineer', 30, 50], ['Apr 2023 – Present', 480, 85]),
    ...line(724, ['Northwind Systems', 30, 90], ['Portland, OR', 480, 60]),
    ...line(706, ['SKILLS', 30, 40]),
    ...line(692, ['Languages', 30, 50], ['Tools', 300, 30]),
    ...line(680, ['Go, Rust', 30, 45], ['Git, Docker', 300, 55]),
  ]), ['Avery Quinn', 'EXPERIENCE', 'Engineer\tApr 2023 – Present', 'Northwind Systems\tPortland, OR', 'SKILLS', 'Languages\tTools', 'Go, Rust\tGit, Docker']);
});
