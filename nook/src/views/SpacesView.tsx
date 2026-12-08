import { useMemo } from 'react';
import { SPACES } from '../data/spaces';
import type { Noise } from '../data/types';
import { useStored } from '../lib/hooks';
import { isDark } from '../lib/sun';
import { applyFilters, canEnterNow, canUse, defaultRank, EMPTY_FILTERS, nameScore, NEED_LABEL, type Filters, type Need } from '../lib/match';
import { useApp } from '../state';
import { CalendarNote, Chip, EmptyState, SpaceCard } from '../ui/components';
import { IconLocate, IconSearch, IconX } from '../ui/icons';

const NOISES: [Noise, string][] = [
  ['silent', 'Silent'],
  ['quiet', 'Quiet'],
  ['chatty', 'Chat OK'],
  ['lively', 'Lively'],
];
const NEEDS: Need[] = ['group', 'bookable', 'sensory', 'food', 'pcs', 'stepFree', 'outdoor'];
const CAMPUSES = ['Main campus', 'East end', "St James's", 'City centre'];

type Sort = 'best' | 'near' | 'late';

export function SpacesView() {
  const { statusOf, profile, favs, geo, askGeo, distanceTo, now } = useApp();
  const dark = isDark(now);
  const [f, setF] = useStored<Filters>('nook.filters', EMPTY_FILTERS);
  const [onlySaved, setOnlySaved] = useStored('nook.onlySaved', false);
  const [sort, setSort] = useStored<Sort>('nook.sort', 'best');
  const [showAll, setShowAll] = useStored('nook.showAll', false);

  const toggle = <K extends 'noise' | 'needs' | 'campus'>(key: K, v: Filters[K][number]) =>
    setF((p) => {
      const arr = p[key] as string[];
      return { ...p, [key]: arr.includes(v as string) ? arr.filter((x) => x !== v) : [...arr, v] };
    });

  const allowed = SPACES.filter((s) => showAll || canUse(s, profile));
  const hidden = SPACES.length - allowed.length;

  const list = useMemo(() => {
    const rows = allowed
      .map((space) => ({ space, status: statusOf(space), dist: distanceTo(space) }))
      .filter((r) => applyFilters(r.space, f, r.status))
      .filter((r) => !onlySaved || favs.includes(r.space.id));
    if (sort === 'near' && geo.status === 'ok') rows.sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0));
    else if (sort === 'late')
      rows.sort((a, b) => {
        const ca = a.status.state === 'open' ? a.status.closesAt ?? 0 : -1;
        const cb = b.status.state === 'open' ? b.status.closesAt ?? 0 : -1;
        return cb - ca || defaultRank(a, b);
      });
    else {
      rows.sort(defaultRank);
      // Nobody studies on a park bench in the dark: outdoor spaces go last after sunset.
      if (dark) rows.sort((a, b) => Number(a.space.category === 'outdoor') - Number(b.space.category === 'outdoor'));
    }
    // While searching, spaces whose name matches come first (stable sort keeps the order above).
    if (f.q.trim()) rows.sort((a, b) => nameScore(b.space, f.q) - nameScore(a.space, f.q));
    return rows;
  }, [allowed, f, onlySaved, favs, sort, geo.status, statusOf, distanceTo, dark]);

  // "Open" here means you can walk in now: spaces past their last-entry time don't count.
  const openCount = allowed.filter((s) => canEnterNow(statusOf(s))).length;
  const active = f.q || f.openNow || f.noise.length || f.needs.length || f.campus.length || onlySaved;

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Right now at Trinity</p>
        <h1>
          <span className="big">{openCount}</span> of {allowed.length} study spaces are open
        </h1>
        <CalendarNote />
      </div>

      <div className="searchbar">
        <IconSearch size={18} />
        <input
          type="search"
          placeholder="Search spaces: “24 hour”, “Hamilton”, “sofa”…"
          value={f.q}
          onChange={(e) => setF((p) => ({ ...p, q: e.target.value }))}
          aria-label="Search study spaces"
        />
        {f.q && (
          <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => setF((p) => ({ ...p, q: '' }))}>
            <IconX size={16} />
          </button>
        )}
      </div>

      <div className="chips" role="group" aria-label="Quick filters">
        <Chip on={f.openNow} onClick={() => setF((p) => ({ ...p, openNow: !p.openNow }))}>
          Open now
        </Chip>
        <Chip on={onlySaved} onClick={() => setOnlySaved(!onlySaved)}>
          ♥ Saved{favs.length ? ` (${favs.length})` : ''}
        </Chip>
        {NOISES.map(([n, label]) => (
          <Chip key={n} on={f.noise.includes(n)} onClick={() => toggle('noise', n)}>
            {label}
          </Chip>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Needs">
        {NEEDS.map((n) => (
          <Chip key={n} on={f.needs.includes(n)} onClick={() => toggle('needs', n)}>
            {NEED_LABEL[n]}
          </Chip>
        ))}
        {CAMPUSES.map((c) => (
          <Chip key={c} on={f.campus.includes(c)} onClick={() => toggle('campus', c)}>
            {c}
          </Chip>
        ))}
      </div>

      <h2 className="sr-only">Study spaces</h2>
      <div className="list-toolbar">
        <span className="muted small" aria-live="polite">
          {list.length} {list.length === 1 ? 'space' : 'spaces'}
          {active ? (
            <>
              {' · '}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setF(EMPTY_FILTERS);
                  setOnlySaved(false);
                }}
              >
                clear filters
              </button>
            </>
          ) : null}
        </span>
        <div className="sort">
          <label className="muted small" htmlFor="sort">
            Sort
          </label>
          <select
            id="sort"
            value={sort}
            onChange={(e) => {
              const v = e.target.value as Sort;
              if (v === 'near' && geo.status !== 'ok') askGeo();
              setSort(v);
            }}
          >
            <option value="best">Best right now</option>
            <option value="late">Open latest</option>
            <option value="near">Nearest to me</option>
          </select>
          {sort === 'near' && geo.status !== 'ok' && (
            <button type="button" className="icon-btn" onClick={askGeo} aria-label="Use my location">
              <IconLocate size={18} />
            </button>
          )}
        </div>
      </div>
      {sort === 'near' && geo.status === 'denied' && (
        <p className="notice">Location is unavailable, so the list is sorted by what’s open instead.</p>
      )}
      {sort === 'near' && geo.status === 'far' && (
        <p className="notice">You seem to be away from campus, so distances aren’t shown.</p>
      )}

      <div className="cards">
        {list.map(({ space }) => (
          <SpaceCard key={space.id} space={space} />
        ))}
        {!list.length && (
          <EmptyState title={onlySaved && !favs.length ? 'No saved spaces yet' : 'Nothing matches those filters'}>
            <p className="muted">
              {onlySaved && !favs.length
                ? 'Tap the heart on any space to keep it here.'
                : 'Try removing a filter, or check the Late night tab for 24-hour options.'}
            </p>
          </EmptyState>
        )}
      </div>

      {hidden > 0 && (
        <p className="muted small center">
          {showAll ? (
            <>
              Showing all spaces, including {hidden} restricted to other groups.{' '}
              <button type="button" className="link-btn" onClick={() => setShowAll(false)}>
                Hide them
              </button>
            </>
          ) : (
            <>
              {hidden} {hidden === 1 ? 'space is' : 'spaces are'} hidden because {hidden === 1 ? 'it’s' : 'they’re'} for{' '}
              {profile.who === 'ug' ? 'postgraduates or ' : ''}Disability Service–registered students.{' '}
              <button type="button" className="link-btn" onClick={() => setShowAll(true)}>
                Show anyway
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
