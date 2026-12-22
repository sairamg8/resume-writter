import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/components/ui';
import { useJobStore } from '@/hooks/useJobStore';
import { ROW } from '@/utils/jobMapData';
import { roleToJob, trackedByUrl } from '@/utils/jobMapTrack';

/**
 * The Job Tracker as the Job Map uses it: `trackedJob(url)` the job a posting is saved as (undefined when it is not),
 * `save(row)` adds one and says so with View and Undo, `persistError` why this browser could not store the list.
 */
export function useTrackRoles(companies) {
  const { jobs, persistError, addJob, deleteJob } = useJobStore();
  const { toast } = useToast();
  const trackedJob = useMemo(() => trackedByUrl(jobs), [jobs]);

  function save(row) {
    const id = addJob(roleToJob(row, companies[row[ROW.company]]));
    toast({
      title: `${row[ROW.title]} saved to the Job Tracker`,
      description: <Link to={`/jobs/${encodeURIComponent(id)}`} className="font-semibold text-brand hover:underline">View</Link>,
      action: { label: 'Undo', onClick: () => deleteJob(id) },
    });
  }
  return { trackedJob, save, persistError };
}
