import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/components/ui';
import { jobNow, snapshot, useJobStore } from '@/hooks/useJobStore';
import { ROW } from '@/utils/jobMapData';
import { roleToJob, trackedByUrl } from '@/utils/jobMapTrack';
import { notSavedMessage } from '@/utils/storageBackup';

/**
 * The Job Tracker as the Job Map uses it: `trackedJob(url)` the job a posting is saved as (undefined when it is not),
 * `save(row)` adds one and says so with View and Undo, `persistError` why this browser could not store the list. That is
 * said in the toast too: the page's own notice is at its top, and a role further down was called saved all the same.
 */
export function useTrackRoles(companies) {
  const { jobs, persistError, addJob, deleteJob } = useJobStore();
  const { toast } = useToast();
  const trackedJob = useMemo(() => trackedByUrl(jobs), [jobs]);

  function save(row) {
    const title = row[ROW.title];
    const id = addJob(roleToJob(row, companies[row[ROW.company]]));
    const error = snapshot().persistError;
    const savedAt = jobNow(id).updatedAt;
    toast({
      tone: error ? 'danger' : 'neutral',
      title: error ? `${title} could not be saved` : `${title} saved to the Job Tracker`,
      description: error ? notSavedMessage('jobs', error) : <Link to={`/jobs/${encodeURIComponent(id)}`} className="font-semibold text-brand hover:underline">View</Link>,
      action: { label: 'Undo', onClick: () => undo(id, title, savedAt) },
    });
  }

  /** Takes the job out again, unless it was changed since, here or in another tab: those changes went with it. */
  function undo(id, title, savedAt) {
    const job = jobNow(id);
    if (job?.updatedAt === savedAt) deleteJob(id);
    else if (job) toast({ title: `${title} was changed since, so it stays in the Job Tracker` });
  }
  return { trackedJob, save, persistError };
}
