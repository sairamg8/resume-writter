// The Job Tracker's List has more columns than a laptop has room for beside the sidebar, and its last one, the delete
// button, was past the right edge of the table's box with nothing to say so. Its cell is held at that edge now, and the
// other columns pass under it. Not on a phone: there the Status column would be the one under it. The fake DOM has no
// layout, so this pins the classes on the real ListView; tests/playwright/job-pages-fit.spec.mjs measures the page in
// Chromium. Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const tokens = (el) => (el?.getAttribute('class') || '').split(/\s+/);
const cellsOf = (row) => row.childNodes.filter((n) => n.nodeType === 1);

/** `check(header, row)` with the cells of the list's header and of its one job's row. */
async function withList(check) {
  const { ListView } = await loadModule('/src/components/job/ListView.jsx');
  const job = { ...acme, appliedDate: '2026-09-01', deadline: '2026-12-25', followUpDate: '2026-12-26' };
  const page = await render(ListView, { jobs: [job], resumes: [], onNavigate() {}, onDelete() {} });
  try {
    const [header, row] = page.all().filter((el) => el.tagName === 'TR').map(cellsOf);
    check(header, row);
  } finally { await page.view.unmount(); }
}

it('the delete button\'s cell and the header over it are held at the table\'s right edge, and nothing shows through them', async () => {
  await withList((header, row) => {
    assert.match(row.at(-1).textContent + header.at(-1).textContent, /Actions/);
    for (const cell of [header.at(-1), row.at(-1)]) {
      for (const t of ['sm:sticky', 'sm:right-0', 'sm:bg-cv-surface']) assert.ok(tokens(cell).includes(t), `${cell.tagName} ${t}: ${tokens(cell).join(' ')}`);
      assert.ok(!tokens(cell).includes('sticky'), `not on a phone: ${tokens(cell).join(' ')}`);
    }
    assert.ok(tokens(row.at(-1)).includes('group-hover:bg-hovered'), 'it takes the row\'s colour under the pointer');
  });
});

it('a day stands on one line: "2026-12-" was over "25"', async () => {
  await withList((header, row) => {
    for (const label of ['Applied', 'Deadline', 'Follow-up']) {
      const cell = row[header.findIndex((th) => th.textContent.trim() === label)];
      assert.ok(tokens(cell).includes('whitespace-nowrap'), `${label}: ${tokens(cell).join(' ')}`);
    }
  });
});
