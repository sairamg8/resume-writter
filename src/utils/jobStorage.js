// The saved job list in localStorage: read with a backup of what cannot be read (load) or without one (readStored), and
// written (persist). The store the pages share is over it, in hooks/jobStoreState.js. The pattern is boardStorage.js's.
import { loadSavedList, readSavedList, setItemWithRoom } from './storageBackup.js';
import { addressableJobs, completeJob, readJob } from './normalizeJob.js';
import { demoJobs } from './jobEdits.js';

export const KEY = 'cpwtcv_jobs_v1';

// Not bumped for the new optional fields: a version change re-adds the demo job (load, peek).
const JOB_VERSION = 2;

/**
 * The saved job list, as `{ jobs, recovery }`. Whatever cannot be read — the whole value, single
 * entries, or details of one (readJob: to-dos, history, text fields) — is left out, and the
 * raw value is first copied to a backup key, because the next save replaces it (loadSavedList).
 * `recovery` is then `{ backupKey }` (null when not even the copy could be written). A repair
 * that loses nothing — a number turned into its digits — gets neither (VM4-5). Nothing saved
 * yet: the demo job, dated from today (demoJobs, J-29).
 */
export function load() {
  const { saved, list, recovery } = loadSavedList(KEY, 'jobs', readJob);
  if (!list) return { jobs: demoJobs(), recovery: null };
  if (!saved) return { jobs: [], recovery };
  // A job, or a to-do, the pages cannot address (no id, or one another has) gets an id rather than
  // being dropped; nothing is lost, so it is not a repair to report (completeJob, addressableJobs).
  let jobs = list.map(completeJob);
  // Migrate: strip old demo_* jobs, keep user-created ones
  if (saved.dataVersion !== JOB_VERSION) jobs = [...demoJobs(), ...jobs.filter(j => !j.id.startsWith('demo_'))];
  return { jobs: addressableJobs(jobs), recovery };
}

/**
 * Write the list — when storage is full, old backups make room first (R4-8); null when it
 * reached localStorage, else the error (usually QuotaExceededError).
 */
const serialize = (jobs) => JSON.stringify({ jobs, dataVersion: JOB_VERSION });

export function persist(jobs) {
  try {
    setItemWithRoom(KEY, serialize(jobs));
    return null;
  } catch (e) {
    return e;
  }
}

/** The stored jobs as peek reads them, and the raw value when some of it could not be read (else null). */
export function readStored() {
  const { saved, list, unreadable } = readSavedList(KEY, 'jobs', readJob);
  let jobs;
  if (!list) jobs = demoJobs();
  else if (!saved) jobs = [];
  else {
    jobs = list.map(completeJob);
    if (saved.dataVersion !== JOB_VERSION) jobs = [...demoJobs(), ...jobs.filter(j => !j.id.startsWith('demo_'))];
    jobs = addressableJobs(jobs);
  }
  return { jobs, unreadable };
}

export function rawNow() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Whether `jobs`, just read from storage, differ from what storage holds (the read repaired them). */
export function repairedOnRead(jobs) {
  try {
    const raw = localStorage.getItem(KEY);
    return raw !== null && raw !== serialize(jobs);
  } catch {
    return false;
  }
}
