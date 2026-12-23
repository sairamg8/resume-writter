// A job's interviews (src/utils/jobInterviews.js): the order they are listed in, which one is next and which are
// over at a given moment, those of the next two weeks over every job, the words for when one is, and the edits the
// job page saves. Every day is the user's local one. Run: node --test tests/unit/job-interviews.unit.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  interviewValues, interviewWhen, isBlankInterview, isInterviewOver, nextInterview, sortedInterviews, upcomingInterviews,
  withInterview, withoutInterview,
} from '../../src/utils/jobInterviews.js';

const iv = (id, date = '', time = '', rest = {}) => ({ id, date, time, kind: '', notes: '', ...rest });
const ids = (list) => list.map((x) => x.id);
const job = (interviews, rest = {}) => ({ id: 'a', company: 'Acme', status: 'interview', interviews, ...rest });
/** Thursday 24 September 2026, 10:30 in the user's own time. */
const NOW = new Date(2026, 8, 24, 10, 30);

test('sorted by day then time: no time after the timed ones of its day, no day last, and the list given is untouched', () => {
  const list = Object.freeze([
    iv('undated'), iv('untimed', '2026-09-24'), iv('late', '2026-09-24', '15:00'), iv('early', '2026-09-24', '09:00'),
    iv('before', '2026-09-23', '18:00'), iv('undated-timed', '', '08:00'),
  ]);
  assert.deepEqual(ids(sortedInterviews(list)), ['before', 'early', 'late', 'untimed', 'undated-timed', 'undated']);
  assert.equal(list[0].id, 'undated');
  assert.deepEqual(sortedInterviews(undefined), []);
});

test('a day or a time another tool wrote its own way is read, and one that cannot be is as if not set', () => {
  const list = [iv('pm', '24 Sep 2026', '2:30 PM'), iv('noon', '2026-09-24', '12:15 pm'), iv('short', '2026/9/24', '9:05'), iv('words', 'next week', 'after lunch'), iv('odd', '2026-02-31', '25:99')];
  assert.deepEqual(ids(sortedInterviews(list)), ['short', 'noon', 'pm', 'words', 'odd']);
  assert.deepEqual(interviewValues(list[0]), { date: '2026-09-24', time: '14:30', kind: '', notes: '' });
  assert.deepEqual(interviewValues(list[3]), { date: 'next week', time: 'after lunch', kind: '', notes: '' });
  assert.deepEqual(interviewValues(null), { date: '', time: '', kind: '', notes: '' });
});

// An imported interview's day and time written as one: the time was shown nowhere, and the day was the one in Greenwich.
test("a day and time written as one timestamp are the user's own day and time, and one at midnight is a day alone", () => {
  for (const date of [new Date(2026, 8, 24, 14, 30).toISOString(), '2026-09-24T14:30', '2026-09-24 14:30:00']) {
    const one = iv('x', date);
    assert.deepEqual(interviewValues(one), { date: '2026-09-24', time: '14:30', kind: '', notes: '' }, date);
    assert.match(interviewWhen(one), /24 Sep.*, 14:30$/);
    assert.deepEqual([isInterviewOver(one, NOW), isInterviewOver(one, new Date(2026, 8, 24, 14, 31))], [false, true], date);
  }
  for (const date of ['2026-09-24T00:00:00.000Z', '2026-09-24 00:00']) {
    assert.deepEqual(interviewValues(iv('x', date)), { date: '2026-09-24', time: '', kind: '', notes: '' }, date);
  }
  assert.equal(interviewValues(iv('x', '2026-09-24T14:30:00Z', '9:00')).time, '09:00', 'a time of its own is the one');
});

test('a change to an interview written as one timestamp keeps the day and time it does not name', () => {
  const one = iv('x', new Date(2026, 8, 24, 14, 30).toISOString(), '', { kind: 'HR Round' });
  const saved = (values) => withInterview([one], { id: 'x', ...values })[0];
  assert.deepEqual(saved({ notes: 'Room 4' }), { ...one, date: '2026-09-24', time: '14:30', notes: 'Room 4' });
  assert.deepEqual(saved({ date: '2026-09-25' }), { ...one, date: '2026-09-25', time: '14:30' });
  assert.deepEqual(saved({ time: '' }), { ...one, date: '2026-09-24', time: '' }, 'a time taken out stays out');
});

test('an interview is over once its day is, or today once its time has passed; undated or untimed today it is not', () => {
  const over = (date, time) => isInterviewOver(iv('x', date, time), NOW);
  assert.deepEqual([over('2026-09-23'), over('2026-09-23', '23:59'), over('2026-09-24', '10:29')], [true, true, true]);
  assert.deepEqual([over('2026-09-24', '10:30'), over('2026-09-24', '10:31'), over('2026-09-24'), over('2026-09-25', '00:00'), over('')], [false, false, false, false, false]);
});

