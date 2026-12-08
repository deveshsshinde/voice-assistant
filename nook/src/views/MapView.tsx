import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { COOL_SPOTS, SPOT_KIND_LABEL, type CoolSpot } from '../data/coolspots';
import { SPACES } from '../data/spaces';
import type { Space } from '../data/types';
import { BUILDINGS, coordsOf } from '../lib/geo';
import { decodeCampus } from '../lib/campus';
import { canUse } from '../lib/match';
import { useApp } from '../state';
import { computeStatus } from '../hours/status';
import { StatusPill } from '../ui/components';

// Everything except St James’s, fitted to every space there so no pin starts off-screen.
const MAIN_CAMPUS = L.latLngBounds(
  SPACES.filter((s) => s.campus !== "St James's").map((s) => coordsOf(s)),
);
const FIT = { padding: [28, 28] as [number, number] };
const ST_JAMES: L.LatLngExpression = [53.3399, -6.2948];

const GLYPH: Record<Space['category'], string> = {
  library: '📚',
  room: '👥',
  sensory: '🌙',
  social: '☕',
  computers: '💻',
  outdoor: '🌳',
  respite: '🛋️',
};

const SPOT_GLYPH: Record<CoolSpot['kind'], string> = {
  heritage: '🏛️',
  art: '🎨',
  social: '🍻',
  outdoor: '🌿',
  sport: '🏊',
  nature: '🌱',
  talks: '🎤',
  booking: '📅',
};
// Cool spots on the main campus (the Botanic Garden in Dartry is off this map's default view).
const ON_CAMPUS_SPOTS = COOL_SPOTS.filter((s) => s.campus === 'Main campus');

const CAMPUS = decodeCampus();

/**
 * Draws Trinity's campus plan (grounds, lawns, paths, building footprints and names) between the
 * street tiles and the pins, so buildings are easy to recognise even if the tiles fail to load.
 */
