import { useMemo } from 'react';
import { Select, cx } from '@/components/ui';
import { FUNCTION_LABELS, ROW, distinct } from '@/utils/jobMapData';
import { POSTED_LABELS, countryName } from './labels.js';

/** The Country, Function, Level and Stack selects; the last three list only the values the country's `rows` have. With `hasDates` also when a role was posted. */
export function FilterSelects({ counts, country, onCountry, rows, hasDates, active, setVal }) {
  const countries = Object.entries(counts ?? {}).sort((a, b) => b[1] - a[1]);
  // Once per country, not per keystroke in the search box: one country can hold 20,000 rows and more.
  const values = useMemo(() => ({ fn: distinct(rows, ROW.fn), level: distinct(rows, ROW.level), track: distinct(rows, ROW.track) }), [rows]);
  const set = (k) => (e) => setVal(k, e.target.value);
  // All in one row only from lg up: "United States (23866)" needs some 170 px, and on a tablet each had 115 to 135.
  return (
    <div className={cx('grid grid-cols-2 gap-2 mb-3', hasDates ? 'sm:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4')}>
      <Select size="sm" value={country} onChange={(e) => onCountry(e.target.value)} aria-label="Country" className="min-w-0">
        {countries.map(([c, n]) => <option key={c} value={c}>{countryName(c)} ({n})</option>)}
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
      {hasDates && (
        <Select size="sm" value={active.posted ?? ''} onChange={set('posted')} aria-label="Posted" className="min-w-0">
          <option value="">Posted any time</option>
          {Object.entries(POSTED_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </Select>
      )}
    </div>
  );
}