test('the next interview is the soonest one not over, of an open job only', () => {
  const list = [iv('later', '2026-10-01', '09:00'), iv('past', '2026-09-24', '09:00'), iv('today', '2026-09-24', '16:00'), iv('undated')];
  assert.equal(nextInterview(job(list), NOW).id, 'today');
  assert.equal(nextInterview(job(list), new Date(2026, 8, 24, 16, 1)).id, 'later');
  assert.equal(nextInterview(job(list), new Date(2026, 9, 2)), null, 'an undated one is not next');
  for (const status of ['rejected', 'withdrawn', 'on_hold']) assert.equal(nextInterview(job(list, { status }), NOW), null, status);
  assert.equal(nextInterview(job(undefined), NOW), null);
  assert.equal(nextInterview(undefined, NOW), null);
});

test('the upcoming interviews of every open job, soonest first, the last day of the range included', () => {
  const a = job([iv('a2', '2026-10-08', '09:00'), iv('a1', '2026-09-24', '11:00'), iv('a0', '2026-09-24', '10:00'), iv('a3', '2026-10-09')]);
  const b = job([iv('b1', '2026-09-24', '10:45')], { id: 'b' });
  const closed = job([iv('c1', '2026-09-25')], { id: 'c', status: 'rejected' });
  const got = upcomingInterviews([a, b, closed], NOW);
  assert.deepEqual(got.map((x) => [x.job.id, x.interview.id]), [['b', 'b1'], ['a', 'a1'], ['a', 'a2']]);
  assert.equal(got[1].interview, a.interviews[1], 'the interview itself, not a copy');
  assert.deepEqual(upcomingInterviews([a], NOW, 1).map((x) => x.interview.id), ['a1']);
  assert.deepEqual(upcomingInterviews([], NOW), []);
});

test('when an interview is, in words: the local day, the year only when it is not this one', () => {
  const year = new Date().getFullYear();
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekday = (y) => DAYS[new Date(y, 8, 24).getDay()];
  assert.equal(interviewWhen(iv('x', `${year}-09-24`, '10:00')), `${weekday(year)} 24 Sep, 10:00`);
  assert.equal(interviewWhen(iv('x', `${year}-09-04`)), `${DAYS[new Date(year, 8, 4).getDay()]} 4 Sep`);
  assert.equal(interviewWhen(iv('x', `${year + 1}-09-24`, '9:00')), `${weekday(year + 1)} 24 Sep ${year + 1}, 09:00`);
  assert.equal(interviewWhen(iv('x', '2020-01-01')), 'Wed 1 Jan 2020');
  assert.equal(interviewWhen(iv('x', '', '10:00')), 'Date to be set');
  assert.equal(interviewWhen(null), 'Date to be set');
  assert.equal(interviewWhen(iv('x', 'next week', 'after lunch')), 'next week, after lunch', 'what cannot be read is shown as written');
});

test('saving adds an interview with an id of its own, or changes the one with that id where it is', () => {
  const list = Object.freeze([iv('x', '2026-09-24', '10:00', { kind: 'HR Round', notes: 'Room 4', from: 'import' }), iv('y')]);
  const added = withInterview(list, { date: '2026-09-30', time: '', kind: ' Final Round ', notes: '' });
  assert.equal(added.length, 3);
  assert.match(added[2].id, /^iv_/);
  assert.deepEqual({ ...added[2], id: '' }, { id: '', date: '2026-09-30', time: '', kind: 'Final Round', notes: '' });
  const changed = withInterview(list, { id: 'x', time: '11:00' });
  assert.deepEqual(changed[0], { ...list[0], time: '11:00' }, 'a field not named keeps its value');
  assert.equal(changed[1], list[1]);
  assert.equal(withInterview(undefined, { kind: 'Offer' }).length, 1, 'a job that never had the list');
});

test('a change to an interview that is gone, deleted in another tab, saves nothing', () => {
  const list = [iv('x', '2026-09-24')];
  assert.equal(withInterview(list, { id: 'gone', time: '10:00', kind: 'HR Round' }), list);
});

test('a day is saved as YYYY-MM-DD however it was written; one that cannot be read stays as written', () => {
  assert.equal(withInterview([], { date: ' 24 Sep 2026 ' })[0].date, '2026-09-24');
  assert.equal(withInterview([iv('x', '2026/9/24')], { id: 'x', time: '10:00' })[0].date, '2026-09-24', 'an imported one is put right by any edit');
  assert.equal(withInterview([], { date: 'next week' })[0].date, 'next week');
});

// Needs jobDay (src/utils/normalizeJob.js) to read a year from 0 to 99 as 20xx.
test('an interview day whose year was typed in two digits is saved as 20xx', () => {
  assert.equal(withInterview([], { date: '0026-10-15' })[0].date, '2026-10-15');
});

test('an interview with no date, no kind and no notes is not saved', () => {
  const list = [iv('x', '2026-09-24')];
  assert.equal(withInterview(list, { date: '', time: '10:00', kind: ' ', notes: '\n' }), list);
  assert.equal(withInterview(list, { id: 'x', date: '' }), list, 'an edit cannot blank one: it is deleted instead');
  assert.deepEqual([isBlankInterview({ time: '10:00' }), isBlankInterview({ notes: 'Bring ID' })], [true, false]);
});

test('an interview is taken out by its id', () => {
  const list = [iv('x'), iv('y')];
  assert.deepEqual(ids(withoutInterview(list, 'x')), ['y']);
  assert.equal(withoutInterview(list, 'gone'), list);
});
