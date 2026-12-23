import { linkedResume, resumeChoices } from '@/utils/jobQuery';
import { JOB_SOURCES, JOB_STATUSES, WORK_MODES } from '@/constants/jobs';
import { DayField } from '@/components/job/Field';
import { InterviewStageSelector } from '@/components/job/InterviewStageSelector';
import RichTextEditor from '@/components/RichTextEditor';
import { Select, TextField } from '@/components/ui';

/**
 * The job form's fields: the cards of the fields and the notes. `form` holds the values, `set(key, value)`
 * changes one and `setStatus(id)` the status (the applied date follows it); `stages` is the custom
 * stages with their add and remove. `uid` starts every field's id, and `formId` names the <form> for the
 * Save buttons outside it.
 */
export function JobFormFields({ form, set, setStatus, resumes, stages, uid, formId, onSubmit }) {
  return (
    <>
      {/* The fields are a <form>, and the header's and the footer's Save buttons submit it through
          form=, so Enter in a field saves (J-36). The notes stay outside it: the STAR Optimizer the
          notes editor opens has buttons with no type, which would submit the job instead. */}
      <form id={formId} onSubmit={onSubmit} noValidate className="space-y-5">
        <section className="bg-cv-surface rounded-cv-card border border-cv-hairline p-4 sm:p-6 space-y-4">
          <div>
            <h2 className="text-[11px] font-bold text-ink-subtlest uppercase tracking-widest">Basic Info</h2>
            {/* Either one is enough (canSave): a star on both said both were needed (J-36). */}
            <p className="text-xs text-ink-subtlest mt-1">A company or a role is enough to save the job.</p>
          </div>
          {/* The kit's fields and labels, as the job page's and the other workspace forms': 36 px
              (44 px and 16 px text on a touch screen, so iOS does not zoom in, J-38), and each id is the
              control's, so its label names it (M8). The empty choices are <option>s, not a placeholder,
              so a work mode, a source or a résumé can be unset again. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField id={uid + 'company'} label="Company" autoFocus value={form.company} onChange={e => set('company', e.target.value)} placeholder="Google, Stripe, Notion…" />
            <TextField id={uid + 'role'} label="Role / Position" value={form.role} onChange={e => set('role', e.target.value)} placeholder="Software Engineer, Product Manager…" />
            <TextField id={uid + 'location'} label="Location" value={form.location} onChange={e => set('location', e.target.value)} placeholder="Remote, New York…" />
            <TextField id={uid + 'salary'} label="Salary / Comp" value={form.salary} onChange={e => set('salary', e.target.value)} placeholder="$150k – $200k" />
            {/* The page's Details box shows both: nothing could set them but an imported file (R4-JOB-02). */}
            <Select id={uid + 'workMode'} label="Work Mode" value={form.workMode} onChange={e => set('workMode', e.target.value)}>
              <option value="">— Not set —</option>
              {WORK_MODES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </Select>
            <Select id={uid + 'source'} label="Source" value={form.source} onChange={e => set('source', e.target.value)}>
              <option value="">— Not set —</option>
              {JOB_SOURCES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
            <TextField id={uid + 'url'} label="Job Posting URL" className="sm:col-span-2" value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://jobs.company.com/…" />
          </div>
        </section>

        <section className="bg-cv-surface rounded-cv-card border border-cv-hairline p-4 sm:p-6 space-y-4">
          <h2 className="text-[11px] font-bold text-ink-subtlest uppercase tracking-widest">Status & Dates</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select id={uid + 'status'} label="Application Status" value={form.status} onChange={e => setStatus(e.target.value)}>
              {JOB_STATUSES.map((s, i) => (
                <option key={s.id} value={s.id}>{i + 1}. {s.label}</option>
              ))}
            </Select>
            {/* Never half a day in the form: one Backspace in a saved date and Save cleared it. */}
            <DayField id={uid + 'appliedDate'} label="Applied Date" value={form.appliedDate} onChange={day => set('appliedDate', day)} />
            <DayField id={uid + 'deadline'} label="Deadline" value={form.deadline} onChange={day => set('deadline', day)} />
            {/* Its own day: the one date labelled 'Deadline / Follow-up' wrote the deadline, so a
                follow-up set there never reached 'Follow-ups due' (R4-JOB-02). */}
            <DayField id={uid + 'followUpDate'} label="Follow-up Date" value={form.followUpDate} onChange={day => set('followUpDate', day)} />
          </div>
        </section>

        <InterviewStageSelector
          stage={form.stage}
          onStageChange={v => set('stage', v)}
          {...stages}
        />

        <section className="bg-cv-surface rounded-cv-card border border-cv-hairline p-4 sm:p-6 space-y-4">
          <h2 className="text-[11px] font-bold text-ink-subtlest uppercase tracking-widest">Contact & Resume</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField id={uid + 'contact'} label="Contact Person" value={form.contact} onChange={e => set('contact', e.target.value)} placeholder="Recruiter name, email…" />
            <Select id={uid + 'resumeId'} label="Resume Used" value={form.resumeId} onChange={e => set('resumeId', e.target.value)}>
              <option value="">— Not linked yet —</option>
              {linkedResume(form, resumes).state === 'deleted' && <option value={form.resumeId}>Résumé deleted</option>}
              {/* Résumés only: a cover letter is no résumé to have applied with (R2-135). */}
              {resumeChoices(form, resumes).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </div>
        </section>
      </form>

      {/* The other cards' padding: a bare p-6 made a phone's notes editor 16 px narrower than the fields (R4-DPH-20). */}
      <section className="bg-cv-surface rounded-cv-card border border-cv-hairline p-4 sm:p-6 space-y-4">
        <h2 className="text-[11px] font-bold text-ink-subtlest uppercase tracking-widest">Notes</h2>
        {/* The Notes tab's editor and format: plain text here was stripped there (J-03). */}
        <RichTextEditor ariaLabel="Notes" value={form.notes} onChange={html => set('notes', html)} rows={4} placeholder="Key contacts, interview format, compensation details, next steps…" />
      </section>
    </>
  );
}
