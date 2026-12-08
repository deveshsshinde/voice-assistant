import { dayAfter, dayInfo } from '../data/calendar';
import { dublinDateParts, ymd, type Interval, type LibrarySchedule, type Period } from './parse';

/** How a space's opening hours are known. */
export type HoursSpec =
  | {
      /** Live from an official Library opening-hours page. */
      kind: 'library';
      key: string;
      /** Minutes to subtract from each closing time, e.g. the Ussher closes "in the hour before" the complex. */
      closeEarlyMins?: number;
      note?: string;
    }
  | {
      /** Fixed weekly hours from another published source (e.g. Trinity's campus map database). */
      kind: 'weekly';
      /** Seven entries, Monday first. */
      week: Interval[][];
      sourceLabel: string;
      sourceUrl: string;
      note?: string;
      /** Published one-off days (YYYY-MM-DD → "10:00-17:30", "closed", or several ranges joined by commas). */
      exceptions?: Record<string, string>;
      /**
       * The venue publishes its own holiday hours, so Trinity's College closure days don't override
       * the weekly hours (e.g. the Sport Centre opens on some days while the College is closed).
       */
      ownHolidayHours?: boolean;
    }
  | { kind: 'unknown'; note: string };

export type Confidence = 'official' | 'listed' | 'none';

export interface Status {
  state: 'open' | 'closed' | 'unknown';
  confidence: Confidence;
  /** Short label for a pill, e.g. "Open until 22:00". */
  label: string;
  /** Longer explanation. */
  detail: string;
  minutesLeft?: number;
  minutesUntilOpen?: number;
  closingSoon?: boolean;
  /** Still open, but past the last-admission time: only people already inside can stay. */
  noEntry?: boolean;
  /** Absolute Dublin wall-clock minute of the current interval end / next opening. */
  closesAt?: number;
  opensAt?: number;
}

export interface DayRow {
  date: string;
  /** e.g. "Today", "Tomorrow", "Wed 10 Dec". */
  label: string;
  /** Human text, e.g. "09:00–22:00", "Open 24 hours", "Closed", "Not yet published". */
  text: string;
  isToday: boolean;
  note?: string;
}

/** Minutes since epoch of a Dublin wall-clock moment (treating the wall clock as if it were UTC). */
export function absMinute(y: number, m: number, d: number, minuteOfDay = 0): number {
  return Date.UTC(y, m - 1, d) / 60000 + minuteOfDay;
}

export function nowAbs(now: Date): number {
  const p = dublinDateParts(now);
  return absMinute(p.y, p.m, p.d, p.hh * 60 + p.mm);
}

