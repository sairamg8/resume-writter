// A job's days (applied on, deadline, follow-up) and the times of its history, read from how a date box, another tool or a
// hand-edited file writes them, for normalizeJob.js. No React and no path aliases: Node's test runner loads it as it is.
import { parseDayDate } from './dates.js';

/** The job's days: every job page reads them as 'YYYY-MM-DD' (uiFormat.parseISODay, jobQuery). */
export const DAY_FIELDS = ['appliedDate', 'deadline', 'followUpDate'];

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * A job's day as the pages read it, 'YYYY-MM-DD', from how another tool may write it: a timestamp
 * ('2026-10-15T00:00:00.000Z' → its day as written, '2026-10-15', not shifted by the time zone)
 * or "15 Jan 2026" (dates.parseDayDate), "Jan 15, 2026", "January 15 2026", "2026/1/15"; a day
 * with spaces around it without them. A day already so, blank, or unreadable ('next week',
 * '10/15/2026' — either order) comes back as it is (R5-HUNT5-JOB-IMPORT-NON-ISO-DATES-INVISIBLE).
 */
export function jobDay(v) {
  if (typeof v !== 'string') return v;
  // A date box stores a year typed with two digits as the year 26 ('0026-10-15'): this century's is meant. One digit
  // ('0002-10-15') is a year half typed, not 2002.
  const t = v.trim().replace(/^00(?=[1-9]\d-\d\d-\d\d)/, '20');
  if (!t) return v;
  // ' 2026-10-15 ' as '2026-10-15': jobQuery (isFollowUpDue, sorts) and the Summary read only the bare day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const stamp = /^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}/.exec(t);
  // 'Oct 15, 2026' / 'October 15 2026' (month first) and '2026/10/15' / '2026-1-5' are not
  // ambiguous either, and are how US and East-Asian trackers write a day
  // (R5-HUNT9-JOB-IMPORT-MONTH-FIRST-DATES): read as the day-first and ISO forms parseDayDate knows.
  const monthFirst = /^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(t);
  const ymd = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(t);
  const text = stamp ? stamp[1]
    : monthFirst ? `${monthFirst[2]} ${monthFirst[1]} ${monthFirst[3]}`
      : ymd ? `${ymd[1]}-${pad2(ymd[2])}-${pad2(ymd[3])}` : t;
  const day = parseDayDate(text);
  return day ? `${day.y}-${pad2(day.m)}-${pad2(day.d)}` : v;
}

/** A history time as the pages print it — ms; a date or a number written as text → its ms; else null. */
export function historyTime(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  const t = v.trim();
  // Digits are ms, or the seconds many tools count in; fewer of them ('2026') are no time. Each was a day in 1970.
  if (/^\d+$/.test(t)) return t.length > 11 ? Number(t) : t.length > 8 ? Number(t) * 1000 : null;
  // A day alone is the user's own: read as midnight in Greenwich, it was the evening before in America.
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t}T00:00` : t);
  return Number.isFinite(ms) ? ms : null;
}
