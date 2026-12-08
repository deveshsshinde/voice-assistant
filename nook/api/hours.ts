/**
 * GET /api/hours: live opening hours scraped from the official Library pages.
 * Cached at the edge for an hour; the client falls back to its bundled snapshot
 * for any library that fails here.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { LIBRARY_PAGES, parseLibraryPage, type LibrarySchedule } from '../src/hours/parse';

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const now = new Date();
  const results = await Promise.allSettled(
    Object.entries(LIBRARY_PAGES).map(async ([key, { url }]) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const r = await fetch(url, {
          signal: ctrl.signal,
          headers: { 'user-agent': 'nook-spacefinder/1.0 (student study-space guide)' },
        });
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
  const keys = Object.keys(LIBRARY_PAGES);
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') schedules[keys[i]] = r.value;
    else errors[keys[i]] = String(r.reason?.message ?? r.reason);
  });
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.status(Object.keys(schedules).length ? 200 : 502).json({ fetchedAt: now.toISOString(), schedules, errors });
}