function addDays(y: number, m: number, d: number, n: number) {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

function parseLocal(s: string): number {
  const [date, time = '00:00'] = s.split('T');
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return absMinute(y, m, d, hh * 60 + mm);
}

export function fmtTime(minuteOfDay: number): string {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Monday-first index (0..6) for a JS weekday (0 = Sunday). */
const monFirst = (dow: number) => (dow + 6) % 7;

/** Pick the period that covers a date. Dated periods win over open-ended ones. */
export function periodFor(periods: Period[], date: string): Period | null {
  const dated = periods.find((p) => p.from && p.to && p.from <= date && date <= p.to);
  if (dated) return dated;
  return periods.find((p) => !p.from && !p.to) ?? null;
}

interface DayPlan {
  date: string;
  known: boolean;
  intervals: Interval[];
  raw?: string;
  /** Label of a College-wide closure covering this day. */
  collegeClosed?: { label: string; reopens: string };
  /** Name of a public holiday on this day. */
  holiday?: string;
}

function planDays(spec: HoursSpec, schedules: Record<string, LibrarySchedule | undefined>, start: { y: number; m: number; d: number }, count: number): DayPlan[] {
  const out: DayPlan[] = [];
  for (let i = 0; i < count; i++) {
    const c = addDays(start.y, start.m, start.d, i);
    const date = ymd(c.y, c.m, c.d);
    const wd = monFirst(new Date(Date.UTC(c.y, c.m - 1, c.d)).getUTCDay());
    const info = dayInfo(date);
    const collegeClosed = info.closed ? { label: info.closed.label, reopens: dayAfter(info.closed.to) } : undefined;
    const holiday = info.holiday;
    if (spec.kind === 'weekly') {
      const exc = spec.exceptions?.[date];
      if (exc !== undefined) {
        out.push({ date, known: true, intervals: /^closed$/i.test(exc.trim()) ? [] : parseRanges(exc), holiday });
        continue;
      }
      if (spec.ownHolidayHours) {
        out.push({ date, known: true, intervals: spec.week[wd] ?? [], holiday });
        continue;
      }
      // Trinity's listed building hours are term-time hours: they do not apply when the College is
      // closed, and may not apply on public holidays.
      if (collegeClosed) out.push({ date, known: true, intervals: [], collegeClosed, holiday });
      else if (holiday) out.push({ date, known: false, intervals: [], holiday });
      else out.push({ date, known: true, intervals: spec.week[wd] ?? [] });
      continue;
    }
    if (spec.kind === 'unknown') {
      out.push({ date, known: false, intervals: [], holiday });
      continue;
    }
    const sched = schedules[spec.key];
    const period = sched ? periodFor(sched.periods, date) : null;
    if (!period) {
      // No published Library hours, but the College is closed that day: the Library is too.
      if (collegeClosed) out.push({ date, known: true, intervals: [], collegeClosed, holiday });
      else out.push({ date, known: false, intervals: [], holiday });
      continue;
    }
    const early = spec.closeEarlyMins ?? 0;
    const intervals = period.days[wd]
      .map(([a, b]): Interval => (b < 1440 && early ? [a, b - early] : [a, b]))
      .filter(([a, b]) => b > a);
    out.push({ date, known: true, intervals, raw: period.raw[wd], holiday });
  }
  return out;
}

type Abs = [number, number];

function toAbsolute(plans: DayPlan[]): Abs[] {
  const all: Abs[] = [];
  for (const p of plans) {
    const [y, m, d] = p.date.split('-').map(Number);
    const base = absMinute(y, m, d);
    for (const [a, b] of p.intervals) all.push([base + a, base + b]);
  }
  all.sort((x, y) => x[0] - y[0]);
  const merged: Abs[] = [];
  for (const iv of all) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([...iv] as Abs);
  }
  return merged;
}

function subtract(intervals: Abs[], cuts: Abs[]): Abs[] {
  let cur = intervals;
  for (const [c0, c1] of cuts) {
    const next: Abs[] = [];
    for (const [a, b] of cur) {
      if (c1 <= a || c0 >= b) next.push([a, b]);
      else {
        if (c0 > a) next.push([a, c0]);
        if (c1 < b) next.push([c1, b]);
      }
    }
    cur = next;
  }
  return cur;
}

function relDay(target: number, nowA: number): string {
  const dayT = Math.floor(target / 1440);
  const dayN = Math.floor(nowA / 1440);
  const diff = dayT - dayN;
  const t = new Date(target * 60000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff < 7) return DOW_SHORT[t.getUTCDay()];
  return `${DOW_SHORT[t.getUTCDay()]} ${t.getUTCDate()} ${MON_SHORT[t.getUTCMonth()]}`;
}

function humanDuration(mins: number): string {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const HORIZON_DAYS = 9;

/** Compute the open/closed status of a space at a given instant. */
export function computeStatus(
  spec: HoursSpec,
  schedules: Record<string, LibrarySchedule | undefined>,
  now: Date,
): Status {
  const st = statusInner(spec, schedules, now);
  if (spec.kind === 'library' && st.state !== 'unknown') {
    const p = dublinDateParts(now);
    const hol = dayInfo(ymd(p.y, p.m, p.d)).holiday;
    if (hol) st.detail += ` Today is a public holiday (${hol}): check the Library website before you go.`;
  }
  return st;
}

function statusInner(
  spec: HoursSpec,
  schedules: Record<string, LibrarySchedule | undefined>,
  now: Date,
): Status {
  const confidence: Confidence = spec.kind === 'library' ? 'official' : spec.kind === 'weekly' ? 'listed' : 'none';
  if (spec.kind === 'unknown') {
    return { state: 'unknown', confidence, label: 'Hours not listed', detail: spec.note };
  }
  const p = dublinDateParts(now);
  const nowA = absMinute(p.y, p.m, p.d, p.hh * 60 + p.mm);
  const start = addDays(p.y, p.m, p.d, -1);
  const plans = planDays(spec, schedules, start, HORIZON_DAYS + 1);
  const todayPlan = plans[1];

  const cuts: Abs[] =
    spec.kind === 'library'
      ? (schedules[spec.key]?.closures ?? []).map((c): Abs => [parseLocal(c.from), parseLocal(c.to)])
      : [];
  const open = subtract(toAbsolute(plans), cuts);
  // The last known day's intervals end the horizon; anything beyond is unknown.
  const lastKnownEnd = (() => {
    let idx = -1;
    plans.forEach((pl, i) => {
      if (pl.known) idx = i;
    });
    if (idx < 0) return -Infinity;
    const [y, m, d] = plans[idx].date.split('-').map(Number);
    return absMinute(y, m, d, 1440);
  })();

  const current = open.find(([a, b]) => a <= nowA && nowA < b);
  if (current) {
    const minutesLeft = current[1] - nowA;
    const closingSoon = minutesLeft <= 45;
    const runsPastHorizon = current[1] >= lastKnownEnd;
    if (runsPastHorizon && minutesLeft > 3 * 1440) {
      return {
        state: 'open',
        confidence,
        label: 'Open 24 hours',
        detail: 'Open around the clock for the rest of the published schedule.',
        minutesLeft,
        closesAt: current[1],
      };
    }
    const lastAdm = spec.kind === 'library' ? schedules[spec.key]?.lastAdmissionMins : undefined;
    if (lastAdm && minutesLeft <= lastAdm) {
      return {
        state: 'open',
        confidence,
        label: `Last entry passed · closes ${fmtTime(current[1] % 1440)}`,
        detail: `Closes at ${fmtTime(current[1] % 1440)}. The Library stops admitting people ${lastAdm} minutes before closing, so you can only stay if you are already inside.`,
        minutesLeft,
        closingSoon: true,
        noEntry: true,
        closesAt: current[1],
      };
    }
    const atMidnight = current[1] % 1440 === 0;
    // "until midnight" belongs to the day that is ending, not the next one.
    const when = relDay(atMidnight ? current[1] - 1 : current[1], nowA);
    const clock = atMidnight ? 'midnight' : fmtTime(current[1] % 1440);
    const label = closingSoon
      ? `Closes in ${humanDuration(minutesLeft)}`
      : `Open until ${clock}${when === 'today' ? '' : ` ${when}`}`;
    return {
      state: 'open',
      confidence,
      label,
      detail:
        `Closes at ${clock} ${when} (${humanDuration(minutesLeft)} from now).` +
        (lastAdm ? ` Last entry is ${lastAdm} minutes before closing, at ${fmtTime((current[1] - lastAdm) % 1440)}.` : ''),
      minutesLeft,
      closingSoon,
      closesAt: current[1],
    };
  }

  if (spec.kind === 'library') {
    const closure = (schedules[spec.key]?.closures ?? []).find(
      (c) => parseLocal(c.from) <= nowA && nowA < parseLocal(c.to),
    );
    if (closure) {
      const reopen = parseLocal(closure.to);
      const when = relDay(reopen, nowA);
      return {
        state: 'closed',
        confidence,
        label: `Closed · reopens ${when} ${fmtTime(reopen % 1440)}`,
        detail: closure.label,
        minutesUntilOpen: reopen - nowA,
        opensAt: reopen,
      };
    }
  }

  if (todayPlan.collegeClosed) {
    const [ry, rm, rd] = todayPlan.collegeClosed.reopens.split('-').map(Number);
    const reopen = absMinute(ry, rm, rd);
    return {
      state: 'closed',
      confidence,
      label: `Closed · College reopens ${relDay(reopen, nowA)}`,
      detail: `${todayPlan.collegeClosed.label}. Trinity’s academic calendar lists the College as closed until ${relDay(reopen - 1, nowA)} inclusive.`,
      minutesUntilOpen: reopen - nowA,
    };
  }

  if (todayPlan.holiday && !todayPlan.known) {
    return {
      state: 'unknown',
      confidence,
      label: 'Bank holiday · hours vary',
      detail: `Today is a public holiday (${todayPlan.holiday}). The usual listed hours may not apply.`,
    };
  }

  if (!todayPlan.known && !open.some(([a]) => a > nowA)) {
    return {
      state: 'unknown',
      confidence,
      label: 'Hours not published',
      detail: 'The Library has not yet published opening hours for today. Check the official page.',
    };
  }

  const next = open.find(([a]) => a > nowA);
  if (next) {
    const mins = next[0] - nowA;
    const when = relDay(next[0], nowA);
    return {
      state: 'closed',
      confidence,
      label: `Closed · opens ${when === 'today' ? '' : `${when} `}${fmtTime(next[0] % 1440)}`.replace('  ', ' '),
      detail: `Opens at ${fmtTime(next[0] % 1440)} ${when} (in ${humanDuration(mins)}).`,
      minutesUntilOpen: mins,
      opensAt: next[0],
    };
  }
  return {
    state: 'closed',
    confidence,
    label: 'Closed',
    detail:
      lastKnownEnd < nowA + HORIZON_DAYS * 1440
        ? 'Closed, and the next opening hours have not been published yet.'
        : 'Closed for at least the next week.',
  };
}

/** Rows for a 7-day hours table starting today. */
export function weekRows(
  spec: HoursSpec,
  schedules: Record<string, LibrarySchedule | undefined>,
  now: Date,
): DayRow[] {
  const p = dublinDateParts(now);
  const plans = planDays(spec, schedules, { y: p.y, m: p.m, d: p.d }, 7);
  const closures = spec.kind === 'library' ? schedules[spec.key]?.closures ?? [] : [];
  return plans.map((pl, i) => {
    const [y, m, d] = pl.date.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${DOW_SHORT[dt.getUTCDay()]} ${d} ${MON_SHORT[m - 1]}`;
    let text: string;
    if (pl.collegeClosed) text = 'Closed';
    else if (!pl.known) text = pl.holiday ? 'May differ' : 'Not yet published';
    else if (pl.intervals.length === 0) text = pl.raw && !/closed/i.test(pl.raw) && pl.raw.trim() ? pl.raw : 'Closed';
    else if (pl.intervals.length === 1 && pl.intervals[0][0] === 0 && pl.intervals[0][1] >= 1440) text = 'Open 24 hours';
    else text = pl.intervals.map(([a, b]) => `${fmtTime(a)}–${fmtTime(b)}`).join(', ');
    const dayStart = absMinute(y, m, d);
    const hit = closures.find((c) => parseLocal(c.from) < dayStart + 1440 && parseLocal(c.to) > dayStart);
    let note: string | undefined;
    if (hit) {
      const cf = parseLocal(hit.from);
      const ct = parseLocal(hit.to);
      if (cf >= dayStart) note = `Closes for the break at ${fmtTime(cf - dayStart)}`;
      else if (ct < dayStart + 1440) note = `Re-opens at ${fmtTime(ct - dayStart)}`;
      else {
        note = 'Closed for the break';
        text = 'Closed';
      }
    }
    if (!note && pl.collegeClosed) note = 'College closed';
    if (pl.holiday) note = note ? `${note} · ${pl.holiday}` : `${pl.holiday} (public holiday)`;
    return { date: pl.date, label, text, isToday: i === 0, note };
  });
}

/** "09:00-13:00, 14:00-17:30" → minute intervals. "24:00" is allowed as an end time. */
export function parseRanges(s: string): Interval[] {
  return s.split(',').map((r) => {
    const [a, b] = r.trim().split('-');
    const [ah, am] = a.split(':').map(Number);
    const [bh, bm] = b.split(':').map(Number);
    return [ah * 60 + am, bh * 60 + bm] as Interval;
  });
}

/** Build a weekly spec helper: same hours for given weekdays (Monday = 0). */
export function week(spec: Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, string>>): Interval[][] {
  const out: Interval[][] = [];
  for (let i = 0 as 0 | 1 | 2 | 3 | 4 | 5 | 6; i < 7; i = (i + 1) as typeof i) {
    const s = spec[i];
    if (!s) out.push([]);
    else if (s === '24h') out.push([[0, 1440]]);
    else out.push(parseRanges(s));
    if (i === 6) break;
  }
  return out;
}
