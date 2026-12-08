/**
 * Where busyness reports live.
 *
 * - MemoryStore: development, tests, and any deployment without Blob storage connected.
 * - BlobStore: production on Vercel. All recent reports sit in one small private JSON document.
 *   Writes are conditional on the document's ETag (optimistic concurrency), so two students
 *   reporting at the same moment can't overwrite each other: the loser re-reads and retries.
 */
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { prune, type Report } from './busyness';

export interface ReportStore {
  readonly kind: 'memory' | 'blob';
  /** Reports from the last few hours, oldest first. */
  recent(now: number): Promise<Report[]>;
  /**
   * Add a report atomically. `check` sees the current reports and may veto by throwing; it runs
   * again on every retry, so rate limits always use fresh data.
   */
  add(report: Report, now: number, check?: (current: Report[]) => void): Promise<Report[]>;
}

export class MemoryStore implements ReportStore {
  readonly kind = 'memory' as const;
  private reports: Report[] = [];

  async recent(now: number) {
    this.reports = prune(this.reports, now);
    return this.reports;
  }

  async add(report: Report, now: number, check?: (current: Report[]) => void) {
    const current = prune(this.reports, now);
    check?.(current);
    this.reports = prune([...current, report], now);
    return this.reports;
  }
}

const PATH = 'busyness/reports-v1.json';
const READ_TTL_MS = 15_000;

interface Doc {
  v: 1;
  reports: Report[];
}

const isReport = (r: unknown): r is Report =>
  !!r &&
  typeof r === 'object' &&
  typeof (r as Report).s === 'string' &&
  Number.isInteger((r as Report).l) &&
  typeof (r as Report).t === 'number' &&
  typeof (r as Report).c === 'string';

export class BlobStore implements ReportStore {
  readonly kind = 'blob' as const;
  private cache: { at: number; reports: Report[] } | null = null;

  constructor(private readonly token?: string) {}

  private async read(): Promise<{ reports: Report[]; etag: string | null }> {
    const res = await get(PATH, { access: 'private', useCache: false, token: this.token });
    if (!res || res.statusCode !== 200) return { reports: [], etag: null };
    const text = await new Response(res.stream).text();
    let doc: Doc | null = null;
    try {
      doc = JSON.parse(text) as Doc;
    } catch {
      doc = null;
    }
    const reports = Array.isArray(doc?.reports) ? doc!.reports.filter(isReport) : [];
    return { reports, etag: res.blob.etag };
  }

  async recent(now: number) {
    if (this.cache && now - this.cache.at < READ_TTL_MS) return prune(this.cache.reports, now);
    const { reports } = await this.read();
    this.cache = { at: now, reports };
    return prune(reports, now);
  }

  async add(report: Report, now: number, check?: (current: Report[]) => void) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { reports, etag } = await this.read();
      const current = prune(reports, now);
      check?.(current);
      const next = prune([...current, report], now);
      const body = JSON.stringify({ v: 1, reports: next } satisfies Doc);
      try {
        await put(PATH, body, {
          access: 'private',
          contentType: 'application/json',
          addRandomSuffix: false,
          // First write creates the document; later writes must match the version we read.
          allowOverwrite: etag !== null,
          ...(etag ? { ifMatch: etag } : {}),
          cacheControlMaxAge: 60,
          token: this.token,
        });
        this.cache = { at: now, reports: next };
        return next;
      } catch (e) {
        // Someone else wrote first (or created the document first): re-read and try again.
        const lostRace = e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(String((e as Error)?.message));
        if (!lostRace || attempt === 3) throw e;
        await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
      }
    }
    throw new Error('unreachable');
  }
}

/** Blob storage when the deployment has a Blob store connected, memory otherwise. */
export function defaultStore(env: Record<string, string | undefined> = process.env): ReportStore {
  return env.BLOB_READ_WRITE_TOKEN ? new BlobStore(env.BLOB_READ_WRITE_TOKEN) : new MemoryStore();
}
