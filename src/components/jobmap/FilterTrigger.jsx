import { ChevronDown } from 'lucide-react';
import { Button, cx } from '@/components/ui';

/** The button that opens a Languages or Skills picker: how many are picked, drawn active while any is. */
export function FilterTrigger({ icon: Icon, label, count }) {
  const active = count > 0;
  return (
    <Button
      size="sm"
      variant={active ? 'subtle' : 'secondary'}
      leftIcon={Icon}
      rightIcon={ChevronDown}
      className={cx(
        'h-8 border px-2.5 pointer-coarse:h-11',
        active ? 'border-cv-brand-soft-border bg-brand-subtle text-brand hover:bg-brand-subtle-hover' : 'border-cv-hairline bg-cv-surface text-cv-ink',
      )}
    >
      {label}{active ? ` (${count})` : ''}
    </Button>
  );
}
