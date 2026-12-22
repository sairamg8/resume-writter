import { useState } from 'react';

/** No filter: every role of the country. `match` is how several languages (or several skills) combine: any of them, or all. */
export const EMPTY_FILTERS = { fn: '', level: '', track: '', q: '', skills: [], langs: [], remote: false, match: 'any' };

/** Whether any filter is in force. */
export const hasFilters = (f) => Boolean(
  f.fn || f.level || f.track || f.q.trim() || f.remote || f.langs.length || f.skills.length,
);

/** A picker's options: what the rows hold (`detected`), after the picked values none of them has (typed by the user). */
export function mergeOptions(detected, selected) {
  const seen = new Set(detected.map((o) => o.value));
  const custom = selected.filter((v) => !seen.has(v)).map((v) => ({ value: v, label: v, count: 0 }));
  return [...custom, ...detected];
}

/** The page's filters and the ways to change them; `onChange` runs with each change (the list goes back to its first page). */
export function useRoleFilters(onChange) {
  const [f, setF] = useState(EMPTY_FILTERS);
  const change = (update) => { setF(update); onChange(); };
  return {
    f,
    setVal: (k, v) => change((o) => ({ ...o, [k]: v })),
    /** Adds `item` to the list `k` ('langs' or 'skills'), or takes it out. */
    toggle: (k, item) => change((o) => ({ ...o, [k]: o[k].includes(item) ? o[k].filter((x) => x !== item) : [...o[k], item] })),
    /** Adds a language or skill the user typed. */
    addCustom: (k, name) => {
      const clean = name.replace(/\s+/g, ' ').trim();
      if (clean) change((o) => ({ ...o, [k]: o[k].includes(clean) ? o[k] : [...o[k], clean] }));
    },
    clear: () => change(EMPTY_FILTERS),
  };
}
