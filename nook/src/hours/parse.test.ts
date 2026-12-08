import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCell, parseLibraryPage, resolveDate, type LibrarySchedule } from './parse';
import { computeStatus, weekRows } from './status';

const fx = (name: string) => readFileSync(new URL(`./__fixtures__/${name}.html`, import.meta.url), 'utf8');
const fetched = new Date('2026-12-08T11:45:00Z');
const parse = (key: string) => parseLibraryPage(fx(key), key, `https://example/${key}`, fetched);

const schedules: Record<string, LibrarySchedule> = Object.fromEntries(
  ['complex', 'hamilton', 'kinsella', 'stearne', 'reading1937', 'maplibrary'].map((k) => [k, parse(k)]),
);
// Ireland is on UTC (GMT) in December, so these instants equal Dublin wall-clock time.
const at = (iso: string) => new Date(`${iso}Z`);

describe('parseCell', () => {
  it('handles ranges, split ranges, 24 hours and closed', () => {
    expect(parseCell('09:00–22:00')).toEqual([[540, 1320]]);
    expect(parseCell('10:00–12:30, 13:30–19:45')).toEqual([[600, 750], [810, 1185]]);
    expect(parseCell('24 hours')).toEqual([[0, 1440]]);
    expect(parseCell('Closed')).toEqual([]);
    expect(parseCell('By Appointment Only')).toEqual([]);
    expect(parseCell('22:00–02:00')).toEqual([[1320, 1560]]);
  });
});

describe('resolveDate', () => {
  it('uses the weekday to pick the year', () => {
    expect(resolveDate(26, 'October', 'Monday', { y: 2026, m: 12, d: 8 })).toBe('2026-10-26');
    expect(resolveDate(4, 'January', 'Monday', { y: 2026, m: 12, d: 8 })).toBe('2027-01-04');
  });
  it('picks the nearest year without a weekday, honouring notBefore', () => {
    expect(resolveDate(4, 'January', null, { y: 2026, m: 12, d: 8 }, '2026-12-23')).toBe('2027-01-04');
    expect(resolveDate(4, 'January', null, { y: 2027, m: 1, d: 2 })).toBe('2027-01-04');
  });
});

describe('parseLibraryPage on real tcd.ie pages (fetched 8 Dec 2026)', () => {
  it('reads the Library Complex periods and footnote', () => {
    const s = schedules.complex;
    expect(s.pageUpdated).toBe('12 November 2026');
    expect(s.periods.map((p) => [p.from, p.to])).toEqual([
      ['2026-10-26', '2026-12-20'],
      ['2026-12-21', '2026-12-27'],
    ]);
    expect(s.periods[0].raw).toEqual(['09:00–22:00', '09:00–22:00', '09:00–22:00', '09:00–22:00', '09:00–22:00', '09:30–17:00', '11:00–17:00']);
    expect(s.footnotes[0]).toMatch(/Ussher Library closes in the hour before/);
  });
  it('ignores commented-out notices', () => {
    expect(JSON.stringify(schedules.kinsella)).not.toMatch(/4th May/);
  });
  it('reads Kinsella Hall as open-ended 24h with a winter closure', () => {
    const s = schedules.kinsella;
    expect(s.periods).toHaveLength(1);
    expect(s.periods[0].from).toBeNull();
    expect(s.periods[0].days.every((d) => d[0][0] === 0 && d[0][1] === 1440)).toBe(true);
    expect(s.closures).toEqual([
      expect.objectContaining({ from: '2026-12-23T16:00', to: '2027-01-04T09:30' }),
    ]);
  });
  it('reads the Map Library as open-ended with a whole-day closure', () => {
    const s = schedules.maplibrary;
    expect(s.periods[0].from).toBeNull();
    expect(s.closures).toEqual([expect.objectContaining({ from: '2026-12-24T00:00', to: '2027-01-04T00:00' })]);
  });
  it('reads Hamilton extended weekend hours', () => {
    expect(schedules.hamilton.periods[0].raw[5]).toBe('09:30–23:00');
  });
});

