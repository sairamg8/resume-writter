import { Chip } from '@/components/ui';
import { FUNCTION_LABELS } from '@/utils/jobMapData';

/** The filters in force, each a chip that removes it, with the any/all switch and "Clear all". */
export function ActiveFilters({ active, setVal, onToggle, onClear }) {
  const totalSelectedTags = active.langs.length + active.skills.length;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mb-3">
      {active.langs.map((l) => (
        <Chip key={`act-lang-${l}`} size="sm" tone="info" onRemove={() => onToggle('langs', l)}>
          Language: {l}
        </Chip>
      ))}
      {active.skills.map((s) => (
        <Chip key={`act-skill-${s}`} size="sm" tone="indigo" onRemove={() => onToggle('skills', s)}>
          Skill: {s}
        </Chip>
      ))}
      {active.remote && (
        <Chip size="sm" tone="success" onRemove={() => setVal('remote', false)}>Remote</Chip>
      )}
      {active.fn && (
        <Chip size="sm" onRemove={() => setVal('fn', '')}>{FUNCTION_LABELS[active.fn] ?? active.fn}</Chip>
      )}
      {active.level && (
        <Chip size="sm" onRemove={() => setVal('level', '')}>Level: {active.level}</Chip>
      )}
      {active.track && (
        <Chip size="sm" onRemove={() => setVal('track', '')}>Stack: {active.track}</Chip>
      )}
      {totalSelectedTags > 1 && (
        <button
          type="button"
          onClick={() => setVal('match', active.match === 'all' ? 'any' : 'all')}
          className="h-6 rounded-full border border-cv-hairline bg-cv-surface px-2.5 text-xs font-medium text-cv-muted hover:text-cv-ink"
          title="Switch between matching any or all selected skills/languages"
        >
          Match: {active.match === 'all' ? 'All' : 'Any'}
        </button>
      )}
      <button type="button" onClick={onClear} className="ml-1 text-xs font-medium text-brand hover:underline">
        Clear all
      </button>
    </div>
  );
}
