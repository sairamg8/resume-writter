// A job's interviews — `interviews: [{ id, date: 'YYYY-MM-DD', time: 'HH:MM', kind, notes }]` — as the job page, the
// board's cards and the Summary read them, and the edits the job page makes. A file from another tool may write a day
// or a time its own way, or both as one timestamp, and only the job's own days are put right as it is imported
// (normalizeJob), so they are read here ('24 Sep 2026', '2:30 PM', '2026-09-24T14:30:00Z'); what cannot be read counts
// as not set, and is shown as written. No React and no path aliases: Node's test runner loads this file as it is
// (tests/unit/job-interviews.unit.mjs).
import { todayLocalISO } from './dates.js';
import { newId } from './ids.js';
import { isOpen } from './jobQuery.js';
import { jobDay } from './normalizeJob.js';
import { daysFromToday, formatLongDay, parseISODay } from './uiFormat.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const listOf = (interviews) => (Array.isArray(interviews) ? interviews : []);
const pad2 = (n) => String(n).padStart(2, '0');

const clockTime = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/**
 * The day and the time of an interview whose `date` holds both, `{ date, time }` on the user's own clock: its time was
 * shown nowhere, and its day was the one in Greenwich. null for any other: with a time of its own, or at midnight, which
 * is how a tool writes a day alone (jobDay).
 */
function stampOf(interview) {
  const at = text(interview?.date);
  if (text(interview?.time) || !/^\d{4}-\d{2}-\d{2}[T ](?!00:00)\d{2}:\d{2}/.test(at)) return null;
  const when = new Date(at.replace(' ', 'T'));
  return Number.isNaN(when.getTime()) ? null : { date: todayLocalISO(when), time: clockTime(when) };
}

/** The interview's day as 'YYYY-MM-DD'; '' for none, or one that cannot be read. */
function dayOf(interview) {
  const day = stampOf(interview)?.date ?? jobDay(text(interview?.date));
  return parseISODay(day) ? day : '';
}

/** The interview's time as 'HH:MM', from '9:30', '09:30:00' or '2:30 PM' too; '' for none, or one that cannot be read. */
function timeOf(interview) {
  const stamp = stampOf(interview);
  if (stamp) return stamp.time;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([ap])\.?m\.?)?$/i.exec(text(interview?.time));
  if (!m) return '';
  const half = m[3]?.toLowerCase();
  if (half && (Number(m[1]) < 1 || Number(m[1]) > 12)) return '';
  const hour = half ? (Number(m[1]) % 12) + (half === 'p' ? 12 : 0) : Number(m[1]);
  return hour < 24 && Number(m[2]) < 60 ? `${pad2(hour)}:${m[2]}` : '';
}

/** By day then time: no time after the timed ones of its day, no day last. '~' sorts after every digit. */
function byWhen(a, b) {
  const key = (iv) => `${dayOf(iv) || '~'} ${timeOf(iv) || '~'}`;
  const [x, y] = [key(a), key(b)];
  return x < y ? -1 : x > y ? 1 : 0;
}

/** A sorted copy of `list`: by day then time, an interview with no time after the timed ones of its day, undated last. */
export const sortedInterviews = (list) => [...listOf(list)].sort(byWhen);

/** Whether the interview is over at `now`: an earlier day, or today at a time already passed. Undated: never. */
export function isInterviewOver(interview, now = new Date()) {
  const day = dayOf(interview);
  if (!day) return false;
  const today = todayLocalISO(now);
  if (day !== today) return day < today;
  const time = timeOf(interview);
  return Boolean(time) && time < clockTime(now);
}

/** The interviews of `job` still ahead at `now`, soonest first: none for a closed job, and none without a day. */
const ahead = (job, now) => (isOpen(job)
  ? sortedInterviews(job.interviews).filter((iv) => dayOf(iv) && !isInterviewOver(iv, now)) : []);

/**
 * The soonest interview of an open `job` that is not over at `now` — a later day, or today with no time or a time not
 * yet passed — or null.
 */
export const nextInterview = (job, now = new Date()) => ahead(job, now)[0] ?? null;

/** Every interview of the open `jobs` in the next `days` days, today included: `[{ job, interview }]`, soonest first. */
export function upcomingInterviews(jobs, now = new Date(), days = 14) {
  return listOf(jobs)
    .flatMap((job) => ahead(job, now).map((interview) => ({ job, interview })))
    .filter(({ interview }) => daysFromToday(dayOf(interview), now) <= days)
    .sort((a, b) => byWhen(a.interview, b.interview));
}

/**
 * When the interview is, in words: "Thu 24 Sep, 10:00", with the year when it is not this one ("Fri 24 Sep 2027");
 * the day alone with no time, and "Date to be set" with no date.
 */
export function interviewWhen(interview) {
  if (!text(interview?.date)) return 'Date to be set';
  const day = dayOf(interview);
  const time = timeOf(interview) || text(interview.time);
  let words = text(interview.date);
  if (day) {
    // formatLongDay: 'Thu, Sep 24, 2026', the local day.
    const [weekday, monthDay, year] = formatLongDay(day).split(', ');
    const [month, date] = monthDay.split(' ');
    words = `${weekday} ${date} ${month}${Number(year) === new Date().getFullYear() ? '' : ` ${year}`}`;
  }
  return time ? `${words}, ${time}` : words;
}

/** What the edit form opens with: the four fields as text, a readable day and time as the date and time boxes take them. */
export function interviewValues(interview) {
  return {
    date: dayOf(interview) || text(interview?.date),
    time: timeOf(interview) || text(interview?.time),
    kind: text(interview?.kind),
    notes: text(interview?.notes),
  };
}

/** Nothing to save: no date, no kind and no notes (a time alone says nothing). */
export const isBlankInterview = (values) => !text(values?.date) && !text(values?.kind) && !text(values?.notes);

/**
 * `list` with `values` (`{ id?, date, time, kind, notes }`) saved in it: laid over the interview with that id, which
 * keeps the fields `values` does not name, or, with no id, added at the end with one of its own. Its day is saved as the
 * job's own days are (jobDay), one that cannot be read as written, and one written with its time as the two (stampOf).
 * The same list when what would be saved is blank (isBlankInterview), or when the one with that id is gone: the few
 * fields changed on it are no interview.
 */
export function withInterview(list, values) {
  const all = listOf(list);
  const at = values?.id ? all.findIndex((iv) => iv.id === values.id) : -1;
  if (values?.id && at < 0) return list;
  const next = { date: '', time: '', kind: '', notes: '', ...all[at], ...stampOf(all[at]), ...values, id: at < 0 ? newId('iv') : values.id };
  for (const key of ['date', 'time', 'kind', 'notes']) next[key] = text(next[key]);
  next.date = jobDay(next.date);
  if (isBlankInterview(next)) return list;
  return at < 0 ? [...all, next] : all.map((iv, i) => (i === at ? next : iv));
}

/** `list` without the interview `id`; the same list when it has none. */
export function withoutInterview(list, id) {
  const all = listOf(list);
  return all.some((iv) => iv.id === id) ? all.filter((iv) => iv.id !== id) : list;
}
