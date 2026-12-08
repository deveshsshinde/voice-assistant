import { exploreFor, EXPLORE_SOURCE } from '../data/explore';
import { SPACE_BY_ID } from '../data/spaces';
import { CATEGORY_LABEL, FOOD_LABEL, NOISE_HELP, type Space } from '../data/types';
import { weekRows } from '../hours/status';
import { LIBRARY_PAGES } from '../hours/parse';
import { directionsUrl, fmtDistance, walkMinutes, BUILDINGS } from '../lib/geo';
import { canUse } from '../lib/match';
import { useApp } from '../state';
import { BusyPanel } from '../ui/busy';
import { CategoryGlyph, EmptyState, FavButton, NoiseBadge, ShareButton, StatusPill, Tag } from '../ui/components';
import { Icon360, IconBack, IconCalendar, IconCheck, IconClock, IconCube, IconExternal, IconInfo, IconMap, IconPin, IconX } from '../ui/icons';

function Fact({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  return (
    <li className={`fact ${ok === true ? 'yes' : ok === false ? 'no' : 'maybe'}`}>
      <span className="fact-icon" aria-hidden>
        {ok === true ? <IconCheck size={16} /> : ok === false ? <IconX size={16} /> : <IconInfo size={16} />}
      </span>
      <span>{children}</span>
    </li>
  );
}

function HoursSourceLine({ space }: { space: Space }) {
  const { hours } = useApp();
  const h = space.hours;
  if (h.kind === 'library') {
    const sched = hours.schedules[h.key];
    const page = LIBRARY_PAGES[h.key];
    const when = new Date(hours.source === 'live' ? hours.fetchedAt : sched?.fetchedAt ?? hours.fetchedAt);
    return (
      <p className="source-line">
        <span className={`src-badge ${hours.source}`}>{hours.source === 'live' ? 'Live' : 'Snapshot'}</span>
        From the{' '}
        <a href={page.url} target="_blank" rel="noreferrer">
          official {page.name} hours page
        </a>
        {sched?.pageUpdated ? ` (page updated ${sched.pageUpdated})` : ''}, checked{' '}
        {when.toLocaleDateString('en-IE', { day: 'numeric', month: 'short' })}.
      </p>
    );
  }
  if (h.kind === 'weekly') {
    return (
      <p className="source-line">
        <span className="src-badge listed">Listed</span>
        {h.sourceLabel}.{' '}
        <a href={h.sourceUrl} target="_blank" rel="noreferrer">
          Source
        </a>
        . These are published building hours and may be out of date.
      </p>
    );
  }
  return null;
}

export function SpaceDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { statusOf, hours, now, distanceTo, profile } = useApp();
  const space = SPACE_BY_ID[id];
  if (!space)
    return (
      <div className="view">
        <button type="button" className="back" onClick={onBack}>
          <IconBack size={18} /> All spaces
        </button>
        <EmptyState title="We couldn’t find that space">
          <p className="muted">It may have been renamed. Go back to browse all spaces.</p>
        </EmptyState>
      </div>
    );

  const status = statusOf(space);
  const rows = weekRows(space.hours, hours.schedules, now);
  const dist = distanceTo(space);
  const building = BUILDINGS[space.building];
  const restricted = !canUse(space, profile);
  const libKey = space.hours.kind === 'library' ? space.hours.key : null;
  const explore = exploreFor(space);

  return (
    <article className="view detail" aria-labelledby="space-title">
      <div className="detail-nav">
        <button type="button" className="back" onClick={onBack}>
          <IconBack size={18} /> Back
        </button>
        <FavButton id={space.id} name={space.name} />
      </div>

      <header className={`detail-hero cat-${space.category}`}>
        <CategoryGlyph space={space} />
        <div>
          <p className="eyebrow">{CATEGORY_LABEL[space.category]}</p>
          <h1 id="space-title">{space.name}</h1>
          <p className="where">
            <IconPin size={15} /> {space.where}
          </p>
        </div>
      </header>

      <div className="status-row">
        <StatusPill status={status} />
        <NoiseBadge space={space} />
        {dist !== null && (
          <span className="muted small">
            {fmtDistance(dist)} · ~{walkMinutes(dist)} min walk
          </span>
        )}
      </div>
      <p className="status-detail">{status.detail}</p>

      {libKey &&
        hours.schedules[libKey]?.notices?.map((n) => (
          <p key={n} className="notice warn" role="note">
            <strong>Library notice:</strong> {n}{' '}
            <a href={LIBRARY_PAGES[libKey].url} target="_blank" rel="noreferrer">
              Details
            </a>
          </p>
        ))}

      {restricted && (
        <p className="notice warn">
          {space.access === 'postgrad'
            ? 'This space is for postgraduate students.'
            : 'This space is for students registered with the Disability Service.'}
        </p>
      )}

      <p className="lede">{space.description}</p>

      <div className="actions">
        {space.bookable && (
          <a className="btn primary" href={space.bookable.url} target="_blank" rel="noreferrer">
            <IconCalendar size={18} /> {space.bookable.label}
          </a>
        )}
        <a className="btn" href={directionsUrl(space)} target="_blank" rel="noreferrer">
          <IconPin size={18} /> Walking directions
        </a>
        <ShareButton space={space} />
        {space.senseMap && (
          <a className="btn" href={space.senseMap} target="_blank" rel="noreferrer">
            <IconExternal size={18} /> TCD Sense Map
          </a>
        )}
      </div>

      <BusyPanel space={space} status={status} />

      <section className="panel explore" aria-labelledby="explore-title">
        <h2 id="explore-title">
          <IconCube size={18} /> Look around before you go
        </h2>
        <ul className="explore-links">
          {explore.plan3d && (
            <li>
              <a href={explore.plan3d.url} target="_blank" rel="noreferrer">
                <IconCube size={20} />
                <span>
                  <strong>3D floor plan</strong>
                  <span className="muted small">{explore.plan3d.label}: browse floors by collection, service and sensory space</span>
                </span>
              </a>
            </li>
          )}
          {explore.tour360 && (
            <li>
              <a href={explore.tour360.url} target="_blank" rel="noreferrer">
                <Icon360 size={20} />
                <span>
                  <strong>360° virtual tour</strong>
                  <span className="muted small">Walk through the {explore.tour360.label}, including step-free routes</span>
                </span>
              </a>
            </li>
          )}
          <li>
            <a href={explore.campusMap} target="_blank" rel="noreferrer">
              <IconMap size={20} />
              <span>
                <strong>Trinity campus map</strong>
                <span className="muted small">{building?.name ?? 'This building'} on Trinity’s official map, with building hours and access</span>
              </span>
            </a>
          </li>
        </ul>
        {(explore.plan3d || explore.tour360) && (
          <p className="muted small">
            3D plans and tours are made by the Library.{' '}
            <a href={EXPLORE_SOURCE} target="_blank" rel="noreferrer">
              About them
            </a>
          </p>
        )}
      </section>

      <section className="panel">
        <h2>
          <IconClock size={18} /> Opening hours
        </h2>
        {space.hours.kind === 'unknown' ? (
          <p className="muted">{space.hours.note}</p>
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
            {space.hours.kind === 'library' && space.hours.note && <p className="muted small">{space.hours.note}</p>}
            {space.hours.kind === 'weekly' && space.hours.note && <p className="muted small">{space.hours.note}</p>}
            {libKey && hours.schedules[libKey]?.lastAdmissionMins && (
              <p className="muted small">
                Last admission is {hours.schedules[libKey]!.lastAdmissionMins} minutes before closing.
              </p>
            )}
            <HoursSourceLine space={space} />
          </>
        )}
      </section>

      <section className="panel">
        <h2>What it’s like</h2>
        <ul className="facts">
          <Fact ok={null}>{NOISE_HELP[space.noise]}</Fact>
          <Fact ok={space.group}>{space.group ? 'Group work and talking together is fine' : 'Individual study, not for group work'}</Fact>
          <Fact ok={space.food === 'yes' ? true : space.food === 'unknown' ? null : false}>{FOOD_LABEL[space.food]}</Fact>
          <Fact ok={space.power === 'yes' ? true : space.power === 'no' ? false : null}>
            {space.power === 'yes'
              ? 'Power sockets available'
              : space.power === 'no'
                ? 'No power sockets'
                : 'Power sockets not confirmed by an official source'}
          </Fact>
          {space.pcs && <Fact ok>Computers available</Fact>}
          <Fact ok={space.bookable ? true : null}>{space.bookable ? 'Can be booked in advance' : 'First come, first served'}</Fact>
        </ul>
        <ul className="features">
          {space.features.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>Access</h2>
        <ul className="facts">
          <Fact ok={space.access === 'everyone' ? true : null}>
            {space.access === 'everyone'
              ? 'Open to all Trinity students'
              : space.access === 'postgrad'
                ? 'Postgraduate students only'
                : 'Students registered with the Disability Service'}
          </Fact>
          {space.accessNote && <Fact ok={null}>{space.accessNote}</Fact>}
          <Fact ok={space.stepFree === 'yes' ? true : space.stepFree === 'no' ? false : null}>
            {space.stepFree === 'yes'
              ? 'Step-free / wheelchair accessible'
              : space.stepFree === 'no'
                ? 'Not wheelchair accessible'
                : building?.stepFree
                  ? `Accessibility of this exact space not confirmed. Campus map lists the building as: ${building.stepFree.toLowerCase()}`
                  : 'Accessibility not confirmed by an official source'}
            {space.stepFreeNote ? `. ${space.stepFreeNote}` : ''}
          </Fact>
        </ul>
        <div className="tags-row">
          <Tag tone="muted">{space.campus}</Tag>
          {building && <Tag tone="muted">{building.name}</Tag>}
        </div>
      </section>

      <section className="panel sources">
        <h2>Sources</h2>
        <ul>
          {space.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <p className="muted small">
          Spotted something wrong? Rules and hours change, so the official pages above always win.
        </p>
      </section>
    </article>
  );
}
