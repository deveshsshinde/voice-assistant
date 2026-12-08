import { useCallback, useEffect, useState } from 'react';

/** Current time, refreshed every 30 seconds. `?now=2026-12-08T21:30` overrides it for demos and tests. */
export function useNow(): Date {
  const override = (() => {
    const m = /[?&]now=([^&#]+)/.exec(window.location.search);
    if (!m) return null;
    const d = new Date(decodeURIComponent(m[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  })();
  const [now, setNow] = useState(() => override ?? new Date());
  useEffect(() => {
    if (override) return;
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, [override]);
  return now;
}

export function useStored<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [val, setVal] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      setVal((prev) => {
        const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* private mode */
        }
        return next;
      });
    },
    [key],
  );
  return [val, set];
}

/** Minimal hash router: "#/space/kinsella-hall" -> ["space", "kinsella-hall"]. */
export function useRoute(): [string[], (path: string) => void] {
  const parse = () =>
    window.location.hash
      .replace(/^#\/?/, '')
      .split('/')
      .filter(Boolean)
      .map(decodeURIComponent);
  const [parts, setParts] = useState(parse);
  useEffect(() => {
    const on = () => setParts(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((path: string) => {
    window.location.hash = path.startsWith('#') ? path : `#/${path.replace(/^\//, '')}`;
  }, []);
  return [parts, go];
}

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

export type GeoState = { status: 'idle' | 'asking' | 'ok' | 'denied' | 'far'; pos?: [number, number] };

/** Browser geolocation, only when the user asks for it. */
export function useGeo(): [GeoState, () => void] {
  const [g, setG] = useState<GeoState>({ status: 'idle' });
  const ask = useCallback(() => {
    if (!('geolocation' in navigator)) return setG({ status: 'denied' });
    setG({ status: 'asking' });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos: [number, number] = [p.coords.latitude, p.coords.longitude];
        // More than ~5 km from Front Square: distances would be meaningless.
        const far = Math.abs(pos[0] - 53.3438) > 0.05 || Math.abs(pos[1] + 6.2546) > 0.08;
        setG({ status: far ? 'far' : 'ok', pos });
      },
      () => setG({ status: 'denied' }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, []);
  return [g, ask];
}
