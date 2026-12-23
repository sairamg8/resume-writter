import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Building2, Code2, ExternalLink, Globe, Languages, Map as MapIcon, SearchX, Upload } from 'lucide-react';
import { useJobMapAccess } from '@/hooks/useJobMapAccess';
import { useJobMapData } from '@/hooks/useJobMapData';
import { useToday } from '@/hooks/useToday';
import { isComponent } from '@/utils/lazyPage';
import AppBar from '@/components/AppBar';
import AuthBar from '@/components/AuthBar';
import BottomTabBar from '@/components/BottomTabBar';
import { Button, Chip, EmptyState, MultiSelectPopover, SearchInput, ToastProvider } from '@/components/ui';
import { JobsNotSavedAlert } from '@/components/job/JobsNotSavedAlert';
import { ActiveFilters } from '@/components/jobmap/ActiveFilters';
import { CrawlNote } from '@/components/jobmap/CrawlNote';
import { FilterSelects } from '@/components/jobmap/FilterSelects';
import { FilterTrigger } from '@/components/jobmap/FilterTrigger';
import { LoadFailed } from '@/components/jobmap/LoadFailed';
import { MatchNote } from '@/components/jobmap/MatchNote';
import { PopularTags } from '@/components/jobmap/PopularTags';
import { PortalList } from '@/components/jobmap/PortalList';
import { ResultsBar } from '@/components/jobmap/ResultsBar';
import { RoleBadges } from '@/components/jobmap/RoleBadges';
import { SaveRole } from '@/components/jobmap/SaveRole';
import { useTrackRoles } from '@/components/jobmap/useTrackRoles';
import { countryName, postedLabel } from '@/components/jobmap/labels';
import { hasFilters, mergeOptions, useRoleFilters } from '@/components/jobmap/useRoleFilters';
import { useRoleOrder } from '@/components/jobmap/useRoleOrder';
import { ROW, distinctTags, filterPortals, filterRows, filtersFor, postedOn, roleHref } from '@/utils/jobMapData';

/**
 * The account menu's Job Map item (AuthBar loads this page's code only when the menu opens, so the page and the item
 * are ONE chunk and one start-up import map entry): shown once the server lets the account use the Job Map.
 */
export function JobMapMenuItem({ user, onPick, className = 'w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm font-semibold text-cv-ink hover:bg-cv-sunken transition-colors' }) {
  const allowed = useJobMapAccess(user);
  if (allowed !== true) return null;
  return (
    <Link to="/job-map" onClick={onPick} className={className}>
      <MapIcon size={16} aria-hidden="true" /> Job Map
    </Link>
  );
}

/** A role's card: a link to its posting with the external-link icon; with no usable address (`href` null) a plain card that does not look clickable. */
export function RoleRow({ href, children }) {
  if (!href) return <div className="cv-card flex items-start gap-2 px-3 py-2">{children}</div>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="cv-card flex items-start gap-2 px-3 py-2 hover:border-cv-brand">
      {children}
      <ExternalLink size={13} className="mt-1 text-cv-faint shrink-0" />
    </a>
  );
}

/**
 * The admin panel (components/JobMapAccessPanel.jsx) in a chunk of its own, loaded here once the page is open for
 * an account that may use the Job Map, never with the page's code. The panel decides by one read whether this
 * account is an admin; the page does not need it, so a chunk that fails to load draws nothing. `load` is the
 * import (a test hands in another).
 */
