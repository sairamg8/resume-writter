import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Pencil } from 'lucide-react';
import { isImeKey } from '@/components/ui/compose';
import { controlClass, cx } from '@/components/ui';
import { jobDay } from '@/utils/normalizeJob';
import { parseISODay } from '@/utils/uiFormat';

// A field's name as the kit's Field and the job form draw theirs, 12 px semibold: it was in 10 px
// bold capitals, which no other label had (R4-DVIS-09).
const LABEL = 'text-[12px] font-semibold leading-5 text-ink-subtle mb-1';
// The kit's box (controlClass) at the Overview's size, 36 px tall as the kit's Select and TextField,
// 44 on a touch screen, and free to shrink in its row: the selects and the deadline beside these
// fields use it too (OverviewTab), so an opened value is the same box as they are (R5-JOB-01).
export const BOX = 'h-9 pointer-coarse:h-11 min-w-0 flex-1 px-3';

/**
 * Runs `commit`, as last drawn, once when the component goes. The browser's Back takes an open edit off the page with
 * neither a blur nor an Enter, and what was typed was lost. `commit` itself must do nothing when no edit is open:
 * StrictMode mounts, unmounts and mounts again in development.
 */
export function useCommitOnUnmount(commit) {
  const latest = useRef(commit);
  useLayoutEffect(() => { latest.current = commit; });
  useEffect(() => () => latest.current(), []);
}

export function Field({ label, value, onChange, type = 'text', icon: Icon, placeholder, readOnly = false }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || '');
  const ref = useRef(null);
  // The value the pencil opened: a draft left as it was is no edit, even if the job changed since.
  const opened = useRef('');
  // An edit still to be saved: one commit (or Escape) ends it, whatever comes after it — a blur, then the unmount.
  const pending = useRef(false);

  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);
  // Only while closed: another tab's write or a sync replaced what was being typed (R5-JOB-07).
  useEffect(() => { if (!editing) setDraft(value || ''); }, [value, editing]);

  function commit() {
    if (!pending.current) return;
    pending.current = false;
    setEditing(false);
    // Shown as '' when the job has no value: closing it untouched wrote '' — an edit of nothing.
    // Untouched while another tab changed the job: nothing either, so its newer value stays.
    if (draft !== opened.current && draft !== (value || '')) onChange(draft);
  }
  useCommitOnUnmount(commit);

  if (readOnly) {
    return (
      <div>
        <p className={LABEL}>{label}</p>
        <div className="flex items-center gap-2 px-3 py-2">
          {Icon && <Icon size={13} className="text-ink-subtlest shrink-0" />}
          <span className={`flex-1 text-sm ${value ? 'text-ink-subtle' : 'text-ink-subtlest italic'}`}>
            {value || '—'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className={LABEL}>{label}</p>
      {editing ? (
        // In its row, after its icon, as the Overview's selects sit: it had its own indigo, 2 px ring
        // box and jumped left over the icon when the pencil opened it (R5-JOB-01).
        <div className="flex items-center gap-2 px-3">
          {Icon && <Icon size={13} className="text-ink-subtlest shrink-0" />}
          <input
            ref={ref}
            aria-label={label}
            type={type}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={e => {
              if (e.key === 'Enter' && !isImeKey(e)) { e.preventDefault(); commit(); }
              if (e.key === 'Escape' && !isImeKey(e)) { pending.current = false; setDraft(value || ''); setEditing(false); }
            }}
            // controlClass keeps 16 px on touch screens: iOS Safari zooms into any smaller field (J-38).
            className={cx(controlClass(), BOX)}
            placeholder={placeholder}
          />
        </div>
      ) : (
        <div className="flex items-center gap-2 px-3 py-2 rounded-cv-control group/field">
          {Icon && <Icon size={13} className="text-ink-subtlest shrink-0" />}
          {/* min-w-0 and break-words: a long value (a posting's URL) wraps in its row on a phone (J-12). */}
          <span className={`min-w-0 flex-1 break-words text-sm ${value ? 'text-ink' : 'text-ink-subtlest italic'}`}>
            {value || placeholder || 'Not set'}
          </span>
          <button
            // From the value as it is: an edit the page refused (OverviewTab's blank name) left its draft behind.
            onClick={() => { pending.current = true; opened.current = value || ''; setDraft(opened.current); setEditing(true); }}
            className="opacity-0 group-hover/field:opacity-100 no-hover:opacity-100 p-1 text-ink-subtlest hover:text-brand hover:bg-brand-subtle rounded-cv-control transition-all"
            title="Edit"
          >
            <Pencil size={12} />
          </button>
        </div>
      )}
    </div>
  );
}

/** What DayBox saves as it is typed: '' (cleared) or a real day in a four-digit year. */
const isWholeDay = (v) => v === '' || Boolean(parseISODay(v) && Number(v.slice(0, 4)) >= 1000);

/**
 * A day ('YYYY-MM-DD') in a box that is always live, saved as soon as it is whole; '' clears it at once. While a year
 * is typed, Chrome and Edge report every keystroke as a day ('0002-10-15' after the first digit): saved one by one,
 * each was a deadline long passed that another tab or the sync could take. So what is typed stays here (as the
 * board's DateInput). Leaving the box, Enter or the browser's Back ends the edit: a year typed in two digits is read
 * as 20xx (jobDay), and any other half-typed one puts the saved day back. Until then a new `value` from outside
 * (another tab, an undo) does not replace what is typed.
 */
export function DayBox({ value, onChange, label, className }) {
  const [draft, setDraft] = useState(null);

  function leave() {
    if (draft === null) return;
    setDraft(null);
    if (isWholeDay(draft)) return; // saved as it was typed
    const day = jobDay(draft);
    if (isWholeDay(day) && day !== value) onChange(day);
  }
  useCommitOnUnmount(leave);

  return (
    <input
      type="date"
      aria-label={label}
      value={draft ?? (value || '')}
      onChange={(e) => {
        const day = e.target.value;
        setDraft(day);
        if (isWholeDay(day)) onChange(day);
      }}
      onBlur={leave}
      onKeyDown={(e) => { if (e.key === 'Enter' && !isImeKey(e)) leave(); }}
      className={className}
    />
  );
}
