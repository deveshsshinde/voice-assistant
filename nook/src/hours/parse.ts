/**
 * Parser for the official opening-hours pages of the Library of Trinity College Dublin
 * (https://www.tcd.ie/library/opening-hours/...).
 *
 * Pure TypeScript with no DOM dependency so the same code runs in the browser,
 * in the Vercel serverless function (api/hours.ts), in the snapshot script and in tests.
 */

/** [startMinute, endMinute] measured from local midnight. end may exceed 1440 for overnight ranges. */
export type Interval = [number, number];

export interface Period {
  /** Heading as printed on the library page, e.g. "Opening hours from Monday 26 October until Sunday 20 December". */
  label: string;
  /** Inclusive local date (YYYY-MM-DD) or null when open-ended ("until further notice"). */
  from: string | null;
  to: string | null;
  /** Seven entries, Monday first. An empty array means closed that day. */
  days: Interval[][];
  /** Raw cell text per day (Monday first), kept for display, e.g. "09:00–22:00", "24 hours", "By Appointment Only". */
  raw: string[];
}

export interface Closure {
  /** Local date-time "YYYY-MM-DDTHH:MM" when the closure starts. */
  from: string;
  /** Local date-time "YYYY-MM-DDTHH:MM" when the space re-opens. */
  to: string;
  label: string;
}

export interface LibrarySchedule {
  key: string;
  url: string;
  /** ISO timestamp of when the page was fetched. */
  fetchedAt: string;
  /** "Updated 12 November 2026" footer of the page, if present. */
  pageUpdated: string | null;
  periods: Period[];
  closures: Closure[];
  footnotes: string[];
  /** Visible "urgent notice"-style banners on the page (e.g. an unexpected closure). */
  notices?: string[];
  /** "Last admission to the Library is 15 minutes before the Library closes" → 15. */
  lastAdmissionMins?: number;
}

