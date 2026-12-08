import type { Status } from '../hours/status';
import type { Noise, Space } from '../data/types';

export type Who = 'ug' | 'pg';

export interface Profile {
  who: Who;
  /** Registered with the Trinity Disability Service (unlocks ATIC spaces). */
  ds: boolean;
}

/** Spaces this person is allowed to use. */
export function canUse(space: Space, p: Profile): boolean {
  if (space.access === 'postgrad') return p.who === 'pg';
  if (space.access === 'disability') return p.ds;
  return true;
}

export type Need = 'group' | 'food' | 'bookable' | 'pcs' | 'power' | 'stepFree' | 'sensory' | 'outdoor';

export const NEED_LABEL: Record<Need, string> = {
  group: 'Group work',
  food: 'Food OK',
  bookable: 'Bookable',
  pcs: 'PCs',
  power: 'Power confirmed',
  stepFree: 'Step-free',
  sensory: 'Low-sensory',
  outdoor: 'Outdoors',
};

export function meetsNeed(space: Space, need: Need): boolean {
  switch (need) {
    case 'group':
      return space.group;
    case 'food':
      return space.food === 'yes';
    case 'bookable':
      return !!space.bookable;
    case 'pcs':
      return !!space.pcs;
    case 'power':
      return space.power === 'yes';
    case 'stepFree':
      return space.stepFree === 'yes';
    case 'sensory':
      return space.category === 'sensory' || space.category === 'respite';
    case 'outdoor':
      return space.category === 'outdoor';
  }
}

export interface Filters {
  q: string;
  openNow: boolean;
  noise: Noise[];
  needs: Need[];
  campus: string[];
}

export const EMPTY_FILTERS: Filters = { q: '', openNow: false, noise: [], needs: [], campus: [] };

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, '');

export function matchesQuery(space: Space, q: string): boolean {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm([space.name, space.where, space.campus, space.description, ...space.features].join(' '));
  return words.every((w) => hay.includes(w));
}

/** How well a space's name matches a search: 2 = every word in the name, 1 = some, 0 = none. */
export function nameScore(space: Space, q: string): number {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  const name = norm(space.name);
  const hits = words.filter((w) => name.includes(w)).length;
  return hits === words.length ? 2 : hits ? 1 : 0;
}

export function applyFilters(space: Space, f: Filters, status: Status): boolean {
  if (f.openNow && !canEnterNow(status)) return false;
  if (f.noise.length && !f.noise.includes(space.noise)) return false;
  if (f.needs.some((n) => !meetsNeed(space, n))) return false;
  if (f.campus.length && !f.campus.includes(space.campus)) return false;
  return matchesQuery(space, f.q);
}

/** Open and still letting people in. */
export const canEnterNow = (s: Status) => s.state === 'open' && !s.noEntry;

/**
 * Default ordering: spaces you can walk into now (official hours before listed hours), then ones
 * past last entry, then closed, then unknown; ties by how long they stay open / how soon they open.
 */
export function defaultRank(a: { status: Status }, b: { status: Status }): number {
  const w = (s: Status) =>
    s.state === 'open' ? (s.noEntry ? 2 : s.confidence === 'official' ? 0 : 1) : s.state === 'closed' ? 3 : 4;
  const d = w(a.status) - w(b.status);
  if (d) return d;
  if (a.status.state === 'open') return (b.status.minutesLeft ?? 0) - (a.status.minutesLeft ?? 0);
  if (a.status.state === 'closed') return (a.status.minutesUntilOpen ?? 1e9) - (b.status.minutesUntilOpen ?? 1e9);
  return 0;
}

// ───────────────────────── "Find my spot" quiz ─────────────────────────

export type Task = 'focus' | 'group' | 'light' | 'break';
export type NoisePref = 'silence' | 'soft' | 'buzz';
export type When = 'now' | 'late' | 'allnight';

export interface QuizAnswers {
  task: Task;
  noise: NoisePref;
  needs: Need[];
  when: When;
}

export interface Scored {
  space: Space;
  score: number;
  reasons: string[];
  warnings: string[];
}

const NOISE_FIT: Record<NoisePref, Record<Noise, number>> = {
  silence: { silent: 3, quiet: 1, chatty: -2, lively: -4 },
  soft: { silent: 1, quiet: 3, chatty: 1, lively: -2 },
  buzz: { silent: -2, quiet: 0, chatty: 3, lively: 2 },
};

const NOISE_WORD: Record<Noise, string> = { silent: 'Silent', quiet: 'Quiet', chatty: 'Relaxed', lively: 'Lively' };

