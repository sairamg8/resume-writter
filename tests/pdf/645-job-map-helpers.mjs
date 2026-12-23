// Shared by the Job Map page tests (645…659-job-map-*.test.mjs): the page's content (JobMapBody) on the real
// components over tests/pdf/fake-dom.mjs, loaded through Vite, with a stand-in for its Firestore calls
// (utils/jobMapIo.js) and memory storage. The companies and roles are made up.
import { createElement as h } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { loadModule } from './harness.mjs';
import { mount, elements, reactProps } from './fake-dom.mjs';
import { patchFakeDom } from '../unit/ui-dom-harness.mjs';
import { KEY, MemoryStorage } from './100-r4-job-helpers.mjs';

/** Every pending promise, effect and router transition lands. */
export const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => { setImmediate(r); }); };

/** The first input of `type` under `page`: React sets an input's type as a property, which the fake DOM shows as no attribute. */
export const inputOf = (page, type) => page.all().find((el) => el.tagName === 'INPUT' && el.type === type);

let made = 0;
/** One role as the crawler stores it (jobMapData's ROW). `posted` given: a row with the twelfth field. */
export function role(title, { company = 0, fn = 'engineering', track = 'other-eng', level = 'senior', location = 'Springfield', url, position = '', posted } = {}) {
  made += 1;
  const base = [company, fn, track, level, title, location, url ?? `https://jobs.example.com/${made}`, position, 0];
  return posted === undefined ? base : [...base, [], [], posted];
}

export const COMPANIES = [['Acme', 'saas', 1, 'us', 'greenhouse', 3, 'curated', ''], ['Globex', 'fintech', 1, 'in', 'aggregator', 2, 'curated', '']];

/**
 * jobMapIo over `countries` ({ US: rows }): `calls` lists every read and write, `gate(name)` makes the next
 * `name` wait until the function it returns is called, `fail[name]` is an error (or a list of them, taken in
 * turn; null: that call works) it throws.
 */
export function fakeIo(countries, { crawled = '2026-12-09', companies = COMPANIES, build = 'b1' } = {}) {
  const calls = [];
  const gates = {};
  const fail = {};
  const answer = async (name, value) => {
    const gate = gates[name];
    delete gates[name];
    if (gate) await gate;
    const planned = Array.isArray(fail[name]) ? fail[name].shift() : fail[name];
    if (planned) throw planned;
    return value();
  };
  const api = {
    calls, fail, countries, build,
    gate(name) { let open; gates[name] = new Promise((r) => { open = r; }); return open; },
    loadMeta() {
      calls.push('meta');
      return answer('meta', () => (api.countries && { crawled, companies, build: api.build, counts: Object.fromEntries(Object.entries(api.countries).map(([c, rows]) => [c, rows.length])) }));
    },
    loadCountry(country, count, b) {
      calls.push(`${country} ${count} ${b}`);
      return answer(country, () => api.countries[country]);
    },
    saveData(data, onProgress) {
      calls.push('save');
      onProgress?.(1, 2);
      return answer('save', () => {});
    },
  };
  return api;
}

/** An error as jobMapIo throws it for a document that newer data replaced. */
export const stale = () => Object.assign(new Error('a chunk of the build is gone'), { code: 'jobmap/stale' });

/**
 * Mounts the page's content over `io`. `resumes`: the résumés of the store; `jobs`: the tracker's saved jobs;
 * `keep`: the tab's sessionStorage from an earlier mount (a reload, or Back). `text()` is the page with its
 * portals; `button(text)` the first button whose text starts so; `cards()` the titles listed; `path()` the address.
 */
export async function openPage(io, { resumes = [], jobs = [], keep } = {}) {
  patchFakeDom();
  const { JobMapBody } = await loadModule('/src/pages/JobMap.jsx');
  const { ToastProvider } = await loadModule('/src/components/ui/index.js');
  const { _resetJobStoreForTest } = await loadModule('/src/hooks/useJobStore.js');
  globalThis.localStorage = new MemoryStorage();
  globalThis.sessionStorage = keep ?? new MemoryStorage();
  localStorage.setItem(KEY, JSON.stringify({ jobs, dataVersion: 2 }));
  _resetJobStoreForTest();
  const store = { appState: { resumes } };
  const load = () => Promise.resolve(io);
  let path = '';
  const Where = () => { path = useLocation().pathname; return null; };
  const App = () => h(MemoryRouter, { initialEntries: ['/job-map'] }, h(Where), h(ToastProvider, null, h(JobMapBody, { store, load })));
  const view = mount(App, {});
  const session = sessionStorage;
  await settle();
  const all = () => [...elements(view.document.body)];
  const page = {
    view, session, all,
    path: () => path,
    text: () => view.document.body.textContent,
    button: (text) => all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim().startsWith(text)),
    select: (label) => all().find((el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') === label),
    options: (label) => all().filter((el) => el.tagName === 'OPTION' && page.select(label)?.contains(el)),
    cards: () => all().filter((el) => el.className.split(' ').includes('cv-card')).map((el) => el.firstChild.firstChild.textContent),
    async fire(el, handler, event = {}) {
      view.act(() => reactProps(el)[handler]({ preventDefault() {}, stopPropagation() {}, ...event }));
      await settle();
    },
    click: (text) => page.fire(page.button(text), 'onClick'),
    choose: (label, value) => page.fire(page.select(label), 'onChange', { target: { value } }),
    async search(text) {
      await page.fire(inputOf(page, 'search'), 'onChange', { target: { value: text } });
    },
    async upload(file) {
      await page.fire(inputOf(page, 'file'), 'onChange', { target: { files: [file], value: 'x' } });
    },
    async close() {
      await view.unmount();
      delete globalThis.localStorage;
      delete globalThis.sessionStorage;
    },
  };
  return page;
}
