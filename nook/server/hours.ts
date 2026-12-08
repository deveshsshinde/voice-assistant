/**
 * Live Library opening hours, read from the official tcd.ie pages and kept in memory for 30 minutes.
 * If a page can't be read, that library falls back to the snapshot bundled with the app, so every
 * status the API returns is based on real published hours.
 */
import { LIBRARY_PAGES, parseLibraryPage, type LibrarySchedule } from '../src/hours/parse';
import snapshot from '../src/hours/snapshot.json';

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export interface HoursResult {
  fetchedAt: string;
  schedules: Record<string, LibrarySchedule>;
  /** Libraries whose live page failed this time, with the reason. */
  errors: Record<string, string>;
}

export interface MergedHours {
  schedules: Record<string, LibrarySchedule>;
  source: 'live' | 'snapshot' | 'mixed';
  fetchedAt: string;
}

const SNAPSHOT = snapshot as unknown as Record<string, LibrarySchedule>;
const TTL_MS = 30 * 60 * 1000;
const UA = 'nook-spacefinder/2.0 (student study-space guide; +https://nook-tcd.vercel.app/about)';

/** Fetch and parse every Library page. Never throws: failures are reported per library. */
export async function fetchLibraryHours(fetcher: Fetcher, now = new Date()): Promise<HoursResult> {
  const keys = Object.keys(LIBRARY_PAGES);
  const results = await Promise.allSettled(
    keys.map(async (key) => {
      const { url } = LIBRARY_PAGES[key];
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const r = await fetcher(url, { signal: ctrl.signal, headers: { 'user-agent': UA } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const sched = parseLibraryPage(await r.text(), key, url, now);
        if (!sched.periods.length) throw new Error('no hours tables found');
        return sched;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  const schedules: Record<string, LibrarySchedule> = {};
  const errors: Record<string, string> = {};
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') schedules[keys[i]] = r.value;
    else errors[keys[i]] = String((r.reason as Error)?.message ?? r.reason);
  });
  return { fetchedAt: now.toISOString(), schedules, errors };
}

/** In-memory cache around fetchLibraryHours, shared by every request this instance serves. */
export class HoursCache {
  private value: HoursResult | null = null;
  private at = 0;
  private inflight: Promise<HoursResult> | null = null;

  constructor(
    private readonly fetcher: Fetcher,
    private readonly ttlMs = TTL_MS,
  ) {}

  async live(now = new Date()): Promise<HoursResult> {
    if (this.value && now.getTime() - this.at < this.ttlMs) return this.value;
    if (!this.inflight) {
      this.inflight = fetchLibraryHours(this.fetcher, now)
        .then((v) => {
          // Keep a previous good result for libraries that failed this time.
          if (this.value) for (const k of Object.keys(v.errors)) if (this.value.schedules[k]) v.schedules[k] = this.value.schedules[k];
          this.value = v;
          this.at = now.getTime();
          return v;
        })
        .finally(() => {
          this.inflight = null;
        });
    }
    return this.inflight;
  }

  /** Live hours where available, the bundled snapshot elsewhere. */
  async merged(now = new Date()): Promise<MergedHours> {
    const live = await this.live(now);
    const liveKeys = Object.keys(live.schedules);
    const schedules = { ...SNAPSHOT, ...live.schedules };
    const source = liveKeys.length === 0 ? 'snapshot' : liveKeys.length === Object.keys(LIBRARY_PAGES).length ? 'live' : 'mixed';
    return { schedules, source, fetchedAt: live.fetchedAt };
  }
}
