import { JOB_DRAFT_PREFIX } from '@/hooks/useJobStore';

// The form's unsaved values in this tab's sessionStorage, so a reload, a crash or a closed tab no
// longer loses them (R4-DUX-06): every way out inside the app asks first (LeaveGuard, leave()).
// Storage can throw (private mode, blocked site data): then there is simply no draft.
export const draftKey = (id) => `${JOB_DRAFT_PREFIX}${id || 'new'}`;
export function readDraft(key) {
  try {
    const raw = sessionStorage.getItem(key);
    const draft = raw ? JSON.parse(raw) : null;
    return draft && typeof draft === 'object' ? draft : null;
  } catch { return null; }
}
// A draft typed on an account's list names it (DRAFT_OWNER), and is restored only while this browser
// holds that account's list (listOwner): a tab that heard nothing as the list left with its account
// gave its Add job draft to the next account (R5-HUNT6 review). One typed signed out names none.
export const DRAFT_OWNER = '_owner';
export function writeDraft(key, form, owner) {
  try { sessionStorage.setItem(key, JSON.stringify(owner ? { ...form, [DRAFT_OWNER]: owner } : form)); } catch { /* no draft, as without storage */ }
}
export function clearDraft(key) {
  try { sessionStorage.removeItem(key); } catch { /* nothing stored */ }
}
