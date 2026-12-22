import { SearchX } from 'lucide-react';
import { Button, EmptyState } from '@/components/ui';

/** What the Board and the List show when the search or a filter keeps no job, with the way out of it. */
export function JobFilterNoMatch({ onClear }) {
  return (
    <EmptyState
      icon={SearchX}
      title="No jobs match"
      description="Nothing matches the search or status filter."
      action={onClear && <Button onClick={onClear}>Clear filters</Button>}
    />
  );
}