/**
 * Score a space against quiz answers. Returns null when the space is ruled out
 * (not allowed for this person, or a hard requirement is not met).
 */
export function scoreSpace(space: Space, a: QuizAnswers, status: Status, profile: Profile, dark = false): Scored | null {
  if (!canUse(space, profile)) return null;
  const reasons: string[] = [];
  const warnings: string[] = [];
  let score = 0;

  // Task fit.
  if (a.task === 'focus') {
    if (space.category === 'respite' || space.category === 'outdoor') return null;
    if (space.group) score -= 3;
    if (space.category === 'library' || space.category === 'sensory') {
      score += 3;
      reasons.push(space.category === 'sensory' ? 'Designed for low-distraction study' : 'A proper library desk for deep work');
    }
  } else if (a.task === 'group') {
    if (!space.group) return null;
    score += 3;
    reasons.push(space.bookable ? 'Bookable room, so you can talk freely' : 'Group work is welcome here');
  } else if (a.task === 'light') {
    if (space.category === 'respite') return null;
    if (space.category === 'social' || space.category === 'outdoor') score += 2;
    if (space.category === 'library' || space.category === 'computers') score += 1;
  } else {
    if (space.category === 'respite' || space.category === 'outdoor') {
      score += 4;
      reasons.push(space.category === 'respite' ? 'A dedicated room to rest and reset' : 'Fresh air and a change of scene');
    } else if (space.category === 'social') score += 2;
    else score -= 3;
  }

  // Noise preference.
  const nf = NOISE_FIT[a.noise][space.noise];
  score += nf;
  if (nf >= 3) reasons.push(`${NOISE_WORD[space.noise]} environment, as you asked`);

  // Must-haves are hard requirements, except power, which is rarely documented.
  for (const n of a.needs) {
    if (n === 'power') {
      if (space.power === 'yes') {
        score += 2;
        reasons.push('Power socket confirmed');
      } else if (space.power === 'no') {
        score -= 4;
        warnings.push('No power sockets here');
      } else warnings.push('Power sockets not confirmed');
      continue;
    }
    if (!meetsNeed(space, n)) return null;
    score += 1;
  }

  // Timing.
  const is24 = space.hours.kind === 'library' && (space.hours.key === 'kinsella' || space.hours.key === 'reading1937');
  if (a.when === 'now') {
    if (status.noEntry) {
      score -= 5;
      warnings.push(status.label);
    } else if (status.state === 'open') {
      score += status.confidence === 'official' ? 3 : 2;
      if (status.closingSoon) warnings.push(status.label);
      else reasons.push(status.label);
    } else if (status.state === 'closed') {
      score -= 6;
      warnings.push(status.label);
    } else {
      score -= 1;
      warnings.push('Opening hours unconfirmed');
    }
  } else if (a.when === 'allnight') {
    if (!is24) return null;
    if (status.state === 'open') {
      score += 5;
      reasons.push('Open 24 hours');
    } else {
      score += 1;
      warnings.push(status.label);
    }
  } else {
    // Late evening (after 22:00).
    if (is24 && status.state === 'closed') {
      score -= 2;
      warnings.push(status.label);
    } else if (is24) {
      score += 4;
      reasons.push('Open 24 hours in term');
    } else if (status.state === 'open' && status.closesAt !== undefined && (status.closesAt % 1440 >= 22 * 60 + 30 || status.closesAt % 1440 < 360)) {
      score += 2;
      reasons.push(status.label);
    } else {
      score -= 4;
      warnings.push('Usually closed late in the evening');
    }
  }

  if (dark && space.category === 'outdoor') {
    score -= 4;
    warnings.push('It’s dark outside');
    const i = reasons.indexOf('Fresh air and a change of scene');
    if (i >= 0) reasons.splice(i, 1);
  }
  if (space.access === 'postgrad') reasons.push('Postgraduate-only, so usually fewer people');
  return { space, score, reasons: [...new Set(reasons)].slice(0, 3), warnings };
}

export function rankQuiz(
  spaces: Space[],
  a: QuizAnswers,
  statusOf: (s: Space) => Status,
  profile: Profile,
  limit = 5,
  dark = false,
): Scored[] {
  return spaces
    .map((s) => scoreSpace(s, a, statusOf(s), profile, dark))
    .filter((x): x is Scored => !!x)
    .sort((x, y) => y.score - x.score || x.space.name.localeCompare(y.space.name))
    .slice(0, limit);
}
