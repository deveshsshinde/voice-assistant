import { useState, type ReactNode } from 'react';
import { CALENDAR_SOURCE } from '../data/calendar';
import { CATEGORY_LABEL, NOISE_HELP, NOISE_LABEL, type Space } from '../data/types';
import type { Status } from '../hours/status';
import { fmtDistance, walkMinutes } from '../lib/geo';
import { isDark } from '../lib/sun';
import { useApp } from '../state';
import { IconHeart } from './icons';
import { BusyTag } from './busy';

export function StatusPill({ status, compact = false }: { status: Status; compact?: boolean }) {
  const tone =
    status.state === 'open' ? (status.closingSoon ? 'soon' : 'open') : status.state === 'closed' ? 'closed' : 'unknown';
  return (
    <span
      className={`pill pill-${tone}`}
      title={status.detail + (status.confidence === 'listed' ? ' (hours from Trinity’s campus map listing)' : '')}
    >
      <span className="dot" aria-hidden />
      {status.label}
      {!compact && status.confidence === 'listed' && status.state !== 'unknown' && (
        <span className="pill-flag" title="Hours from Trinity’s campus map listing, not the live Library website">
          listed
        </span>
      )}
    </span>
  );
}

export function NoiseBadge({ space }: { space: Space }) {
  const bars = { silent: 0, quiet: 1, chatty: 2, lively: 3 }[space.noise];
  return (
    <span className={`noise noise-${space.noise}`} title={NOISE_HELP[space.noise]}>
      <span className="bars" aria-hidden>
        {[0, 1, 2].map((i) => (
          <i key={i} className={i < bars ? 'on' : ''} />
        ))}
      </span>
      {NOISE_LABEL[space.noise]}
    </span>
  );
}

export function Tag({ children, tone }: { children: ReactNode; tone?: 'accent' | 'warn' | 'muted' }) {
  return <span className={`tag ${tone ? `tag-${tone}` : ''}`}>{children}</span>;
}

export function Chip({
  on,
  onClick,
  children,
  title,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
}) {
  return (
    <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick} title={title}>
      {children}
    </button>
  );
}

export function FavButton({ id, name }: { id: string; name: string }) {
  const { favs, toggleFav } = useApp();
  const on = favs.includes(id);
  return (
    <button
      type="button"
      className={`icon-btn fav ${on ? 'on' : ''}`}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from saved` : `Save ${name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFav(id);
      }}
    >
      <IconHeart filled={on} size={19} />
    </button>
  );
}

const CAT_GLYPH: Record<Space['category'], string> = {
  library: '📚',
  room: '👥',
  sensory: '🌙',
  social: '☕',
  computers: '💻',
  outdoor: '🌳',
  respite: '🛋️',
};

export function CategoryGlyph({ space }: { space: Space }) {
  return (
    <span className={`glyph glyph-${space.category}`} aria-hidden>
      {CAT_GLYPH[space.category]}
    </span>
  );
}

export function SpaceCard({ space, extra }: { space: Space; extra?: ReactNode }) {
  const { statusOf, distanceTo, hours, now } = useApp();
  const status = statusOf(space);
  const notice = space.hours.kind === 'library' && !!hours.schedules[space.hours.key]?.notices?.length;
  const dist = distanceTo(space);
  return (
    <a className={`card state-${status.state}`} href={`#/space/${space.id}`}>
      <CategoryGlyph space={space} />
      <div className="card-body">
        <div className="card-top">
          <h3>{space.name}</h3>
          <FavButton id={space.id} name={space.name} />
        </div>
        <div className="card-meta">
          <StatusPill status={status} />
          <NoiseBadge space={space} />
        </div>
        <div className="card-tags">
          <span className="muted small">{CATEGORY_LABEL[space.category]}</span>
          <BusyTag spaceId={space.id} />
          {notice && <Tag tone="warn">Library notice</Tag>}
          {space.category === 'outdoor' && status.state === 'open' && isDark(now) && <Tag tone="muted">Dark now</Tag>}
          {space.bookable && <Tag tone="accent">Bookable</Tag>}
          {space.access === 'postgrad' && <Tag tone="warn">Postgrads</Tag>}
          {space.access === 'disability' && <Tag tone="warn">DS-registered</Tag>}
          {space.group && space.category !== 'room' && <Tag>Groups OK</Tag>}
          {space.food === 'yes' && <Tag>Food OK</Tag>}
          {space.pcs && <Tag>PCs</Tag>}
          {space.campus !== 'Main campus' && <Tag tone="muted">{space.campus}</Tag>}
          {dist !== null && (
            <span className="muted small dist">
              {fmtDistance(dist)} · {walkMinutes(dist)} min walk
            </span>
          )}
        </div>
        {extra}
      </div>
    </a>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-art" aria-hidden>
        🪑
      </div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const fmtDay = (date: string, withDow = false) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IE', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(withDow ? { weekday: 'short' } : {}),
  });
};

/** "10–22 Dec" or "24 Dec – 3 Jan". */
const fmtRange = (from: string, to: string) =>
  from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${fmtDay(to)}` : `${fmtDay(from)} – ${fmtDay(to)}`;

/** One line about today from the academic calendar: closure, public holiday or exam season. */
export function CalendarNote() {
  const { day } = useApp();
  let text: ReactNode = null;
  if (day.closed) {
    const [y, m, d] = day.closed.to.split('-').map(Number);
    const reopen = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    text = (
      <>
        <strong>Trinity is closed for Christmas</strong> ({fmtRange(day.closed.from, day.closed.to)}). Spaces
        reopen on {fmtDay(reopen, true).replace(',', '')}.
      </>
    );
  } else if (day.holiday) {
    text = (
      <>
        <strong>{day.holiday}</strong> is a public holiday: opening hours and gate times may differ.
      </>
    );
  } else if (day.exams) {
    text = (
      <>
        <strong>Exam season</strong> ({day.exams.label.toLowerCase()}, {fmtRange(day.exams.from, day.exams.to)}).
        Libraries fill up early. Good luck!
      </>
    );
  }
  if (!text) return null;
  return (
    <p className="cal-note">
      {text}{' '}
      <a href={CALENDAR_SOURCE.url} target="_blank" rel="noreferrer">
        Calendar
      </a>
    </p>
  );
}

/** Share a link to a space: the native share sheet where there is one, otherwise copy the link. */
export function ShareButton({ space }: { space: Space }) {
  const [msg, setMsg] = useState('');
  const url = `${window.location.origin}${window.location.pathname}#/space/${space.id}`;
  const flash = (m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg(''), 2500);
  };
  const onClick = async () => {
    const data = { title: `${space.name} · Nook`, text: `${space.name}: ${space.where}`, url };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      flash('Link copied');
    } catch {
      flash('Couldn’t copy: ' + url);
    }
  };
  return (
    <>
      <button type="button" className="btn" onClick={onClick}>
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" />
        </svg>
        Share
      </button>
      <span className="share-msg muted small" role="status" aria-live="polite">
        {msg}
      </span>
    </>
  );
}
