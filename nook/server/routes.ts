/**
 * The Nook API. One web-standard handler (Request → Response) serves every route, so the same code
 * runs on Vercel Functions, in the Vite dev server and in tests.
 */
import { SPACES, SPACE_BY_ID } from '../src/data/spaces';
import { COOL_SPOTS, SPOT_BY_ID, type CoolSpot } from '../src/data/coolspots';
import { exploreFor } from '../src/data/explore';
import { BUILDINGS, coordsOf } from '../src/lib/geo';
import { computeStatus, weekRows } from '../src/hours/status';
import type { LibrarySchedule } from '../src/hours/parse';
import type { Space } from '../src/data/types';
import { LEVELS, LEVEL_LABEL, rateLimit, summarise, summariseAll, type Level, type Report } from './busyness';
import { HoursCache, type Fetcher } from './hours';
import { HttpError, clientHash, clientIp, edgeCache, errorResponse, json, noStore, readJson } from './http';
import { openApiDocument } from './openapi';
import type { ReportStore } from './store';

export const API_VERSION = '2.0.0';

export interface Deps {
  store: ReportStore;
  hours: HoursCache;
  /** Salt for hashing client IPs. */
  salt: string;
  now?: () => Date;
}

export function createDeps(store: ReportStore, fetcher: Fetcher, salt: string): Deps {
  return { store, hours: new HoursCache(fetcher), salt };
}

type Schedules = Record<string, LibrarySchedule>;

const SPACE_IDS = SPACES.map((s) => s.id);

function spaceSummary(space: Space, schedules: Schedules, now: Date) {
  const [lat, lng] = coordsOf(space);
  return {
    id: space.id,
    name: space.name,
    building: { id: space.building, name: BUILDINGS[space.building]?.name ?? null },
    where: space.where,
    campus: space.campus,
    category: space.category,
    noise: space.noise,
    group: space.group,
    food: space.food,
    power: space.power,
    pcs: !!space.pcs,
    access: space.access,
    stepFree: space.stepFree,
    bookable: space.bookable ?? null,
    location: { lat, lng },
    status: computeStatus(space.hours, schedules, now),
  };
}

function spotSummary(spot: CoolSpot, now: Date) {
  return {
    id: spot.id,
    name: spot.name,
    kind: spot.kind,
    campus: spot.campus,
    where: spot.where,
    tagline: spot.tagline,
    cost: spot.cost,
    booking: { need: spot.booking.need, summary: spot.booking.summary },
    location: { lat: spot.coords[0], lng: spot.coords[1], approximate: !!spot.approxPin },
    status: computeStatus(spot.hours, {}, now),
  };
}

const ENUMS = {
  noise: ['silent', 'quiet', 'chatty', 'lively'],
  category: ['library', 'room', 'sensory', 'social', 'computers', 'outdoor', 'respite'],
  campus: ['Main campus', 'East end', "St James's", 'City centre'],
} as const;

function oneOf(param: string, value: string | null, allowed: readonly string[]): string | null {
  if (value === null || value === '') return null;
  if (!allowed.includes(value)) {
    throw new HttpError(400, 'invalid_parameter', `${param} must be one of: ${allowed.join(', ')}.`);
  }
  return value;
}

function bool(param: string, value: string | null): boolean | null {
  if (value === null || value === '') return null;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new HttpError(400, 'invalid_parameter', `${param} must be true or false.`);
}

