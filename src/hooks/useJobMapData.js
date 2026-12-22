import { useEffect, useRef, useState } from 'react';
import { checkData, startCountry } from '@/utils/jobMapData';

const NO_ROWS = [];
/** The roles of one country as they were asked for under one meta: 'loading', 'ready' or 'failed'. */
const NO_LIST = { meta: null, country: '', rows: NO_ROWS, phase: 'loading' };

/** The Firestore calls load with the first read, not with the page's code. */
const loadIo = () => import('@/utils/jobMapIo');

/** A document of this build is gone: newer data was uploaded since its meta was read (jobMapIo). */
const isStale = (e) => e?.code === 'jobmap/stale';

/**
 * The Job Map's data for an account that may read it: `meta` (null: not asked yet; false: nothing loaded), the
 * country shown, its `rows` and their `phase` ('loading' | 'ready' | 'failed'), a `status` line, `pickCountry`,
 * `retry`, and `takeFile` for a data file the user chose. `load` gives the io module (a test hands in another).
 *
 * The rows are only ever the shown country's: while another one loads there are none. They stayed the last
 * country's under the new one's name, and the first load said "0 roles" before any had arrived.
 */
export function useJobMapData(load = loadIo) {
  const [meta, setMeta] = useState(null);
  // The country picked in the select; until one is (or when the data no longer has it) the page starts on the data's own.
  const [picked, pickCountry] = useState(null);
  const [list, setList] = useState(NO_LIST);
  const [status, setStatus] = useState('');
  // Newer data was found missing once and the meta asked for again: found missing again, the list has failed.
  const askedAgain = useRef(false);

  async function refresh() {
    const io = await load();
    setMeta((await io.loadMeta()) || false);
  }
  const country = picked && meta?.counts?.[picked] ? picked : startCountry(meta?.counts);
  const failed = () => { askedAgain.current = false; setList({ meta, country, rows: NO_ROWS, phase: 'failed' }); };

  // `load` is a constant of the app; only a test passes another, and not between renders.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh().catch((e) => setStatus(e.message)); }, []);
  useEffect(() => {
    if (!meta) return undefined;
    const count = meta.counts[country];
    if (!count) { setList({ meta, country, rows: NO_ROWS, phase: 'ready' }); return undefined; }
    let live = true;
    setList({ meta, country, rows: NO_ROWS, phase: 'loading' });
    load().then((io) => io.loadCountry(country, count, meta.build)).then(
      (rows) => { if (live) { askedAgain.current = false; setList({ meta, country, rows, phase: 'ready' }); } },
      (e) => {
        if (!live) return;
        if (!isStale(e) || askedAgain.current) { failed(); return; }
        // The new meta runs this effect again, for the new build's documents.
        askedAgain.current = true;
        refresh().catch(() => { if (live) failed(); });
      },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, country]);

  /** Asks for the meta again and, with it, for the country's roles. */
  function retry() {
    setList((l) => ({ ...l, phase: 'loading' }));
    refresh().catch(failed);
  }

  async function takeFile(file) {
    try {
      const data = JSON.parse(await file.text());
      const bad = checkData(data);
      if (bad) { setStatus(bad); return; }
      const io = await load();
      await io.saveData(data, (d, t) => setStatus(`Saving ${d} of ${t}…`));
      setStatus('Saved.');
      await refresh();
    } catch (err) { setStatus(err.message); }
  }

  // What was loaded is shown for the country and the data it was loaded for, and for nothing else: between picking
  // a country and the effect above, the list is still the last one's.
  const { rows, phase } = list.meta === meta && list.country === country ? list : NO_LIST;
  return { meta, country, pickCountry, rows, phase, status, retry, takeFile };
}
