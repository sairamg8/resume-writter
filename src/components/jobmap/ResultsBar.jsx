import { Select } from '@/components/ui';

const nameOf = (resume) => resume.name || 'Untitled Resume';

/** Over the list: how many roles it holds, and what orders them (`order`: useRoleOrder). */
export function ResultsBar({ count, order }) {
  const { sort, can, setSort, choices, resume, setResumeId } = order;
  return (
    <div className="flex flex-wrap items-center gap-2 mb-2">
      <p className="flex-1 text-xs text-cv-muted">{count} role{count === 1 ? '' : 's'}</p>
      {(can.match || can.newest) && (
        <Select size="sm" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="w-56 min-w-0">
          <option value="">Sort: as listed</option>
          {can.newest && <option value="newest">Newest first</option>}
          {can.match && <option value="match">Best match for: {nameOf(resume)}</option>}
        </Select>
      )}
      {sort === 'match' && choices.length > 1 && (
        <Select size="sm" value={resume.id} onChange={(e) => setResumeId(e.target.value)} aria-label="Résumé to match" className="w-48 min-w-0">
          {choices.map((r) => <option key={r.id} value={r.id}>{nameOf(r)}</option>)}
        </Select>
      )}
    </div>
  );
}
