import { useEffect, useState } from 'react';
import snapshot from './snapshot.json';
import type { LibrarySchedule } from './parse';

export type HoursSource = 'snapshot' | 'live';

export interface ScheduleState {
  schedules: Record<string, LibrarySchedule>;
  source: HoursSource;
  /** When the live data was fetched (or the snapshot was made). */
  fetchedAt: string;
}

const SNAP = snapshot as unknown as Record<string, LibrarySchedule>;
const snapTime = Object.values(SNAP)
  .map((s) => s.fetchedAt)
  .sort()
  .at(-1)!;

const isValid = (s: unknown): s is LibrarySchedule =>
  !!s && typeof s === 'object' && Array.isArray((s as LibrarySchedule).periods) && (s as LibrarySchedule).periods.length > 0;

/** Bundled snapshot immediately, replaced per library by live data from /api/hours when available. */
export function useSchedules(): ScheduleState {
  const [state, setState] = useState<ScheduleState>({ schedules: SNAP, source: 'snapshot', fetchedAt: snapTime });
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    fetch('/api/hours', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: { fetchedAt: string; schedules: Record<string, unknown> }) => {
        const merged = { ...SNAP };
        let any = false;
        for (const [k, v] of Object.entries(body.schedules ?? {})) {
          if (isValid(v)) {
            merged[k] = v;
            any = true;
          }
        }
        if (any) setState({ schedules: merged, source: 'live', fetchedAt: body.fetchedAt });
      })
      .catch(() => {
        /* Offline, static hosting or tcd.ie unreachable: keep the snapshot. */
      })
      .finally(() => clearTimeout(timer));
    return () => ctrl.abort();
  }, []);
  return state;
}