describe('computeStatus', () => {
  const complex = { kind: 'library', key: 'complex' } as const;
  it('open on a weekday afternoon', () => {
    const s = computeStatus(complex, schedules, at('2026-12-08T14:00'));
    expect(s.state).toBe('open');
    expect(s.label).toBe('Open until 22:00');
  });
  it('Ussher closes an hour before the complex', () => {
    const s = computeStatus({ ...complex, closeEarlyMins: 60 }, schedules, at('2026-12-08T14:00'));
    expect(s.label).toBe('Open until 21:00');
  });
  it('closing soon', () => {
    const s = computeStatus(complex, schedules, at('2026-12-08T21:30'));
    expect(s.closingSoon).toBe(true);
    expect(s.label).toBe('Closes in 30 min');
  });
  it('last entry: the Library stops admitting 15 minutes before closing', () => {
    expect(schedules.complex.lastAdmissionMins).toBe(15);
    expect(computeStatus(complex, schedules, at('2026-12-08T21:30')).detail).toMatch(/Last entry is 15 minutes before closing, at 21:45/);
    const s = computeStatus(complex, schedules, at('2026-12-08T21:50'));
    expect(s.state).toBe('open');
    expect(s.label).toBe('Last entry passed · closes 22:00');
    // Kinsella's page has no such rule.
    expect(schedules.kinsella.lastAdmissionMins).toBeUndefined();
  });
  it('closed at night, opens tomorrow', () => {
    const s = computeStatus(complex, schedules, at('2026-12-08T22:30'));
    expect(s.state).toBe('closed');
    expect(s.label).toBe('Closed · opens tomorrow 09:00');
  });
  it('Saturday evening opens Sunday 11:00', () => {
    const s = computeStatus(complex, schedules, at('2026-12-12T18:00'));
    expect(s.label).toBe('Closed · opens tomorrow 11:00');
  });
  it('Hamilton is open late on Saturday', () => {
    const s = computeStatus({ kind: 'library', key: 'hamilton' }, schedules, at('2026-12-12T22:30'));
    expect(s.label).toBe('Closes in 30 min');
  });
  it('Kinsella is open 24 hours in term', () => {
    const s = computeStatus({ kind: 'library', key: 'kinsella' }, schedules, at('2026-12-08T03:00'));
    expect(s.state).toBe('open');
  });
  it('Kinsella closes for the winter break', () => {
    const k = { kind: 'library', key: 'kinsella' } as const;
    expect(computeStatus(k, schedules, at('2026-12-23T15:00')).label).toBe('Open until 16:00');
    const s = computeStatus(k, schedules, at('2026-12-25T12:00'));
    expect(s.state).toBe('closed');
    expect(s.label).toBe('Closed · reopens Mon 4 Jan 09:30');
  });
  it('unknown once the published schedule runs out', () => {
    const s = computeStatus(complex, schedules, at('2027-01-12T12:00'));
    expect(s.state).toBe('unknown');
  });
  it('closed during the official College closure even without published hours', () => {
    const s = computeStatus(complex, schedules, at('2026-12-29T12:00'));
    expect(s.state).toBe('closed');
    expect(s.label).toBe('Closed · College reopens Mon');
  });
  it('listed weekly hours give way to the College closure and public holidays', () => {
    const spec = { kind: 'weekly', week: Array(7).fill([[480, 1320]]), sourceLabel: 'x', sourceUrl: 'x' } as const;
    const xmas = computeStatus(spec as never, {}, at('2026-12-24T12:00'));
    expect(xmas.state).toBe('closed');
    expect(xmas.label).toBe('Closed · College reopens Mon 4 Jan');
    // 23 Dec: last open day before the closure, so it closes at 22:00 and the next opening is beyond the horizon.
    expect(computeStatus(spec as never, {}, at('2026-12-23T23:00')).label).toBe('Closed');
    const patricks = computeStatus(spec as never, {}, at('2027-03-17T12:00'));
    expect(patricks.state).toBe('unknown');
    expect(patricks.label).toBe('Bank holiday · hours vary');
    expect(computeStatus(spec as never, {}, at('2027-03-18T12:00')).label).toBe('Open until 22:00');
  });
  it('weekly hours spec', () => {
    const spec = { kind: 'weekly', week: [[[480, 1320]], [], [], [], [], [], []], sourceLabel: 'x', sourceUrl: 'x' } as const;
    // 7 Dec 2026 is a Monday.
    expect(computeStatus(spec as never, {}, at('2026-12-07T09:00')).label).toBe('Open until 22:00');
    expect(computeStatus(spec as never, {}, at('2026-12-08T09:00')).label).toBe('Closed · opens Mon 08:00');
  });
});

describe('weekRows', () => {
  it('shows a week of hours starting today', () => {
    const rows = weekRows({ kind: 'library', key: 'complex' }, schedules, at('2026-12-08T10:00'));
    expect(rows[0]).toMatchObject({ label: 'Today', text: '09:00–22:00', isToday: true });
    expect(rows[4]).toMatchObject({ label: 'Sat 12 Dec', text: '09:30–17:00' });
  });
  it('annotates break closures', () => {
    const rows = weekRows({ kind: 'library', key: 'kinsella' }, schedules, at('2026-12-22T10:00'));
    expect(rows[1].note).toBe('Closes for the break at 16:00');
    expect(rows[2].text).toBe('Closed');
  });
});

describe('midnight wording', () => {
  it('says "until midnight" rather than "00:00 tomorrow"', () => {
    const spec = { kind: 'weekly', week: Array.from({ length: 7 }, () => [[420, 1440]]), sourceLabel: 'x', sourceUrl: 'x' } as const;
    expect(computeStatus(spec as never, {}, at('2026-12-08T15:00')).label).toBe('Open until midnight');
  });
});

describe('urgent notices', () => {
  it('finds none on the current pages (the old notices are commented out)', () => {
    const html = readFileSync(new URL('./__fixtures__/reading1937.html', import.meta.url), 'utf8');
    expect(parseLibraryPage(html, 'reading1937', 'u', new Date('2026-12-08T12:00:00Z')).notices).toEqual([]);
  });
  it('picks up a notice once the Library un-comments it', () => {
    const html = readFileSync(new URL('./__fixtures__/reading1937.html', import.meta.url), 'utf8');
    // Remove the comment markers around the real "Urgent notice" section.
    const live = html.replace(/<!--(\s*<section class="section-hero[\s\S]*?<\/section>[\s\S]*?)!-->/, '$1');
    const sched = parseLibraryPage(live, 'reading1937', 'u', new Date('2026-12-08T12:00:00Z'));
    expect(sched.notices).toHaveLength(1);
    expect(sched.notices![0]).toMatch(/^Kinsella Hall and the 1937 Reading Room will remain closed/);
    // Hours are still parsed as normal.
    expect(sched.periods.length).toBeGreaterThan(0);
  });
});
