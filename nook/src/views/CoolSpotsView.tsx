import { useMemo } from 'react';
import { BOOKING_LABEL, COOL_SPOTS, SPOT_BY_ID, SPOT_KIND_LABEL, type BookingNeed, type CoolSpot, type SpotKind } from '../data/coolspots';
import { campusMapUrl } from '../data/explore';
import { computeStatus, weekRows } from '../hours/status';
import { useStored } from '../lib/hooks';
import { distanceM, fmtDistance, walkMinutes } from '../lib/geo';
import { useApp } from '../state';
import { Chip, EmptyState, StatusPill, Tag } from '../ui/components';
import { IconBack, IconCalendar, IconCheck, IconClock, IconExternal, IconInfo, IconMap, IconPin } from '../ui/icons';

const KINDS = Object.keys(SPOT_KIND_LABEL) as SpotKind[];
const BOOK_TONE: Record<BookingNeed, 'accent' | 'warn' | 'muted' | undefined> = {
  none: undefined,
  required: 'warn',
  membership: 'warn',
  varies: 'muted',
  limited: 'muted',
};

const spotDirections = (s: CoolSpot) =>
  `https://www.google.com/maps/dir/?api=1&destination=${s.coords[0]},${s.coords[1]}&travelmode=walking`;

function useSpotStatus() {
  const { hours, now } = useApp();
  return useMemo(() => {
    const cache = new Map<string, ReturnType<typeof computeStatus>>();
    return (s: CoolSpot) => {
      let st = cache.get(s.id);
      if (!st) {
        st = computeStatus(s.hours, hours.schedules, now);
        cache.set(s.id, st);
      }
      return st;
    };
  }, [hours, now]);
}

function SpotCard({ spot }: { spot: CoolSpot }) {
  const statusOf = useSpotStatus();
  const { geo } = useApp();
  const st = statusOf(spot);
  const dist = geo.status === 'ok' && geo.pos ? distanceM(geo.pos, spot.coords) : null;
  return (
    <a className={`card spot-card kind-${spot.kind}`} href={`#/cool/${spot.id}`}>
      <span className={`spot-glyph kind-${spot.kind}`} aria-hidden>
        {spot.name.charAt(0)}
      </span>
      <div className="card-body">
        <div className="card-top">
          <h3>{spot.name}</h3>
        </div>
        <p className="spot-tagline">{spot.tagline}</p>
        <div className="card-meta">
          {spot.hours.kind !== 'unknown' && <StatusPill status={st} compact />}
          <Tag tone={BOOK_TONE[spot.booking.need]}>{BOOKING_LABEL[spot.booking.need]}</Tag>
        </div>
        <div className="card-tags">
          <span className="muted small">{SPOT_KIND_LABEL[spot.kind]}</span>
          {spot.campus !== 'Main campus' && <Tag tone="muted">{spot.campus}</Tag>}
          {dist !== null && (
            <span className="muted small dist">
              {fmtDistance(dist)} · {walkMinutes(dist)} min walk
            </span>
          )}
        </div>
      </div>
    </a>
  );
}

