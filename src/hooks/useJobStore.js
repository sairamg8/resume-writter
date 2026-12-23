// The one job list every job page shares: its actions and the React hook. The list itself, its storage and other tabs'
// saves are in jobStoreState.js.
import { useSyncExternalStore } from 'react';
import { notSavedReason } from '../utils/storageBackup.js';
import { newId } from '../utils/ids.js';
import { addressableJobs, completeJob, statusId } from '../utils/normalizeJob.js';
import { applyEdits, moveInList, newJobDefaults, undoStatusChange } from '../utils/jobEdits.js';
import { mergeImport } from '../utils/jobMerge.js';
import { dismissRecovery, init, listOwner, setJobs, snapshot, subscribe, takeInFlight } from './jobStoreState.js';

export { _resetJobStoreForTest, dismissRecovery, JOB_DRAFT_PREFIX, leaveRecovery, listOwner, savedJobs, snapshot, subscribe } from './jobStoreState.js';

/**
 * Add a job with `data` over a new job's defaults (newJobDefaults: an applied date only past Saved,
 * J-10) and return its id. The id, the history (one entry, its status) and the times are always
 * its own; notes in plain text become HTML (completeJob).
 */
function addJob(data = {}) {
  const now = Date.now();
  const status = statusId(data.status) || 'saved';
  const job = completeJob({
    ...newJobDefaults(status, new Date(now)),
    ...data,
    id: newId('job'), status,
    statusHistory: [{ status, changedAt: now }],
    createdAt: now, updatedAt: now,
  });
  setJobs(jobs => [...jobs, job]);
  return job.id;
}

/**
 * Merge `updates` into job `id` (applyEdits: a status change adds one history entry and may fill
 * the applied date; id and history are never overwritten). False — nothing written — when no job
 * has that id any more: its edit form was open while another tab deleted it (J-16), also when that
 * tab's save is still in flight: the job was gone, and the form said it was saved.
 */
function updateJob(id, updates) {
  takeInFlight();
  const job = snapshot().jobs.find(j => j.id === id);
  if (!job) return false;
  const now = Date.now();
  // An edit that changes nothing (applyEdits returns the job) writes nothing.
  if (applyEdits(job, updates, now) !== job) setJobs(jobs => jobs.map(j => (j.id === id ? applyEdits(j, updates, now) : j)));
  return true;
}

/**
 * Whose list each job (deleteJob, moveJob) or whole list (clearDemoData) an Undo can put back was
 * taken from. An Undo toast outlives a sign-out, here or in another tab: its restore wrote the
 * last account's jobs into the list the sign-out had emptied, with no owner, and the next account
 * to sign in took them for its own and uploaded them. Put back only into the list they left.
 */
const takenFrom = new WeakMap();
const stillOwner = (taken) => {
  const owner = takenFrom.get(taken);
  return !owner || owner === listOwner();
};

/** Job `id` as it is now and where, `{ job, index }` — what Undo needs — or null when there is none. */
function placeOf(id) {
  takeInFlight();
  const index = snapshot().jobs.findIndex(j => j.id === id);
  return index < 0 ? null : { job: snapshot().jobs[index], index };
}

/**
 * Job `id` as it is now, or undefined when there is none: what an edit of its tasks or interviews, saved as a whole
 * list, is made on. Made on this tab's list while another tab's save was on its way, it replaced that tab's entry.
 */
const jobNow = (id) => placeOf(id)?.job;

/**
 * Move job `id` on the board: to `status` (a status change like any other — one history entry)
 * and before job `beforeId`, or last (moveInList: the array order is the rank). Returns the job
 * as it was and where, for restoreJob to undo it; null when no job has that id.
 */
function moveJob(id, { status, beforeId = null } = {}) {
  // The list as it is now, another tab's save in flight taken in: the moved list is built over it,
  // not over a stale one written over that tab's change (CYC8-S4).
  takeInFlight();
  const was = placeOf(id);
  if (!was) return null;
  const jobs = moveInList(snapshot().jobs, id, { status, beforeId }, Date.now());
  if (jobs !== snapshot().jobs) setJobs(() => jobs);
  takenFrom.set(was.job, listOwner());
  return was;
}

/**
 * Move job `id` to `status` where it is (updateJob: one history entry, maybe the applied date) and
 * return `{ id, before, after }` for undoStatus — null when no job has that id or it is there
 * already. The board, the job page's stepper and its status menu offer Undo with it (R5-HUNT7).
 */
