import { useMemo } from 'react';
import { JOB_STATUSES } from '@/constants/jobs';
import { cx } from '@/components/ui';

/** How many of `jobs` are at each status: a Map of status id → count, in one pass. */
function countByStatus(jobs) {
  const counts = new Map();
  for (const job of jobs) counts.set(job.status, (counts.get(job.status) || 0) + 1);
  return counts;
}

/** A quick filter: a word and how many jobs it keeps, pressed while it is on. */
function FilterChip({ on, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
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
 * The tracker's quick filters: a chip per status, and Clear while one is on. `jobs` is every job and
 * `found` the ones the search keeps. A chip counts what pressing it would show, so over `found`; it is
 * there while its status has a job at all, or is the one filtered by. Hidden at a count of 0, the active
 * chip went away with the last job at its status, and the filter stayed on with nothing to press.
 */
export function JobFilterChips({ jobs, found, status, onStatus }) {
  const all = useMemo(() => countByStatus(jobs), [jobs]);
  const counts = useMemo(() => countByStatus(found), [found]);
  return (
    <>
      {JOB_STATUSES.filter((s) => all.has(s.id) || s.id === status).map((s) => (
        <FilterChip key={s.id} on={status === s.id} onClick={() => onStatus(status === s.id ? '' : s.id)}>
          <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
          {s.label} {counts.get(s.id) || 0}
        </FilterChip>
      ))}
      {status && (
        <button type="button" onClick={() => onStatus('')} className="h-8 rounded px-2.5 text-sm font-medium text-ink-subtle hover:text-ink hover:underline">Clear</button>
      )}
    </>
  );
}
