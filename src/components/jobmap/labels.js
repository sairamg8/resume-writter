// The Job Map's words for countries and dates. Pure, relative imports only: Node's test runner loads this file as it is
// (tests/unit/job-map-labels.unit.mjs).
import { daysSince, postedOn } from '../../utils/jobMapData.js';

/** The crawler's own groups beside the two-letter country codes. */
const GROUPS = { EUROPE: 'Europe (country not stated)', REMOTE: 'Remote (anywhere)', OTHER: 'Other' };
let regions = null;

/** A country as the user knows it: "Germany" for DE; the code itself when the browser has no name for it. */
export function countryName(code) {
  if (Object.hasOwn(GROUPS, code)) return GROUPS[code];
  try {
    regions ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return regions.of(code) ?? code;
  } catch {
    return code; // not shaped like a country code, or a browser without the names
  }
}

/** `days` ago in words: "today", "yesterday", "3 days ago", past two months "4 months ago". */
export function ago(days) {
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return days < 60 ? `${days} days ago` : `${Math.floor(days / 30)} months ago`;
}

/** "Posted 3 days ago" for a role on the day `today` ('YYYY-MM-DD'), or '' when its row has no date. */
export function postedLabel(row, today) {
  const days = daysSince(postedOn(row), today);
  return days === null ? '' : `Posted ${ago(days)}`;
}

/** The choices of the Posted filter, by the value `filterRows` takes. */
export const POSTED_LABELS = { week: 'Past week', month: 'Past month' };
