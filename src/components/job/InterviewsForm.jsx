import { useState } from 'react';
import { Button, Select, TextArea, TextField } from '@/components/ui';
import { PREDEFINED_STAGES, useJobStages } from '@/hooks/useJobStages';
import { listOwner } from '@/hooks/useJobStore';
import { interviewValues, isBlankInterview } from '@/utils/jobInterviews';

/**
 * An interview's date, time, kind and notes, to add one (`interview` null) or change one in its place.
 * `onSave(values)` gets only the fields changed here, with the interview's id: another tab's change to the others
 * stays. Nothing to save (no date, kind or notes) keeps Save off.
 */
export function InterviewsForm({ interview = null, onSave, onCancel }) {
  const [start] = useState(() => interviewValues(interview));
  const [draft, setDraft] = useState(start);
  // The user's own stages are the account's whose job list this is (as the job form's are the signed-in one's).
  const [owner] = useState(listOwner);
  const { customStages } = useJobStages(owner);
  // The kind this interview has is offered even when it is in neither list: imported, or a stage removed since.
  const kinds = [...new Set([...PREDEFINED_STAGES, ...customStages, start.kind].filter(Boolean))].map((k) => ({ value: k, label: k }));
  const blank = isBlankInterview(draft);
  const field = (key) => ({ value: draft[key], onChange: (e) => { const { value } = e.target; setDraft((d) => ({ ...d, [key]: value })); } });

  function submit(e) {
    e.preventDefault();
    if (blank) return;
    const changed = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== start[key]));
    onSave(interview ? { ...changed, id: interview.id } : changed);
  }

  return (
    <form onSubmit={submit} aria-label={interview ? 'Edit interview' : 'New interview'} className="flex flex-col gap-3 rounded-cv-control border border-cv-hairline bg-sunken/60 p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TextField label="Date" type="date" autoFocus {...field('date')} />
        <TextField label="Time" type="time" {...field('time')} />
        <Select label="Kind" placeholder="— Not set —" allowEmpty options={kinds} {...field('kind')} />
      </div>
      <TextArea label="Notes" rows={2} placeholder="Who you will meet, the link, what to prepare…" {...field('notes')} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={blank} className="pointer-coarse:h-11">Save</Button>
        <Button variant="ghost" onClick={onCancel} className="pointer-coarse:h-11">Cancel</Button>
      </div>
    </form>
  );
}
