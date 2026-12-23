import { useEffect, useRef, useState } from 'react';
import { useSessionState } from '@/hooks/useSessionState';
import { checkData, startCountry } from '@/utils/jobMapData';

const NO_ROWS = [];
/** The roles of one country as they were asked for under one meta: 'loading', 'ready' or 'failed'. */
const NO_LIST = { meta: null, country: '', rows: NO_ROWS, phase: 'loading' };

/** The Firestore calls load with the first read, not with the page's code. */
const loadIo = () => import('@/utils/jobMapIo');

/** A document of this build is gone: newer data was uploaded since its meta was read (jobMapIo). */
const isStale = (e) => e?.code === 'jobmap/stale';

/** The meta, asked for once more when newer data replaced its companies between the two reads. */
async function readMeta(io) {
  try {
    return await io.loadMeta();
  } catch (e) {
    if (!isStale(e)) throw e;
    return io.loadMeta();
  }
}

/** The data in `file`, or null when it is not JSON. */
async function readFile(file) {
  try { return JSON.parse(await file.text()); } catch { return null; }
}

/**
 * The Job Map's data for an account that may read it:
 * - `phase`: 'loading' | 'ready' | 'empty' (nothing was ever loaded) | 'failed', of the index (`meta`: the counts per
 *   country and the companies; null unless ready);
 * - `country`, `pickCountry`, and the country's `rows` with their own `rowsPhase` ('loading' | 'ready' | 'failed');
 * - `retry` after either failed; `takeFile` for a data file the user chose, and `notice`, what came of it.
 * `load` gives the io module (a test hands in another).
 *
 * The rows are only ever the shown country's: while another one loads there are none. They stayed the last
 * country's under the new one's name, and the first load said "0 roles" before any had arrived.
 */
export function useJobMapData(load = loadIo) {
  const [{ phase, meta }, setIndex] = useState({ phase: 'loading', meta: null });
  // The country picked in the select; until one is (or when the data no longer has it) the page starts on the data's own.
  // Kept for the tab's session: Back to the page, or a reload, started on the first country again.
  const [picked, pickCountry] = useSessionState('cpwtcv_jobmap_country', null, (v) => typeof v === 'string' && /^[A-Z]+$/.test(v));
  const [list, setList] = useState(NO_LIST);
  const [notice, setNotice] = useState('');
  // Newer data was found missing once and the meta asked for again: found missing again, the list has failed.
  const askedAgain = useRef(false);
  const reading = useRef(0); // reads of the index on their way: the list is asked for again with what they bring

  /** Reads the index; a failure is said on the page (it was the exception's own text, with no way to ask again). */
  async function refresh() {
    reading.current += 1;
    try {
      const next = await readMeta(await load());
      setIndex(next ? { phase: 'ready', meta: next } : { phase: 'empty', meta: null });
    } catch {
      setIndex({ phase: 'failed', meta: null });
    } finally {
      reading.current -= 1;
    }
  }
  const country = picked && meta?.counts?.[picked] ? picked : startCountry(meta?.counts);

  // `load` is a constant of the app; only a test passes another, and not between renders.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    if (!meta) return undefined;
    const count = meta.counts[country];
    if (!count) { setList({ meta, country, rows: NO_ROWS, phase: 'ready' }); return undefined; }
    let live = true;
    setList({ meta, country, rows: NO_ROWS, phase: 'loading' });
    load().then((io) => io.loadCountry(country, count, meta.build)).then(
      (rows) => { if (live) { askedAgain.current = false; setList({ meta, country, rows, phase: 'ready' }); } },
      (e) => {
        // Another country picked while the new index is on its way: not found under the old one either, it read
        // "Could not load" until the new one came.
        if (!live || reading.current) return;
        const again = isStale(e) && !askedAgain.current;
        askedAgain.current = again;
        // The new meta runs this effect again, for the new build's documents.
        if (again) refresh();
        else setList({ meta, country, rows: NO_ROWS, phase: 'failed' });
      },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, country]);

  /** Asks for the index again and, with it, for the country's roles. */
  function retry() {
    setIndex((was) => (was.meta ? was : { phase: 'loading', meta: null }));
    setList((was) => ({ ...was, phase: 'loading' }));
    refresh();
  }

  async function takeFile(file) {
    const data = await readFile(file);
    const bad = checkData(data);
    if (bad) { setNotice(bad); return; }
    try {
      const io = await load();
      await io.saveData(data, (d, t) => setNotice(`Saving ${d} of ${t}…`));
    } catch {
      setNotice('Could not save the data file. Check your connection and try again.');
      return;
    }
    setNotice('Saved.');
    await refresh();
  }

  // What was loaded is shown for the country and the data it was loaded for, and for nothing else: between picking
  // a country and the effect above, the list is still the last one's.
  const { rows, phase: rowsPhase } = list.meta === meta && list.country === country ? list : NO_LIST;
  return { phase, meta, country, pickCountry, rows, rowsPhase, notice, retry, takeFile };
}
