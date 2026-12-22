// The job list's state and storage (the store half of useJobStore.js, which re-exports what the pages and the sync use):
// the list, its subscribe and snapshot, and the primitives the actions are built over. The pattern is boardStoreState.js's.
// One list: every importer shares this module's singleton.
import { backupRaw, forgetRecovery, pendingRecovery, rememberRecovery } from '../utils/storageBackup.js';
import { KEY, load, persist, rawNow, readStored, repairedOnRead } from '../utils/jobStorage.js';
import { keepUnsaved } from '../utils/unsavedJobs.js';
import { forgetSynced, JOBS_SYNC_KEY, localMeta } from '../utils/collectionSyncMeta.js';

/**
 * The one job list every job page shares (M14): `{ jobs, recovery, persistError }`. Read from
 * localStorage when the first job page opens, then kept in memory for the visit — a page used to
 * read its own copy when it opened, so a change storage refused was gone on the next page.
 */
let current = null;
const listeners = new Set();
/** The list this tab last knew storage to hold: what it shows, but for what storage refused. */
let stored = null;
let initialized = false;
/** What storage held when this tab last took its list while no job page listened (catchUp). */
let seenRaw = null;
/** The value catchUp took but could not read in full: copied to a backup before this tab writes over it. */
let unreadRaw = null;

/**
 * Pure read of the stored jobs (writing nothing, no listeners added) so getSnapshot
 * is completely free of side effects during React render (NB-6).
 */
function peek() {
  return { jobs: readStored().jobs, recovery: pendingRecovery(KEY), persistError: null };
}

/**
 * Initial load + repair + backup + persist, invoked on subscribe or first mutation (NB-6).
 */
export function init() {
  if (initialized) return;
  initialized = true;
  const { jobs, recovery: found } = load();
  // Jobs left out here are not deleted ones: the cloud sync must not delete them from the account.
  if (found) forgetSynced(JOBS_SYNC_KEY);
  const recovery = found ? rememberRecovery(KEY, found) : pendingRecovery(KEY);
  stored = jobs;
  unreadRaw = null;
  const persistError = persist(jobs);
  seenRaw = rawNow();
  current = { jobs, recovery, persistError };
}

export function snapshot() {
  if (!current) {
    current = peek();
  } else if (initialized && listeners.size === 0) {
    catchUp();
  }
  return current;
}

/**
 * No job page open, so no other tab's save was heard: take what storage holds now, keeping what
 * storage refused here (keepUnsaved), before this tab reads or writes its list. An Undo toast
 * outlives the job pages, and a job form reopened fixes its values at the first render, before
 * subscribe re-reads: both used this tab's old list and wrote it over the other tab's jobs. Pure —
 * it runs in render (NB-6) — and only when storage changed, so the snapshot stays the same object.
 */
function catchUp() {
  const raw = rawNow();
  if (raw === null || raw === seenRaw) return;
  seenRaw = raw;
  // Read without a backup (render must write nothing); setJobs makes it before it writes over this.
  const { jobs: incoming, unreadable } = readStored();
  unreadRaw = unreadable;
  const jobs = keepUnsaved(incoming, current.jobs, stored);
  stored = incoming;
  current = { ...current, jobs };
}

function onStorage(e) {
  if (e.key === KEY && e.newValue) takeOtherTabsList();
  // Another tab took the account's list out of this browser (collectionSyncEngine.leave: the sync
  // record's account goes first, then the list). The tab that runs the leave is whichever hears the
  // sign-out first; every other tab only saw its list empty, and a job form open there took that for
  // a job deleted in another tab and offered "Save as a new job" (R5-HUNT6 review).
  else if (e.key === JOBS_SYNC_KEY) {
    const was = ownerIn(e.oldValue);
    if (was && was !== ownerIn(e.newValue)) listLeft();
  }
}

/** The account a stored sync record names (collectionSyncMeta), or null: none, or unreadable. */
function ownerIn(raw) {
  try {
    const m = JSON.parse(raw ?? 'null');
    return m && typeof m.uid === 'string' && m.uid ? m.uid : null;
  } catch {
    return null;
  }
}

/**
 * The account whose list this browser holds now (its sync record), or null: signed out, or never
 * synced. A job form's draft carries it, so a draft typed on one account's list is not restored on
 * another's, even in a tab that heard nothing as the list left (JobForm).
 */
export function listOwner() {
  return localMeta(JOBS_SYNC_KEY).read().uid;
}

