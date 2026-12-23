import { useMemo } from 'react';
import { BellRing } from 'lucide-react';
import { JOB_STATUSES } from '@/constants/jobs';
import { cx } from '@/components/ui';

/** How many of `jobs` are at each status: a Map of status id → count, in one pass. */
function countByStatus(jobs) {
  const counts = new Map();
  for (const job of jobs) counts.set(job.status, (counts.get(job.status) || 0) + 1);
  return counts;
}

/** A quick filter: a word and how many jobs it keeps, pressed while it is on. */
function FilterChip({ on, onClick, title, children }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={title}
      className={cx(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cv-brand/60',
        on ? 'bg-brand-subtle text-brand hover:bg-brand-subtle-hover' : 'text-ink-subtle hover:bg-neutral-fill hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

/**
 * The tracker's quick filters: Needs action, a chip per status, and Clear while one is on. `jobs` is every
 * job, `found` the ones the search keeps, and `acting` the Set of those that need action (jobAttention).
 * A chip counts what pressing it would show, so over `found` and the other filter; it is there while a job
 * of any search answers to it, or it is on. Hidden at a count of 0, the active chip went away with the last
 * job at its status, and the filter stayed on with nothing to press.
 */
export function JobFilterChips({ jobs, found, acting, status, onStatus, actionOnly, onActionOnly }) {
  const all = useMemo(() => countByStatus(jobs), [jobs]);
  const foundActing = useMemo(() => found.filter((j) => acting.has(j)), [found, acting]);
  const actingCounts = useMemo(() => countByStatus(foundActing), [foundActing]);
  const foundCounts = useMemo(() => countByStatus(found), [found]);
  const counts = actionOnly ? actingCounts : foundCounts;
  return (
    <>
      {(acting.size > 0 || actionOnly) && (
        <FilterChip on={actionOnly} onClick={() => onActionOnly(!actionOnly)} title="A follow-up is due, or the deadline is today or in the next 3 days">
          <BellRing size={14} aria-hidden="true" />
          Needs action {status ? actingCounts.get(status) || 0 : foundActing.length}
        </FilterChip>
      )}
      {JOB_STATUSES.filter((s) => all.has(s.id) || s.id === status).map((s) => (
        <FilterChip key={s.id} on={status === s.id} onClick={() => onStatus(status === s.id ? '' : s.id)}>
          <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
          {s.label} {counts.get(s.id) || 0}
        </FilterChip>
      ))}
      {(status || actionOnly) && (
        <button type="button" onClick={() => { onStatus(''); onActionOnly(false); }} className="h-8 rounded px-2.5 text-sm font-medium text-ink-subtle hover:text-ink hover:underline">Clear</button>
      )}
    </>
  );
}
