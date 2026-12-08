import { SPACES } from '../data/spaces';
import { GATE_MODE_LABEL, GATES, gateState } from '../data/gates';
import { fmtTime } from '../hours/status';
import { canEnterNow, canUse } from '../lib/match';
import { useApp } from '../state';
import { Section, SpaceCard } from '../ui/components';
import { IconDoor } from '../ui/icons';

export function LateView() {
  const { statusOf, now, profile, day } = useApp();
  const usable = SPACES.filter((s) => canUse(s, profile));
  const allNight = usable.filter((s) => s.hours.kind === 'library' && (s.hours.key === 'kinsella' || s.hours.key === 'reading1937'));
  const lateTonight = usable
    .filter((s) => !allNight.includes(s) && s.category !== 'outdoor')
    .filter((s) => {
      const st = statusOf(s);
      return canEnterNow(st) && st.closesAt !== undefined && (st.closesAt % 1440 >= 21 * 60 || st.closesAt % 1440 < 360);
    })
    .sort((a, b) => (statusOf(b).closesAt ?? 0) - (statusOf(a).closesAt ?? 0));
  const gates = GATES.map((g) => gateState(g, now)).filter((g) => g.mode !== 'key');
  const keyGates = GATES.filter((g) => g.week.every((d) => d.every((s) => s.mode === 'key')));

  return (
    <div className="view">
      <div className="hero night">
        <p className="eyebrow">Late night</p>
        <h1>Studying late? Here’s what’s open, and how to get out.</h1>
      </div>

      <Section title="Open through the night">
        <div className="cards">
          {allNight.map((s) => (
            <SpaceCard key={s.id} space={s} />
          ))}
        </div>
        <ul className="tips">
          <li>
            <strong>Bring your physical student card.</strong> Kinsella Hall’s night door on the Ussher Podium can’t read
            the Trinity Live App, and sharing cards is a breach of Library rules.
          </li>
          <li>Out of term, normally only the first floor of Kinsella Hall stays open 24/7.</li>
          <li>Desks left unattended for more than 60 minutes may be cleared by Library staff.</li>
        </ul>
      </Section>

      <Section title="Still open this evening">
        {lateTonight.length ? (
          <div className="cards">
            {lateTonight.map((s) => (
              <SpaceCard key={s.id} space={s} />
            ))}
          </div>
        ) : (
          <p className="muted">Nothing else is open past 21:00 right now. Kinsella Hall is your best bet.</p>
        )}
      </Section>

      <Section title="Campus gates right now">
        {(day.closed || day.holiday) && (
          <p className="warn-note">
            {day.closed
              ? 'The College is closed today, so the normal gate times below do not apply. Expect most gates to be locked.'
              : `Today is a public holiday (${day.holiday}). Trinity says gate times can differ, so treat the times below as a guide.`}
          </p>
        )}
        <ul className={`gates ${day.closed ? 'dim' : ''}`}>
          {gates.map(({ gate, mode, until, next }) => (
            <li key={gate.id} className={`gate g-${mode}`}>
              <IconDoor size={20} />
              <div>
                <strong>{gate.name}</strong>
                <span className="muted small">{gate.side}</span>
                {gate.note && <span className="muted small">{gate.note}</span>}
              </div>
              <div className="gate-state">
                <span className="gate-mode">{GATE_MODE_LABEL[mode]}</span>
                <span className="muted small">
                  {mode !== 'closed' && until !== undefined
                    ? until >= 1440
                      ? 'until midnight'
                      : `until ${fmtTime(until)}`
                    : next
                      ? `${next.mode === 'swipe' ? 'swipe from' : 'opens'} ${fmtTime(next.at)}`
                      : 'until tomorrow'}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <p className="muted small">
          {keyGates.map((g) => g.name).join(' and ')} are key-holder only. Times are from Trinity’s{' '}
          <a href="https://www.tcd.ie/Maps/access-times.php" target="_blank" rel="noreferrer">
            gate access page
          </a>{' '}
          and can differ on bank holidays.
        </p>
      </Section>

      <Section title="Getting home safely">
        <ul className="tips">
          <li>
            Emergency on campus: College Security on <a href="tel:+35318961999">01 896 1999</a> (1999 from an internal
            phone). Security Control Room: <a href="tel:+35318961317">01 896 1317</a>. Off campus, call{' '}
            <a href="tel:112">112</a> or <a href="tel:999">999</a>.{' '}
            <a href="https://www.tcd.ie/orientation/shw/" target="_blank" rel="noreferrer">
              Source
            </a>
          </li>
          <li>Front Gate (College Green) and Lincoln Place normally stay open until midnight every day.</li>
        </ul>
      </Section>
    </div>
  );
}
