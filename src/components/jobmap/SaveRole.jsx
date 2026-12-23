import { Link } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import { Badge, Button, FOCUS_RING, cx } from '@/components/ui';
import { STATUS_MAP } from '@/constants/jobs';

/**
 * Beside a role's card (never inside it: the card is a link): Save, which adds the role to the Job Tracker, or once
 * it is there (`job`) the status it has, a link to the job. The link takes Save's place under the pointer, so the second
 * click of a double click on Save landed on it and left the list for the job's page: a link follows the first click only.
 */
export function SaveRole({ job, title, onSave }) {
  if (!job) {
    return <Button size="sm" leftIcon={Bookmark} onClick={onSave} aria-label={`Save ${title} to the Job Tracker`}>Save</Button>;
  }
  const status = STATUS_MAP[job.status];
  return (
    <Link
      to={`/jobs/${encodeURIComponent(job.id)}`}
      title="Open in the Job Tracker"
      onClick={(e) => { if (e.detail > 1) e.preventDefault(); }}
      className={cx('rounded-md hover:brightness-[0.97]', FOCUS_RING)}
    >
      <Badge tone="info" dot={status?.color}>{status?.label ?? 'Saved'}</Badge>
    </Link>
  );
}
