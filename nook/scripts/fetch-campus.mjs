/**
 * Builds src/data/campus.json, the campus plan drawn under the map pins: Trinity's campus outline,
 * building footprints, lawns/pitches and paths, from OpenStreetMap (© OpenStreetMap contributors,
 * ODbL). Run occasionally to refresh:  node scripts/fetch-campus.mjs [out-file]
 *
 * Coordinates are stored compactly: integer steps of 1e-5° from `origin`, each point a delta from
 * the previous one ("dLat,dLng" pairs separated by spaces). See src/lib/campus.ts for the decoder.
 */
import { writeFileSync } from 'node:fs';

const BBOX = '-6.2625,53.3405,-6.2455,53.3468'; // left,bottom,right,top
const OUT = process.argv[2] ?? new URL('../src/data/campus.json', import.meta.url);
const today = new Date().toISOString().slice(0, 10);

const res = await fetch(`https://api.openstreetmap.org/api/0.6/map?bbox=${BBOX}`, {
  headers: { 'user-agent': 'nook-campus-map/1.0 (student study-space app)' },
});
if (!res.ok) throw new Error(`OSM API: HTTP ${res.status}`);
const x = await res.text();

const N = new Map();
for (const m of x.matchAll(/<node id="(\d+)"[^>]*?lat="([-\d.]+)" lon="([-\d.]+)"/g)) N.set(m[1], [+m[2], +m[3]]);
const tagsOf = (b) => {
  const t = {};
  for (const m of b.matchAll(/<tag k="([^"]+)" v="([^"]*)"/g)) t[m[1]] = m[2];
  return t;
};
const W = new Map();
for (const m of x.matchAll(/<way id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g)) {
  W.set(m[1], { id: m[1], nds: [...m[2].matchAll(/<nd ref="(\d+)"/g)].map((a) => a[1]), t: tagsOf(m[2]) });
}
const R = [];
for (const m of x.matchAll(/<relation id="(\d+)"[^>]*>([\s\S]*?)<\/relation>/g)) {
  R.push({
    id: m[1],
    mem: [...m[2].matchAll(/<member type="(\w+)" ref="(\d+)" role="([^"]*)"/g)].map((a) => ({ type: a[1], ref: a[2], role: a[3] })),
    t: tagsOf(m[2]),
  });
}
const coords = (w) => w.nds.map((n) => N.get(n)).filter(Boolean);

/** Join a multipolygon's outer ways end to end into closed rings. */
function rings(ways) {
  const segs = ways.map((w) => w.nds.slice()).filter((s) => s.length > 1);
  const out = [];
  while (segs.length) {
    let r = segs.shift();
    let guard = 0;
    while (r[0] !== r[r.length - 1] && guard++ < 500) {
      const i = segs.findIndex((s) => s[0] === r[r.length - 1] || s[s.length - 1] === r[r.length - 1]);
      if (i < 0) break;
      let s = segs.splice(i, 1)[0];
      if (s[0] !== r[r.length - 1]) s = s.reverse();
      r = r.concat(s.slice(1));
    }
    out.push(r.map((n) => N.get(n)).filter(Boolean));
  }
  return out;
}
const outerWays = (r) => r.mem.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => W.get(m.ref)).filter(Boolean);

// Trinity's own grounds (the main campus and its east-end sites), not other institutions nearby.
const uni = [];
for (const r of R) if (r.t.amenity === 'university' && /Trinity College/.test(r.t.name || '')) uni.push({ name: r.t.name, rings: rings(outerWays(r)) });
for (const w of W.values()) if (w.t.amenity === 'university' && /Trinity College/.test(w.t.name || '')) uni.push({ name: w.t.name, rings: [coords(w)] });
const campus = uni.filter((u) => !/Nursing/.test(u.name)).map((u) => u.rings[0]);

const inPoly = (p, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [yi, xi] = r[i];
    const [yj, xj] = r[j];
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const cen = (c) => {
  let a = 0;
  let b = 0;
  for (const p of c) {
    a += p[0];
    b += p[1];
  }
  return [a / c.length, b / c.length];
};
const inCampus = (c) => {
  const k = cen(c);
  return campus.some((r) => inPoly(k, r)) || c.filter((p) => campus.some((r) => inPoly(p, r))).length > c.length / 2;
};

// Douglas–Peucker simplification with a tolerance in metres.
const K = Math.cos((53.344 * Math.PI) / 180);
function dpOpen(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let mx = 0;
  let ix = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const dx = (b[1] - a[1]) * K;
    const dy = b[0] - a[0];
    const L = Math.hypot(dx, dy) || 1e-12;
    const d = Math.abs(dy * ((p[1] - a[1]) * K) - dx * (p[0] - a[0])) / L;
    if (d > mx) {
      mx = d;
      ix = i;
    }
  }
  if (mx * 111320 <= eps) return [a, b];
  return dpOpen(pts.slice(0, ix + 1), eps).slice(0, -1).concat(dpOpen(pts.slice(ix), eps));
}
function dp(pts, eps) {
  const a = pts[0];
  const z = pts[pts.length - 1];
  if (pts.length > 3 && a[0] === z[0] && a[1] === z[1]) {
    // Closed ring: split at the point farthest from the start, simplify each half.
    let mx = -1;
    let ix = 1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.hypot((pts[i][1] - a[1]) * K, pts[i][0] - a[0]);
      if (d > mx) {
        mx = d;
        ix = i;
      }
    }
    return dpOpen(pts.slice(0, ix + 1), eps).slice(0, -1).concat(dpOpen(pts.slice(ix), eps));
  }
  return dpOpen(pts, eps);
}

const O = [53.34, -6.26];
const enc = (c) => {
  let py = 0;
  let px = 0;
  const out = [];
  for (const p of c) {
    const y = Math.round((p[0] - O[0]) * 1e5);
    const x2 = Math.round((p[1] - O[1]) * 1e5);
    out.push(`${y - py},${x2 - px}`);
    py = y;
    px = x2;
  }
  return out.join(' ');
};

const buildings = [];
const green = [];
const paths = [];
for (const w of W.values()) {
  const t = w.t;
  if (!(t.building || t.leisure || t.landuse || t.highway || t.natural)) continue;
  const c = coords(w);
  if (c.length < 2 || !inCampus(c)) continue;
  if (t.building && c.length > 3) buildings.push(enc(dp(c, 0.7)));
  else if ((t.leisure && /park|pitch|garden/.test(t.leisure)) || t.landuse === 'grass' || t.natural === 'scrub')
    green.push((t.leisure === 'pitch' ? 'P ' : '') + enc(dp(c, 0.8)));
  else if (t.highway && /footway|pedestrian|path|service|steps|living_street/.test(t.highway) && t.area !== 'yes')
    paths.push((t.highway === 'service' ? 'S ' : '') + enc(dp(c, 0.8)));
}
for (const r of R) {
  if (!r.t.building) continue;
  for (const ring of rings(outerWays(r))) if (ring.length > 3 && inCampus(ring)) buildings.push(enc(dp(ring, 0.7)));
}

const doc = {
  source: `OpenStreetMap contributors (ODbL), map data downloaded ${today}`,
  origin: O,
  scale: 1e5,
  outline: campus.map((r) => enc(dp(r, 0.8))),
  buildings,
  green,
  paths,
};
writeFileSync(OUT, JSON.stringify(doc));
console.log(`campus plan: ${buildings.length} buildings, ${green.length} green areas, ${paths.length} paths`);
