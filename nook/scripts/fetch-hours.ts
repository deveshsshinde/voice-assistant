/**
 * Fetches the official Library opening-hours pages and writes src/hours/snapshot.json.
 * The app ships this snapshot as an offline fallback; the live site refreshes it via /api/hours.
 *
 *   npm run fetch-hours
 */
import { writeFileSync } from 'node:fs';
import { LIBRARY_PAGES, parseLibraryPage, type LibrarySchedule } from '../src/hours/parse.ts';

const out: Record<string, LibrarySchedule> = {};
for (const [key, { url }] of Object.entries(LIBRARY_PAGES)) {
  const res = await fetch(url, { headers: { 'user-agent': 'nook-spacefinder/1.0 (student study-space guide)' } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  const sched = parseLibraryPage(await res.text(), key, url, new Date());
  if (!sched.periods.length) throw new Error(`No opening-hours tables parsed from ${url}`);
  out[key] = sched;
  console.log(`${key}: ${sched.periods.length} period(s), ${sched.closures.length} closure(s), page updated ${sched.pageUpdated}`);
}
writeFileSync(new URL('../src/hours/snapshot.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log('Wrote src/hours/snapshot.json');