function addCampusPlan(m: L.Map) {
  m.createPane('campus').style.zIndex = '250';
  m.createPane('campusLabels').style.zIndex = '350';
  const pane = 'campus';
  const renderer = L.svg({ pane, padding: 0.5 });
  const opts = (className: string): L.PolylineOptions => ({ pane, renderer, className, interactive: false });
  for (const ring of CAMPUS.outline) L.polygon(ring, opts('cp-grounds')).addTo(m);
  for (const g of CAMPUS.green) L.polygon(g.ring, opts(g.pitch ? 'cp-pitch' : 'cp-green')).addTo(m);
  for (const p of CAMPUS.paths) L.polyline(p.line, opts(p.service ? 'cp-road' : 'cp-path')).addTo(m);
  for (const b of CAMPUS.buildings) L.polygon(b, opts('cp-building')).addTo(m);
  // Name only the buildings and squares that have a study space or cool spot, from Trinity's own
  // campus-map database. Squares and lawns (ids 5000+) are styled as open areas.
  const used = new Set([...SPACES.map((s) => s.building), ...COOL_SPOTS.flatMap((s) => (s.building ? [s.building] : []))]);
  for (const b of Object.values(BUILDINGS)) {
    if (!used.has(b.id) || b.id === '148') continue; // St James's Hospital is off this plan
    L.marker([b.lat, b.lng], {
      pane: 'campusLabels',
      interactive: false,
      keyboard: false,
      icon: L.divIcon({ className: Number(b.id) >= 5000 ? 'cp-label cp-area' : 'cp-label', html: `<span>${esc(b.name)}</span>`, iconSize: [0, 0] }),
    }).addTo(m);
  }
  m.attributionControl.addAttribution('Campus plan: OpenStreetMap contributors (ODbL)');
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function MapView({
  selected,
  selectedSpot,
  showSpots = false,
  onSelect,
  compact,
}: {
  selected?: string;
  selectedSpot?: string;
  showSpots?: boolean;
  onSelect?: (id: string) => void;
  compact?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const { statusOf, profile, geo, askGeo, hours, now } = useApp();
  const [spotsOn, setSpotsOn] = useState(showSpots);
  useEffect(() => setSpotsOn(showSpots || !!selectedSpot), [showSpots, selectedSpot]);
  const [peek, setPeek] = useState<{ spaces: Space[]; sameSpot: boolean } | null>(null);
  const [zoom, setZoom] = useState(0);
  const [noTiles, setNoTiles] = useState(false);
  const peekRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true, minZoom: 13, maxZoom: 19 });
    m.fitBounds(MAIN_CAMPUS, FIT);
    let tileErrors = 0;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
      .on('tileerror', () => {
        if (++tileErrors === 4) setNoTiles(true);
      })
      .on('tileload', () => {
        tileErrors = 0;
        setNoTiles(false);
      })
      .addTo(m);
    addCampusPlan(m);
    setZoom(m.getZoom());
    const zoomClass = () => el.current?.classList.toggle('show-labels', m.getZoom() >= 17);
    zoomClass();
    m.on('zoomend', () => {
      setZoom(m.getZoom());
      zoomClass();
    });
    layer.current = L.layerGroup().addTo(m);
    meLayer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);

  // One marker per location; locations closer than ~40px on screen are merged into a cluster,
  // so pins never sit on top of each other at any zoom.
  useEffect(() => {
    const lg = layer.current;
    const m = map.current;
    if (!lg || !m || !zoom) return;
    lg.clearLayers();
    if (spotsOn) {
      for (const sp of ON_CAMPUS_SPOTS) {
        const st = computeStatus(sp.hours, hours.schedules, now);
        const tone = sp.hours.kind === 'unknown' ? 'unknown' : st.state === 'open' ? (st.closingSoon ? 'soon' : 'open') : st.state;
        const isSel = sp.id === selectedSpot;
        const icon = L.divIcon({
          className: '',
          html: `<span class="marker spot m-${tone}${isSel ? ' sel' : ''}">${SPOT_GLYPH[sp.kind]}</span>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        const label = `${sp.name} (${SPOT_KIND_LABEL[sp.kind]})`;
        L.marker(sp.coords, { icon, title: esc(label), alt: label, riseOnHover: true, keyboard: true, zIndexOffset: isSel ? 1000 : 0 })
          .on('click', () => {
            window.location.hash = `#/cool/${sp.id}`;
          })
          .addTo(lg);
      }
      return;
    }
    type Group = { pos: [number, number]; px: L.Point; spaces: Space[]; spots: number };
    const byLoc = new Map<string, Group>();
    for (const s of SPACES) {
      if (!canUse(s, profile)) continue;
      const pos = coordsOf(s);
      const key = `${pos[0].toFixed(4)},${pos[1].toFixed(4)}`;
      const g = byLoc.get(key) ?? { pos, px: m.project(pos, zoom), spaces: [], spots: 1 };
      g.spaces.push(s);
      byLoc.set(key, g);
    }
    // Greedy merge, biggest groups first so they keep their own position.
    const groups: Group[] = [];
    for (const g of [...byLoc.values()].sort((a, b) => b.spaces.length - a.spaces.length)) {
      const near = groups.find((h) => h.px.distanceTo(g.px) < 40);
      if (near) {
        near.spaces.push(...g.spaces);
        near.spots += 1;
      } else groups.push({ ...g, spaces: [...g.spaces] });
    }
    const rank = (sp: Space) => {
      const st = statusOf(sp);
      return st.state === 'open' ? (st.closingSoon ? 1 : 0) : st.state === 'closed' ? 2 : 3;
    };
    for (const g of groups) {
      g.spaces.sort((a, b) => rank(a) - rank(b));
      const lead = g.spaces[0];
      const st = statusOf(lead);
      const tone = st.state === 'open' ? (st.closingSoon ? 'soon' : 'open') : st.state;
      const isSel = !!selected && g.spaces.some((x) => x.id === selected);
      const n = g.spaces.length;
      const count = n > 1 ? `<b class="count">${n}</b>` : '';
      const title = n > 1 ? `${n} spaces: ${g.spaces.map((x) => x.name).join(', ')}` : lead.name;
      const icon = L.divIcon({
        className: '',
        html: `<span class="marker m-${tone}${isSel ? ' sel' : ''}${g.spots > 1 ? ' cluster' : ''}">${GLYPH[lead.category]}${count}</span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      const mk = L.marker(g.pos, { icon, title: esc(title), alt: title, riseOnHover: true, keyboard: true, zIndexOffset: isSel ? 1000 : 0 });
      mk.on('click', () => {
        if (n === 1 && onSelect) return onSelect(lead.id);
        if (g.spots > 1 && m.getZoom() < m.getMaxZoom() - 1) {
          // A cluster of different buildings: zoom in until they separate.
          const b = L.latLngBounds(g.spaces.map((x) => coordsOf(x)));
          return m.flyToBounds(b.pad(0.6), { maxZoom: Math.min(m.getZoom() + 3, m.getMaxZoom()), duration: 0.5 });
        }
        setPeek({ spaces: g.spaces, sameSpot: g.spots === 1 });
      });
      mk.addTo(lg);
    }
  }, [statusOf, profile, selected, onSelect, zoom, spotsOn, selectedSpot, hours, now]);

  // Escape closes the peek card; focus moves into it when it opens.
  useEffect(() => {
    if (!peek) return;
    peekRef.current?.querySelector<HTMLElement>('a, button:not(.close)')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPeek(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [peek]);

  useEffect(() => {
    if (!selected || !map.current) return;
    const s = SPACES.find((x) => x.id === selected);
    if (s) {
      map.current.flyTo(coordsOf(s), Math.max(map.current.getZoom(), 17), { duration: 0.6 });
    }
  }, [selected]);

  useEffect(() => {
    if (!selectedSpot || !map.current) return;
    const sp = COOL_SPOTS.find((x) => x.id === selectedSpot);
    if (sp) map.current.flyTo(sp.coords, sp.campus === 'Main campus' ? Math.max(map.current.getZoom(), 17) : 15, { duration: 0.6 });
  }, [selectedSpot]);

  useEffect(() => {
    const lg = meLayer.current;
    if (!lg) return;
    lg.clearLayers();
    if (geo.status === 'ok' && geo.pos) {
      L.circleMarker(geo.pos, { radius: 8, color: '#fff', weight: 3, fillColor: '#2f6fec', fillOpacity: 1 }).addTo(lg);
    }
  }, [geo]);

  return (
    <div className={`map-wrap ${compact ? 'compact' : ''}`}>
      <div ref={el} className="map" role="region" aria-label={spotsOn ? 'Map of cool spots at Trinity' : 'Map of study spaces at Trinity'} />
      <div className="map-controls">
        <button type="button" className="map-btn" onClick={() => map.current?.fitBounds(MAIN_CAMPUS, FIT)}>
          Main campus
        </button>
        <button type="button" className={`map-btn ${spotsOn ? 'on' : ''}`} aria-pressed={spotsOn} onClick={() => (setPeek(null), setSpotsOn(!spotsOn))}>
          ★ Cool spots
        </button>
        <button type="button" className="map-btn" onClick={() => map.current?.flyTo(ST_JAMES, 16)}>
          St James’s
        </button>
        <button
          type="button"
          className="map-btn"
          onClick={() => {
            if (geo.status === 'ok' && geo.pos) map.current?.flyTo(geo.pos, 17);
            else askGeo();
          }}
        >
          {geo.status === 'asking' ? 'Locating…' : 'Me'}
        </button>
      </div>
      {noTiles && <p className="map-notiles">Street map didn’t load. The campus plan and pins are still accurate.</p>}
      <div className="map-legend" aria-hidden>
        <span><i className="lg open" /> Open</span>
        <span><i className="lg soon" /> Closing soon</span>
        <span><i className="lg closed" /> Closed</span>
        <span><i className="lg unknown" /> Unconfirmed</span>
      </div>
      {peek && (
        <div
          ref={peekRef}
          className="map-peek"
          role="dialog"
          aria-label={peek.spaces.length > 1 ? `${peek.spaces.length} spaces here` : peek.spaces[0].name}
        >
          <button type="button" className="icon-btn close" aria-label="Close" onClick={() => setPeek(null)}>
            ×
          </button>
          {peek.spaces.length === 1 ? (
            <>
              <p className="eyebrow">{peek.spaces[0].where}</p>
              <h3>{peek.spaces[0].name}</h3>
              <StatusPill status={statusOf(peek.spaces[0])} />
              <a className="btn primary small" href={`#/space/${peek.spaces[0].id}`}>
                View details
              </a>
            </>
          ) : (
            <>
              <p className="eyebrow">
                {peek.spaces.length} spaces {peek.sameSpot ? 'in this building' : 'close together'}
              </p>
              <ul className="peek-list">
                {peek.spaces.map((sp) => (
                  <li key={sp.id}>
                    <a href={`#/space/${sp.id}`} onClick={() => setPeek(null)}>
                      <span className="peek-name">{sp.name}</span>
                      <StatusPill status={statusOf(sp)} compact />
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
