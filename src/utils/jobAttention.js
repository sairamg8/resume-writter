// Which jobs want something from the user today: the rule behind the tracker's "Needs action" filter.
// No React and no path aliases, so Node's test runner loads this file as it is
// (tests/unit/job-attention.unit.mjs, with a fixed `now`).
import { isFollowUpDue, isOpen } from './jobQuery.js';
import { daysFromToday } from './uiFormat.js';

/** How many days before its deadline a job starts to need action. */
export const DEADLINE_DAYS = 3;

/**
 * True when `job` is open and its follow-up is due (today or earlier), or its deadline is today or in the
 * next DEADLINE_DAYS days, by the calendar in the user's own time zone. A passed deadline is not one to act
 * on: the posting has closed. A closed job (on hold, rejected, withdrawn) never needs action.
 */
export function needsAction(job, now = new Date()) {
  if (!isOpen(job)) return false;
  if (isFollowUpDue(job, now)) return true;
  const days = daysFromToday(job.deadline, now);
  return days !== null && days >= 0 && days <= DEADLINE_DAYS;
}
