/** Small HTTP helpers shared by every route: JSON responses, errors, CORS and security headers. */

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

const BASE_HEADERS: Record<string, string> = {
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  // The API is public and read-only for GET, so any site may read it.
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'retry-after',
};

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...headers } });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) {
    return json({ error: { code: e.code, message: e.message } }, e.status, { 'cache-control': 'no-store', ...e.headers });
  }
  console.error('[nook-api] unexpected error', e);
  return json({ error: { code: 'internal', message: 'Something went wrong on our side. Please try again.' } }, 500, {
    'cache-control': 'no-store',
  });
}

/** Cache at Vercel's edge for `seconds`, then serve stale while refreshing in the background. */
export const edgeCache = (seconds: number, stale = seconds * 10) => ({
  'cache-control': `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${stale}`,
});

export const noStore = { 'cache-control': 'no-store' };

/** Reads a small JSON body, refusing anything that is not JSON or is larger than `limit` bytes. */
export async function readJson(req: Request, limit = 2048): Promise<unknown> {
  const type = req.headers.get('content-type') ?? '';
  if (!/^application\/json\b/i.test(type)) {
    throw new HttpError(415, 'unsupported_media_type', 'Send the body as application/json.');
  }
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > limit) throw new HttpError(413, 'payload_too_large', `The body must be under ${limit} bytes.`);
  const text = await req.text();
  if (new TextEncoder().encode(text).length > limit) {
    throw new HttpError(413, 'payload_too_large', `The body must be under ${limit} bytes.`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'invalid_json', 'The body is not valid JSON.');
  }
}

/** The caller's IP as Vercel reports it. Used only to rate-limit, never stored in the clear. */
export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}

/** Short, salted SHA-256 of the client IP: enough to tell repeat reporters apart, not to identify anyone. */
export async function clientHash(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
