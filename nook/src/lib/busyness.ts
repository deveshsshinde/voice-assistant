/**
 * Client side of crowd-sourced busyness. One shared store polls /api/busyness while the app is
 * visible; on static hosting (no API) it marks itself unavailable and the UI hides the feature.
 */
import { useSyncExternalStore } from 'react';
import { LEVELS, type BusynessSummary, type Level } from '../../server/busyness';

export { LEVELS, LEVEL_LABEL, type BusynessSummary, type Level } from '../../server/busyness';

interface State {
  /** null until the first answer; false when there is no API. */
  available: boolean | null;
  spaces: Record<string, BusynessSummary>;
}

const POLL_MS = 60_000;
const MINE_KEY = 'nook.myReports';
const MINE_GAP_MS = 10 * 60 * 1000;

let state: State = { available: null, spaces: {} };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

async function refresh() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  try {
    const r = await fetch('/api/busyness', { headers: { accept: 'application/json' } });
    const type = r.headers.get('content-type') ?? '';
    if (!r.ok || !type.includes('application/json')) throw new Error(String(r.status));
    const body = (await r.json()) as { spaces?: Record<string, BusynessSummary> };
    set({ available: true, spaces: body.spaces ?? {} });
  } catch {
    // Keep showing the last data if we had some (e.g. a brief network blip); otherwise hide.
    if (state.available !== true) set({ available: false });
  }
}

function onVisible() {
  if (document.visibilityState === 'visible') void refresh();
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!timer) {
    void refresh();
    timer = setInterval(refresh, POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    listeners.delete(l);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener('visibilitychange', onVisible);
    }
  };
}

export function useBusyness(): State {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

function mine(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(MINE_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

/** When this browser last reported the space, if within the last 10 minutes. */
export function myRecentReport(spaceId: string, now = Date.now()): number | null {
  const t = mine()[spaceId];
  return t && now - t < MINE_GAP_MS ? t : null;
}

export type ReportResult = { ok: true } | { ok: false; message: string };

export async function reportBusyness(spaceId: string, level: Level): Promise<ReportResult> {
  if (!LEVELS.includes(level)) return { ok: false, message: 'Unknown level.' };
  try {
    const r = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ spaceId, level }),
    });
    const body = (await r.json().catch(() => null)) as
      | { busyness?: BusynessSummary | null; error?: { message?: string } }
      | null;
    if (!r.ok) return { ok: false, message: body?.error?.message ?? `Could not send your report (error ${r.status}).` };
    const m = mine();
    const now = Date.now();
    for (const [k, t] of Object.entries(m)) if (now - t > MINE_GAP_MS) delete m[k];
    m[spaceId] = now;
    try {
      localStorage.setItem(MINE_KEY, JSON.stringify(m));
    } catch {
      /* private mode */
    }
    if (body?.busyness) set({ available: true, spaces: { ...state.spaces, [spaceId]: body.busyness } });
    return { ok: true };
  } catch {
    return { ok: false, message: 'You seem to be offline. Try again when you have a connection.' };
  }
}

export function agoText(mins: number): string {
  if (mins < 1) return 'just now';
  if (mins === 1) return '1 min ago';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ago`;
}
