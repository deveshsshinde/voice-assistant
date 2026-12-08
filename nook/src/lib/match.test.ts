import { describe, expect, it } from 'vitest';
import snapshot from '../hours/snapshot.json';
import type { LibrarySchedule } from '../hours/parse';
import { computeStatus } from '../hours/status';
import { SPACES, SPACE_BY_ID } from '../data/spaces';
import { GATES, gateState } from '../data/gates';
import subjects from '../data/subjects.json';
import { coordsOf, distanceM } from './geo';
import { applyFilters, canUse, EMPTY_FILTERS, rankQuiz, type Profile } from './match';

const schedules = snapshot as unknown as Record<string, LibrarySchedule>;
const ug: Profile = { who: 'ug', ds: false };
const pg: Profile = { who: 'pg', ds: false };
const at = (iso: string) => new Date(`${iso}Z`);
const statusAt = (iso: string) => (s: (typeof SPACES)[number]) => computeStatus(s.hours, schedules, at(iso));

describe('dataset integrity', () => {
  it('has unique ids and resolvable coordinates near Dublin', () => {
    const ids = new Set(SPACES.map((s) => s.id));
    expect(ids.size).toBe(SPACES.length);
    for (const s of SPACES) {
      const c = coordsOf(s);
      expect(distanceM(c, [53.3438, -6.2546]), s.id).toBeLessThan(4000);
    }
  });
  it('every space cites at least one https source on an official or Sense domain', () => {
    for (const s of SPACES) {
      expect(s.sources.length, s.id).toBeGreaterThan(0);
      for (const src of s.sources) expect(src.url, s.id).toMatch(/^https:\/\/(www\.)?tcd\.ie\//);
      if (s.senseMap) expect(s.senseMap).toMatch(/^https:\/\/tcdsensemap\.ie\//);
      if (s.bookable) expect(s.bookable.url).toMatch(/^https:\/\/tcd-ie\.libcal\.com\/reserve\//);
    }
  });
  it('every library-hours space refers to a parsed schedule', () => {
    for (const s of SPACES) if (s.hours.kind === 'library') expect(schedules[s.hours.key], s.id).toBeDefined();
  });
  it('weekly hours have seven days', () => {
    for (const s of SPACES) if (s.hours.kind === 'weekly') expect(s.hours.week, s.id).toHaveLength(7);
  });
  it('every subject maps to a known library', () => {
    for (const r of subjects) expect(['Ussher', 'Lecky', 'Boland', 'Hamilton', 'John Stearne']).toContain(r.library);
  });
});

describe('access', () => {
  it('hides postgrad and DS-only spaces from undergraduates', () => {
    expect(canUse(SPACE_BY_ID['reading-room-1937'], ug)).toBe(false);
    expect(canUse(SPACE_BY_ID['reading-room-1937'], pg)).toBe(true);
    expect(canUse(SPACE_BY_ID['ussher-atic'], pg)).toBe(false);
    expect(canUse(SPACE_BY_ID['ussher-atic'], { who: 'ug', ds: true })).toBe(true);
  });
});

describe('filters', () => {
  it('open now on a Tuesday afternoon includes the Library and excludes nothing that is closed', () => {
    const st = statusAt('2026-12-08T14:00');
    const open = SPACES.filter((s) => applyFilters(s, { ...EMPTY_FILTERS, openNow: true }, st(s)));
    expect(open.map((s) => s.id)).toContain('boland-reading-rooms');
    expect(open.every((s) => st(s).state === 'open')).toBe(true);
  });
  it('search is accent- and apostrophe-insensitive', () => {
    const st = statusAt('2026-12-08T14:00');
    const hits = SPACES.filter((s) => applyFilters(s, { ...EMPTY_FILTERS, q: 'oreilly' }, st(s)));
    expect(hits.map((s) => s.id)).toContain('oreilly-garden');
    const zon = SPACES.filter((s) => applyFilters(s, { ...EMPTY_FILTERS, q: 'zon mac leinn' }, st(s)));
    expect(zon.map((s) => s.id)).toContain('tbsi-zml');
  });
});

describe('quiz', () => {
  it('all-nighter for an undergraduate returns Kinsella Hall only', () => {
    const r = rankQuiz(SPACES, { task: 'focus', noise: 'silence', needs: [], when: 'allnight' }, statusAt('2026-12-08T23:30'), ug);
    expect(r.map((x) => x.space.id)).toEqual(['kinsella-hall']);
  });
  it('all-nighter for a postgraduate includes the 1937 Reading Room', () => {
    const r = rankQuiz(SPACES, { task: 'focus', noise: 'silence', needs: [], when: 'allnight' }, statusAt('2026-12-08T23:30'), pg);
    expect(r.map((x) => x.space.id).sort()).toEqual(['kinsella-hall', 'reading-room-1937']);
  });
  it('group work never suggests silent individual spaces', () => {
    const r = rankQuiz(SPACES, { task: 'group', noise: 'buzz', needs: [], when: 'now' }, statusAt('2026-12-08T14:00'), ug);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.space.group)).toBe(true);
  });
  it('deep focus right now puts open silent spaces first', () => {
    const r = rankQuiz(SPACES, { task: 'focus', noise: 'silence', needs: [], when: 'now' }, statusAt('2026-12-08T14:00'), ug);
    expect(['silent']).toContain(r[0].space.noise);
    expect(computeStatus(r[0].space.hours, schedules, at('2026-12-08T14:00')).state).toBe('open');
  });
  it('needs are hard requirements', () => {
    const r = rankQuiz(SPACES, { task: 'focus', noise: 'silence', needs: ['bookable', 'sensory'], when: 'now' }, statusAt('2026-12-08T14:00'), ug);
    expect(r.every((x) => !!x.space.bookable && x.space.category === 'sensory')).toBe(true);
  });
});

describe('gates', () => {
  it('Front Gate is open in the evening and locked after midnight', () => {
    const front = GATES.find((g) => g.id === 'front')!;
    expect(gateState(front, at('2026-12-08T23:00')).mode).toBe('open');
    expect(gateState(front, at('2026-12-08T00:30')).mode).toBe('closed');
  });
  it('Naughton gate is swipe-only late on weekdays', () => {
    const g = GATES.find((x) => x.id === 'naughton')!;
    const s = gateState(g, at('2026-12-08T21:00'));
    expect(s.mode).toBe('swipe');
    expect(s.until).toBe(23 * 60 + 30);
  });
  it('Printing House Square gate chains to swipe after 19:00 on Sunday', () => {
    const g = GATES.find((x) => x.id === 'phs')!;
    expect(gateState(g, at('2026-12-13T19:30')).mode).toBe('swipe');
  });
});

describe('calendar', () => {
  it('computes Irish public holidays, matching Trinity’s 2026/27 calendar', async () => {
    const { publicHolidays, easterSunday } = await import('../data/calendar');
    expect(easterSunday(2027)).toEqual([3, 28]);
    expect(easterSunday(2026)).toEqual([4, 5]);
    const h26 = publicHolidays(2026);
    const h27 = publicHolidays(2027);
    // Dates marked "Public Holiday" in the academic year structure 2026/27.
    expect(h26.get('2026-10-26')).toBe('October bank holiday');
    expect(h27.get('2027-02-01')).toBe('St Brigid’s Day');
    expect(h27.get('2027-03-17')).toBe('St Patrick’s Day');
    expect(h27.get('2027-03-29')).toBe('Easter Monday');
    expect(h27.get('2027-05-03')).toBe('May bank holiday');
    expect(h27.get('2027-06-07')).toBe('June bank holiday');
    expect(h27.get('2027-08-02')).toBe('August bank holiday');
    expect(h27.size).toBe(10);
    // St Brigid's Day falls on 1 February when that is a Friday (2030).
    expect(publicHolidays(2030).get('2030-02-01')).toBe('St Brigid’s Day');
  });
  it('knows the Christmas closure and exam sessions', async () => {
    const { dayInfo } = await import('../data/calendar');
    expect(dayInfo('2026-12-23').closed).toBeUndefined();
    expect(dayInfo('2026-12-24').closed?.label).toMatch(/College closed/);
    expect(dayInfo('2027-01-03').closed).toBeDefined();
    expect(dayInfo('2027-01-04').closed).toBeUndefined();
    expect(dayInfo('2026-12-10').exams?.label).toBe('Semester 1 exams');
    expect(dayInfo('2026-12-23').exams).toBeUndefined();
  });
});

describe('search ranking', () => {
  it('scores name matches above description-only matches', async () => {
    const { nameScore } = await import('./match');
    expect(nameScore(SPACE_BY_ID['kinsella-hall'], 'kinsella')).toBe(2);
    expect(nameScore(SPACE_BY_ID['kinsella-hall'], 'kinsella hall')).toBe(2);
    expect(nameScore(SPACE_BY_ID['kinsella-hall'], 'kinsella sofa')).toBe(1);
    expect(nameScore(SPACE_BY_ID['ussher-upper'], 'kinsella')).toBe(0);
  });
});

describe('last entry', () => {
  it('spaces past last entry rank below enterable ones and drop out of "Open now"', async () => {
    const { defaultRank, canEnterNow, applyFilters: af, EMPTY_FILTERS: E } = await import('./match');
    const schedules = snapshot as unknown as Record<string, LibrarySchedule>;
    const t = new Date('2026-12-08T21:50:00Z');
    const boland = computeStatus(SPACE_BY_ID['boland-reading-rooms'].hours, schedules, t);
    const kinsella = computeStatus(SPACE_BY_ID['kinsella-hall'].hours, schedules, t);
    expect(boland.noEntry).toBe(true);
    expect(canEnterNow(boland)).toBe(false);
    expect(canEnterNow(kinsella)).toBe(true);
    const listedOpen = { state: 'open', confidence: 'listed', label: '', detail: '', minutesLeft: 5 } as const;
    expect(defaultRank({ status: listedOpen }, { status: boland })).toBeLessThan(0);
    expect(af(SPACE_BY_ID['boland-reading-rooms'], { ...E, openNow: true }, boland)).toBe(false);
  });
});

describe('sun', () => {
  it('matches published Dublin sunrise/sunset times within 5 minutes', async () => {
    const { sunTimes, isDark } = await import('./sun');
    const near = (d: Date, hhmmUtc: string) => {
      const [h, m] = hhmmUtc.split(':').map(Number);
      return Math.abs(d.getUTCHours() * 60 + d.getUTCMinutes() - (h * 60 + m)) <= 5;
    };
    // Winter solstice: sunrise ~08:39, sunset ~16:08 (GMT).
    const w = sunTimes(new Date('2026-12-21T12:00:00Z'));
    expect(near(w.rise, '08:39')).toBe(true);
    expect(near(w.set, '16:08')).toBe(true);
    // Summer solstice: sunrise ~04:57, sunset ~21:57 Irish summer time = 03:57 / 20:57 UTC.
    const s = sunTimes(new Date('2027-06-21T12:00:00Z'));
    expect(near(s.rise, '03:57')).toBe(true);
    expect(near(s.set, '20:57')).toBe(true);
    expect(isDark(new Date('2026-12-08T21:50:00Z'))).toBe(true);
    expect(isDark(new Date('2026-12-08T12:00:00Z'))).toBe(false);
  });
});
