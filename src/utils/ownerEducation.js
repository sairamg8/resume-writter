// Relative imports only, so Node's test runner loads this file as it is.
import { SITE_OWNER } from './siteOwner.js';

/**
 * The owner's own résumé never shows Education (their ask of 2026-12-23). A résumé is theirs when its
 * email is one of the build's demo accounts (siteOwner.js). Every Education section on it is hidden, so
 * the preview and every export leave it out, and its entries stay in the editor. This runs wherever a
 * résumé comes in, so a section shown with its eye is hidden again on the next load: `visible: true`
 * cannot count as a choice, as the app writes it on every section it makes. Anyone else's résumé comes
 * back as it is.
 */
export function withOwnerEducationHidden(r, accounts = SITE_OWNER.demoAccounts) {
  const email = String(r?.personal?.email ?? '').trim().toLowerCase();
  const shown = (s) => s?.type === 'education' && s.visible !== false;
  if (!accounts.includes(email) || !Array.isArray(r.sections) || !r.sections.some(shown)) return r;
  return { ...r, sections: r.sections.map((s) => (shown(s) ? { ...s, visible: false } : s)) };
}
