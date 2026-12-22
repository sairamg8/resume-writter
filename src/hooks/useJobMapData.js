import { useEffect, useState } from 'react';
import { checkData, startCountry } from '@/utils/jobMapData';

const NO_ROWS = [];

/** The Firestore calls load with the first read, not with the page's code. */
const loadIo = () => import('@/utils/jobMapIo');

/**
 * The Job Map's data for an account that may read it: `meta` (null: not asked yet; false: nothing loaded), the
 * country shown and its `rows`, a `status` line, `pickCountry`, and `takeFile` for a data file the user chose.
 * `load` gives the io module (a test hands in another).
 */
export function useJobMapData(load = loadIo) {
  const [meta, setMeta] = useState(null);
  // The country picked in the select; until one is (or when the data no longer has it) the page starts on the data's own.
  const [picked, pickCountry] = useState(null);
  const [rows, setRows] = useState(NO_ROWS);
  const [status, setStatus] = useState('');

  async function refresh() {
    const io = await load();
    setMeta((await io.loadMeta()) || false);
  }
  const country = picked && meta?.counts?.[picked] ? picked : startCountry(meta?.counts);
  // `load` is a constant of the app; only a test passes another, and not between renders.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh().catch((e) => setStatus(e.message)); }, []);
  useEffect(() => {
    if (!meta || !meta.counts[country]) { setRows(NO_ROWS); return undefined; }
    let live = true;
    setStatus('Loading…');
    load().then((io) => io.loadCountry(country, meta.counts[country])).then(
      (r) => { if (live) { setRows(r); setStatus(''); } },
      (e) => { if (live) setStatus(e.message); },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, country]);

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

  return { meta, country, pickCountry, rows, status, takeFile };
}
