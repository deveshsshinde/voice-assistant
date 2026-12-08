import { describe, expect, it } from 'vitest';
import { decodeCampus, decodeShape } from './campus';
import { BUILDINGS } from './geo';

describe('campus plan', () => {
  it('decodes delta-encoded points', () => {
    const pts = decodeShape('100,200 1,-2 -1,2', [53.34, -6.26], 1e5);
    const want = [
      [53.341, -6.258],
      [53.34101, -6.25802],
      [53.341, -6.258],
    ];
    expect(pts).toHaveLength(3);
    pts.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(want[i][0], 9);
      expect(p[1]).toBeCloseTo(want[i][1], 9);
    });
  });

  it('decodes the bundled plan into closed footprints near Trinity', () => {
    const plan = decodeCampus();
    expect(plan.buildings.length).toBeGreaterThan(100);
    expect(plan.outline.length).toBeGreaterThan(0);
    for (const b of plan.buildings) {
      expect(b[0]).toEqual(b[b.length - 1]);
      for (const [lat, lng] of b) {
        expect(lat).toBeGreaterThan(53.339);
        expect(lat).toBeLessThan(53.348);
        expect(lng).toBeGreaterThan(-6.263);
        expect(lng).toBeLessThan(-6.244);
      }
    }
    expect(plan.source).toMatch(/OpenStreetMap/);
  });

  it('lines up with Trinity’s own building pins (each inside or within a few metres of a footprint)', () => {
    // Trinity's campus-map pins sit at or near building edges, so check the distance to the nearest
    // footprint edge rather than strict containment.
    const K = Math.cos((53.344 * Math.PI) / 180);
    const m = 111320;
    const segDist = (p: [number, number], a: [number, number], b: [number, number]) => {
      const ax = (a[1] - p[1]) * K * m, ay = (a[0] - p[0]) * m, bx = (b[1] - p[1]) * K * m, by = (b[0] - p[0]) * m;
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(ax + t * dx, ay + t * dy);
    };
    const inPoly = ([y, x]: [number, number], r: [number, number][]) => {
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [yi, xi] = r[i];
        const [yj, xj] = r[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const plan = decodeCampus();
    for (const id of ['56', '55', '58', '195', '246', '251']) {
      const b = BUILDINGS[id];
      if (plan.buildings.some((r) => inPoly([b.lat, b.lng], r))) continue;
      let best = Infinity;
      for (const r of plan.buildings) for (let i = 1; i < r.length; i++) best = Math.min(best, segDist([b.lat, b.lng], r[i - 1], r[i]));
      expect(best, b.name).toBeLessThan(6);
    }
  });
});
