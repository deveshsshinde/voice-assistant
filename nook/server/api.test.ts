import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIBRARY_PAGES } from '../src/hours/parse';
import { SPACES } from '../src/data/spaces';
import { COOL_SPOTS } from '../src/data/coolspots';
import { createDeps, handle, type Deps } from './routes';
import { MemoryStore } from './store';
import { originalUrl } from './node-adapter';
import { prune, rateLimit, summarise, PER_HOUR_LIMIT, type Report } from './busyness';
import { HoursCache } from './hours';

const fixture = (key: string) => readFileSync(new URL(`../src/hours/__fixtures__/${key}.html`, import.meta.url), 'utf8');
const keyOf = (url: string) => Object.entries(LIBRARY_PAGES).find(([, v]) => v.url === url)![0];

let fetches = 0;
const okFetcher = async (url: string) => {
  fetches++;
  return new Response(fixture(keyOf(url)), { status: 200 });
};

// A Tuesday in term, mid-afternoon in Dublin.
const NOW = new Date('2026-11-17T15:00:00Z');

function deps(over: Partial<Deps> = {}): Deps {
  return { ...createDeps(new MemoryStore(), okFetcher, 'test-salt'), now: () => NOW, ...over };
}

const get = (d: Deps, path: string) => handle(new Request(`https://nook.test${path}`), d);
const post = (d: Deps, body: unknown, ip = '203.0.113.7', type = 'application/json') =>
  handle(
    new Request('https://nook.test/api/reports', {
      method: 'POST',
      headers: { 'content-type': type, 'x-forwarded-for': ip },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    d,
  );

describe('API routing', () => {
  it('describes itself and its health', async () => {
    const d = deps();
    const root = await (await get(d, '/api')).json();
    expect(root.name).toBe('Nook API');
    const health = await get(d, '/api/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true, storage: 'memory' });
    expect(health.headers.get('cache-control')).toBe('no-store');
  });

  it('serves a valid-looking OpenAPI document', async () => {
    const doc = await (await get(deps(), '/api/openapi.json')).json();
    expect(doc.openapi).toBe('3.1.0');
    expect(Object.keys(doc.paths)).toContain('/api/reports');
  });

  it('answers unknown routes and wrong methods with JSON errors', async () => {
    const d = deps();
    const nf = await get(d, '/api/nope');
    expect(nf.status).toBe(404);
    expect((await nf.json()).error.code).toBe('not_found');
    const wrong = await handle(new Request('https://nook.test/api/spaces', { method: 'DELETE' }), d);
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get('allow')).toContain('GET');
  });

  it('answers CORS preflight', async () => {
    const r = await handle(new Request('https://nook.test/api/reports', { method: 'OPTIONS' }), deps());
    expect(r.status).toBe(204);
    expect(r.headers.get('access-control-allow-methods')).toContain('POST');
  });
});

describe('spaces', () => {
  it('lists every space with a status and location', async () => {
    const body = await (await get(deps(), '/api/spaces')).json();
    expect(body.count).toBe(SPACES.length);
    expect(body.hours.source).toBe('live');
    for (const s of body.spaces) {
      expect(['open', 'closed', 'unknown']).toContain(s.status.state);
      expect(typeof s.location.lat).toBe('number');
    }
  });

  it('filters, and rejects bad filter values', async () => {
    const d = deps();
    const silent = await (await get(d, '/api/spaces?noise=silent')).json();
    expect(silent.count).toBe(SPACES.filter((s) => s.noise === 'silent').length);
    expect(silent.spaces.every((s: { noise: string }) => s.noise === 'silent')).toBe(true);
    const open = await (await get(d, '/api/spaces?open=true')).json();
    expect(open.spaces.every((s: { status: { state: string } }) => s.status.state === 'open')).toBe(true);
    expect((await get(d, '/api/spaces?noise=loud')).status).toBe(400);
    expect((await get(d, '/api/spaces?open=maybe')).status).toBe(400);
  });

  it('returns one space with its week, explore links and sources', async () => {
    const id = SPACES[0].id;
    const body = await (await get(deps(), `/api/spaces/${id}`)).json();
    expect(body.id).toBe(id);
    expect(body.week).toHaveLength(7);
    expect(body.explore.campusMap).toMatch(/^https:\/\/www\.tcd\.ie\/Maps\/map\.php\?b=/);
    expect(body.sources.length).toBeGreaterThan(0);
    expect((await get(deps(), '/api/spaces/not-a-space')).status).toBe(404);
  });
});

describe('cool spots', () => {
  it('lists and filters spots by booking need', async () => {
    const d = deps();
    const all = await (await get(d, '/api/cool-spots')).json();
    expect(all.count).toBe(COOL_SPOTS.length);
    const booking = await (await get(d, '/api/cool-spots?booking=true')).json();
    expect(booking.spots.every((s: { booking: { need: string } }) => s.booking.need !== 'none')).toBe(true);
    expect((await get(d, '/api/cool-spots?kind=volcano')).status).toBe(400);
  });

  it('returns booking steps for the Book of Kells', async () => {
    const body = await (await get(deps(), '/api/cool-spots/book-of-kells')).json();
    expect(body.booking.need).toBe('required');
    expect(body.booking.steps.length).toBeGreaterThan(1);
    expect(body.week).toHaveLength(7);
  });
});

describe('hours', () => {
  it('reports per-library failures and fills them from the snapshot', async () => {
    const flaky = async (url: string) => {
      const key = keyOf(url);
      if (key === 'hamilton') return new Response('nope', { status: 503 });
      return new Response(fixture(key), { status: 200 });
    };
    const d = deps({ hours: new HoursCache(flaky) });
    const body = await (await get(d, '/api/hours')).json();
    expect(body.errors.hamilton).toMatch(/503/);
    expect(body.source).toBe('mixed');
    const spaces = await (await get(d, '/api/spaces')).json();
    expect(spaces.hours.source).toBe('mixed');
  });

  it('caches live hours between requests', async () => {
    const d = deps({ hours: new HoursCache(okFetcher) });
    fetches = 0;
    await get(d, '/api/hours');
    await get(d, '/api/spaces');
    expect(fetches).toBe(Object.keys(LIBRARY_PAGES).length);
  });
});

describe('busyness reports', () => {
  const spaceId = SPACES[0].id;

  it('accepts a report and shows it in the summary', async () => {
    const d = deps();
    const r = await post(d, { spaceId, level: 'busy' });
    expect(r.status).toBe(201);
    const body = await r.json();
    expect(body.busyness).toMatchObject({ level: 'busy', reports: 1, minutesAgo: 0 });
    const all = await (await get(d, '/api/busyness')).json();
    expect(all.spaces[spaceId].level).toBe('busy');
    const one = await (await get(d, `/api/spaces/${spaceId}`)).json();
    expect(one.busyness.level).toBe('busy');
  });

  it('validates the body', async () => {
    const d = deps();
    expect((await post(d, { spaceId: 'nope', level: 'busy' })).status).toBe(400);
    expect((await post(d, { spaceId, level: 'packed' })).status).toBe(400);
    expect((await post(d, [1, 2])).status).toBe(400);
    expect((await post(d, '{not json')).status).toBe(400);
    expect((await post(d, 'spaceId=x', undefined, 'application/x-www-form-urlencoded')).status).toBe(415);
    expect((await post(d, { spaceId, level: 'busy', pad: 'x'.repeat(5000) })).status).toBe(413);
  });

  it('rate-limits repeat reports from the same connection, not other people', async () => {
    const d = deps();
    expect((await post(d, { spaceId, level: 'quiet' })).status).toBe(201);
    const again = await post(d, { spaceId, level: 'full' });
    expect(again.status).toBe(429);
    expect(Number(again.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await post(d, { spaceId, level: 'full' }, '198.51.100.9')).status).toBe(201);
  });

  it('never stores the raw IP', async () => {
    const store = new MemoryStore();
    const d = deps({ store });
    await post(d, { spaceId, level: 'some' });
    const [rep] = await store.recent(NOW.getTime());
    expect(JSON.stringify(rep)).not.toContain('203.0.113.7');
    expect(rep.c).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('busyness maths', () => {
  const t = NOW.getTime();
  const r = (l: number, minsAgo: number, c = 'a', s = 'x'): Report => ({ s, l, t: t - minsAgo * 60000, c });

  it('weights recent reports more and ignores old ones', () => {
    // Full 80 minutes ago, quiet just now: recent wins.
    expect(summarise([r(3, 80), r(0, 0)], 'x', t)!.level).toBe('quiet');
    expect(summarise([r(3, 100)], 'x', t)).toBeNull();
  });

  it('prunes reports older than three hours', () => {
    expect(prune([r(1, 200), r(1, 10)], t)).toHaveLength(1);
  });

  it('caps reports per hour', () => {
    const many = Array.from({ length: PER_HOUR_LIMIT }, (_, i) => r(1, 15 + i, 'a', `s${i}`));
    expect(rateLimit(many, 'a', 'new', t)).not.toBeNull();
    expect(rateLimit(many, 'b', 'new', t)).toBeNull();
  });
});

describe('node adapter', () => {
  it('restores the original API path from the rewrite', () => {
    expect(originalUrl('/api?__p=spaces%2Flecky-1&open=true', 'nook.test').pathname).toBe('/api/spaces/lecky-1');
    expect(originalUrl('/api?__p=spaces&open=true', 'nook.test').search).toBe('?open=true');
    expect(originalUrl('/api/health', 'nook.test').pathname).toBe('/api/health');
    expect(originalUrl('/api?__p=', 'nook.test').pathname).toBe('/api');
  });
});
