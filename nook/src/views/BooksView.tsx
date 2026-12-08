import { useMemo, useState } from 'react';
import subjects from '../data/subjects.json';
import { SPACE_BY_ID } from '../data/spaces';
import { useApp } from '../state';
import { StatusPill } from '../ui/components';
import { IconSearch } from '../ui/icons';

interface Row {
  subject: string;
  library: 'Ussher' | 'Lecky' | 'Boland' | 'Hamilton' | 'John Stearne';
  floor: number | null;
  dewey: string;
}

const LIB_SPACE: Record<Row['library'], string> = {
  Ussher: 'ussher-upper',
  Lecky: 'lecky-reading-room',
  Boland: 'boland-reading-rooms',
  Hamilton: 'hamilton-library',
  'John Stearne': 'stearne-library',
};
const LIB_NAME: Record<Row['library'], string> = {
  Ussher: 'Ussher Library',
  Lecky: 'Lecky Library',
  Boland: 'Eavan Boland Library',
  Hamilton: 'Hamilton Library',
  'John Stearne': 'John Stearne Medical Library',
};

const ROWS = subjects as Row[];

export function BooksView() {
  const [q, setQ] = useState('');
  const { statusOf } = useApp();
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return ROWS;
    return ROWS.filter((r) => r.subject.toLowerCase().includes(t) || r.dewey.replace(/\s/g, '').includes(t.replace(/\s/g, '')));
  }, [q]);

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Where are my books?</p>
        <h1>Study next to your subject’s shelves</h1>
        <p className="muted">
          Pick your subject to see which library and floor hold its books, and whether it’s open right now.
        </p>
      </div>
      <div className="searchbar">
        <IconSearch size={18} />
        <input
          type="search"
          placeholder="Subject or Dewey number, e.g. “Economics” or “510”"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search subjects"
        />
      </div>
      <ul className="subjects">
        {filtered.map((r) => {
          const space = SPACE_BY_ID[LIB_SPACE[r.library]];
          return (
            <li key={`${r.subject}-${r.library}`}>
              <a href={`#/space/${space.id}`} className="subject">
                <div>
                  <strong>{r.subject}</strong>
                  <span className="muted small">{r.dewey ? `Dewey ${r.dewey}` : 'Special collection'}</span>
                </div>
                <div className="subject-loc">
                  <span className="loc">
                    {LIB_NAME[r.library]}
                    {r.floor !== null ? `, floor ${r.floor}` : ''}
                  </span>
                  <StatusPill status={statusOf(space)} compact />
                </div>
              </a>
            </li>
          );
        })}
        {!filtered.length && <li className="muted">No subject matches “{q}”.</li>}
      </ul>
      <p className="muted small">
        Locations from the Library’s{' '}
        <a href="https://www.tcd.ie/library/using-library/subject-locations.php" target="_blank" rel="noreferrer">
          subject locations page
        </a>
        . Some subjects are split across more than one library.
      </p>
    </div>
  );
}