async function listSpaces(url: URL, deps: Deps, now: Date) {
  const q = url.searchParams;
  const noise = oneOf('noise', q.get('noise'), ENUMS.noise);
  const category = oneOf('category', q.get('category'), ENUMS.category);
  const campus = oneOf('campus', q.get('campus'), ENUMS.campus);
  const group = bool('group', q.get('group'));
  const openNow = bool('open', q.get('open'));
  const text = (q.get('q') ?? '').trim().toLowerCase().slice(0, 80);

  const { schedules, source, fetchedAt } = await deps.hours.merged(now);
  const reports = await deps.store.recent(now.getTime());
  const busy = summariseAll(reports, SPACE_IDS, now.getTime());

  const spaces = SPACES.filter(
    (s) =>
      (!noise || s.noise === noise) &&
      (!category || s.category === category) &&
      (!campus || s.campus === campus) &&
      (group === null || s.group === group) &&
      (!text || `${s.name} ${s.where} ${s.description} ${s.features.join(' ')}`.toLowerCase().includes(text)),
  )
    .map((s) => ({ ...spaceSummary(s, schedules, now), busyness: busy[s.id] ?? null }))
    .filter((s) => openNow === null || (s.status.state === 'open') === openNow);

  return json({ count: spaces.length, hours: { source, fetchedAt }, spaces }, 200, edgeCache(60, 300));
}

async function getSpace(id: string, deps: Deps, now: Date) {
  const space = SPACE_BY_ID[id];
  if (!space) throw new HttpError(404, 'not_found', `No study space with id "${id}".`);
  const { schedules, source, fetchedAt } = await deps.hours.merged(now);
  const reports = await deps.store.recent(now.getTime());
  return json(
    {
      ...spaceSummary(space, schedules, now),
      description: space.description,
      features: space.features,
      accessNote: space.accessNote ?? null,
      stepFreeNote: space.stepFreeNote ?? null,
      week: weekRows(space.hours, schedules, now),
      hours: { kind: space.hours.kind, source, fetchedAt },
      busyness: summarise(reports, space.id, now.getTime()),
      explore: exploreFor(space),
      senseMap: space.senseMap ?? null,
      sources: space.sources,
    },
    200,
    edgeCache(60, 300),
  );
}

function listSpots(url: URL, now: Date) {
  const kind = url.searchParams.get('kind');
  const needsBooking = bool('booking', url.searchParams.get('booking'));
  const kinds = [...new Set(COOL_SPOTS.map((s) => s.kind))];
  if (kind) oneOf('kind', kind, kinds);
  const spots = COOL_SPOTS.filter(
    (s) => (!kind || s.kind === kind) && (needsBooking === null || (s.booking.need !== 'none') === needsBooking),
  ).map((s) => spotSummary(s, now));
  return json({ count: spots.length, spots }, 200, edgeCache(300, 3600));
}

function getSpot(id: string, now: Date) {
  const spot = SPOT_BY_ID[id];
  if (!spot) throw new HttpError(404, 'not_found', `No cool spot with id "${id}".`);
  return json(
    {
      ...spotSummary(spot, now),
      building: spot.building ?? null,
      description: spot.description,
      highlights: spot.highlights,
      booking: spot.booking,
      tips: spot.tips ?? [],
      access: spot.access ?? null,
      week: weekRows(spot.hours, {}, now),
      sources: spot.sources,
    },
    200,
    edgeCache(300, 3600),
  );
}

async function getBusyness(deps: Deps, now: Date) {
  const reports = await deps.store.recent(now.getTime());
  return json(
    { generatedAt: now.toISOString(), levels: LEVELS.map((l) => ({ id: l, label: LEVEL_LABEL[l] })), spaces: summariseAll(reports, SPACE_IDS, now.getTime()) },
    200,
    noStore,
  );
}

async function postReport(req: Request, deps: Deps, now: Date) {
  const body = await readJson(req);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'invalid_body', 'Send a JSON object: {"spaceId": "...", "level": "quiet|some|busy|full"}.');
  }
  const { spaceId, level } = body as Record<string, unknown>;
  if (typeof spaceId !== 'string' || !SPACE_BY_ID[spaceId]) {
    throw new HttpError(400, 'invalid_space', 'spaceId must be the id of a study space listed at /api/spaces.');
  }
  if (typeof level !== 'string' || !(LEVELS as readonly string[]).includes(level)) {
    throw new HttpError(400, 'invalid_level', `level must be one of: ${LEVELS.join(', ')}.`);
  }
  const t = now.getTime();
  const c = await clientHash(clientIp(req), deps.salt);
  const report: Report = { s: spaceId, l: LEVELS.indexOf(level as Level), t, c };
  const reports = await deps.store.add(report, t, (current) => {
    const limited = rateLimit(current, c, spaceId, t);
    if (limited) throw new HttpError(429, 'rate_limited', limited.reason, { 'retry-after': String(limited.retryAfter) });
  });
  return json({ ok: true, spaceId, busyness: summarise(reports, spaceId, t) }, 201, noStore);
}

