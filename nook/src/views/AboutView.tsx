import { CALENDAR_SOURCE } from '../data/calendar';
import { LIBRARY_PAGES } from '../hours/parse';
import { SPACES } from '../data/spaces';
import { useApp } from '../state';

export function AboutView() {
  const { hours } = useApp();
  return (
    <div className="view prose">
      <div className="hero">
        <p className="eyebrow">About Nook</p>
        <h1>A study-space finder for Trinity, made by a student</h1>
      </div>
      <p>
        Cambridge, Leeds, UCL and other top universities give their students a <em>SpaceFinder</em>: one place to see
        every study space, filter by what you need, and find somewhere open right now. Trinity has more than 3,100
        library study spaces, plus common rooms, sensory spaces and gardens, but no single place to find them. Nook
        fills that gap.
      </p>
      <h2>What makes it different</h2>
      <ul>
        <li>
          <strong>Live opening hours.</strong> Nook reads the Library’s official opening-hours pages, including
          exam-season extensions, Christmas closures and the Ussher’s earlier closing time, and tells you what is open
          at this moment, in Dublin time.
        </li>
        <li>
          <strong>Honest about what it doesn’t know.</strong> Every space shows where its information came from. Hours
          from older campus-map listings are marked “listed”, and anything no official source confirms (like power
          sockets) says so.
        </li>
        <li>
          <strong>Sensory-aware.</strong> It includes the sensory rooms, pods, cubicles and respite rooms created by
          the TCD Sense project, and links to the <a href="https://tcdsensemap.ie/">TCD Sense Map</a> for detailed
          sensory information.
        </li>
        <li>
          <strong>Late-night mode.</strong> 24-hour spaces, what is still open this evening, and which campus gates
          are open, swipe-only or locked right now.
        </li>
        <li>
          <strong>Knows the academic calendar.</strong> College closures, public holidays and exam season come from
          Trinity’s official academic year structure, so Nook won’t send you to a locked building on St Stephen’s Day.
        </li>
        <li>
          <strong>Where are my books?</strong> Study on the floor that holds your subject.
        </li>
        <li>
          <strong>Works in the basement.</strong> Once opened, Nook works offline with the last hours it saw, follows
          your phone’s dark mode, and can be added to your home screen.
        </li>
      </ul>
      <h2>Data sources</h2>
      <ul>
        {Object.entries(LIBRARY_PAGES).map(([k, p]) => (
          <li key={k}>
            <a href={p.url} target="_blank" rel="noreferrer">
              {p.name}: opening hours
            </a>
            {hours.schedules[k]?.pageUpdated ? `, page updated ${hours.schedules[k].pageUpdated}` : ''}
          </li>
        ))}
        <li>
          <a href="https://www.tcd.ie/library/about/regulations.php" target="_blank" rel="noreferrer">
            Library Regulations
          </a>{' '}
          (quiet/silent zones, food and drink, the 60-minute rule)
        </li>
        <li>
          <a href="https://www.tcd.ie/library/using-library/disabilities.php" target="_blank" rel="noreferrer">
            An Inclusive Library
          </a>{' '}
          and{' '}
          <a href="https://www.tcd.ie/disability/services/tcd-sense-spaces/" target="_blank" rel="noreferrer">
            TCD Sense spaces
          </a>
        </li>
        <li>
          <a href="https://www.tcd.ie/Maps/" target="_blank" rel="noreferrer">
            Trinity College Maps
          </a>{' '}
          (building locations, building hours, accessibility, gate times)
        </li>
        <li>
          <a href={CALENDAR_SOURCE.url} target="_blank" rel="noreferrer">
            {CALENDAR_SOURCE.label}
          </a>{' '}
          (College closures and exam sessions); Irish public holidays from the statutory rules
        </li>
        <li>
          Map tiles © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors
        </li>
      </ul>
      <p className="muted small">
        Hours are currently from {hours.source === 'live' ? 'a live check of the Library website' : 'the snapshot bundled with the app'} (
        {new Date(hours.fetchedAt).toLocaleString('en-IE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Dublin' })}).{' '}
        {SPACES.length} spaces listed.
      </p>
      <h2>Disclaimer</h2>
      <p>
        Nook is an independent student project. It is <strong>not</strong> an official Trinity College Dublin service
        and is not endorsed by the University or its Library. Opening hours and rules can change at short notice:
        the official pages always take precedence. Your saved spaces and preferences stay on your device. Nook has no
        accounts and does no tracking.
      </p>
    </div>
  );
}
