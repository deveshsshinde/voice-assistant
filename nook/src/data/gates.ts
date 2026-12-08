/**
 * Campus gate access times, from Trinity's campus map "Gate Access Times" page
 * (https://www.tcd.ie/Maps/access-times.php, last updated 14 Nov 2025).
 * Bank-holiday variations are noted on the page but not modelled here.
 */
import { dublinDateParts } from '../hours/parse';

export type GateMode = 'open' | 'swipe' | 'key';

interface Slot {
  from: number; // minute of day
  to: number; // minute of day, may be 1440
  mode: GateMode;
}

export interface Gate {
  id: string;
  name: string;
  side: string;
  /** Seven entries, Monday first. */
  week: Slot[][];
  note?: string;
}

const t = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};
const slot = (a: string, b: string, mode: GateMode): Slot => ({ from: t(a), to: b === '24:00' ? 1440 : t(b), mode });
const every = (slots: Slot[]): Slot[][] => Array.from({ length: 7 }, () => slots);
const split = (weekday: Slot[], weekend: Slot[]): Slot[][] => [weekday, weekday, weekday, weekday, weekday, weekend, weekend];

export const GATES: Gate[] = [
  { id: 'front', name: 'Front Gate', side: 'College Green', week: every([slot('07:00', '24:00', 'open')]) },
  {
    id: 'lincoln',
    name: 'Lincoln Place Gate',
    side: 'East end, by Westland Row',
    week: every([slot('05:30', '24:00', 'open')]),
  },
  {
    id: 'nassau',
    name: 'Arts Building / Nassau Street Gate',
    side: 'Nassau Street',
    week: split([slot('07:00', '22:30', 'open')], [slot('08:00', '18:00', 'open')]),
  },
  {
    id: 'naughton',
    name: 'Naughton Institute Gate',
    side: 'Pearse Street (east)',
    week: split(
      [slot('06:30', '20:00', 'open'), slot('20:00', '23:30', 'swipe')],
      [slot('08:00', '19:00', 'open'), slot('19:00', '23:30', 'swipe')],
    ),
    note: 'On Saturdays the gate stays locked until 08:00.',
  },
  {
    id: 'phs',
    name: 'Printing House Square Gate',
    side: 'Pearse Street, opposite the Garda station',
    week: every([slot('07:00', '19:00', 'open'), slot('19:00', '23:30', 'swipe')]),
  },
  {
    id: 'pearse190',
    name: 'Pearse Street Gate (190 Pearse St)',
    side: 'Pearse Street',
    week: split([slot('07:00', '19:00', 'swipe')], []),
  },
  {
    id: 'moyne',
    name: 'Moyne Institute pedestrian gate',
    side: 'Lincoln Place side',
    week: split([slot('08:00', '18:00', 'open')], []),
  },
  {
    id: 'nassau-ped',
    name: 'Nassau Street pedestrian entrance',
    side: 'Nassau Street',
    week: every([slot('00:00', '24:00', 'key')]),
    note: 'Key holders only.',
  },
  {
    id: 'pearse-west',
    name: 'Pearse Street West pedestrian entrance',
    side: 'Pearse Street',
    week: every([slot('00:00', '24:00', 'key')]),
    note: 'Key holders only.',
  },
];

export interface GateState {
  gate: Gate;
  mode: GateMode | 'closed';
  /** Minute of day when the current state changes, if today. */
  until?: number;
  /** Next time it opens (minute of day, today) when closed. */
  next?: { at: number; mode: GateMode };
}

export function gateState(gate: Gate, now: Date): GateState {
  const p = dublinDateParts(now);
  const wd = (p.dow + 6) % 7;
  const mins = p.hh * 60 + p.mm;
  const slots = gate.week[wd];
  const cur = slots.find((s) => s.from <= mins && mins < s.to);
  if (cur) {
    // Chain consecutive slots of the same mode.
    let until = cur.to;
    for (const s of slots) if (s.from === until && s.mode === cur.mode) until = s.to;
    return { gate, mode: cur.mode, until };
  }
  const next = slots.find((s) => s.from > mins);
  return { gate, mode: 'closed', next: next ? { at: next.from, mode: next.mode } : undefined };
}

export const GATE_MODE_LABEL: Record<GateMode | 'closed', string> = {
  open: 'Open',
  swipe: 'Swipe your Trinity ID card',
  key: 'Key holders only',
  closed: 'Locked',
};
