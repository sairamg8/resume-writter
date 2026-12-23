# 07 — Job Tracker

## Purpose

Help users track applications alongside tailored resumes — a differentiator vs pure resume builders.

## Routes

| Path | Component |
|------|-----------|
| `#/jobs` | `JobTracker.jsx` |
| `#/jobs/new` | `JobForm.jsx` |
| `#/jobs/:id` | `JobDetail.jsx` |
| `#/jobs/:id/edit` | `JobForm.jsx` |
| `#/job-map` | `JobMap.jsx`, only for an account the owner gave access (last section) |

## Views

- **Kanban:** `components/job/KanbanView.jsx` columns by status. A card shows the applied day, the deadline and follow-up pills, the soonest interview still ahead, the rating (3/5) and the tasks  
- **List:** `components/job/ListView.jsx`, with a Follow-up column. The table is wider than a laptop has room for and scrolls sideways; from 640 px up the delete button's cell is held at its right edge. The Salary sort reads pay by the hour, day, week or month as a year of it (`salaryValue`, `utils/jobSalary.js`)  
- **Summary:** `components/job/JobSummary.jsx`: the funnel and response rate, deadlines ahead, follow-ups due, and the interviews of the next two weeks (`utils/jobInterviews.js`). A closed job counts as applied to when it has an applied date (`utils/jobQuery.js`)  
- Search and quick filters (`JobFilterChips.jsx`): **Needs action** (open jobs whose follow-up is due, or whose deadline is today or in the next 3 days: `utils/jobAttention.js`) and one chip per status. A chip counts what the search and Needs action keep  
- Import/export jobs as JSON, export as CSV (`utils/jobCsv.js`)  
- Importing a job file never duplicates (`mergeImport`, `src/utils/jobMerge.js`): a job already here is skipped, a newer copy (numeric `updatedAt`) replaces it; one that differs but is no newer is left as it is here, and the message says for how many (`outdated`); times written as text are kept as the job's own but do not decide which copy is newer; an entry with no usable time that differs from the job with its id is added once as a copy, and importing the same file again skips that copy; the ids the import gives to-dos and interviews the file left without one are taken from the job here when comparing (R5-HUNT10), as are those it gives in place of a numeric or repeated id, and a file's `"todos": null` is compared as it was saved, and no to-dos (`null`, none or `[]`) matches no to-dos (R5-HUNT11)  
- An imported job's Applied / Deadline / Follow-up days are made 'YYYY-MM-DD' when readable: a timestamp, "15 Jan 2026", "Jan 15, 2026", "January 15 2026", "2026/1/15" (`jobDay`, `src/utils/jobDays.js`); a year typed in two digits is 20xx, here and in every edit; an unreadable or ambiguous one ('next week', '10/15/2026') stays as written, and the Summary's "Upcoming deadlines" leaves such a deadline out (`isDeadlineUpcoming`, `src/utils/jobQuery.js`)  
- ⋯ → "Clear all jobs" (disabled with none) asks with the count, `clearDemoData` empties the list and returns it, and the "N jobs cleared" toast's Undo puts it back (`restoreJobs`; the sync sends them again, R4-DUX-02)  

## Detail tabs / widgets

Under `src/components/job/`:

| Component | Role |
|-----------|------|
| `OverviewTab` | Core fields, edited in place: company and role (not both blank), deadline, follow-up date, work mode, source, résumé. An open edit is saved when Back takes the page away; Escape drops it |
| `Interviews` / `InterviewsForm` | The job's interviews on the Overview: listed by day and time, added and edited in place, deleted with Undo. An open form is saved when Back takes the page away. An interview is over a minute after its time, here, on a card and on the Summary (`useMinute`, `hooks/useToday.js`) |
| `Excitement` | The rating, 1 to 5 stars, in the Details box; a click on the set star clears it |
| `NotesTab` | Freeform notes |
| `TasksTab` / `TodoItem` | Checklist todos; double-click renames a task, and a box left untouched writes nothing, so another tab's newer rename stays (R5-HUNT9) |
| `Pipeline` | Visual pipeline |
| `StatusBadge` / `StatusHistory` | Status UI + audit trail |
| `InterviewStageSelector` | Stage controls |
| `Field` | Form field helper |
| `ImportNotice` / `JobsNotSavedAlert` | What an import did; a list storage refused |

## Status model

From `constants/jobs.js`: Saved → Applied → Phone Screen → Interview → Offer, plus On Hold / Rejected / Withdrawn.

Changing status appends to `statusHistory`; when the history is behind the job (another tool's file), the status it leaves is written first. A move on the board (drag or "Move to"), the job page's stepper or its status menu goes through the store's `changeStatus` and shows a toast with Undo: `undoStatus` puts the status, the history and an applied date the move filled in back as they were (`undoStatusChange`, `utils/jobEdits.js`, R5-HUNT7).

## Resume linkage

Jobs may store `resumeId` pointing at a resume in `cpwtcv_v1`. Tracker can show resume names via `useAppStore().appState.resumes`.

## Persistence limits

- With an account the jobs sync to `users/{uid}/jobs/{id}`, as the boards do (05-state-auth-sync.md, "Jobs and boards"); without one they are in this browser only  
- Demo Google job seeded for first-time UX (`demoJobs`, `utils/jobEdits.js`)  
- Multi-tab: another tab's save is taken in through the `storage` event, keeping what this tab has not saved (`utils/unsavedJobs.js`); every action takes in a save whose event is still on its way first (`takeInFlight`, `hooks/jobStoreState.js`)  
- Job form (`JobForm.jsx`, its fields, draft and leave guard in `components/job/JobForm*`): "Add job" and the `c` key open it once, however often they are pressed (`useOpenJobForm`), and Cancel steps back to the tracker it was opened from. Under the workspace's `PageHeader` (Job Tracker › the job › Add / Edit job application). With changes, every way out asks "Discard your changes?" (Keep editing / Discard): Cancel, ←, the breadcrumbs, the sidebar and top bar, quick search and the browser's Back (`useBlocker` in `LeaveGuard`, on the data router main.jsx mounts); Save and Add Job do not ask. Closing the tab is guarded (`beforeunload`), and for a reload or a crash the changed values are kept in sessionStorage (`jobform:new` / `jobform:<id>`) and restored on return with a "Restored your unsaved changes" line and Discard; Save and Discard clear the draft  

## Job Map

Open roles read weekly from company job boards (`tools/job-map`, its README has the crawler's rules), stored in Firestore under `jobmap/*` and shown to the accounts the owner allowed (`jobmap_access/<email>`).

- Data: `hooks/useJobMapData.js` reads the index, then one country's rows, over `utils/jobMapIo.js`. An upload is one build with documents of its own, so a page never mixes two; a page whose build is gone reads the index again  
- Filters: function, level, stack, languages and skills (a known tag matches a role's tags, any other word whole words of its text), remote, posted in the past week or month. Country, filters and search last for the browser tab  
- Order: as stored, newest first, or best match for one of the user's résumés (`utils/jobMapMatch.js`, in the browser only; it reads what the résumé prints, so no hidden section, entry or field)  
- **Save** puts a role in the Job Tracker at Saved, with View and Undo, and says so when the browser could not store it; Undo leaves a job that was changed since. A saved role shows its tracker status (`utils/jobMapTrack.js`)  
- The page parts are in `components/jobmap/`; the words for countries and dates in its `labels.js`  

## Future ideas (not implemented)

- Calendar/deadline reminders  
- Attach cover letter snapshot per application  
- Browser extension for “Save job from LinkedIn”
