// A long salary text ("CHF 120'000 – 140'000 plus bonus, …") kept its one line and stretched the List's
// Salary column, pushing the dates and the contact off the screen. It is cut at a width of its own by a block
// inside the cell, as a contact is (103-r4-dvis-18), and its title holds the whole text. The fake DOM has no
// layout: this pins where the classes are, on the real ListView.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const tokens = (el) => (el?.getAttribute('class') || '').split(/\s+/);
const salary = "CHF 120'000 – 140'000 plus bonus, a relocation budget and 25 days of leave";

/** The Salary cell of a list holding one job. */
async function salaryCell(job, check) {
  const { ListView } = await loadModule('/src/components/job/ListView.jsx');
  const page = await render(ListView, { jobs: [job], resumes: [], onNavigate() {}, onDelete() {} });
  try {
    const at = page.all().filter((el) => el.tagName === 'TH').findIndex((el) => el.textContent.trim() === 'Salary');
    check(page.all().filter((el) => el.tagName === 'TD')[at]);
  } finally { await page.view.unmount(); }
}

it('a long salary ends in an ellipsis at the column\'s width, with the whole text in its title', async () => {
  await salaryCell({ ...acme, salary }, (cell) => {
    const [block] = cell.childNodes;
    assert.equal(block.tagName, 'DIV', 'a block inside the cell: a table cell ignores max-width');
    for (const t of ['max-w-[140px]', 'truncate']) assert.ok(tokens(block).includes(t), `${t}: ${tokens(block).join(' ')}`);
    assert.equal(block.textContent, salary);
    assert.equal(block.getAttribute('title'), salary);
  });
});

it('a job with no salary keeps its dash, with no title', async () => {
  await salaryCell({ ...acme, salary: '' }, (cell) => {
    assert.equal(cell.textContent, '—');
    assert.equal(cell.childNodes[0].getAttribute('title'), null);
  });
});
