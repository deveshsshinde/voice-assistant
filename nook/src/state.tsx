import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { dayInfo, type DayInfo } from './data/calendar';
import { SPACES } from './data/spaces';
import { dublinDateParts, ymd } from './hours/parse';
import type { Space } from './data/types';
import { computeStatus, type Status } from './hours/status';
import { useSchedules, type ScheduleState } from './hours/useSchedules';
import { coordsOf, distanceM } from './lib/geo';
import { useGeo, useNow, useStored, type GeoState } from './lib/hooks';
import type { Profile } from './lib/match';

interface AppState {
  now: Date;
  /** Today's date in Dublin (YYYY-MM-DD) and what the academic calendar says about it. */
  today: string;
  day: DayInfo;
  hours: ScheduleState;
  statusOf: (s: Space) => Status;
  profile: Profile;
  setProfile: (p: Profile) => void;
  profileSet: boolean;
  favs: string[];
  toggleFav: (id: string) => void;
  geo: GeoState;
  askGeo: () => void;
  distanceTo: (s: Space) => number | null;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const now = useNow();
  const hours = useSchedules();
  const [stored, setStored] = useStored<Profile | null>('nook.profile', null);
  const [favs, setFavs] = useStored<string[]>('nook.favs', []);
  const [geo, askGeo] = useGeo();

  const value = useMemo<AppState>(() => {
    const cache = new Map<string, Status>();
    const p = dublinDateParts(now);
    const today = ymd(p.y, p.m, p.d);
    return {
      now,
      today,
      day: dayInfo(today),
      hours,
      statusOf: (s) => {
        let st = cache.get(s.id);
        if (!st) {
          st = computeStatus(s.hours, hours.schedules, now);
          cache.set(s.id, st);
        }
        return st;
      },
      profile: stored ?? { who: 'ug', ds: false },
      profileSet: !!stored,
      setProfile: (p) => setStored(p),
      favs: favs.filter((id) => SPACES.some((s) => s.id === id)),
      toggleFav: (id) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
      geo,
      askGeo,
      distanceTo: (s) => (geo.status === 'ok' && geo.pos ? distanceM(geo.pos, coordsOf(s)) : null),
    };
  }, [now, hours, stored, setStored, favs, setFavs, geo, askGeo]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}
