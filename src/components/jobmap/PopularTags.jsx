import { Chip } from '@/components/ui';

const LANGS = 6;
const SKILLS = 8;

/** One-click chips for the most common languages and skills of the country (`tags`: distinctTags of its rows). */
export function PopularTags({ tags, active, onToggle }) {
  const langs = tags.languages.slice(0, LANGS);
  const skills = tags.skills.slice(0, SKILLS);
  if (langs.length === 0 && skills.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mb-3" aria-label="Popular languages and skills">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-cv-faint mr-0.5">Popular:</span>
      {langs.map((o) => (
        <Chip key={`pop-lang-${o.value}`} size="sm" pressed={active.langs.includes(o.value)} onClick={() => onToggle('langs', o.value)}>
          {o.label} <span className="opacity-65">{o.count}</span>
        </Chip>
      ))}
      {skills.map((o) => (
        <Chip key={`pop-skill-${o.value}`} size="sm" pressed={active.skills.includes(o.value)} onClick={() => onToggle('skills', o.value)}>
          {o.label} <span className="opacity-65">{o.count}</span>
        </Chip>
      ))}
    </div>
  );
}
