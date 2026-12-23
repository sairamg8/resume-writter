import { memo, useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRightLeft, Briefcase, CalendarClock, CheckSquare, ExternalLink, MapPin, Plus, Star, Trash2 } from 'lucide-react';
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors,
  useDroppable, useDraggable,
} from '@dnd-kit/core';
import { EXCITEMENT_MAX, JOB_STATUSES } from '@/constants/jobs';
import { Avatar, Button, DatePill, EmptyState, IconButton, Menu, cx } from '@/components/ui';
import { JobFilterNoMatch } from '@/components/job/JobFilterNoMatch';
import { hasRichText, richTextToPlain, safeHref } from '@/utils/richText';
import { JOB_DRAG_INSTRUCTIONS, openOnKey } from '@/utils/cardKeys';
import { formatShortDay } from '@/utils/uiFormat';
import { interviewWhen, nextInterview } from '@/utils/jobInterviews';
import { isOpen } from '@/utils/jobQuery';
import { useMinute, useToday } from '@/hooks/useToday';

// Constants, not literals in the render: a new options object each time gave DndContext new sensors,
// and every one of the board's draggable cards rendered again.
const MOUSE_DRAG = { activationConstraint: { distance: 8 } };
const TOUCH_DRAG = { activationConstraint: { delay: 200, tolerance: 8 } };

/** Keeps a press on a control inside a card from starting the card's drag (mouse or touch). */
const stopDrag = { onMouseDown: e => e.stopPropagation(), onTouchStart: e => e.stopPropagation() };

/** The job's next interview, and the one after it once its time has passed, with the board left open. */
function NextInterview({ job }) {
  useMinute();
  const interview = nextInterview(job);
  return interview && (
    <p className="flex items-center gap-1 text-[12px] font-medium text-ink-subtle" title={`Next interview: ${interviewWhen(interview)}`}>
      <CalendarClock size={12} aria-hidden="true" className="shrink-0" /><span className="truncate">{interviewWhen(interview)}</span>
    </p>
  );
}

/**
 * A job's card face, in the tracker's look: the company (its avatar, name and posting link), the
 * role, where and how much, the notes' first lines as text, the next interview, and a footer — applied
 * on, the deadline, the follow-up, how exciting it is, the tasks done. Presentational, so it doubles as
 * the drag overlay (`overlay`).
 */