export function CoolSpotsView() {
  const [kinds, setKinds] = useStored<SpotKind[]>('nook.coolKinds', []);
  const [bookOnly, setBookOnly] = useStored('nook.coolBookOnly', false);
  const list = COOL_SPOTS.filter(
    (s) => (!kinds.length || kinds.includes(s.kind)) && (!bookOnly || (s.booking.need !== 'none' && s.booking.need !== 'limited')),
  );
  const toggle = (k: SpotKind) => setKinds((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Beyond the books</p>
        <h1>Cool spots at Trinity</h1>
        <p className="muted">
          Places worth a visit between lectures, and exactly how to get in. Where you need to book, each page walks you through it.
        </p>
      </div>
      <div className="chips" role="group" aria-label="Filter cool spots">
        <Chip on={bookOnly} onClick={() => setBookOnly(!bookOnly)}>
          Needs booking
        </Chip>
        {KINDS.filter((k) => COOL_SPOTS.some((s) => s.kind === k)).map((k) => (
          <Chip key={k} on={kinds.includes(k)} onClick={() => toggle(k)}>
            {SPOT_KIND_LABEL[k]}
          </Chip>
        ))}
      </div>
      <h2 className="sr-only">Cool spots</h2>
      <p className="muted small" aria-live="polite">
        {list.length} {list.length === 1 ? 'spot' : 'spots'}
      </p>
      <div className="cards">
        {list.map((s) => (
          <SpotCard key={s.id} spot={s} />
        ))}
        {!list.length && (
          <EmptyState title="Nothing matches those filters">
            <p className="muted">Clear a filter to see more spots.</p>
          </EmptyState>
        )}
      </div>
    </div>
  );
}

export function CoolSpotDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const statusOf = useSpotStatus();
  const { hours, now, geo } = useApp();
  const spot = SPOT_BY_ID[id];
  if (!spot)
    return (
      <div className="view">
        <button type="button" className="back" onClick={onBack}>
          <IconBack size={18} /> Cool spots
        </button>
        <EmptyState title="We couldn’t find that spot" />
      </div>
    );
  const st = statusOf(spot);
  const rows = spot.hours.kind === 'unknown' ? [] : weekRows(spot.hours, hours.schedules, now);
  const dist = geo.status === 'ok' && geo.pos ? distanceM(geo.pos, spot.coords) : null;
  const b = spot.booking;
  return (
    <article className="view detail" aria-labelledby="spot-title">
      <div className="detail-nav">
        <button type="button" className="back" onClick={onBack}>
          <IconBack size={18} /> Back
        </button>
      </div>
      <header className="detail-hero">
        <span className={`spot-glyph big kind-${spot.kind}`} aria-hidden>
          {spot.name.charAt(0)}
        </span>
        <div>
          <p className="eyebrow">{SPOT_KIND_LABEL[spot.kind]}</p>
          <h1 id="spot-title">{spot.name}</h1>
          <p className="where">
            <IconPin size={15} /> {spot.where}
          </p>
        </div>
      </header>

      <div className="status-row">
        {spot.hours.kind !== 'unknown' && <StatusPill status={st} />}
        <Tag tone={BOOK_TONE[b.need]}>{BOOKING_LABEL[b.need]}</Tag>
        {dist !== null && (
          <span className="muted small">
            {fmtDistance(dist)} · ~{walkMinutes(dist)} min walk
          </span>
        )}
      </div>
      {spot.hours.kind !== 'unknown' && <p className="status-detail">{st.detail}</p>}

      <p className="lede">{spot.description}</p>

      <section className={`panel booking-panel need-${b.need}`} aria-labelledby="book-title">
        <h2 id="book-title">
          <IconCalendar size={18} /> {b.need === 'none' ? 'Getting in' : 'How to book'}
        </h2>
        <p className="booking-summary">
          <strong>{spot.cost}.</strong> {b.summary}
        </p>
        {b.steps && (
          <ol className="steps">
            {b.steps.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        )}
        {b.bring && (
          <p className="bring">
            <IconCheck size={16} /> <strong>Bring:</strong> {b.bring.join(' · ')}
          </p>
        )}
        {b.links && (
          <div className="actions">
            {b.links.map((l, i) => (
              <a key={l.url} className={`btn ${i === 0 ? 'primary' : ''}`} href={l.url} target="_blank" rel="noreferrer">
                {i === 0 ? <IconCalendar size={18} /> : <IconExternal size={18} />} {l.label}
              </a>
            ))}
          </div>
        )}
      </section>

      <div className="actions">
        <a className="btn" href={spotDirections(spot)} target="_blank" rel="noreferrer">
          <IconPin size={18} /> Walking directions
        </a>
        {spot.building && (
          <a className="btn" href={campusMapUrl(spot.building)} target="_blank" rel="noreferrer">
            <IconMap size={18} /> Trinity campus map
          </a>
        )}
      </div>

      <section className="panel">
        <h2>Highlights</h2>
        <ul className="features">
          {spot.highlights.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        {spot.tips && (
          <ul className="facts">
            {spot.tips.map((x) => (
              <li key={x} className="fact maybe">
                <span className="fact-icon" aria-hidden>
                  <IconInfo size={16} />
                </span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        )}
        {spot.access && <p className="muted small">Access: {spot.access}</p>}
      </section>

      <section className="panel">
        <h2>
          <IconClock size={18} /> Opening hours
        </h2>
        {spot.hours.kind === 'unknown' ? (
          <p className="muted">{spot.hours.note}</p>
        ) : (
          <>
            <table className="hours">
              <tbody>
                {rows.map((r) => (
                  <tr key={r.date} className={r.isToday ? 'today' : ''}>
                    <th scope="row">{r.label}</th>
                    <td>
                      {r.text}
                      {r.note && <span className="hours-note">{r.note}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {spot.hours.note && <p className="muted small">{spot.hours.note}</p>}
            {spot.hours.kind === 'weekly' && (
              <p className="source-line">
                <span className="src-badge listed">Listed</span>
                {spot.hours.sourceLabel}.{' '}
                <a href={spot.hours.sourceUrl} target="_blank" rel="noreferrer">
                  Source
                </a>
              </p>
            )}
          </>
        )}
      </section>

      <section className="panel sources">
        <h2>Sources</h2>
        <ul>
          {spot.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        {spot.approxPin && <p className="muted small">The map pin for this spot is placed by hand, so treat it as approximate.</p>}
        <p className="muted small">Booking rules change: the official pages above always win.</p>
      </section>
    </article>
  );
}
