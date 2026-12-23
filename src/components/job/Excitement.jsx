import { Star } from 'lucide-react';
import { EXCITEMENT_MAX } from '@/constants/jobs';
import { FOCUS_RING, cx } from '@/components/ui';

const STARS = Array.from({ length: EXCITEMENT_MAX }, (_, i) => i + 1);

/**
 * How much the user wants the job, as a row of the Details box: a click on a star rates it, a click on the star that
 * is its rating clears it (0, not rated). The stars go under the name where the two do not fit side by side: each
 * is 44 px on a touch screen, drawn as large as it is, since stretched touch areas would lie over the next star.
 */
export function Excitement({ value, onChange }) {
  const rating = Number(value) || 0;
  return (
    <div role="group" aria-label="Excitement" className="flex flex-wrap items-center gap-x-2 px-1 py-1">
      <span className="w-28 shrink-0 text-[13px] font-semibold text-ink-subtle">Excitement</span>
      <span className="-ml-1.5 flex pointer-coarse:-ml-3">
        {STARS.map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} of ${EXCITEMENT_MAX}`}
            aria-pressed={n === rating}
            title={n === rating ? 'Clear the rating' : `${n} of ${EXCITEMENT_MAX}`}
            onClick={() => onChange(n === rating ? 0 : n)}
            className={cx(
              'flex size-7 items-center justify-center rounded transition-colors hover:bg-neutral-fill pointer-coarse:size-11',
              FOCUS_RING, n <= rating ? 'text-cv-warn' : 'text-ink-subtlest',
            )}
          >
            <Star size={16} fill={n <= rating ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        ))}
      </span>
    </div>
  );
}