/**
 * Another tab saved its list: take it, so a change here does not write over that tab's (M14) —
 * but keep what storage refused here (keepUnsaved), and write that again. Taking the list as it
 * was dropped a job this tab could not save, while the notice still said it was unsaved (R6-2).
 */
function takeOtherTabsList() {
  // Backs up what it cannot read in full (loadSavedList), and says so as the first load does: the
  // recovery notice, and the sync record forgetting what the cloud holds (jobs left out here are not
  // deleted ones: the next first sync must not delete them from the account).
  const { jobs: incoming, recovery: found } = load();
  if (found) forgetSynced(JOBS_SYNC_KEY);
  unreadRaw = null;
  const jobs = keepUnsaved(incoming, snapshot().jobs, stored);
  stored = incoming;
  // The same list: nothing here is unsaved any more. Else what storage refused is written again.
  // Also written when reading it repaired something — ids given to a job or to-do stored without
  // one: unwritten, the next re-read gave them new ids, and a job page open on one lost it.
  const persistError = jobs === incoming && !repairedOnRead(incoming) ? null : persist(jobs);
  if (!persistError) stored = jobs;
  seenRaw = rawNow();
  update({ jobs, persistError, ...(found ? { recovery: rememberRecovery(KEY, found) } : {}) });
}

export function subscribe(listener) {
  const wasEmpty = listeners.size === 0;
  listeners.add(listener);

  if (!initialized) {
    init();
    listener();
  } else if (wasEmpty) {
    // Back on a job page after none was open: nothing listened to other tabs meanwhile, so read
    // storage again — the list of the first visit, written back, erased their jobs (J-01).
    takeOtherTabsList();
  }

  if (wasEmpty && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      // From here other tabs' saves go unheard: snapshot() compares storage with this (catchUp).
      seenRaw = rawNow();
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    }
  };
}

function update(patch) {
  current = { ...snapshot(), ...patch };
  listeners.forEach(l => l());
}

/**
 * A job page here listens for other tabs' saves, but one whose event is still on its way is not yet
 * heard: take it in first, or a write replaces it, and that tab, hearing the write, reads this list as
 * the other's (typing-freeze 5). With no page listening, snapshot() does as much (catchUp).
 */
export function takeInFlight() {
  init();
  if (listeners.size) {
    const raw = rawNow();
    if (raw !== null && raw !== seenRaw) takeOtherTabsList();
  }
}

export function setJobs(change) {
  takeInFlight();
  const jobs = change(snapshot().jobs);
  // What catchUp could not read in full is about to be replaced: keep its copy, as load does.
  if (unreadRaw !== null) {
    backupRaw(KEY, unreadRaw);
    unreadRaw = null;
  }
  const persistError = persist(jobs);
  if (!persistError) stored = jobs;
  seenRaw = rawNow();
  update({ jobs, persistError });
}

/**
 * The list storage holds, loaded first: what the cloud sync may record as synced here — the jobs
 * shown, but for what storage refused (collectionSyncEngine's claimed).
 */
export function savedJobs() {
  init();
  return stored ?? snapshot().jobs;
}

// Set when the saved list could not be read in full; the tracker shows it until dismissed.
export function dismissRecovery() {
  init();
  rememberRecovery(KEY, null);
  update({ recovery: null });
}

/** The job form's unsaved values in sessionStorage are kept under this prefix and the job's id (JobForm). */
export const JOB_DRAFT_PREFIX = 'jobform:';

/**
 * The list left this browser with its account: its notice and backups go with it (forgetRecovery),
 * and so do the job forms' drafts. `left` counts these leaves, so a job form open on the account's
 * list sees it went: an empty list read as a job deleted in another tab, and its "Save as a new
 * job" put the account's job in the signed-out list, which the next account uploaded (R5-HUNT6).
 */
export function leaveRecovery() {
  init();
  forgetRecovery(KEY);
  listLeft();
}

/** In this tab: every job form's draft goes, and `left` counts one more leave (leaveRecovery, onStorage). */
function listLeft() {
  try {
    const drafts = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(JOB_DRAFT_PREFIX)) drafts.push(k);
    }
    drafts.forEach((k) => sessionStorage.removeItem(k));
  } catch { /* no storage: no drafts */ }
  update({ recovery: null, left: (snapshot().left ?? 0) + 1 });
}

export function _resetJobStoreForTest() {
  current = null;
  stored = null;
  seenRaw = null;
  unreadRaw = null;
  initialized = false;
  listeners.clear();
}
