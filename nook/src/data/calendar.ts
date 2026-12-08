/**
 * Trinity's academic calendar and Irish public holidays.
 *
 * College closures and assessment sessions are copied from Trinity's official
 * "Academic Year Structure 2026/27":
 * https://www.tcd.ie/media/tcd/calendar/academic-year-structure/2026-27/academic-year-structure.pdf
 * Public holidays follow the rules in the Organisation of Working Time Act, 1997 (as amended).
 */
import { ymd } from '../hours/parse';

export const CALENDAR_SOURCE = {
  label: 'Trinity academic year structure 2026/27',
  url: 'https://www.tcd.ie/media/tcd/calendar/academic-year-structure/2026-27/academic-year-structure.pdf',
};

export interface DateRange {
  from: string; // YYYY-MM-DD inclusive
  to: string; // YYYY-MM-DD inclusive
  label: string;
}

/** Days when the whole College is closed. */
export const COLLEGE_CLOSED: DateRange[] = [
  { from: '2026-12-24', to: '2027-01-03', label: 'Christmas period: College closed' },
];

/** Formal assessment (exam) sessions. */
export const ASSESSMENT: DateRange[] = [
  { from: '2026-12-10', to: '2026-12-22', label: 'Semester 1 exams' },
  { from: '2027-04-19', to: '2027-04-30', label: 'Semester 2 exams' },
];

/** Easter Sunday (anonymous Gregorian algorithm). Returns [month, day]. */
export function easterSunday(y: number): [number, number] {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

const dow = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

/** n-th (1-based) Monday of a month, or the last one when n = -1. */
function monday(y: number, m: number, n: number): number {
  if (n > 0) {
    const first = dow(y, m, 1);
    return 1 + ((8 - first) % 7) + (n - 1) * 7;
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - ((dow(y, m, last) + 6) % 7);
}

/** Irish public holidays for a year, keyed by YYYY-MM-DD. */
export function publicHolidays(y: number): Map<string, string> {
  const out = new Map<string, string>();
  const add = (m: number, d: number, name: string) => out.set(ymd(y, m, d), name);
  add(1, 1, 'New Year’s Day');
  // St Brigid's Day: the first Monday in February, or 1 February when that is a Friday.
  if (dow(y, 2, 1) === 5) add(2, 1, 'St Brigid’s Day');
  else add(2, monday(y, 2, 1), 'St Brigid’s Day');
  add(3, 17, 'St Patrick’s Day');
  const [em, ed] = easterSunday(y);
  const easterMon = new Date(Date.UTC(y, em - 1, ed + 1));
  add(easterMon.getUTCMonth() + 1, easterMon.getUTCDate(), 'Easter Monday');
  add(5, monday(y, 5, 1), 'May bank holiday');
  add(6, monday(y, 6, 1), 'June bank holiday');
  add(8, monday(y, 8, 1), 'August bank holiday');
  add(10, monday(y, 10, -1), 'October bank holiday');
  add(12, 25, 'Christmas Day');
  add(12, 26, 'St Stephen’s Day');
  return out;
}

const holidayCache = new Map<number, Map<string, string>>();

export interface DayInfo {
  /** The College is closed all day. */
  closed?: DateRange;
  /** Name of the public holiday, if any. */
  holiday?: string;
  /** Exam session in progress. */
  exams?: DateRange;
}

const inRange = (date: string, r: DateRange) => r.from <= date && date <= r.to;

export function dayInfo(date: string): DayInfo {
  const y = Number(date.slice(0, 4));
  let hol = holidayCache.get(y);
  if (!hol) {
    hol = publicHolidays(y);
    holidayCache.set(y, hol);
  }
  return {
    closed: COLLEGE_CLOSED.find((r) => inRange(date, r)),
    holiday: hol.get(date),
    exams: ASSESSMENT.find((r) => inRange(date, r)),
  };
}

/** The first day after a closure, e.g. "2027-01-04". */
export function dayAfter(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
