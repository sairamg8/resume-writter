// Shared by the Job Tracker page's tests (66x-job-*.test.mjs): the real JobTracker over the real store
// (tests/pdf/fake-dom.mjs, loaded through Vite), on a localStorage holding fictional jobs.
import { createElement as h } from 'react';
import { loadModule } from './harness.mjs';
import { MemoryStorage, acme, atRoute } from './100-r4-job-helpers.mjs';

/** Three fictional jobs: applied, interview, rejected. */
export const JOBS = [
  { ...acme, id: 'a', company: 'Acme', role: 'Frontend Dev', status: 'applied' },
  { ...acme, id: 'b', company: 'Beta Labs', role: 'QA Engineer', status: 'interview' },
  { ...acme, id: 'c', company: 'Cobalt', role: 'Frontend Lead', status: 'rejected' },
];

/** The tracker at `path` over `jobs`; `session` is the tab's sessionStorage (what it remembers of its filters). */
export async function openTracker(jobs = JOBS, { path = '/jobs', session = new MemoryStorage() } = {}) {
  const { patchFakeDom } = await import('../unit/ui-dom-harness.mjs');
  patchFakeDom();
  const { JobTracker } = await loadModule('/src/pages/JobTracker.jsx');
  globalThis.sessionStorage = session;
  const page = await atRoute(path, { '/jobs': h(JobTracker, { store: { appState: { resumes: [] } } }) }, jobs);
  // The Board scrolls a filtered status's column into view.
  Object.getPrototypeOf(page.view.document.body).scrollIntoView ??= () => {};
  const buttons = () => page.all().filter((el) => el.tagName === 'BUTTON');
  const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  return {
    ...page,
    session,
    /** The button reading `label`, or whose text a RegExp matches. */
    button: (label) => buttons().find((el) => (label instanceof RegExp ? label.test(words(el)) : words(el) === label)),
    /** The filter chips' words, in order: 'Applied 1'. */
    chips: () => buttons().filter((el) => el.hasAttribute('aria-pressed')).map(words),
    /** The chips that are on. */
    pressed: () => buttons().filter((el) => el.getAttribute('aria-pressed') === 'true').map(words),
    press(el) { page.fire(el, 'onClick'); },
    search(text) {
      page.fire(page.all().find((el) => el.getAttribute('aria-label') === 'Search applications'), 'onChange', { target: { value: text } });
    },
    /** The companies shown, as cards or as rows. */
    shown: () => jobs.map((j) => j.company).filter((c) => page.all().some((el) => (
      (el.getAttribute('aria-roledescription') === 'draggable' || el.tagName === 'TR') && el.textContent.includes(c)))),
    async close() {
      await page.view.unmount();
      delete globalThis.localStorage;
      delete globalThis.sessionStorage;
    },
  };
}