export function AccessPanelSlot({ email, load = () => import('@/components/JobMapAccessPanel') }) {
  const [Panel, setPanel] = useState(null);
  useEffect(() => {
    let live = true;
    load().then((m) => { if (live && isComponent(m?.default)) setPanel(() => m.default); }, () => {});
    return () => { live = false; };
    // `load` is a constant of the page; only a test passes another.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return Panel ? <Panel email={email} /> : null;
}

const SHOWN = 100;
const NONE = [];
const LOADING = 'min-h-screen bg-cv-ground flex items-center justify-center text-sm text-cv-faint';

/**
 * The page when the access check itself failed (offline, unavailable): nothing is known about the account, so it is
 * neither sent to the Dashboard nor shown the data. A clean refusal still redirects.
 */
export function JobMapAccessFailed({ auth, sync, onRetry }) {
  return (
    <div className="min-h-screen bg-cv-ground text-cv-body pb-20 md:pb-0">
      <AppBar active={null} account={<AuthBar {...auth} {...sync} compact />} />
      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <h1 className="text-2xl font-bold text-cv-ink mb-4">Job Map</h1>
        <p className="text-sm text-cv-muted mb-3">Could not check whether this account can use the Job Map. Check your connection and try again.</p>
        <Button variant="primary" onClick={onRetry}>Retry</Button>
      </main>
      <BottomTabBar />
    </div>
  );
}

/**
 * The page's content for an account that may use the Job Map: the data, its filters and the list of roles.
 * `store` is the résumé store (a résumé orders the roles by how well they fit it). `children` sit under the title;
 * `load` gives the data's io module (useJobMapData; a test hands in another).
 */
export function JobMapBody({ store, children, load }) {
  const { phase, meta, country, pickCountry, rows, rowsPhase, notice, retry, takeFile } = useJobMapData(load);
  const [showPortals, setShowPortals] = useState(false);
  const [workdayOnly, setWorkdayOnly] = useState(false);
  const [more, setMore] = useState(SHOWN);
  const [morePortals, setMorePortals] = useState(SHOWN);
  const { f, setVal, toggle, addCustom, clear } = useRoleFilters(() => setMore(SHOWN));
  const file = useRef(null);

  const companies = meta?.companies ?? NONE;
  const active = useMemo(() => filtersFor(rows, f), [rows, f]); // what the selects show, and what filters
  const tags = useMemo(() => distinctTags(rows), [rows]);
  const langOptions = useMemo(() => mergeOptions(tags.languages, active.langs), [tags, active.langs]);
  const skillOptions = useMemo(() => mergeOptions(tags.skills, active.skills), [tags, active.skills]);
  const today = useToday();
  // Dates came with a later crawl: with none in the country's rows nothing on the page speaks of them.
  const hasDates = useMemo(() => rows.some(postedOn), [rows]);
  const order = useRoleOrder({ rows, resumes: store.appState.resumes, hasDates });
  const shown = useMemo(() => filterRows(order.ordered, companies, { ...active, today }), [order.ordered, companies, active, today]);
  const allPortals = useMemo(() => filterPortals(companies), [companies]);
  const matchingPortals = useMemo(
    () => filterPortals(companies, { q: active.q, workdayOnly }),
    [companies, active.q, workdayOnly],
  );
  const filtered = hasFilters(active);
  // Another country, order or résumé starts at the top of its list.
  useEffect(() => { setMore(SHOWN); }, [rows, order.sort, order.resume?.id]);
  const { trackedJob, save, persistError } = useTrackRoles(companies);

  function onFile(e) {
    const chosen = e.target.files?.[0];
    e.target.value = '';
    if (chosen) takeFile(chosen);
  }

  return (
    <>
      <div className="flex items-center gap-3 mb-4">
        <h1 className="text-2xl font-bold text-cv-ink flex-1">Job Map</h1>
        <Button size="sm" leftIcon={Upload} onClick={() => file.current?.click()}>Load data file</Button>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
      </div>
      {children}
      <JobsNotSavedAlert error={persistError} className="mb-3" />
      {notice && <p className="text-xs text-cv-muted mb-3">{notice}</p>}
      {phase === 'loading' && <p aria-live="polite" className="py-14 text-center text-sm text-cv-faint">Loading the Job Map…</p>}
      {phase === 'failed' && <LoadFailed title="Could not load the Job Map" onRetry={retry} />}
      {phase === 'empty' && <p className="text-sm text-cv-muted">No data yet. Build it with the job-map tool (<code>node build-data.mjs</code>) and choose jobmap-data.json above.</p>}
      {meta && (
        <>
          <CrawlNote companies={companies.length} crawled={meta.crawled} today={today} />

          {/* Search & primary skill/language pickers */}
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <SearchInput
              value={f.q}
              onChange={(v) => setVal('q', v)}
              placeholder="Search role, skill, language, company, or place"
              aria-label="Search roles, skills, and languages"
              hotkey="/"
              size="sm"
              className="w-full sm:flex-1 sm:min-w-64"
            />
            <MultiSelectPopover
              title="Languages (code & spoken)"
              searchPlaceholder="Find or add any language…"
              emptyText="Type a language and press Enter to filter"
              options={langOptions}
              value={active.langs}
              onChange={(v) => setVal('langs', v)}
              onCreate={(name) => addCustom('langs', name)}
              trigger={<FilterTrigger icon={Languages} label="Languages" count={active.langs.length} />}
            />
            <MultiSelectPopover
              title="Skills & technologies"
              searchPlaceholder="Find or add any skill…"
              emptyText="Type a skill and press Enter to filter"
              options={skillOptions}
              value={active.skills}
              onChange={(v) => setVal('skills', v)}
              onCreate={(name) => addCustom('skills', name)}
              trigger={<FilterTrigger icon={Code2} label="Skills" count={active.skills.length} />}
            />
            <Chip size="md" icon={Globe} pressed={active.remote} onClick={() => setVal('remote', !active.remote)}>
              Remote
            </Chip>
            {allPortals.length > 0 && (
              <Chip size="md" icon={Building2} pressed={showPortals} onClick={() => { setShowPortals((v) => !v); setMorePortals(SHOWN); }}>
                Portals ({allPortals.length})
              </Chip>
            )}
          </div>

          <FilterSelects counts={meta.counts} country={country} onCountry={pickCountry} rows={rows} hasDates={hasDates} active={active} setVal={setVal} />
          <PopularTags tags={tags} active={active} onToggle={toggle} />
          {filtered && <ActiveFilters active={active} setVal={setVal} onToggle={toggle} onClear={clear} />}

          {rowsPhase === 'ready' && <ResultsBar count={shown.length} order={order} />}

          {rowsPhase === 'loading' ? (
            <p aria-live="polite" className="py-14 text-center text-sm text-cv-faint">Loading the roles for {countryName(country)}…</p>
          ) : rowsPhase === 'failed' ? (
            <LoadFailed title={`Could not load the roles for ${countryName(country)}`} onRetry={retry} />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No roles match"
              description={matchingPortals.length > 0 && active.q.trim()
                ? `No directly listed roles matched, though ${matchingPortals.length} direct career portal${matchingPortals.length === 1 ? '' : 's'} below matched your search.`
                : 'Try clearing a skill, language, or search filter, or switch countries.'}
              action={filtered ? <Button onClick={clear}>Clear filters</Button> : undefined}
            />
          ) : (
            <>
              <ul className="space-y-1.5">
                {shown.slice(0, more).map((r, i) => (
                  <li key={`${r[ROW.url]}-${i}`} className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <RoleRow href={roleHref(r[ROW.url])}>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-cv-ink">{r[ROW.title]}</span>
                          <span className="block text-xs text-cv-muted">{companies[r[ROW.company]]?.[0]} · {r[ROW.location] || 'Location not stated'} · {[r[ROW.level], r[ROW.position], postedLabel(r, today)].filter(Boolean).join(' · ')}</span>
                          <MatchNote match={order.matches?.get(r)} />
                          <RoleBadges row={r} activeLangs={active.langs} activeSkills={active.skills} />
                        </span>
                      </RoleRow>
                    </div>
                    {/* A role with no usable address could not be told from the saved ones, and would be saved again and again. */}
                    <div className="flex w-24 shrink-0 justify-end pt-2">
                      {roleHref(r[ROW.url]) && <SaveRole job={trackedJob(r[ROW.url])} title={r[ROW.title]} onSave={() => save(r)} />}
                    </div>
                  </li>
                ))}
              </ul>
              {shown.length > more && <Button variant="ghost" className="mt-3" onClick={() => setMore((m) => m + SHOWN)}>Show more</Button>}
            </>
          )}

          {(showPortals || (active.q.trim() && matchingPortals.length > 0)) && (
            <PortalList
              portals={matchingPortals}
              workdayOnly={workdayOnly}
              onWorkdayOnly={() => { setWorkdayOnly((v) => !v); setMorePortals(SHOWN); }}
              shown={morePortals}
              onMore={() => setMorePortals((m) => m + SHOWN)}
            />
          )}
        </>
      )}
    </>
  );
}

/** Open roles across companies and countries, for the accounts the owner allowed (firestore.rules). Its data is loaded from the account, never shipped in the app. */
export function JobMap({ auth, sync, store }) {
  const [attempt, setAttempt] = useState(0);
  const allowed = useJobMapAccess(auth.user, attempt);
  if (auth.authLoading) return <div className={LOADING}>Loading…</div>;
  if (!auth.user || allowed === false) return <Navigate to="/" replace />;
  if (allowed === null) return <div className={LOADING}>Loading…</div>;
  if (allowed === 'failed') return <JobMapAccessFailed auth={auth} sync={sync} onRetry={() => setAttempt((n) => n + 1)} />;

  return (
    <div className="min-h-screen bg-cv-ground text-cv-body pb-20 md:pb-0">
      <AppBar active={null} account={<AuthBar {...auth} {...sync} compact />} />
      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <ToastProvider>
          <JobMapBody store={store}>
            <AccessPanelSlot email={auth.user.email} />
          </JobMapBody>
        </ToastProvider>
      </main>
      <BottomTabBar />
    </div>
  );
}

// The route loads the page by this name (AppRoutes.jsx, lazyPage.js `loadPage`), as every page does; the default export stays for importers of it.
export default JobMap;
