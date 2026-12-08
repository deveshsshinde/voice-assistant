/**
 * Bridges Node's http (IncomingMessage/ServerResponse) and the web-standard Request/Response the
 * API is written in. Used by the Vercel Function and by the Vite dev/preview server.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';

const MAX_BODY = 16 * 1024;

/**
 * Vercel routes every /api/* path to one function; config.json passes the original sub-path as
 * `__p`, so put it back. (If the platform already kept the original URL, nothing changes.)
 */
export function originalUrl(rawUrl: string, host: string): URL {
  const url = new URL(rawUrl, `https://${host || 'localhost'}`);
  const p = url.searchParams.get('__p');
  if (p !== null) {
    url.searchParams.delete('__p');
    if (url.pathname === '/api' || url.pathname === '/api/') url.pathname = p ? `/api/${p}` : '/api';
  }
  return url;
}

async function readBody(req: IncomingMessage): Promise<{ body: ArrayBuffer; overflow: boolean }> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf: Uint8Array = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : new Uint8Array(chunk as Buffer);
    size += buf.length;
    // Stop reading early; the route itself answers 413 for anything over its own limit.
    if (size > MAX_BODY) break;
    chunks.push(buf);
  }
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return { body: all.buffer, overflow: size > MAX_BODY };
}

export async function toRequest(req: IncomingMessage): Promise<Request> {
  const url = originalUrl(req.url ?? '/', String(req.headers.host ?? ''));
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else headers.set(k, v);
  }
  const method = (req.method ?? 'GET').toUpperCase();
  const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  if (hasBody) {
    const { body, overflow } = await readBody(req);
    // The reader stopped early: tell the route the body is too large so it answers 413.
    if (overflow) headers.set('content-length', String(MAX_BODY + 1));
    else headers.delete('content-length');
    return new Request(url, { method, headers, body });
  }
  return new Request(url, { method, headers });
}

export async function sendResponse(res: ServerResponse, response: Response, method = 'GET'): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  if (method === 'HEAD' || response.body === null) {
    res.end();
    return;
  }
  res.end(Buffer.from(await response.arrayBuffer()));
}

export function nodeHandler(handle: (req: Request) => Promise<Response>) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const response = await handle(await toRequest(req));
      await sendResponse(res, response, req.method);
    } catch (e) {
      console.error('[nook-api] adapter error', e);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify({ error: { code: 'internal', message: 'Something went wrong on our side. Please try again.' } }));
    }
  };
}
