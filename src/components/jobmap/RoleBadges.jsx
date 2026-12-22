import { Badge } from '@/components/ui';
import { rowTags } from '@/utils/jobMapData';

const MAX_CARD_TAGS = 6;

/** A role's languages and skills as small badges, at most MAX_CARD_TAGS of them; the ones filtered by come first, in the brand colour. */
export function RoleBadges({ row, activeLangs, activeSkills }) {
  const { progLangs, spokenLangs, skills } = rowTags(row);
  const items = [
    ...progLangs.map((label) => ({ label, kind: 'prog' })),
    ...spokenLangs.map((label) => ({ label, kind: 'spoken' })),
    ...skills.map((label) => ({ label, kind: 'skill' })),
  ];
  if (items.length === 0) return null;

  const activeSet = new Set([...activeLangs, ...activeSkills].map((t) => t.toLowerCase()));
  // Keep matched tags visible first so the user immediately sees why a card matched.
  const ordered = [...items].sort((a, b) => Number(activeSet.has(b.label.toLowerCase())) - Number(activeSet.has(a.label.toLowerCase())));
  const shown = ordered.slice(0, MAX_CARD_TAGS);
  const extra = ordered.length - shown.length;

  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-1">
      {shown.map(({ label, kind }) => {
        const hit = activeSet.has(label.toLowerCase());
        const tone = hit ? 'indigo' : kind === 'prog' ? 'info' : kind === 'spoken' ? 'success' : 'neutral';
        return <Badge key={`${kind}-${label}`} size="sm" tone={tone}>{label}</Badge>;
      })}
      {extra > 0 && <span className="text-[11px] text-cv-faint">+{extra}</span>}
    </span>
  );
}
