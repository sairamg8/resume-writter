import { useEffect, useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Download, FileSpreadsheet, LayoutDashboard, List, MoreHorizontal, Plus, SquareKanban, Upload } from 'lucide-react';
import { useJobStore } from '@/hooks/useJobStore';
import { useToday } from '@/hooks/useToday';
import { useSessionState } from '@/hooks/useSessionState';
import { JOB_STATUSES } from '@/constants/jobs';
import { Button, IconButton, Menu, SearchInput, cx, useConfirmOptional, useToast, useUrlState } from '@/components/ui';
import { tabClass } from '@/components/ui/Tabs.jsx';
import { PageHeader } from '@/components/shell';
import { KanbanView } from '@/components/job/KanbanView';
import { ListView } from '@/components/job/ListView';
import { JobSummary } from '@/components/job/JobSummary';
import { useOpenJobForm } from '@/components/job/JobFormOpen';
import { CareerHistoryPanel } from '@/components/CareerHistoryPanel';
import { RecoveryNotice } from '@/components/RecoveryNotice';
import { JobsNotSavedAlert } from '@/components/job/JobsNotSavedAlert';
import { SyncHeldNotice } from '@/components/SyncHeldNotice';
import { ImportNotice } from '@/components/job/ImportNotice';
import { downloadBlob } from '@/utils/download';
import { jobsToCsv } from '@/utils/jobCsv';
import { filterJobs, jobStats } from '@/utils/jobQuery';
import { importMessage, jobsFromText, readImportFile } from '@/utils/jobImport';

const VIEWS = [
  { id: 'summary', label: 'Summary', icon: LayoutDashboard },
  { id: 'kanban', label: 'Board', icon: SquareKanban },
  { id: 'list', label: 'List', icon: List },
];

// A ?view= that names none of them (a typo, an old link) is the default view, not a view with no tab lit.
const knownView = (v) => (VIEWS.some((x) => x.id === v) ? v : undefined);

/**
 * The views as tabs under the title: Summary · Board · List (`?view=`). They wear the kit's tab
 * look (tabClass), as a project's Board · Backlog · Settings do, but stay buttons marking the
 * current view with aria-current, not the kit's role="tab" Tabs.
 */
function ViewTabs({ view, onChange }) {
  return (
    <nav aria-label="Job tracker views" className="flex items-end gap-5 overflow-x-auto overflow-y-hidden">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          title={`${v.label === 'Board' ? 'Kanban' : v.label} view`}
          aria-current={view === v.id ? 'page' : undefined}
          onClick={() => onChange(v.id)}
          className={tabClass(view === v.id)}
        >
          <v.icon size={15} aria-hidden="true" /> {v.label}
        </button>
      ))}
    </nav>
  );
}

/**
 * The Job Tracker (/jobs), in the tracker's look: a Summary of the search (pipeline, statuses,
 * deadlines, follow-ups, career history), the Board (a column per status, drag or "Move to"),
 * and the List (a sortable table) — `?view=summary|kanban|list`. The search and the status quick
 * filters narrow the board and the list; Import, Export JSON / CSV and "Clear all jobs" sit in the
 * header. Deleting a job, or all of them, asks first, then offers Undo.
 */