const KanbanCard = memo(function KanbanCard({ job, onDelete, onMove, overlay = false }) {
  const todos = job.todos || [];
  const todoDone = todos.filter(t => t.done).length;
  const allDone = todos.length > 0 && todoDone === todos.length;
  const where = [job.location, job.salary].filter(Boolean).join(' · ');

  return (
    <div className={cx(
      'flex flex-col gap-2 rounded bg-cv-surface p-3 select-none shadow-[0_1px_1px_#091e4240,0_0_1px_#091e424f] transition-colors',
      overlay ? 'rotate-2 shadow-[0_8px_12px_#091e4226,0_0_1px_#091e424f]' : 'group-hover/card:bg-sunken',
    )}>
      <div className="flex items-start gap-2">
        <Avatar name={job.company || '?'} size="sm" shape="square" decorative />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-5 text-ink">{job.company || '—'}</p>
          <p className="text-[13px] leading-5 text-ink-subtle line-clamp-2">{job.role || '—'}</p>
        </div>
        {safeHref(job.url) && (
          <a
            href={safeHref(job.url)}
            target="_blank"
            rel="noopener noreferrer"
            {...stopDrag}
            /* The card's click opens the job: the posting opened and the tracker left too (R2-099). */
            onClick={e => e.stopPropagation()}
            title="Open job posting"
            aria-label={`Open the ${job.company || 'job'} posting`}
            className="mt-0.5 shrink-0 rounded p-0.5 text-ink-subtlest transition-colors hover:bg-neutral-fill hover:text-brand"
          >
            <ExternalLink size={13} />
          </a>
        )}
      </div>

      {where && (
        <p className="flex items-center gap-1 text-[12px] text-ink-subtlest">
          <MapPin size={12} aria-hidden="true" className="shrink-0" /><span className="truncate">{where}</span>
        </p>
      )}
      {job.contact && <p className="truncate text-[12px] text-brand">{job.contact}</p>}
      {hasRichText(job.notes) && (
        <p className="text-[12px] leading-4 text-ink-subtlest italic line-clamp-2">{richTextToPlain(job.notes)}</p>
      )}

      {job.interviews?.length > 0 && <NextInterview job={job} />}

      {(job.appliedDate || job.deadline || job.followUpDate || job.excitement > 0 || todos.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {job.appliedDate && <span className="text-[11px] text-ink-subtlest" title={`Applied ${job.appliedDate}`}>Applied {formatShortDay(job.appliedDate) || job.appliedDate}</span>}
          {/* A closed job (on hold, rejected, withdrawn) has nothing to chase: never 'overdue'. */}
          {job.deadline && <DatePill value={job.deadline} done={!isOpen(job)} size="sm" />}
          {job.followUpDate && <DatePill value={job.followUpDate} prefix="Follow up" done={!isOpen(job)} size="sm" />}
          {job.excitement > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-ink-subtlest" title={`Excitement: ${job.excitement} of ${EXCITEMENT_MAX}`}>
              <Star size={11} aria-hidden="true" className="fill-current" /> {job.excitement}/{EXCITEMENT_MAX}
            </span>
          )}
          {todos.length > 0 && (
            <span className={cx('ml-auto inline-flex items-center gap-1 text-[11px] font-medium', allDone ? 'text-loz-done-ink' : 'text-ink-subtlest')}>
              <CheckSquare size={12} aria-hidden="true" /> {todoDone}/{todos.length} tasks
            </span>
          )}
        </div>
      )}
      {todos.length > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-hovered" aria-hidden="true">
          <div className={cx('h-full rounded-full', allDone ? 'bg-[#22a06b]' : 'bg-brand')} style={{ width: `${(todoDone / todos.length) * 100}%` }} />
        </div>
      )}

      {/* Shown on hover, and while Tab is on one of its buttons (an unseen focus otherwise). */}
      {!overlay && (
        <div className="-mb-1 flex items-center justify-end gap-0.5 opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100 no-hover:opacity-100">
          {onMove && (
            <span {...stopDrag} onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
              <Menu
                label="Move to"
                items={JOB_STATUSES.map(s => ({ id: s.id, label: s.label, checked: s.id === job.status, radio: true, onSelect: () => s.id !== job.status && onMove(job.id, s.id) }))}
                trigger={<IconButton icon={ArrowRightLeft} label="Move to another status" size="sm" tooltip={false} />}
              />
            </span>
          )}
          {/* The kit's small button, the size of the Move-to one beside it (a hand-rolled box was 22 px). */}
          <IconButton
            {...stopDrag}
            icon={Trash2}
            label="Delete application"
            size="sm"
            variant="danger"
            tooltip={false}
            title="Delete application"
            onClick={e => { e.stopPropagation(); onDelete(job.id); }}
          />
        </div>
      )}
    </div>
  );
});

// Memoised: a search re-renders the board with the same job objects, and every card (3000 of them)
// rendered again for nothing. Its handlers come stable from KanbanView.
const DraggableCard = memo(function DraggableCard({ job, day, onNavigate, onDelete, onMove }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: job.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => !isDragging && onNavigate(job.id)}
      onKeyDown={e => openOnKey(e, () => onNavigate(job.id))}
      className={cx('group/card cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand', isDragging && 'opacity-30')}
    >
      <KanbanCard job={job} day={day} onDelete={onDelete} onMove={onMove} />
    </div>
  );
});

function KanbanColumn({ status, jobs, day, onNavigate, onDelete, onMove }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id });

  return (
    <section id={`kanban-col-${status.id}`} aria-label={`${status.label} column`} className="flex w-[264px] shrink-0 snap-center flex-col rounded-cv-control bg-sunken">
      <header className="flex h-11 items-center gap-2 px-3">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: status.color }} />
        <h2 className="truncate text-[12px] font-semibold uppercase tracking-[0.03em] text-ink-subtle">{status.label}</h2>
        <span className="shrink-0 text-[12px] font-semibold text-ink-subtlest">{jobs.length}</span>
      </header>
      <div
        ref={setNodeRef}
        className={cx('flex min-h-32 flex-1 flex-col gap-1 rounded-b-md px-1 pb-1 transition-colors', isOver && 'bg-brand-subtle/70')}
      >
        {jobs.map(job => (
          <DraggableCard key={job.id} job={job} day={day} onNavigate={onNavigate} onDelete={onDelete} onMove={onMove} />
        ))}
        {jobs.length === 0 && <p className="px-2 py-3 text-center text-[12px] text-ink-subtlest">Drop a job here</p>}
      </div>
    </section>
  );
}

