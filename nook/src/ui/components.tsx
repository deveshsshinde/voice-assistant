import type { ReactNode } from 'react';
import { CATEGORY_LABEL, NOISE_HELP, NOISE_LABEL, type Space } from '../data/types';
import type { Status } from '../hours/status';
import { fmtDistance, walkMinutes } from '../lib/geo';
import { useApp } from '../state';
import { IconHeart } from './icons';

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
  const { statusOf, distanceTo } = useApp();
  const status = statusOf(space);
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