export function JobTracker({ store }) {
  const navigate = useNavigate();
  const addJob = useOpenJobForm();
  const { jobs, persistError, recovery, dismissRecovery, changeStatus, undoStatus, deleteJob, restoreJob, importJobs, clearDemoData, restoreJobs } = useJobStore();
  const confirm = useConfirmOptional();
  const { toast } = useToast();
  const today = useToday(); // follow-ups due and the counts are read again when the day changes
  const { appState } = store;
  const { resumes } = appState;
  // The view last open in this tab is the one a bare /jobs opens: the breadcrumb, the sidebar and the page a
  // deleted job goes back to carry no ?view=, and they dropped a user from the List or the Summary onto the Board.
  const [lastView, setLastView] = useSessionState('cpwtcv_jobs_view', 'kanban', v => knownView(v) !== undefined);
  const [view, setView] = useUrlState('view', lastView, { parse: knownView });
  useEffect(() => { setLastView(view); }, [view, setLastView]);
  // Kept for the tab's session: opening a job and coming back cleared them (J-30).
  const [search, setSearch] = useSessionState('cpwtcv_jobs_search', '', v => typeof v === 'string');
  const [filterStatus, setFilterStatus] = useSessionState('cpwtcv_jobs_status', '', v => v === '' || JOB_STATUSES.some(s => s.id === v));
  const importRef = useRef(null);
  const [importNotice, setImportNotice] = useState(null); // { kind, text } (importMessage)

  function handleExport() {
    downloadBlob(new Blob([JSON.stringify(jobs, null, 2)], { type: 'application/json' }), 'job_applications.json');
  }
  function handleExportCsv() {
    downloadBlob(new Blob([jobsToCsv(jobs)], { type: 'text/csv;charset=utf-8;' }), 'job_applications.csv');
  }
  function handleImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    readImportFile(file, {
      // A file the browser could not read said nothing (J-23).
      onError: text => setImportNotice({ kind: 'error', text }),
      onText: text => {
        const { list, error } = jobsFromText(text);
        // Counts, not silence, after an import that worked (J-04).
        setImportNotice(error ? { kind: 'error', text: error } : importMessage(importJobs(list)));
      },
    });
    e.target.value = '';
  }

  async function confirmDelete(id) {
    const job = jobs.find(j => j.id === id);
    const name = job?.company || 'this job';
    if (!await confirm({ title: `Delete ${name}?`, body: 'The application, its tasks and notes will be deleted. You can undo this for a few seconds.', confirmLabel: 'Delete', tone: 'danger' })) return;
    const removed = deleteJob(id);
    toast({ title: `${name} deleted`, action: removed ? { label: 'Undo', onClick: () => restoreJob(removed.job, removed.index) } : undefined });
  }
  // A card dragged or moved ("Move to") to another column offers Undo: moving it back by hand left
  // a false history entry and an applied date, and the Summary counted it at that step (R5-HUNT7).
  function moveStatus(id, { status }) {
    const change = changeStatus(id, status);
    if (!change) return;
    const name = change.after.company || change.after.role || 'Job';
    const label = JOB_STATUSES.find(s => s.id === change.after.status)?.label || change.after.status;
    toast({ title: `${name} moved to ${label}`, action: { label: 'Undo', onClick: () => undoStatus(change) } });
  }
  // Says how many go, and offers Undo, as deleting one job does: a slip used to lose the whole list (R4-DUX-02).
  async function clearAll() {
    const n = jobs.length;
    if (!n) return;
    const count = `${n} job${n === 1 ? '' : 's'}`;
    if (!await confirm({ title: 'Clear all jobs?', body: `${count}, with their tasks and notes, will be deleted. You can undo this for a few seconds.`, confirmLabel: 'Clear all jobs', tone: 'danger' })) return;
    const removed = clearDemoData();
    if (removed.length) toast({ title: `${removed.length} job${removed.length === 1 ? '' : 's'} cleared`, action: { label: 'Undo', onClick: () => restoreJobs(removed) } });
  }

  // Kept while nothing it reads changes (a page render for another reason does not filter again).
  const filteredJobs = useMemo(
    () => filterJobs(jobs, { q: search, statuses: filterStatus ? [filterStatus] : [] }),
    [jobs, search, filterStatus, today],
  );
  const counts = jobStats(jobs); // the definitions, tested: src/utils/jobQuery.js
  const stats = [
    { label: 'Total', value: counts.total },
    { label: 'Active', value: counts.active },
    { label: 'Interviews', value: counts.interviewing },
    { label: 'Offers', value: counts.offers },
  ];
  const filtering = Boolean(search.trim() || filterStatus);
  // The entry is marked: deleting the job from its page steps back to this one (JobDetail), not to a job that is gone.
  const open = id => navigate(`/jobs/${encodeURIComponent(id)}`, { state: { fromTracker: true } });

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Job Tracker"
        subtitle={`${jobs.length} application${jobs.length === 1 ? '' : 's'} tracked`}
        icon={<span className="flex size-8 items-center justify-center rounded-cv-control bg-brand text-white"><Briefcase size={16} aria-hidden="true" /></span>}
        actions={(
          <>
            <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
            {/* On a phone the three sit in the ⋯ menu instead: the header has room for two buttons. */}
            <Button leftIcon={Upload} onClick={() => importRef.current?.click()} className="max-md:hidden">Import</Button>
            <Button leftIcon={Download} onClick={handleExport} title="Export as JSON backup" className="max-md:hidden">Export JSON</Button>
            <Button leftIcon={FileSpreadsheet} onClick={handleExportCsv} title="Export as spreadsheet CSV for Excel or Google Sheets" className="max-md:hidden">Export CSV</Button>
            <Menu
              label="More job actions"
              items={[
                { id: 'import', label: 'Import JSON', icon: Upload, onSelect: () => importRef.current?.click() },
                { id: 'json', label: 'Export JSON', icon: Download, onSelect: handleExport },
                { id: 'csv', label: 'Export CSV', icon: FileSpreadsheet, onSelect: handleExportCsv },
                { type: 'separator' },
                { id: 'clear', label: 'Clear all jobs', danger: true, disabled: jobs.length === 0, onSelect: clearAll },
              ]}
              trigger={<IconButton icon={MoreHorizontal} label="More job actions" />}
            />
            <Button variant="primary" leftIcon={Plus} onClick={addJob}>Add job</Button>
          </>
        )}
        tabs={<ViewTabs view={view} onChange={setView} />}
      />
      <JobsNotSavedAlert error={persistError} className="px-4 pt-3 md:px-8" />
      <SyncHeldNotice name="jobs" className="px-4 pt-3 md:px-8" />
      {recovery && (
        <div className="px-4 pt-3 md:px-8">
          <RecoveryNotice what="job list" recovery={recovery} onDismiss={dismissRecovery} />
        </div>
      )}
      <ImportNotice notice={importNotice} onDismiss={() => setImportNotice(null)} className="px-4 pt-3 md:px-8" />

      {view === 'summary' ? (
        // grid-cols-1, not an implicit column: that one grows to the widest unwrapped line inside (a
        // long role in a job row), and below xl it would push the cards off a phone's right edge.
        <div className="grid flex-1 grid-cols-1 content-start gap-4 bg-sunken px-4 py-6 md:px-8 xl:grid-cols-[1fr_18rem]">
          <JobSummary jobs={jobs} onOpen={open} />
          <aside aria-label="Career history" className="flex flex-col gap-2">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-ink-subtle">Career history</h2>
            <CareerHistoryPanel resumes={resumes} activeId={appState.activeId} showJobTrackerLink={false} variant="workspace" />
          </aside>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 px-4 py-3 md:px-8">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search company, role, location…"
              aria-label="Search applications"
              size="sm"
              className="mr-1 w-full sm:w-72"
            />
            {JOB_STATUSES.map(s => {
              const count = jobs.filter(j => j.status === s.id).length;
              if (!count) return null;
              const on = filterStatus === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilterStatus(prev => prev === s.id ? '' : s.id)}
                  className={cx(
                    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cv-brand/60',
                    on ? 'bg-brand-subtle text-brand hover:bg-brand-subtle-hover' : 'text-ink-subtle hover:bg-neutral-fill hover:text-ink',
                  )}
                >
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label} {count}
                </button>
              );
            })}
            {filterStatus && (
              <button type="button" onClick={() => setFilterStatus('')} className="h-8 rounded px-2.5 text-sm font-medium text-ink-subtle hover:text-ink hover:underline">Clear</button>
            )}
            <span className="ml-auto flex items-center gap-4">
              {filtering && <span className="text-[13px] text-ink-subtlest">{filteredJobs.length} result{filteredJobs.length !== 1 ? 's' : ''}</span>}
              <span className="hidden items-center gap-3 md:flex" aria-label="Totals">
                {stats.map((st) => (
                  <span key={st.label} className="flex items-baseline gap-1 text-[13px]">
                    <span className="font-semibold text-ink">{st.value}</span>
                    <span className="text-ink-subtlest">{st.label}</span>
                  </span>
                ))}
              </span>
            </span>
          </div>
          <div className="min-h-0 flex-1 px-4 pb-6 md:px-8">
            {view === 'list' ? (
              <ListView jobs={filteredJobs} resumes={resumes} onNavigate={open} onDelete={confirmDelete} />
            ) : (
              <KanbanView
                jobs={filteredJobs} updateJob={moveStatus} onNavigate={open} onDelete={confirmDelete} scrollToStatus={filterStatus}
                // A search left from earlier over no jobs at all: clearing it would show nothing more.
                filtering={filtering && jobs.length > 0}
                onClearFilters={() => { setSearch(''); setFilterStatus(''); }}
                onAdd={addJob}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
