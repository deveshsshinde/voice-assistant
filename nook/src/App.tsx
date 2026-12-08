import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useMediaQuery, useRoute } from './lib/hooks';
import { useApp } from './state';
import { IconBook, IconInfo, IconList, IconMap, IconMoon, IconSpark, IconStar, IconUser, Logo } from './ui/icons';
import { CoolSpotDetail, CoolSpotsView } from './views/CoolSpotsView';
import { AboutView } from './views/AboutView';
import { BooksView } from './views/BooksView';
import { LateView } from './views/LateView';
import { MatchView } from './views/MatchView';
import { ProfileDialog } from './views/ProfileDialog';
import { SpaceDetail } from './views/SpaceDetail';
import { SpacesView } from './views/SpacesView';

const loadMap = () => import('./views/MapView');
const MapView = lazy(() => loadMap().then((m) => ({ default: m.MapView })));
const mapFallback = <div className="map-loading">Loading map…</div>;

/** Keeps the rest of the app working if the map can't load (e.g. offline before it was ever opened). */
class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="map-loading">The map couldn’t load. Check your connection; everything else still works.</div>
    ) : (
      this.props.children
    );
  }
}

const TABS = [
  { id: '', label: 'Spaces', icon: IconList },
  { id: 'map', label: 'Map', icon: IconMap, mobileOnly: true },
  { id: 'match', label: 'Find my spot', short: 'Match', icon: IconSpark },
  { id: 'late', label: 'Late night', short: 'Late', icon: IconMoon },
  { id: 'cool', label: 'Cool spots', short: 'Cool', icon: IconStar },
  { id: 'books', label: 'Books', icon: IconBook },
] as const;

function DublinClock() {
  const { now } = useApp();
  const txt = now.toLocaleString('en-IE', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Dublin' });
  return (
    <span className="clock" title="Current time in Dublin">
      {txt}
    </span>
  );
}

export default function App() {
  const [route, go] = useRoute();
  const wide = useMediaQuery('(min-width: 1000px)');
  const { profile, setProfile, profileSet } = useApp();
  const [profileOpen, setProfileOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const lastList = useRef('');

  const [head, arg] = route;
  const page = head ?? '';
  const isSpot = page === 'cool' && !!arg;
  const isDetail = (page === 'space' && !!arg) || isSpot;
  const tab = isSpot ? 'cool' : isDetail ? lastList.current : page === 'map' && wide ? '' : page;
  if (!isDetail && page !== 'about') lastList.current = tab;

  const routeKey = `${page}/${arg ?? ''}`;
  const lastRoute = useRef(routeKey);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    if (!isDetail) document.title = 'Nook · Trinity study-space finder';
    // After in-app navigation, move focus to the new page's heading so screen readers announce it.
    if (lastRoute.current === routeKey) return;
    lastRoute.current = routeKey;
    const h = mainRef.current?.querySelector<HTMLElement>('h1');
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }, [page, arg, isDetail, routeKey]);

  // Fetch the map code in the background once the list is on screen, so it is ready (and cached for
  // offline use) before anyone taps Map.
  useEffect(() => {
    const t = window.setTimeout(() => void loadMap().catch(() => {}), 1500);
    return () => window.clearTimeout(t);
  }, []);

  const back = useCallback(() => {
    if (window.history.length > 1) window.history.back();
    else go(lastList.current);
  }, [go]);

  const onSelect = useCallback((id: string) => wide && go(`space/${id}`), [wide, go]);

  let content: JSX.Element;
  if (isSpot) content = <CoolSpotDetail id={arg} onBack={back} />;
  else if (isDetail) content = <SpaceDetail id={arg} onBack={back} />;
  else if (page === 'about') content = <AboutView />;
  else if (tab === 'match') content = <MatchView />;
  else if (tab === 'late') content = <LateView />;
  else if (tab === 'books') content = <BooksView />;
  else if (tab === 'cool') content = <CoolSpotsView />;
  else if (tab === 'map')
    content = (
      <MapBoundary>
        <Suspense fallback={mapFallback}>
          <MapView />
        </Suspense>
      </MapBoundary>
    );
  else content = <SpacesView />;

  const showMapPane = wide;
  const mobileMap = !wide && tab === 'map' && !isDetail;

  return (
    <div className={`app ${wide ? 'wide' : 'narrow'} ${mobileMap ? 'map-mode' : ''}`}>
      <a href="#main" className="skip" onClick={(e) => (e.preventDefault(), mainRef.current?.focus())}>
        Skip to content
      </a>
      <header className="topbar">
        <a href="#/" className="brand">
          <Logo />
          <span className="brand-text">
            <span className="brand-name">nook</span>
            <span className="brand-sub"><span className="hide-narrow">Trinity study spaces · </span>unofficial</span>
          </span>
        </a>
        <div className="top-actions">
          <DublinClock />
          <button
            type="button"
            className={`icon-btn ${profileSet ? '' : 'pulse'}`}
            aria-label="Your profile: which spaces you can use"
            title={`Showing spaces for ${profile.who === 'pg' ? 'postgraduates' : 'undergraduates'}${profile.ds ? ' + DS-registered' : ''}`}
            onClick={() => setProfileOpen(true)}
          >
            <IconUser />
          </button>
          <a href="#/about" className="icon-btn" aria-label="About Nook and data sources">
            <IconInfo />
          </a>
        </div>
      </header>

      {wide && (
        <nav className="tabs" aria-label="Sections">
          {TABS.filter((t) => !('mobileOnly' in t)).map((t) => (
            <a key={t.id} href={`#/${t.id}`} className={`tab ${tab === t.id && page !== 'about' ? 'on' : ''}`} aria-current={tab === t.id ? 'page' : undefined}>
              <t.icon size={18} />
              {t.label}
            </a>
          ))}
        </nav>
      )}

      <main ref={mainRef} className="main" id="main" tabIndex={-1}>
        {!profileSet && !isDetail && page !== 'about' && tab !== 'cool' && !mobileMap && (
          <div className="banner">
            <span>Postgrad, or registered with the Disability Service? Unlock the spaces only you can use.</span>
            <button type="button" className="btn small" onClick={() => setProfileOpen(true)}>
              Set up
            </button>
            <button type="button" className="link-btn small" onClick={() => setProfile(profile)}>
              I’m an undergrad
            </button>
          </div>
        )}
        {content}
        <footer className="foot">
          Independent student project · not affiliated with Trinity College Dublin ·{' '}
          <a href="#/about">sources & disclaimer</a>
        </footer>
      </main>

      {showMapPane && (
        <aside className="map-pane" aria-label="Map">
          <MapBoundary>
            <Suspense fallback={mapFallback}>
              <MapView selected={isDetail && !isSpot ? arg : undefined} selectedSpot={isSpot ? arg : undefined} showSpots={tab === 'cool'} onSelect={onSelect} />
            </Suspense>
          </MapBoundary>
        </aside>
      )}

      {!wide && (
        <nav className="bottom-nav" aria-label="Sections">
          {TABS.map((t) => (
            <a key={t.id} href={`#/${t.id}`} className={tab === t.id && !isDetail && page !== 'about' ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined}>
              <t.icon size={22} />
              <span>{'short' in t ? t.short : t.label}</span>
            </a>
          ))}
        </nav>
      )}

      {profileOpen && <ProfileDialog initial={profile} onSave={setProfile} onClose={() => setProfileOpen(false)} />}
    </div>
  );
}
