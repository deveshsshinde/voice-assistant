import buildings from '../data/buildings.json';
import type { Space } from '../data/types';

type Building = { id: string; name: string; lat: number; lng: number; stepFree: string | null };
export const BUILDINGS = buildings as Record<string, Building>;

export function coordsOf(space: Space): [number, number] {
  if (space.coords) return space.coords;
  const b = BUILDINGS[space.building];
  if (!b) throw new Error(`Unknown building ${space.building} for ${space.id}`);
  return [b.lat, b.lng];
}

/** Great-circle distance in metres. */
export function distanceM(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Walking time at ~80 m/min with a 1.3 detour factor for campus paths. */
export function walkMinutes(m: number): number {
  return Math.max(1, Math.round((m * 1.3) / 80));
}

export function fmtDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

export function directionsUrl(space: Space): string {
  const [lat, lng] = coordsOf(space);
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}
