import { ExternalLink } from 'lucide-react';
import { Badge, Button, Chip } from '@/components/ui';
import { COMPANY, companyPortalHref } from '@/utils/jobMapData';

/** The careers pages of the companies whose roles could not be read (`portals`, filterPortals): links that open them, `shown` at first. */
export function PortalList({ portals, workdayOnly, onWorkdayOnly, shown, onMore }) {
  return (
    <section aria-label="Direct career portals" className="mt-6 border-t border-cv-hairline pt-4">
      <div className="flex flex-wrap items-center gap-2 mb-2.5">
        <h2 className="text-sm font-semibold text-cv-ink flex-1">
          Direct career portals ({portals.length})
          <span className="ml-2 text-xs font-normal text-cv-muted">Workday &amp; bot-gated boards open directly in your browser</span>
        </h2>
        <Chip size="sm" pressed={workdayOnly} onClick={onWorkdayOnly}>
          Workday only
        </Chip>
      </div>
      {portals.length === 0 ? (
        <p className="text-xs text-cv-muted">No matching career portals.</p>
      ) : (
        <>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {portals.slice(0, shown).map((c, i) => (
              <li key={`${c[COMPANY.name]}-${i}`}>
                <a
                  href={companyPortalHref(c)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cv-card flex items-start gap-2 px-3 py-2 hover:border-cv-brand"
                >
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-cv-ink">
                      <span className="truncate">{c[COMPANY.name]}</span>
                      {c[COMPANY.ats] === 'workday' && <Badge size="sm" tone="info">Workday</Badge>}
                    </span>
                    <span className="block text-xs text-cv-muted">
                      {[c[COMPANY.category], c[COMPANY.hq]?.toUpperCase()].filter(Boolean).join(' · ') || 'Direct careers portal'}
                    </span>
                  </span>
                  <ExternalLink size={13} className="mt-1 text-cv-faint shrink-0" />
                </a>
              </li>
            ))}
          </ul>
          {portals.length > shown && (
            <Button variant="ghost" className="mt-3" onClick={onMore}>
              Show more portals
            </Button>
          )}
        </>
      )}
    </section>
  );
}