export interface YMD {
  y: number;
  m: number;
  d: number;
}

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function decodeEntities(s: string): string {
  return s
    .replace(/&ndash;|&#8211;|&#x2013;/gi, '–')
    .replace(/&mdash;|&#8212;/gi, '—')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&rsquo;|&#8217;/gi, '’')
    .replace(/&lsquo;|&#8216;/gi, '‘')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/gi, '&');
}

function textOf(html: string): string {
  return decodeEntities(html.replace(/<sup[\s\S]*?<\/sup>/gi, '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Parse one table cell such as "09:00–22:00", "10:00–12:30, 13:30–19:45", "24 hours", "Closed". */
export function parseCell(cell: string): Interval[] {
  const t = cell.toLowerCase();
  if (/24\s*hours|24\s*hrs|24\/7/.test(t)) return [[0, 1440]];
  const out: Interval[] = [];
  const re = /(\d{1,2}[:.]\d{2})\s*[–—-]\s*(\d{1,2}[:.]\d{2})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cell))) {
    const a = toMinutes(m[1].replace('.', ':'));
    let b = toMinutes(m[2].replace('.', ':'));
    if (b <= a) b += 1440; // overnight range
    out.push([a, b]);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Day of week (0 = Sunday) of a calendar date, independent of the host time zone. */
export function weekdayOf(y: number, m: number, d: number): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function dayNumber(y: number, m: number, d: number): number {
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Resolve a year-less date such as "Monday 26 October" against a reference date.
 * The weekday (when given) disambiguates the year; otherwise the candidate
 * closest to the reference date wins.
 */
export function resolveDate(
  day: number,
  monthName: string,
  weekdayName: string | null,
  ref: YMD,
  notBefore?: string,
): string | null {
  const month = MONTHS.indexOf(monthName.toLowerCase()) + 1;
  if (!month || day < 1 || day > 31) return null;
  const refDay = dayNumber(ref.y, ref.m, ref.d);
  let candidates = [ref.y - 1, ref.y, ref.y + 1].map((y) => ({ y, iso: ymd(y, month, day) }));
  if (notBefore) candidates = candidates.filter((c) => c.iso >= notBefore);
  if (weekdayName) {
    const wd = WEEKDAYS.indexOf(weekdayName.toLowerCase());
    const matching = candidates.filter((c) => weekdayOf(c.y, month, day) === wd);
    if (matching.length) candidates = matching;
  }
  if (!candidates.length) return null;
  candidates.sort(
    (a, b) => Math.abs(dayNumber(a.y, month, day) - refDay) - Math.abs(dayNumber(b.y, month, day) - refDay),
  );
  return candidates[0].iso;
}

const DATE_RE =
  '(?:(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(January|February|March|April|May|June|July|August|September|October|November|December)';

export function parsePeriodHeading(heading: string, ref: YMD): { from: string | null; to: string | null } {
  if (/until further notice/i.test(heading)) return { from: null, to: null };
  const range = new RegExp(`hours\\s+from\\s+${DATE_RE}\\s+(?:until|to)\\s+${DATE_RE}`, 'i').exec(heading);
  if (range) {
    const from = resolveDate(Number(range[2]), range[3], range[1] ?? null, ref);
    const to = from ? resolveDate(Number(range[5]), range[6], range[4] ?? null, ref, from) : null;
    return { from, to };
  }
  // "until further notice" or no recognisable dates: open-ended.
  return { from: null, to: null };
}

/** "Closed for the winter break from 16:00 on 23 December; re-opening from 9:30 on 4 January" */
export function parseClosures(text: string, ref: YMD): Closure[] {
  const out: Closure[] = [];
  const re = new RegExp(
    `closed[^.;]*?\\s+from\\s+(\\d{1,2}[:.]\\d{2})\\s+on\\s+${DATE_RE}\\s*[;,.]?\\s*re-?\\s?opening\\s+(?:from|at)\\s+(\\d{1,2}[:.]\\d{2})\\s+on\\s+${DATE_RE}`,
    'gi',
  );
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const fromDate = resolveDate(Number(m[3]), m[4], m[2] ?? null, ref);
    if (!fromDate) continue;
    const toDate = resolveDate(Number(m[7]), m[8], m[6] ?? null, ref, fromDate);
    if (!toDate) continue;
    const t1 = m[1].replace('.', ':').padStart(5, '0');
    const t2 = m[5].replace('.', ':').padStart(5, '0');
    out.push({ from: `${fromDate}T${t1}`, to: `${toDate}T${t2}`, label: m[0].trim() });
  }
  // "Closed from Thursday 24 December to Sunday 3 January inclusive" (whole days).
  const days = new RegExp(`closed\\s+from\\s+${DATE_RE}\\s+(?:to|until)\\s+${DATE_RE}(?:\\s+inclusive)?`, 'gi');
  while ((m = days.exec(text))) {
    const fromDate = resolveDate(Number(m[2]), m[3], m[1] ?? null, ref);
    if (!fromDate) continue;
    const toDate = resolveDate(Number(m[5]), m[6], m[4] ?? null, ref, fromDate);
    if (!toDate) continue;
    const [y, mo, d] = toDate.split('-').map(Number);
    const after = new Date(Date.UTC(y, mo - 1, d + 1));
    const reopen = ymd(after.getUTCFullYear(), after.getUTCMonth() + 1, after.getUTCDate());
    out.push({ from: `${fromDate}T00:00`, to: `${reopen}T00:00`, label: m[0].trim() });
  }
  return out;
}

/** Parse a full library opening-hours page. */
export function parseLibraryPage(html: string, key: string, url: string, fetchedAt: Date, refDate?: YMD): LibrarySchedule {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const ref = refDate ?? dublinDateParts(fetchedAt);
  const periods: Period[] = [];
  const closures: Closure[] = [];

  const tableRe = /<table[^>]*class="[^"]*opening-table[^"]*"[^>]*>([\s\S]*?)<\/table>/gi;
  let prevEnd = 0;
  let m: RegExpExecArray | null;
  while ((m = tableRe.exec(clean))) {
    const before = clean.slice(prevEnd, m.index);
    prevEnd = m.index + m[0].length;
    // Heading is the last <h2>/<h3>/<h4> before the table, falling back to the preceding text.
    const heads = [...before.matchAll(/<h[234][^>]*>([\s\S]*?)<\/h[234]>/gi)];
    const heading = heads.length ? textOf(heads[heads.length - 1][1]) : textOf(before).slice(-200);
    if (!/opening hours/i.test(heading)) continue;

    const rows = [...m[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
    const hoursRow = rows.find((r) => /<th[^>]*scope="row"[^>]*>\s*Opening Hours\s*<\/th>/i.test(r[1]));
    if (!hoursRow) continue;
    const cells = [...hoursRow[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => textOf(c[1]));
    if (cells.length !== 7) continue;

    const { from, to } = parsePeriodHeading(heading, ref);
    periods.push({ label: heading, from, to, days: cells.map(parseCell), raw: cells });
    for (const c of parseClosures(heading, ref)) closures.push(c);
  }

  // Closures announced elsewhere on the page (summary paragraphs).
  const bodyText = textOf(clean);
  for (const c of parseClosures(bodyText, ref)) {
    if (!closures.some((x) => x.from === c.from && x.to === c.to)) closures.push(c);
  }

  const footnotes = [...clean.matchAll(/<li[^>]*class="openinghours-footnote"[^>]*>([\s\S]*?)<\/li>/gi)].map((f) =>
    textOf(f[1].replace(/<span class="openinghours-footnote-marker">[\s\S]*?<\/span>/i, '')),
  );
  const upd = /Updated\s+(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})/.exec(bodyText);
  const lastAdm = /Last admission[^.]{0,60}?(\d{1,3})\s*min(?:ute)?s?\s+before/i.exec(bodyText);

  // Hero banners the Library uses for urgent notices, e.g. "Kinsella Hall … will remain closed …".
  const notices: string[] = [];
  for (const sec of clean.matchAll(/<section[^>]*class="[^"]*section-hero[^"]*"[^>]*>([\s\S]*?)<\/section>/gi)) {
    const title = textOf(/<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(sec[1])?.[1] ?? '');
    const summary = textOf(/class="section--summary"[^>]*>([\s\S]*?)<\/div>/i.exec(sec[1])?.[1] ?? '');
    if (summary && (/notice|alert|closure|update/i.test(title) || /\bclos(ed|ure|ing)\b|reopen|re-open/i.test(summary))) {
      notices.push(summary);
    }
  }

  return {
    key,
    url,
    fetchedAt: fetchedAt.toISOString(),
    pageUpdated: upd ? upd[1] : null,
    periods,
    closures,
    footnotes,
    notices,
    ...(lastAdm ? { lastAdmissionMins: Number(lastAdm[1]) } : {}),
  };
}

/** Calendar date and wall-clock time in Europe/Dublin for an instant. */
export function dublinDateParts(d: Date): { y: number; m: number; d: number; hh: number; mm: number; dow: number } {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Dublin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(d)) parts[p.type] = p.value;
  const y = Number(parts.year);
  const m = Number(parts.month);
  const day = Number(parts.day);
  return { y, m, d: day, hh: Number(parts.hour) % 24, mm: Number(parts.minute), dow: weekdayOf(y, m, day) };
}

export const LIBRARY_PAGES: Record<string, { name: string; url: string }> = {
  complex: {
    name: 'Library Complex (Eavan Boland, Lecky, Ussher)',
    url: 'https://www.tcd.ie/library/opening-hours/berkeley-lecky-ussher/',
  },
  hamilton: { name: 'Hamilton Library', url: 'https://www.tcd.ie/library/opening-hours/hamilton/' },
  stearne: {
    name: 'John Stearne Medical Library',
    url: 'https://www.tcd.ie/library/opening-hours/john-stearne-medical/',
  },
  kinsella: { name: 'Kinsella Hall', url: 'https://www.tcd.ie/library/opening-hours/kinsella-hall/' },
  reading1937: { name: '1937 Postgraduate Reading Room', url: 'https://www.tcd.ie/library/opening-hours/1937/' },
  maplibrary: { name: 'Glucksman Map Library', url: 'https://www.tcd.ie/library/opening-hours/map-library/' },
};
