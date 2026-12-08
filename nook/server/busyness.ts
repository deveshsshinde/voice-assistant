/**
 * Crowd-sourced "how busy is it?" reports. Trinity publishes no live occupancy for study spaces, so
 * students tell each other: each report is one of four levels, and recent reports count more.
 */

export const LEVELS = ['quiet', 'some', 'busy', 'full'] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_LABEL: Record<Level, string> = {
  quiet: 'Plenty of seats',
  some: 'Some seats free',
  busy: 'Busy, a few seats',
  full: 'Full',
};

/** A stored report. Short keys keep the shared document small. */
export interface Report {
  /** Space id. */
  s: string;
  /** Level index into LEVELS. */
  l: number;
  /** When it was made (epoch ms). */
  t: number;
  /** Salted hash of the reporter's IP, for rate limiting only. */
  c: string;
}

export interface BusynessSummary {
  level: Level;
  label: string;
  /** Weighted average on a 0 (quiet) to 3 (full) scale, one decimal. */
  score: number;
  /** Reports counted (from the last 90 minutes). */
  reports: number;
  lastReportAt: string;
  /** Minutes since the newest report. */
  minutesAgo: number;
}

export const WINDOW_MS = 90 * 60 * 1000;
/** A report loses half its weight every 30 minutes. */
const HALF_LIFE_MS = 30 * 60 * 1000;
/** Reports older than this are deleted from storage. */
export const KEEP_MS = 3 * 60 * 60 * 1000;
export const MAX_STORED = 3000;

/** Rate limits per reporter. */
export const SAME_SPACE_GAP_MS = 10 * 60 * 1000;
export const PER_HOUR_LIMIT = 6;

export function summarise(reports: Report[], spaceId: string, now: number): BusynessSummary | null {
  let wSum = 0;
  let lSum = 0;
  let n = 0;
  let latest = 0;
  for (const r of reports) {
    if (r.s !== spaceId) continue;
    const age = now - r.t;
    if (age < 0 || age > WINDOW_MS) continue;
    const w = 0.5 ** (age / HALF_LIFE_MS);
    wSum += w;
    lSum += w * r.l;
    n++;
    latest = Math.max(latest, r.t);
  }
  if (!n) return null;
  const score = lSum / wSum;
  const level = LEVELS[Math.min(3, Math.max(0, Math.round(score)))];
  return {
    level,
    label: LEVEL_LABEL[level],
    score: Math.round(score * 10) / 10,
    reports: n,
    lastReportAt: new Date(latest).toISOString(),
    minutesAgo: Math.max(0, Math.floor((now - latest) / 60000)),
  };
}

export function summariseAll(reports: Report[], spaceIds: string[], now: number): Record<string, BusynessSummary> {
  const out: Record<string, BusynessSummary> = {};
  for (const id of spaceIds) {
    const s = summarise(reports, id, now);
    if (s) out[id] = s;
  }
  return out;
}

/** Drop old reports and cap the list, newest kept. */
export function prune(reports: Report[], now: number): Report[] {
  const kept = reports.filter((r) => now - r.t <= KEEP_MS && r.t <= now + 60_000);
  return kept.length > MAX_STORED ? kept.slice(kept.length - MAX_STORED) : kept;
}

/** Why a reporter may not add this report right now, or null if they may. Returns seconds to wait. */
export function rateLimit(reports: Report[], client: string, spaceId: string, now: number): { retryAfter: number; reason: string } | null {
  const mine = reports.filter((r) => r.c === client);
  const sameSpace = mine.filter((r) => r.s === spaceId && now - r.t < SAME_SPACE_GAP_MS);
  if (sameSpace.length) {
    const wait = Math.ceil((SAME_SPACE_GAP_MS - (now - Math.max(...sameSpace.map((r) => r.t)))) / 1000);
    return { retryAfter: wait, reason: 'You reported this space a few minutes ago. Thanks! You can update it again soon.' };
  }
  const lastHour = mine.filter((r) => now - r.t < 60 * 60 * 1000).sort((a, b) => a.t - b.t);
  if (lastHour.length >= PER_HOUR_LIMIT) {
    const wait = Math.ceil((60 * 60 * 1000 - (now - lastHour[0].t)) / 1000);
    return { retryAfter: wait, reason: 'That’s a lot of reports in an hour. Please try again a little later.' };
  }
  return null;
}
