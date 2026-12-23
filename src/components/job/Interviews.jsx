import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton, cx } from '@/components/ui';
import { InterviewsForm } from '@/components/job/InterviewsForm';
import { useRemoveWithUndo } from '@/hooks/useRemoveWithUndo';
import { useMinute } from '@/hooks/useToday';
import { interviewWhen, isInterviewOver, sortedInterviews, withInterview } from '@/utils/jobInterviews';

const NONE = [];

/** One interview: when it is, its kind and its notes, quieter once it is over. */
function InterviewRow({ interview, editable, onEdit, onDelete }) {
  const over = isInterviewOver(interview);
  return (
    <div className={cx('flex items-start gap-3 rounded-cv-control border border-cv-hairline px-3 py-2.5', over ? 'bg-sunken/60' : 'bg-cv-surface')}>
      {/* min-w-0 and break-words: a long link in the notes wraps in its row, beside its buttons (as job/TodoItem). */}
      <div className="min-w-0 flex-1 break-words text-sm">
        <p className={over ? 'text-ink-subtle' : 'font-semibold text-ink'}>{interviewWhen(interview)}</p>
        {interview.kind && <p className={over ? 'text-ink-subtlest' : 'text-ink'}>{interview.kind}</p>}
        {interview.notes && <p className={cx('mt-1 whitespace-pre-wrap text-[13px]', over ? 'text-ink-subtlest' : 'text-ink-subtle')}>{interview.notes}</p>}
      </div>
      {/* Further apart on a touch screen: each button's touch area is 44 px, wider than it is drawn. */}
      <div className="flex shrink-0 gap-1 pointer-coarse:gap-3">
        <IconButton icon={Pencil} label="Edit interview" tooltip={false} disabled={!editable} onClick={onEdit} />
        <IconButton icon={Trash2} label="Delete interview" variant="danger" tooltip={false} onClick={onDelete} />
      </div>
    </div>
  );
}

/**
 * A job's interviews: listed by day and time, added and edited in place, deleted with Undo as a task is.
 * `onChange(list)` saves the whole list, so a save is made on the list as stored at that moment (`readNow()`), not
 * as last drawn: another tab's interview stays.
 */
export function Interviews({ interviews = NONE, onChange, readNow }) {
  useMinute(); // an interview goes quiet once its time has passed, with the page left open
  // The interview being edited: its id, 'new' for one being added, or null. One at a time: Add and the other rows'
  // Edit wait for its Save or Cancel, or what was typed in it would go without a word.
  const [picked, setEditing] = useState(null);
  // One deleted meanwhile in another tab took its form with it: nothing is being edited then.
  const editing = picked === 'new' || interviews.some((iv) => iv.id === picked) ? picked : null;
  const remove = useRemoveWithUndo(interviews, onChange, readNow);

  function save(values) {
    const list = readNow?.() ?? interviews;
    const next = withInterview(list, values);
    if (next !== list) onChange(next);
    setEditing(null);
  }
  const close = () => setEditing(null);

  return (
    <div className="flex flex-col gap-3 rounded-cv-card border border-cv-hairline bg-cv-surface p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">Interviews</p>
        {editing === null && <Button leftIcon={Plus} onClick={() => setEditing('new')} className="pointer-coarse:h-11">Add interview</Button>}
      </div>
      {editing === 'new' && <InterviewsForm onSave={save} onCancel={close} />}
      {interviews.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {sortedInterviews(interviews).map((iv) => (
            <li key={iv.id}>
              {editing === iv.id
                ? <InterviewsForm interview={iv} onSave={save} onCancel={close} />
                : <InterviewRow interview={iv} editable={editing === null} onEdit={() => setEditing(iv.id)} onDelete={() => remove(iv.id, 'Interview deleted')} />}
            </li>
          ))}
        </ul>
      ) : editing !== 'new' && <p className="text-sm text-ink-subtlest">No interviews yet.</p>}
    </div>
  );
}
