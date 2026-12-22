import { useMemo } from 'react';
import { Select } from '@/components/ui';
import { FUNCTION_LABELS, ROW, distinct } from '@/utils/jobMapData';

/** The Country, Function, Level and Stack selects; the last three list only the values the country's `rows` have. */
export function FilterSelects({ counts, country, onCountry, rows, active, setVal }) {
  const countries = Object.entries(counts ?? {}).sort((a, b) => b[1] - a[1]);
  // Once per country, not per keystroke in the search box: one country can hold 20,000 rows and more.
  const values = useMemo(() => ({ fn: distinct(rows, ROW.fn), level: distinct(rows, ROW.level), track: distinct(rows, ROW.track) }), [rows]);
  const set = (k) => (e) => setVal(k, e.target.value);
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
      <Select size="sm" value={country} onChange={(e) => onCountry(e.target.value)} aria-label="Country" className="min-w-0">
        {countries.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
      </Select>
      <Select size="sm" value={active.fn} onChange={set('fn')} aria-label="Function" className="min-w-0">
        <option value="">Any function</option>
        {values.fn.map((v) => <option key={v} value={v}>{FUNCTION_LABELS[v] ?? v}</option>)}
      </Select>
      <Select size="sm" value={active.level} onChange={set('level')} aria-label="Level" className="min-w-0">
        <option value="">Any level</option>
        {values.level.map((v) => <option key={v} value={v}>{v}</option>)}
      </Select>
      <Select size="sm" value={active.track} onChange={set('track')} aria-label="Stack" className="min-w-0">
        <option value="">Any stack</option>
        {values.track.map((v) => <option key={v} value={v}>{v}</option>)}
      </Select>
    </div>
  );
}
