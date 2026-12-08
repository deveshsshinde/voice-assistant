import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { SPACES } from '../data/spaces';
import type { Space } from '../data/types';
import { coordsOf } from '../lib/geo';
import { canUse } from '../lib/match';
import { useApp } from '../state';
import { StatusPill } from '../ui/components';

const MAIN_CAMPUS: L.LatLngBoundsExpression = [
  [53.3418, -6.2602],
  [53.3462, -6.2462],
];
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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function MapView({ selected, onSelect, compact }: { selected?: string; onSelect?: (id: string) => void; compact?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const { statusOf, profile, geo, askGeo } = useApp();
  const [peek, setPeek] = useState<Space[] | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true, minZoom: 13, maxZoom: 19 });
    m.fitBounds(MAIN_CAMPUS);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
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

  // One marker per location; spaces in the same building are grouped and listed together.
  useEffect(() => {
    const lg = layer.current;
    if (!lg) return;
    lg.clearLayers();
    const groups = new Map<string, { pos: [number, number]; spaces: Space[] }>();
    for (const s of SPACES) {
      if (!canUse(s, profile)) continue;
      const pos = coordsOf(s);
      const key = `${pos[0].toFixed(4)},${pos[1].toFixed(4)}`;
      const g = groups.get(key) ?? { pos, spaces: [] };
      g.spaces.push(s);
      groups.set(key, g);
    }
    const rank = (sp: Space) => {
      const st = statusOf(sp);
      return st.state === 'open' ? (st.closingSoon ? 1 : 0) : st.state === 'closed' ? 2 : 3;
    };
    for (const g of groups.values()) {
      g.spaces.sort((a, b) => rank(a) - rank(b));
      const lead = g.spaces[0];
      const st = statusOf(lead);
      const tone = st.state === 'open' ? (st.closingSoon ? 'soon' : 'open') : st.state;
      const isSel = !!selected && g.spaces.some((x) => x.id === selected);
      const count = g.spaces.length > 1 ? `<b class="count">${g.spaces.length}</b>` : '';
      const title = g.spaces.length > 1 ? `${g.spaces.length} spaces: ${g.spaces.map((x) => x.name).join(', ')}` : lead.name;
      const icon = L.divIcon({
        className: '',
        html: `<span class="marker m-${tone}${isSel ? ' sel' : ''}">${GLYPH[lead.category]}${count}</span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      const mk = L.marker(g.pos, { icon, title: esc(title), alt: title, riseOnHover: true, keyboard: true, zIndexOffset: isSel ? 1000 : 0 });
      mk.on('click', () => {
        if (onSelect && g.spaces.length === 1) onSelect(lead.id);
        else setPeek(g.spaces);
      });
      mk.addTo(lg);
    }
  }, [statusOf, profile, selected, onSelect]);

  useEffect(() => {
    if (!selected || !map.current) return;
    const s = SPACES.find((x) => x.id === selected);
    if (s) {
      map.current.flyTo(coordsOf(s), Math.max(map.current.getZoom(), 17), { duration: 0.6 });
    }
  }, [selected]);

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
      <div ref={el} className="map" role="region" aria-label="Map of study spaces at Trinity" />
      <div className="map-controls">
        <button type="button" className="map-btn" onClick={() => map.current?.fitBounds(MAIN_CAMPUS)}>
          Main campus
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
      <div className="map-legend" aria-hidden>
        <span><i className="lg open" /> Open</span>
        <span><i className="lg soon" /> Closing soon</span>
        <span><i className="lg closed" /> Closed</span>
        <span><i className="lg unknown" /> Unconfirmed</span>
      </div>
      {peek && (
        <div className="map-peek" role="dialog" aria-label={peek.length > 1 ? `${peek.length} spaces here` : peek[0].name}>
          <button type="button" className="icon-btn close" aria-label="Close" onClick={() => setPeek(null)}>
            ×
          </button>
          {peek.length === 1 ? (
            <>
              <p className="eyebrow">{peek[0].where}</p>
              <h3>{peek[0].name}</h3>
              <StatusPill status={statusOf(peek[0])} />
              <a className="btn primary small" href={`#/space/${peek[0].id}`}>
                View details
              </a>
            </>
          ) : (
            <>
              <p className="eyebrow">{peek.length} spaces in this building</p>
              <ul className="peek-list">
                {peek.map((sp) => (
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
