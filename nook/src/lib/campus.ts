/**
 * Decodes the bundled campus plan (src/data/campus.json, built by scripts/fetch-campus.mjs from
 * OpenStreetMap). Each shape is a string of "dLat,dLng" integer steps from the previous point.
 */
import raw from '../data/campus.json';

export type LatLng = [number, number];

export interface CampusPlan {
  source: string;
  /** Trinity's grounds: main campus and east-end sites. */
  outline: LatLng[][];
  buildings: LatLng[][];
  green: { pitch: boolean; ring: LatLng[] }[];
  paths: { service: boolean; line: LatLng[] }[];
}

interface RawPlan {
  source: string;
  origin: [number, number];
  scale: number;
  outline: string[];
  buildings: string[];
  green: string[];
  paths: string[];
}

export function decodeShape(s: string, origin: [number, number], scale: number): LatLng[] {
  let y = 0;
  let x = 0;
  const out: LatLng[] = [];
  for (const pair of s.trim().split(/\s+/)) {
    const [dy, dx] = pair.split(',').map(Number);
    if (!Number.isFinite(dy) || !Number.isFinite(dx)) throw new Error(`Bad campus point "${pair}"`);
    y += dy;
    x += dx;
    out.push([origin[0] + y / scale, origin[1] + x / scale]);
  }
  return out;
}

function stripFlag(s: string, flag: string): [boolean, string] {
  return s.startsWith(flag + ' ') ? [true, s.slice(flag.length + 1)] : [false, s];
}

export function decodeCampus(plan: RawPlan = raw as RawPlan): CampusPlan {
  const d = (s: string) => decodeShape(s, plan.origin, plan.scale);
  return {
    source: plan.source,
    outline: plan.outline.map(d),
    buildings: plan.buildings.map(d),
    green: plan.green.map((g) => {
      const [pitch, s] = stripFlag(g, 'P');
      return { pitch, ring: d(s) };
    }),
    paths: plan.paths.map((p) => {
      const [service, s] = stripFlag(p, 'S');
      return { service, line: d(s) };
    }),
  };
}
