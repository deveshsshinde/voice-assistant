import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from './hours';
import { LIBRARY_PAGES } from '../src/hours/parse';

const fixture = (key: string) => readFileSync(new URL(`../src/hours/__fixtures__/${key}.html`, import.meta.url), 'utf8');

function mockRes() {
  const out: { status?: number; headers: Record<string, string>; body?: any } = { headers: {} };
  const res = {
    setHeader: (k: string, v: string) => ((out.headers[k] = v), res),
    status: (n: number) => ((out.status = n), res),
    json: (b: unknown) => ((out.body = b), res),
  };
  return { res, out };
}

afterEach(() => vi.unstubAllGlobals());

describe('GET /api/hours', () => {
  it('parses every library page and sets edge caching', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const key = Object.entries(LIBRARY_PAGES).find(([, v]) => v.url === url)![0];
      return new Response(fixture(key), { status: 200 });
    });
    const { res, out } = mockRes();
    await handler({} as never, res as never);
    expect(out.status).toBe(200);
    expect(Object.keys(out.body.schedules).sort()).toEqual(Object.keys(LIBRARY_PAGES).sort());
    expect(out.body.errors).toEqual({});
    expect(out.headers['Cache-Control']).toMatch(/s-maxage=3600/);
  });

  it('reports failures per library and keeps the rest', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const key = Object.entries(LIBRARY_PAGES).find(([, v]) => v.url === url)![0];
      if (key === 'hamilton') return new Response('nope', { status: 503 });
      if (key === 'stearne') return new Response('<html>redesigned page</html>', { status: 200 });
      return new Response(fixture(key), { status: 200 });
    });
    const { res, out } = mockRes();
    await handler({} as never, res as never);
    expect(out.status).toBe(200);
    expect(out.body.errors.hamilton).toBe('HTTP 503');
    expect(out.body.errors.stearne).toMatch(/no hours/);
    expect(out.body.schedules.kinsella.periods.length).toBeGreaterThan(0);
  });

  it('returns 502 when nothing could be fetched', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('network down');
    });
    const { res, out } = mockRes();
    await handler({} as never, res as never);
    expect(out.status).toBe(502);
    expect(Object.keys(out.body.errors)).toHaveLength(Object.keys(LIBRARY_PAGES).length);
  });
});
