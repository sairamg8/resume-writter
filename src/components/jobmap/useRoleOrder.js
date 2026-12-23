import { useMemo } from 'react';
import { useSessionState } from '@/hooks/useSessionState';
import { bestMatchFirst, matchRows, resumeTags } from '@/utils/jobMapMatch';
import { newestFirst } from '@/utils/jobMapData';
import { resumeChoices } from '@/utils/jobQuery';

const SORTS = ['', 'match', 'newest'];

/**
 * The order of the list, kept for the tab: '' as the data has it, 'match', the roles that fit a résumé best first, or
 * 'newest', the last posted first (only with `hasDates`: some row says when it was posted). `can` says which of the
 * two there are. `choices` are the résumés to pick from (never a cover letter), `resume` the one picked, else the
 * first. Returns also `ordered` (all `rows` in that order, for the filters to pick from) and `matches` (each row's
 * match, null in another order).
 */
export function useRoleOrder({ rows, resumes, hasDates }) {
  const [picked, setSort] = useSessionState('cpwtcv_jobmap_sort', '', (v) => SORTS.includes(v));
  const [resumeId, setResumeId] = useSessionState('cpwtcv_jobmap_resume', '', (v) => typeof v === 'string');
  const choices = useMemo(() => resumeChoices(null, resumes), [resumes]);
  const resume = choices.find((r) => r.id === resumeId) ?? choices[0] ?? null;
  // The résumé it was sorted by was deleted and no other is left, or this country's roles have no dates: the plain order.
  const can = { match: Boolean(resume), newest: hasDates };
  const sort = can[picked] ? picked : '';

  // Scored and sorted once per country and résumé, before the filters, not per keystroke: one country can hold 20,000
  // rows and more.
  const mine = useMemo(() => (sort === 'match' ? resumeTags(resume) : null), [sort, resume]);
  const matches = useMemo(() => (mine ? matchRows(rows, mine) : null), [rows, mine]);
  const ordered = useMemo(() => {
    if (matches) return bestMatchFirst(rows, matches);
    return sort === 'newest' ? newestFirst(rows) : rows;
  }, [rows, matches, sort]);
  return { sort, can, setSort, choices, resume, setResumeId, matches, ordered };
}
