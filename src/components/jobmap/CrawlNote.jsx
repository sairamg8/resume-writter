import { daysSince } from '@/utils/jobMapData';
import { ago } from './labels.js';

/** Older than this, in days, and many of the roles may be closed: the weekly crawl has missed a run. */
const STALE_AFTER = 14;

/** How many companies the data covers and how old it is on the day `today`, in the warning colour once it is stale. */
export function CrawlNote({ companies, crawled, today }) {
  const days = daysSince(crawled, today);
  return (
    <p className="text-xs text-cv-muted mb-3">
      {companies} companies · <span title={crawled} className={days > STALE_AFTER ? 'font-medium text-cv-warn' : undefined}>crawled {days === null ? crawled : ago(days)}</span>
    </p>
  );
}