/**
 * The job board: a column per status, a card per job — drag a card to another column (a mouse
 * drags on a small move, a finger on a press-and-hold) or use its "Move to" menu; a click or
 * Enter opens the job. `scrollToStatus` brings a filtered status's column into view.
 * With no card to show, one message replaces the columns — every column saying "Drop a job here"
 * read as an empty board (R4-DUX-18): `filtering` (a search or status filter matched nothing)
 * offers `onClearFilters`; otherwise there are no jobs yet, and it offers `onAdd`.
 */
export function KanbanView({ jobs, updateJob, onNavigate, onDelete, scrollToStatus, filtering = false, onClearFilters, onAdd }) {
  const [activeId, setActiveId] = useState(null);
  // A mouse drags on a small move, a finger on a press-and-hold, as on the boards: the pointer sensor
  // on a card without touch-action: none lost every touch drag to the page's scroll (R2-038), and a
  // swipe must still scroll the columns.
  const sensors = useSensors(
    useSensor(MouseSensor, MOUSE_DRAG),
    useSensor(TouchSensor, TOUCH_DRAG),
  );
  const activeJob = jobs.find(j => j.id === activeId);
  const containerRef = useRef(null);
  // The latest handlers behind functions that never change, so the memoised cards stay as they are.
  const latest = useRef({});
  latest.current = { updateJob, onNavigate, onDelete };
  // Today's date, handed to every card: a card's deadline pill reads the clock, and a memoised card
  // would keep yesterday's 'due today' past midnight. A new day is a new prop, so the cards draw again.
  const today = useToday(); // a new day at midnight (and when the tab is shown again) draws the cards again
  const move = useCallback((id, status) => latest.current.updateJob(id, { status }), []);
  const openJob = useCallback((id) => latest.current.onNavigate(id), []);
  const deleteJob = useCallback((id) => latest.current.onDelete(id), []);

  useEffect(() => {
    if (!scrollToStatus) return;
    const el = containerRef.current?.querySelector(`#kanban-col-${scrollToStatus}`);
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [scrollToStatus]);

  if (jobs.length === 0) {
    return filtering ? (
      <JobFilterNoMatch onClear={onClearFilters} />
    ) : (
      <EmptyState
        icon={Briefcase}
        title="No jobs yet"
        description="Add the applications you are tracking; each one shows here as a card in its status column."
        action={onAdd && <Button variant="primary" leftIcon={Plus} onClick={onAdd}>Add job</Button>}
      />
    );
  }

  return (
    <DndContext
      sensors={sensors}
      accessibility={{ screenReaderInstructions: JOB_DRAG_INSTRUCTIONS }}
      onDragStart={({ active }) => setActiveId(active.id)}
      onDragEnd={({ active, over }) => {
        setActiveId(null);
        if (!over) return;
        const current = jobs.find(j => j.id === active.id);
        if (current && over.id !== current.status) {
          updateJob(active.id, { status: over.id });
        }
      }}
      onDragCancel={() => setActiveId(null)}
    >
      {/* On a phone each swipe settles on one column. Snapping is off while a card is dragged: dnd-kit's auto-scroll
          toward a far column moves a few pixels a frame, and a mandatory snap pulled each step back to the column it started on. */}
      <div ref={containerRef} className={`flex items-start gap-2 overflow-x-auto pb-4${activeId === null ? ' snap-x snap-mandatory md:snap-none' : ''}`}>
        {JOB_STATUSES.map(status => (
          <KanbanColumn
            key={status.id}
            status={status}
            jobs={jobs.filter(j => j.status === status.id)}
            day={today}
            onNavigate={openJob}
            onDelete={deleteJob}
            onMove={move}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {activeJob ? <div className="w-[256px]"><KanbanCard job={activeJob} overlay /></div> : null}
      </DragOverlay>
    </DndContext>
  );
}