function changeStatus(id, status) {
  const was = placeOf(id);
  if (!was) return null;
  updateJob(id, { status });
  const now = placeOf(id);
  if (!now || now.job === was.job) return null;
  const change = { id, before: was.job, after: now.job };
  takenFrom.set(change, listOwner());
  return change;
}

/** Undo `change` (changeStatus): the job's status, history and filled-in applied date as they were (undoStatusChange). */
function undoStatus(change) {
  if (!change?.id || !stillOwner(change)) return;
  const job = placeOf(change.id)?.job;
  if (!job) return;
  const back = undoStatusChange(job, change.before, change.after, Date.now());
  if (back !== job) setJobs(jobs => jobs.map(j => (j.id === change.id ? back : j)));
}

/** Delete job `id`; returns it and its place, `{ job, index }`, for restoreJob (Undo) — null when there was none. */
function deleteJob(id) {
  const was = placeOf(id);
  if (was) {
    takenFrom.set(was.job, listOwner());
    setJobs(jobs => jobs.filter(j => j.id !== id));
  }
  return was;
}

/**
 * Put `job` back at `index` (past the end: last), replacing a job with its id — Undo for
 * deleteJob and moveJob with what they returned. An undone move leaves no history entry: the job
 * comes back exactly as it was.
 */
function restoreJob(job, index) {
  if (!job?.id || !stillOwner(job)) return;
  setJobs(jobs => {
    const rest = jobs.filter(j => j.id !== job.id);
    const at = Number.isInteger(index) ? Math.max(0, Math.min(index, rest.length)) : rest.length;
    return [...rest.slice(0, at), job, ...rest.slice(at)];
  });
}

/**
 * Merge the jobs of an imported file (mergeImport: a job already here is skipped or, from a newer
 * copy, replaced — never duplicated, J-04). Returns `{ added, updated, skipped, outdated, lossy }`:
 * outdated of those skipped, the ones the file has in another version; lossy when an entry, or a
 * detail of one, could not be read and was left out (VM4-5); importMessage turns it into what the
 * tracker says.
 */
function importJobs(incoming) {
  // Merged into the list as it is now, another tab's save in flight taken in first: the merged
  // list is written whole, so a stale one replaced that tab's change (CYC8-S4).
  takeInFlight();
  const { jobs, added, updated, skipped, outdated, lossy } = mergeImport(snapshot().jobs, incoming, Date.now());
  if (added || updated) setJobs(() => addressableJobs(jobs));
  return { added, updated, skipped, outdated, lossy };
}

/** The list now, loaded first: what the cloud sync reads (listStores in collectionSyncLoaded.js). */
function jobsNow() {
  init();
  return snapshot().jobs;
}

/** Replace the list with the cloud sync's result (or [] as the account's list leaves); the same list writes nothing. */
function replaceJobs(jobs) {
  if (jobs !== jobsNow()) setJobs(() => jobs);
}

/** Remove every job ("Clear all jobs"); returns the list as it was, for restoreJobs (Undo). */
function clearDemoData() {
  takeInFlight(); // a job another tab has just added goes too: Undo must have it
  const was = snapshot().jobs;
  if (was.length) {
    takenFrom.set(was, listOwner());
    setJobs(() => []);
  }
  return was;
}

/**
 * Put back `list` — what clearDemoData removed — in its order, ahead of any job added since (kept;
 * one with the same id is replaced by its copy from `list`). The cloud sync sees them as added and
 * sends them again, which also takes them off the account's deleted list (collectionSyncIo.commit).
 */
function restoreJobs(list) {
  if (!Array.isArray(list) || !list.length || !stillOwner(list)) return;
  const back = new Set(list.map(j => j.id));
  setJobs(jobs => [...list, ...jobs.filter(j => !back.has(j.id))]);
}

// The actions as plain functions too: node tests drive the store without React.
export { addJob, updateJob, changeStatus, undoStatus, jobNow, moveJob, deleteJob, restoreJob, importJobs, clearDemoData, restoreJobs, jobsNow, replaceJobs };

export function useJobStore() {
  const { jobs, persistError, recovery, left } = useSyncExternalStore(subscribe, snapshot);
  const persistReason = notSavedReason(persistError);
  return {
    jobs, persistError, persistReason, recovery, dismissRecovery, left: left ?? 0,
    addJob, updateJob, changeStatus, undoStatus, moveJob, deleteJob, restoreJob, importJobs, clearDemoData, restoreJobs,
  };
}
