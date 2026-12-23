import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Pencil } from 'lucide-react';
import { isImeKey } from '@/components/ui/compose';
import { TextField, controlClass, cx, dropUnreadable } from '@/components/ui';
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

/** What a date box holds is a day to save: '' (cleared) or a real day in a four-digit year. */
const isWholeDay = (v) => v === '' || Boolean(parseISODay(v) && Number(v.slice(0, 4)) >= 1000);

/** A date box's text as its edit ends: a year typed in two digits is 20xx (jobDay), but '20' alone is 2026 half typed. */
const typedDay = (v) => (v.startsWith('0020-') ? v : jobDay(v));

/** Whether a date box's text is a day to save as its edit ends, '' too. */
export const isTypedDay = (v) => isWholeDay(typedDay(v));

/** The date box of event `e` reads as '' with part of a day still in it: one Backspace in a saved day is no clear. */
const hasPart = (e) => Boolean(e.target?.validity?.badInput);

export function Field({ label, value, onChange, type = 'text', icon: Icon, placeholder, readOnly = false }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || '');
  const ref = useRef(null);
  // The value the pencil opened: a draft left as it was is no edit, even if the job changed since.
  const opened = useRef('');
  // An edit still to be saved: one commit (or Escape) ends it, whatever comes after it — a blur, then the unmount.
  const pending = useRef(false);
  // A date box had part of a day in it at its last change (hasPart): leaving the page, it has no event to ask.
  const part = useRef(false);

  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);
  // Only while closed: another tab's write or a sync replaced what was being typed (R5-JOB-07).
  useEffect(() => { if (!editing) setDraft(value || ''); }, [value, editing]);

  function commit(e) {
    if (!pending.current) return;
    pending.current = false;
    setEditing(false);
    // Half a day, a part of it blank or its year not typed out, is no edit: the saved one stays, as in DayBox.
    if (type === 'date' && ((e ? hasPart(e) : part.current) || !isTypedDay(draft))) return;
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
            onChange={e => { part.current = hasPart(e); setDraft(e.target.value); }}
            onBlur={commit}
            onKeyDown={e => {
              if (e.key === 'Enter' && !isImeKey(e)) { e.preventDefault(); commit(e); }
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

/**
 * What an always live date box is drawn with (its value and events), for a day ('YYYY-MM-DD') handed on as soon as it is
 * whole; '' clears it at once. While a year is typed, Chrome and Edge report every keystroke as a day ('0002-10-15' after
 * the first digit), and '' once a part of the day is taken out: saved one by one, each was a deadline long passed, or
 * none, that another tab or the sync could take. So what is typed stays here (as the board's DateInput). Leaving the box,
 * Enter or the browser's Back ends the edit: a year typed in two digits is read as 20xx (typedDay), and any other
 * half-typed day puts the saved one back. Until then a new `value` from outside (another tab, an undo) does not replace
 * what is typed.
 */
function useDayBox(value, onChange) {
  const [draft, setDraft] = useState(null);
  // The draft is half a day, not saved yet.
  const half = useRef(false);

  /** `e` is the blur or the Enter that ends the edit; none as the box leaves the page. */
  function leave(e) {
    const part = dropUnreadable(e);
    if (draft === null) return;
    setDraft(null);
    if (!half.current) return; // saved as it was typed
    const day = typedDay(draft);
    // Emptied part by part: the last parts going send no change, so only the box as it is left can tell.
    const whole = day === '' ? Boolean(e) && !part : isWholeDay(day);
    if (whole && day !== (value || '')) onChange(day);
  }
  useCommitOnUnmount(leave);

  return {
    value: draft ?? (value || ''),
    onChange(e) {
      const day = e.target.value;
      setDraft(day);
      half.current = hasPart(e) || !isWholeDay(day);
      if (!half.current) onChange(day);
    },
    onBlur: leave,
    // Before the form it is in is submitted, as Enter does: the form then has the day the box has settled on.
    onKeyDown(e) { if (e.key === 'Enter' && !isImeKey(e)) leave(e); },
  };
}

/** The Overview's own date box (useDayBox), named by `label`. */
export function DayBox({ value, onChange, label, className }) {
  return <input type="date" aria-label={label} className={className} {...useDayBox(value, onChange)} />;
}

/** The same in a form: the kit's TextField, with its `id`, `label` and the rest. `onChange(day)` is never half a day. */
export function DayField({ value, onChange, ...field }) {
  return <TextField type="date" {...field} {...useDayBox(value, onChange)} />;
}
