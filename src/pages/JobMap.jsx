import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Building2, ChevronDown, Code2, ExternalLink, Globe, Languages, Map as MapIcon, SearchX, Upload } from 'lucide-react';
import { useJobMapAccess } from '@/hooks/useJobMapAccess';
import { isComponent } from '@/utils/lazyPage';
import AppBar from '@/components/AppBar';
import AuthBar from '@/components/AuthBar';
import BottomTabBar from '@/components/BottomTabBar';
import { Badge, Button, Chip, EmptyState, MultiSelectPopover, SearchInput, Select, cx } from '@/components/ui';
import {
  ROW, COMPANY, FUNCTION_LABELS, checkData, companyPortalHref, filterPortals, filterRows, filtersFor, distinct, distinctTags, rowTags, roleHref, startCountry,
} from '@/utils/jobMapData';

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
const LOADING = 'min-h-screen bg-cv-ground flex items-center justify-center text-sm text-cv-faint';
const EMPTY_FILTERS = { fn: '', level: '', track: '', q: '', skills: [], langs: [], remote: false, match: 'any' };
const MAX_CARD_TAGS = 6;

function mergeOptions(detected, selected, kindFn) {
  const seen = new Set(detected.map((o) => o.value));
  const custom = selected.filter((v) => !seen.has(v)).map((v) => ({ value: v, label: v, ...(kindFn ? { kind: kindFn(v) } : {}), count: 0 }));
  return [...custom, ...detected];
}

