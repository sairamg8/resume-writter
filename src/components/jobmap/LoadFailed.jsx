import { CloudOff } from 'lucide-react';
import { Button, EmptyState } from '@/components/ui';

/** What the page shows in place of data it could not load: that it did not, and a way to ask again. */
export function LoadFailed({ title, onRetry }) {
  return (
    <EmptyState
      icon={CloudOff}
      title={title}
      description="Check your connection and try again."
      action={<Button variant="primary" onClick={onRetry}>Retry</Button>}
    />
  );
}
