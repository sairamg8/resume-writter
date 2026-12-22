import { useContext, useEffect, useRef, useState, useId } from 'react';
import { UNSAFE_DataRouterContext, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { listOwner, useJobStore } from '@/hooks/useJobStore';
import { useJobStages } from '@/hooks/useJobStages';
import { FORM_FIELDS, formPatch, jobFormValues, withFormStatus } from '@/utils/jobEdits';
import { DRAFT_OWNER, clearDraft, draftKey, readDraft, writeDraft } from '@/components/job/JobFormDraft';
import { JobFormFields } from '@/components/job/JobFormFields';
import { LeaveGuard } from '@/components/job/JobFormLeaveGuard';
import { JobsNotSavedAlert } from '@/components/job/JobsNotSavedAlert';
import { Button, EmptyState, useConfirmOptional } from '@/components/ui';
import { PageHeader } from '@/components/shell';

// The page a saved new job or a Cancel opens takes the form's place in the history: Back from it went to
// a form with nothing left to do, one press short of where the user came from.
const IN_ITS_PLACE = { replace: true };

/**
 * The job form for the job in the address. The job is looked up on every render, as the job page does:
 * on an empty second device right after sign-in the address names a job the first sync has not brought
 * yet, and the form kept "Job not found" for good after the job arrived (a reload fixed it). The form
 * below takes its values when it mounts, so it mounts again when the job arrives, as if opened on it;
 * a job deleted afterwards stays (it is the form's "deleted in another tab" state, J-16).
 */
export function JobForm({ store, auth }) {
  const { id } = useParams();
  const { jobs } = useJobStore();
  const found = Boolean(id) && jobs.some((j) => j.id === id);
  const [seenId, setSeenId] = useState(found ? id : null);
  if (found && seenId !== id) setSeenId(id);
  return <JobFormBody key={`${id ?? ''}|${seenId === id}`} store={store} auth={auth} />;
}

function JobFormBody({ store, auth }) {
  const navigate = useNavigate();
  const { id } = useParams();
  // The app's router is a data router, which can hold a navigation; a test's plain one cannot.
  const holdsNavigation = Boolean(useContext(UNSAFE_DataRouterContext));
  // Set just before the form itself navigates away (Save, a confirmed Cancel): no second question.
  const leavingRef = useRef(false);
  const { jobs, persistError, addJob, updateJob, left } = useJobStore();
  const { appState } = store;
  const resumes = appState.resumes;
  const stages = useJobStages(auth?.user?.uid);
  const uid = useId();
  const formId = uid + 'form';

  const isEdit = !!id;
  const existing = isEdit ? jobs.find(j => j.id === id) : null;
  // The job and the form's values as it opened: a save writes only what changed since (J-02).
  const [opened] = useState(() => existing ?? null);
  const [start] = useState(() => jobFormValues(existing));
  const key = draftKey(id);
  // A draft left by a Back or a link away — the fields typed — laid over the job as it is now, and
  // restored when that differs from it.
  const [owner] = useState(listOwner);
  const [draft] = useState(() => {
    const stored = readDraft(key);
    if (!stored || (stored[DRAFT_OWNER] && stored[DRAFT_OWNER] !== owner)) return null;
    const values = { ...start };
    for (const k of FORM_FIELDS) if (k in stored && typeof stored[k] === typeof start[k]) values[k] = stored[k];
    return Object.keys(formPatch(start, values)).length ? values : null;
  });
  const [form, setForm] = useState(draft ?? start);
  const [restored, setRestored] = useState(Boolean(draft));
  // The list left with its account (signed out, or another account signed in) while this form was
  // open: what it holds is that account's, so it is neither kept nor saved into the list now here.
  // Its empty list read as the job deleted in another tab, and "Save as a new job" copied the job
  // into the signed-out list, which the next account to sign in uploaded (R5-HUNT6).
  const [openedLeft] = useState(left);
  const accountLeft = left !== openedLeft;
  // Deleted in another tab while this form was open: keep the input, offer it as a new job (J-16).
  const gone = isEdit && Boolean(opened) && !existing && !accountLeft;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  // A new job's untouched applied date follows the status: none for Saved (J-10).
  const setStatus = v => setForm(f => withFormStatus(f, v, { isNew: !isEdit }));
  const canSave = Boolean((form.company || '').trim() || (form.role || '').trim());
  const backPath = isEdit && existing ? `/jobs/${encodeURIComponent(id)}` : '/jobs';
  const confirm = useConfirmOptional();
  // Typed something the job does not hold yet: the same test the save writes by (formPatch).
  const dirty = Object.keys(formPatch(start, form)).length > 0;

  // Cancel, the back arrow, the browser's Back and every in-app link left at once and dropped
  // everything typed (R4-DUX-06): with changes, each asks this first. Closing or reloading the tab
  // is guarded below.
  // Set while the question is up: never a second one behind it (LeaveGuard drops that way out).
  const askingRef = useRef(false);
  const askDiscard = async () => {
    askingRef.current = true;
    try {
      return await confirm({
        title: 'Discard your changes?',
        body: 'What you typed on this form has not been saved.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        tone: 'danger',
      });
    } finally {
      askingRef.current = false;
    }
  };
  // The job page's Edit button marks the form's entry (JobDetail): Save and Cancel then step back to that page
  // instead of pushing it a second time, which left the edit form one Back behind the job page. The tracker's
  // Add job marks it too (useOpenJobForm), and Cancel steps back to the tracker.
  const { fromJob, fromTracker } = useLocation().state ?? {};
  const cameFromBack = isEdit ? fromJob === true && Boolean(existing) : fromTracker === true;
  function leaveTo(path, options) {
    const leaving = leavingRef.current;
    leavingRef.current = true;
    if (!cameFromBack || path !== backPath) navigate(path, options);
    // Once: the form stays on screen until the page behind it is drawn, and the second press of a double
    // click stepped back past that page.
    else if (!leaving) navigate(-1);
  }
  async function leave() {
    if (askingRef.current) return; // the question already up answers for this way out too
    if (dirty && !(await askDiscard())) return;
    clearDraft(key);
    leaveTo(backPath, IN_ITS_PLACE);
  }

  // Keep the draft while the form differs from its start; none once it is back there. Only the
  // fields typed are kept: the whole form held every other field as it was then, and restored over
  // a job moved or edited since (the board, another tab), Save wrote those back and moved the job
  // back to its old status with a false history entry, as J-02's overwrite (R5-HUNT1).
  useEffect(() => {
    if (dirty) writeDraft(key, formPatch(start, form), owner);
    else clearDraft(key);
  }, [dirty, form, key, start, owner]);

  function discardRestored() {
    clearDraft(key);
    setForm(start);
    setRestored(false);
  }

  // Closing or reloading the tab with changes: the browser's own "Leave site?" question.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // The account's list went: back to the tracker, the draft with it (the store dropped every job
  // form's draft as the list left; this form's own is dropped again, in case it was written since).
  useEffect(() => {
    if (!accountLeft) return;
    clearDraft(key);
    leaveTo('/jobs');
    // Once, as the list leaves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountLeft]);

  // The job this form added, if it did: the page it goes to opens as a transition, so the form (and its
  // button) stays live while that page's code loads, and a double-click or a second Enter made a second job.
  // A press after the first goes to the job already added.
  const addedRef = useRef(null);
  const addOnce = () => { addedRef.current ??= addJob(form); return addedRef.current; };

  function handleSave() {
    if (!canSave || gone || accountLeft) return;
    if (!isEdit) { clearDraft(key); leaveTo(`/jobs/${addOnce()}`, IN_ITS_PLACE); return; }
    // The whole form wrote its stale to-dos, history and status over another tab's (J-02).
    if (updateJob(id, formPatch(start, form))) { clearDraft(key); leaveTo(`/jobs/${encodeURIComponent(id)}`); }
  }

  // Enter in a field saves, as in any form: the page had no <form>, so Enter did nothing (J-36).
  function handleSubmit(e) {
    e.preventDefault();
    handleSave();
  }

  function saveAsNew() {
    if (canSave && !accountLeft) { clearDraft(key); leaveTo(`/jobs/${addOnce()}`, IN_ITS_PLACE); }
  }

  // An unknown id is not a blank form whose Save throws the input away (J-16). The job page's own
  // missing-job state, as the project pages' are: here it was a grey line and a text link (R5-JOB-02).
  if (isEdit && !opened) {
    return <EmptyState className="m-auto" title="Job not found" description="It may have been deleted, or the link is wrong." action={<Button variant="primary" to="/jobs">← Back to Job Tracker</Button>} />;
  }

  const title = isEdit ? 'Edit job application' : 'Add job application';
  const company = existing ? existing.company || 'Untitled Company' : '';

  // The workspace's page header, as the job page's (R4-DVIS-01): its own bar here was a centred
  // 16 px title, so Edit and the job page jumped in size and place. Its row wraps on a phone —
  // the title truncates and the buttons go under it — where arrow, title and both buttons were
  // squeezed into one row and wrapped mid-label at 375 px (R4-DPH-16). The body sits at the header's
  // padding, left-aligned, as the job page's. The breadcrumbs are links: with changes, LeaveGuard
  // asks leave()'s question before they go (R4-DUX-06).
  return (
    <div className="flex-1 bg-cv-surface">
      {holdsNavigation && (
        <LeaveGuard
          shouldBlock={() => dirty && !leavingRef.current}
          asking={() => askingRef.current}
          ask={askDiscard}
          onDiscard={() => { leavingRef.current = true; clearDraft(key); }}
        />
      )}
      <PageHeader
        className="border-b border-cv-hairline"
        breadcrumbs={[
          { label: 'Job Tracker', to: '/jobs' },
          // A crumb before the last does not shrink: a long company name ran the row off a phone's
          // screen and hid this page's crumb, so it truncates at a width of its own.
          ...(isEdit && existing ? [{
            label: <span title={company} className="block max-w-40 truncate md:max-w-xs">{company}</span>,
            to: `/jobs/${encodeURIComponent(id)}`,
          }] : []),
          { label: title },
        ]}
        icon={(
          <button type="button" onClick={leave} className="p-1.5 text-ink-subtlest hover:text-ink hover:bg-neutral-fill rounded-cv-control transition-colors shrink-0">
            <ArrowLeft size={16} />
          </button>
        )}
        title={title}
        actions={(
          // The kit's buttons, the same pair as the footer's: the four were each their own height and corner (R4-DVIS-02).
          <>
            <Button variant="ghost" onClick={leave}>Cancel</Button>
            <Button variant="primary" type="submit" form={formId} disabled={!canSave || gone}>
              {isEdit ? 'Save Changes' : 'Add Job'}
            </Button>
          </>
        )}
      />

      <JobsNotSavedAlert error={persistError} className="max-w-3xl px-4 md:px-8 pt-4 sm:pt-6" />
      {restored && (
        <div className="max-w-3xl px-4 md:px-8 pt-4 sm:pt-6">
          <p className="text-xs text-ink-subtle bg-sunken border border-cv-hairline rounded-cv-control px-3 py-2 flex flex-wrap items-center gap-2">
            <span className="flex-1">Restored your unsaved changes</span>
            <button type="button" onClick={discardRestored} className="font-semibold underline hover:text-ink">Discard</button>
          </p>
        </div>
      )}
      {gone && (
        <div className="max-w-3xl px-4 md:px-8 pt-4 sm:pt-6">
          <p role="alert" className="text-xs text-cv-warn bg-cv-warn-soft border border-cv-warn-soft rounded-cv-control px-3 py-2 flex flex-wrap items-center gap-2">
            <span className="flex-1">This job was deleted in another tab. What you typed is still here.</span>
            <button type="button" onClick={saveAsNew} disabled={!canSave} className="font-semibold underline hover:text-cv-warn disabled:opacity-40">Save as a new job</button>
          </p>
        </div>
      )}

      <div className="max-w-3xl px-4 md:px-8 py-6 sm:py-8 space-y-5">

        <JobFormFields
          form={form}
          set={set}
          setStatus={setStatus}
          resumes={resumes}
          stages={stages}
          uid={uid}
          formId={formId}
          onSubmit={handleSubmit}
        />

        <div className="flex justify-end gap-2 pb-8">
          <Button variant="ghost" onClick={leave}>Cancel</Button>
          <Button variant="primary" type="submit" form={formId} disabled={!canSave || gone}>
            {isEdit ? 'Save Changes' : 'Add Job'}
          </Button>
        </div>
      </div>
    </div>
  );
}
