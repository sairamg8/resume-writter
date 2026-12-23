// A follow-up date set on a job was shown nowhere the jobs are listed: the Board's card drew no pill for it
// (a card with only that date had no footer at all) and the List had no column. Both now show it, the List
// sorts by it, and a closed job's passed follow-up is not called overdue. The real KanbanView and ListView
// (tests/pdf/fake-dom.mjs, loaded through Vite). Fictional data only.
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, loadModule } from './harness.mjs';
import { acme, dayFromToday, render } from './100-r4-job-helpers.mjs';

before(setup);
after(teardown);

const quiet = { ...acme, appliedDate: '', deadline: '', todos: [] };
const kids = (el) => el.childNodes.filter((n) => n.nodeType === 1);

async function board(job) {
  const { KanbanView } = await loadModule('/src/components/job/KanbanView.jsx');
  return render(KanbanView, { jobs: [job], updateJob() {}, onNavigate() {}, onDelete() {} });
}

async function list(jobs) {
  const { ListView } = await loadModule('/src/components/job/ListView.jsx');
  const page = await render(ListView, { jobs, resumes: [], onNavigate() {}, onDelete() {} });
  const headers = () => page.all().filter((el) => el.tagName === 'TH');
  const rows = () => page.all().filter((el) => el.tagName === 'TR' && el.getAttribute('class')?.includes('cursor-pointer'));
  return {
    page, headers, rows,
    /** The text of `row`'s cell under the header `label`. */
    cell: (row, label) => kids(row)[headers().findIndex((th) => th.textContent.trim() === label)].textContent,
  };
}

it('a card whose only date is its follow-up shows it', async () => {
  const page = await board({ ...quiet, followUpDate: dayFromToday(1) });
  try {
    assert.match(page.text(), /Follow up tomorrow/);
  } finally { await page.view.unmount(); }
});

it('a passed follow-up is overdue on an open job\'s card, and only a date on a closed one', async () => {
  const late = dayFromToday(-4);
  const open = await board({ ...quiet, followUpDate: late });
  try {
    assert.match(open.text(), /4d overdue/);
  } finally { await open.view.unmount(); }
  const closed = await board({ ...quiet, status: 'rejected', followUpDate: late });
  try {
    assert.match(closed.text(), /Follow up/);
    assert.doesNotMatch(closed.text(), /overdue/);
  } finally { await closed.view.unmount(); }
});

it('a card with a late deadline and a late follow-up says which is which', async () => {
  const page = await board({ ...quiet, deadline: dayFromToday(-3), followUpDate: dayFromToday(-4) });
  try {
    assert.match(page.text(), /Follow up 4d overdue/, 'before: "3d overdue" and "4d overdue", and nothing said of what');
    assert.doesNotMatch(page.text(), /Follow up 3d overdue/, 'the deadline is not called one');
  } finally { await page.view.unmount(); }
});

it('the list has a Follow-up column, with a dash for a job that has none and the text of a date it cannot read', async () => {
  const jobs = [
    { ...quiet, id: 'a', company: 'Acme', followUpDate: dayFromToday(1), updatedAt: 3 },
    { ...quiet, id: 'b', company: 'Beta Labs', followUpDate: '', updatedAt: 2 },
    { ...quiet, id: 'c', company: 'Cobalt', followUpDate: 'next week', updatedAt: 1 },
  ];
  const { page, rows, cell } = await list(jobs);
  try {
    const [a, b, c] = rows();
    // Its column says what the day is for: said again in every row, it pushed the row's buttons out of a laptop's window.
    assert.match(cell(a, 'Follow-up'), /^Tomorrow/);
    assert.doesNotMatch(cell(a, 'Follow-up'), /Follow up/);
    assert.equal(cell(b, 'Follow-up'), '—');
    assert.equal(cell(c, 'Follow-up'), 'next week');
  } finally { await page.view.unmount(); }
});

it('the Follow-up header sorts by the day, jobs without one last', async () => {
  const jobs = [
    { ...quiet, id: 'a', company: 'Acme', followUpDate: '' },
    { ...quiet, id: 'b', company: 'Beta Labs', followUpDate: dayFromToday(9) },
    { ...quiet, id: 'c', company: 'Cobalt', followUpDate: dayFromToday(2) },
  ];
  const { page, headers, rows, cell } = await list(jobs);
  try {
    const header = headers().find((th) => th.textContent.trim() === 'Follow-up');
    assert.ok(header, 'a Follow-up column');
    page.fire(kids(header)[0], 'onClick');
    assert.deepEqual(rows().map((row) => /Acme|Beta Labs|Cobalt/.exec(cell(row, 'Company'))[0]), ['Cobalt', 'Beta Labs', 'Acme']);
  } finally { await page.view.unmount(); }
});

it('the row an empty list shows spans every column', async () => {
  const { page, headers } = await list([]);
  try {
    const cell = page.all().find((el) => el.tagName === 'TD');
    assert.equal(page.props(cell).colSpan, headers().length);
  } finally { await page.view.unmount(); }
});