function FilterTrigger({ icon: Icon, label, count }) {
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

function RoleBadges({ row, activeLangs, activeSkills }) {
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

/** Open roles across companies and countries, for the accounts the owner allowed (firestore.rules). Its data is loaded from the account, never shipped in the app. */
export function JobMap({ auth, sync }) {
  const [attempt, setAttempt] = useState(0);
  const allowed = useJobMapAccess(auth.user, attempt);
  const [meta, setMeta] = useState(null);       // null: not asked yet; false: nothing loaded
  // The country picked in the select; until one is (or when the data no longer has it) the page starts on the data's own.
  const [picked, setPicked] = useState(null);
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('');
  const [f, setF] = useState(EMPTY_FILTERS);
  const [showPortals, setShowPortals] = useState(false);
  const [workdayOnly, setWorkdayOnly] = useState(false);
  const [more, setMore] = useState(SHOWN);
  const [morePortals, setMorePortals] = useState(SHOWN);
  const file = useRef(null);

  async function refresh() {
    const io = await import('@/utils/jobMapIo');
    setMeta((await io.loadMeta()) || false);
  }
  const country = picked && meta?.counts?.[picked] ? picked : startCountry(meta?.counts);
  useEffect(() => { if (allowed === true) refresh().catch((e) => setStatus(e.message)); }, [allowed]);
  useEffect(() => {
    if (!meta || !meta.counts[country]) { setRows([]); return undefined; }
    let live = true;
    setStatus('Loading…');
    import('@/utils/jobMapIo').then((io) => io.loadCountry(country, meta.counts[country])).then(
      (r) => { if (live) { setRows(r); setStatus(''); setMore(SHOWN); } },
      (e) => { if (live) setStatus(e.message); },
    );
    return () => { live = false; };
  }, [meta, country]);

  const companies = meta?.companies ?? [];
  const active = useMemo(() => filtersFor(rows, f), [rows, f]); // what the selects show, and what filters
  const tagCatalog = useMemo(() => distinctTags(rows), [rows]);
  const langOptions = useMemo(() => mergeOptions(tagCatalog.languages, active.langs), [tagCatalog.languages, active.langs]);
  const skillOptions = useMemo(() => mergeOptions(tagCatalog.skills, active.skills), [tagCatalog.skills, active.skills]);
  const popularLangs = useMemo(() => tagCatalog.languages.slice(0, 6), [tagCatalog.languages]);
  const popularSkills = useMemo(() => tagCatalog.skills.slice(0, 8), [tagCatalog.skills]);
  const shown = useMemo(() => filterRows(rows, companies, active), [rows, companies, active]);
  const allPortals = useMemo(() => filterPortals(companies), [companies]);
  const matchingPortals = useMemo(
    () => filterPortals(companies, { q: active.q, workdayOnly }),
    [companies, active.q, workdayOnly],
  );
  if (auth.authLoading) return <div className={LOADING}>Loading…</div>;
  if (!auth.user || allowed === false) return <Navigate to="/" replace />;
  if (allowed === null) return <div className={LOADING}>Loading…</div>;
  if (allowed === 'failed') return <JobMapAccessFailed auth={auth} sync={sync} onRetry={() => setAttempt((n) => n + 1)} />;

  async function onFile(e) {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    try {
      const data = JSON.parse(await picked.text());
      const bad = checkData(data);
      if (bad) { setStatus(bad); return; }
      const io = await import('@/utils/jobMapIo');
      await io.saveData(data, (d, t) => setStatus(`Saving ${d} of ${t}…`));
      setStatus('Saved.');
      await refresh();
    } catch (err) { setStatus(err.message); }
  }

  const countries = Object.entries(meta?.counts ?? {}).sort((a, b) => b[1] - a[1]);
  const set = (k) => (e) => { setF((o) => ({ ...o, [k]: e.target.value })); setMore(SHOWN); };
  const setVal = (k, v) => { setF((o) => ({ ...o, [k]: v })); setMore(SHOWN); };
  const toggleList = (k, item) => {
    setF((o) => {
      const list = o[k] ?? [];
      const next = list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
      return { ...o, [k]: next };
    });
    setMore(SHOWN);
  };
  const addCustom = (k, name) => {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    setF((o) => ({ ...o, [k]: o[k].includes(clean) ? o[k] : [...o[k], clean] }));
    setMore(SHOWN);
  };
  const clearFilters = () => { setF(EMPTY_FILTERS); setMore(SHOWN); };
  const hasFilters = Boolean(
    active.fn || active.level || active.track || active.q.trim() || active.remote || active.langs.length || active.skills.length,
  );
  const totalSelectedTags = active.langs.length + active.skills.length;

  return (
    <div className="min-h-screen bg-cv-ground text-cv-body pb-20 md:pb-0">
      <AppBar active={null} account={<AuthBar {...auth} {...sync} compact />} />
      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <div className="flex items-center gap-3 mb-4">
          <h1 className="text-2xl font-bold text-cv-ink flex-1">Job Map</h1>
          <Button size="sm" leftIcon={Upload} onClick={() => file.current?.click()}>Load data file</Button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
        </div>
        <AccessPanelSlot email={auth.user.email} />
        {status && <p className="text-xs text-cv-muted mb-3">{status}</p>}
        {meta === false && <p className="text-sm text-cv-muted">No data yet. Build it with the job-map tool (<code>node build-data.mjs</code>) and choose jobmap-data.json above.</p>}
        {meta && (
          <>
            <p className="text-xs text-cv-muted mb-3">{companies.length} companies · crawled {meta.crawled}</p>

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
              <Chip
                size="md"
                icon={Globe}
                pressed={active.remote}
                onClick={() => setVal('remote', !active.remote)}
              >
                Remote
              </Chip>
              {allPortals.length > 0 && (
                <Chip
                  size="md"
                  icon={Building2}
                  pressed={showPortals}
                  onClick={() => { setShowPortals((v) => !v); setMorePortals(SHOWN); }}
                >
                  Portals ({allPortals.length})
                </Chip>
              )}
            </div>

            {/* Country, function, level & stack selects */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
              <Select size="sm" value={country} onChange={(e) => setPicked(e.target.value)} aria-label="Country" className="min-w-0">
                {countries.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
              </Select>
              <Select size="sm" value={active.fn} onChange={set('fn')} aria-label="Function" className="min-w-0">
                <option value="">Any function</option>
                {distinct(rows, ROW.fn).map((v) => <option key={v} value={v}>{FUNCTION_LABELS[v] ?? v}</option>)}
              </Select>
              <Select size="sm" value={active.level} onChange={set('level')} aria-label="Level" className="min-w-0">
                <option value="">Any level</option>
                {distinct(rows, ROW.level).map((v) => <option key={v} value={v}>{v}</option>)}
              </Select>
              <Select size="sm" value={active.track} onChange={set('track')} aria-label="Stack" className="min-w-0">
                <option value="">Any stack</option>
                {distinct(rows, ROW.track).map((v) => <option key={v} value={v}>{v}</option>)}
              </Select>
            </div>

            {/* One-click popular languages & skills */}
            {(popularLangs.length > 0 || popularSkills.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 mb-3" aria-label="Popular languages and skills">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-cv-faint mr-0.5">Popular:</span>
                {popularLangs.map((o) => (
                  <Chip
                    key={`pop-lang-${o.value}`}
                    size="sm"
                    pressed={active.langs.includes(o.value)}
                    onClick={() => toggleList('langs', o.value)}
                  >
                    {o.label} <span className="opacity-65">{o.count}</span>
                  </Chip>
                ))}
                {popularSkills.map((o) => (
                  <Chip
                    key={`pop-skill-${o.value}`}
                    size="sm"
                    pressed={active.skills.includes(o.value)}
                    onClick={() => toggleList('skills', o.value)}
                  >
                    {o.label} <span className="opacity-65">{o.count}</span>
                  </Chip>
                ))}
              </div>
            )}

            {/* Active filters summary & match mode */}
            {hasFilters && (
              <div className="flex flex-wrap items-center gap-1.5 mb-3">
                {active.langs.map((l) => (
                  <Chip key={`act-lang-${l}`} size="sm" tone="info" onRemove={() => toggleList('langs', l)}>
                    Language: {l}
                  </Chip>
                ))}
                {active.skills.map((s) => (
                  <Chip key={`act-skill-${s}`} size="sm" tone="indigo" onRemove={() => toggleList('skills', s)}>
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
                <button type="button" onClick={clearFilters} className="ml-1 text-xs font-medium text-brand hover:underline">
                  Clear all
                </button>
              </div>
            )}

            <p className="text-xs text-cv-muted mb-2">{shown.length} role{shown.length === 1 ? '' : 's'}</p>

            {shown.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title="No roles match"
                description={matchingPortals.length > 0 && active.q.trim()
                  ? `No directly listed roles matched, though ${matchingPortals.length} direct career portal${matchingPortals.length === 1 ? '' : 's'} below matched your search.`
                  : 'Try clearing a skill, language, or search filter, or switch countries.'}
                action={hasFilters ? <Button onClick={clearFilters}>Clear filters</Button> : undefined}
              />
            ) : (
              <>
                <ul className="space-y-1.5">
                  {shown.slice(0, more).map((r, i) => (
                    <li key={`${r[ROW.url]}-${i}`}>
                      <RoleRow href={roleHref(r[ROW.url])}>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-cv-ink">{r[ROW.title]}</span>
                          <span className="block text-xs text-cv-muted">{companies[r[ROW.company]]?.[0]} · {r[ROW.location] || 'Location not stated'} · {r[ROW.level]}{r[ROW.position] ? ` · ${r[ROW.position]}` : ''}</span>
                          <RoleBadges row={r} activeLangs={active.langs} activeSkills={active.skills} />
                        </span>
                      </RoleRow>
                    </li>
                  ))}
                </ul>
                {shown.length > more && <Button variant="ghost" className="mt-3" onClick={() => setMore((m) => m + SHOWN)}>Show more</Button>}
              </>
            )}

            {(showPortals || (active.q.trim() && matchingPortals.length > 0)) && (
              <section aria-label="Direct career portals" className="mt-6 border-t border-cv-hairline pt-4">
                <div className="flex flex-wrap items-center gap-2 mb-2.5">
                  <h2 className="text-sm font-semibold text-cv-ink flex-1">
                    Direct career portals ({matchingPortals.length})
                    <span className="ml-2 text-xs font-normal text-cv-muted">Workday &amp; bot-gated boards open directly in your browser</span>
                  </h2>
                  <Chip size="sm" pressed={workdayOnly} onClick={() => { setWorkdayOnly((v) => !v); setMorePortals(SHOWN); }}>
                    Workday only
                  </Chip>
                </div>
                {matchingPortals.length === 0 ? (
                  <p className="text-xs text-cv-muted">No matching career portals.</p>
                ) : (
                  <>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchingPortals.slice(0, morePortals).map((c, i) => (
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
                    {matchingPortals.length > morePortals && (
                      <Button variant="ghost" className="mt-3" onClick={() => setMorePortals((m) => m + SHOWN)}>
                        Show more portals
                      </Button>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>
      <BottomTabBar />
    </div>
  );
}

// The route loads the page by this name (AppRoutes.jsx, lazyPage.js `loadPage`), as every page does; the default export stays for importers of it.
export default JobMap;