async function getHours(deps: Deps, now: Date) {
  const live = await deps.hours.live(now);
  const merged = await deps.hours.merged(now);
  return json(
    { fetchedAt: merged.fetchedAt, source: merged.source, schedules: live.schedules, errors: live.errors },
    200,
    edgeCache(1800, 86400),
  );
}

const ROUTES: { pattern: RegExp; methods: string[] }[] = [
  { pattern: /^\/api\/?$/, methods: ['GET'] },
  { pattern: /^\/api\/health$/, methods: ['GET'] },
  { pattern: /^\/api\/openapi\.json$/, methods: ['GET'] },
  { pattern: /^\/api\/spaces$/, methods: ['GET'] },
  { pattern: /^\/api\/spaces\/[^/]+$/, methods: ['GET'] },
  { pattern: /^\/api\/cool-spots$/, methods: ['GET'] },
  { pattern: /^\/api\/cool-spots\/[^/]+$/, methods: ['GET'] },
  { pattern: /^\/api\/hours$/, methods: ['GET'] },
  { pattern: /^\/api\/busyness$/, methods: ['GET'] },
  { pattern: /^\/api\/reports$/, methods: ['POST'] },
];

export async function handle(req: Request, deps: Deps): Promise<Response> {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const route = ROUTES.find((r) => r.pattern.test(path) || r.pattern.test(path + '/'));
    if (!route) throw new HttpError(404, 'not_found', `No API route at ${url.pathname}. See /api/openapi.json.`);
    const allow = [...route.methods, 'OPTIONS'].join(', ');
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          allow,
          'access-control-allow-origin': '*',
          'access-control-allow-methods': allow,
          'access-control-allow-headers': 'content-type',
          'access-control-max-age': '86400',
        },
      });
    }
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    if (!route.methods.includes(method)) {
      throw new HttpError(405, 'method_not_allowed', `${req.method} is not allowed here. Allowed: ${allow}.`, { allow });
    }
    const now = deps.now?.() ?? new Date();
    const seg = decodeURIComponent(path.split('/')[3] ?? '');

    if (path === '/api' || path === '/') {
      return json(
        {
          name: 'Nook API',
          version: API_VERSION,
          description: 'Study spaces and cool spots at Trinity College Dublin, with live Library hours and crowd-sourced busyness.',
          docs: '/api/openapi.json',
          endpoints: ['/api/health', '/api/spaces', '/api/spaces/{id}', '/api/cool-spots', '/api/cool-spots/{id}', '/api/hours', '/api/busyness', 'POST /api/reports'],
        },
        200,
        edgeCache(3600),
      );
    }
    if (path === '/api/health') {
      return json({ ok: true, version: API_VERSION, time: now.toISOString(), storage: deps.store.kind }, 200, noStore);
    }
    if (path === '/api/openapi.json') return json(openApiDocument(API_VERSION), 200, edgeCache(3600));
    if (path === '/api/spaces') return await listSpaces(url, deps, now);
    if (path.startsWith('/api/spaces/')) return await getSpace(seg, deps, now);
    if (path === '/api/cool-spots') return listSpots(url, now);
    if (path.startsWith('/api/cool-spots/')) return getSpot(seg, now);
    if (path === '/api/hours') return await getHours(deps, now);
    if (path === '/api/busyness') return await getBusyness(deps, now);
    if (path === '/api/reports') return await postReport(req, deps, now);
    throw new HttpError(404, 'not_found', 'Not found.');
  } catch (e) {
    return errorResponse(e);
  }
}
