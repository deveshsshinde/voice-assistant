import { useState } from 'react';
import type { Space } from '../data/types';
import type { Status } from '../hours/status';
import { LEVELS, LEVEL_LABEL, agoText, myRecentReport, reportBusyness, useBusyness, type Level } from '../lib/busyness';
import { Tag } from './components';

const LEVEL_SHORT: Record<Level, string> = { quiet: 'Quiet', some: 'Some seats', busy: 'Busy', full: 'Full' };

/** Small tag for cards: the latest crowd-sourced busyness, when there is any. */
export function BusyTag({ spaceId }: { spaceId: string }) {
  const { spaces } = useBusyness();
  const b = spaces[spaceId];
  if (!b) return null;
  return (
    <Tag tone={b.level === 'busy' || b.level === 'full' ? 'warn' : 'accent'}>
      <span className="sr-only">Students report: </span>
      {LEVEL_SHORT[b.level]} · {agoText(b.minutesAgo)}
    </Tag>
  );
}

/** "How busy is it?" panel on a space's page: current reports and buttons to add one. */
export function BusyPanel({ space, status }: { space: Space; status: Status }) {
  const { available, spaces } = useBusyness();
  const [sending, setSending] = useState<Level | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (available !== true) return null;

  const b = spaces[space.id];
  const reportedAt = myRecentReport(space.id);
  const closed = status.state === 'closed';

  async function send(level: Level) {
    setSending(level);
    setMsg(null);
    const r = await reportBusyness(space.id, level);
    setSending(null);
    setMsg(r.ok ? { ok: true, text: 'Thanks! Your report helps other students.' } : { ok: false, text: r.message });
  }

  return (
    <section className="panel busy-panel" aria-labelledby="busy-title">
      <h2 id="busy-title">How busy is it right now?</h2>
      {b ? (
        <p className={`busy-now level-${b.level}`}>
          <span className="busy-meter" aria-hidden="true">
            {LEVELS.map((l, i) => (
              <span key={l} className={i <= LEVELS.indexOf(b.level) ? 'on' : ''} />
            ))}
          </span>
          <strong>{b.label}</strong>
          <span className="muted small">
            {b.reports === 1 ? '1 student report' : `${b.reports} student reports`} · latest {agoText(b.minutesAgo)}
          </span>
        </p>
      ) : (
        <p className="muted">No reports in the last 90 minutes.</p>
      )}

      {msg?.ok ? null : closed ? (
        <p className="muted small">You can report how busy it is while it’s open.</p>
      ) : reportedAt ? (
        <p className="muted small">You reported this space {agoText(Math.floor((Date.now() - reportedAt) / 60000))}. Thanks!</p>
      ) : (
        <>
          <p className="small busy-ask" id={`busy-ask-${space.id}`}>
            Here now? Tap what you see:
          </p>
          <div className="busy-buttons" role="group" aria-labelledby={`busy-ask-${space.id}`}>
            {LEVELS.map((l) => (
              <button key={l} type="button" className={`btn busy-btn level-${l}`} disabled={!!sending} onClick={() => send(l)}>
                {sending === l ? 'Sending…' : LEVEL_LABEL[l]}
              </button>
            ))}
          </div>
        </>
      )}
      <p className={`small ${msg?.ok ? 'busy-ok' : 'busy-err'}`} role="status">
        {msg?.text ?? ''}
      </p>
      <p className="muted small busy-note">
        Anonymous: no account, and your IP address is never stored. Reports fade out after 90 minutes. Trinity doesn’t
        publish live seat counts, so this is students telling each other.
      </p>
    </section>
  );
}
