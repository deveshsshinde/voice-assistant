import type { Space } from './types';

/**
 * Ways to look around a space before going: the Library's 3D floor plans (Wagner Guide) and 360°
 * virtual tours (CloudPano), and the building's page on Trinity's own campus map.
 *
 * Every link below is copied from Trinity's pages:
 * - https://www.tcd.ie/library/using-library/360.php  ("Library Virtual Tours & 3D Floorplans")
 * - https://www.tcd.ie/Maps/map.php?b=<building id>   (one page per building in Trinity's map database)
 * The Library publishes 3D plans for the Boland, Lecky, Ussher, Hamilton and John Stearne libraries
 * only, so other buildings get the campus-map link alone.
 */
export const EXPLORE_SOURCE = 'https://www.tcd.ie/library/using-library/360.php';

const WAGNER = 'https://wagnerguide.com/c/trinitycollegedublin/';
const PLAN = {
  boland: { url: `${WAGNER}eavanbolandlibrary`, label: 'Eavan Boland Library' },
  lecky: { url: `${WAGNER}leckylibrary`, label: 'Lecky Library' },
  ussher: { url: `${WAGNER}ussher`, label: 'Ussher Library' },
  hamilton: { url: `${WAGNER}hamiltonlibrary`, label: 'Hamilton Library' },
  stearne: { url: `${WAGNER}johnstearnelibrary`, label: 'John Stearne Medical Library' },
} as const;

const TOUR = {
  complex: { url: 'https://app.cloudpano.com/tours/_JKNOIx10eo', label: 'Library Complex' },
  hamilton: { url: 'https://app.cloudpano.com/tours/BhcHd8gSh', label: 'Hamilton Library' },
  stearne: { url: 'https://app.cloudpano.com/tours/pc6zMSbWh', label: 'John Stearne Medical Library' },
} as const;

export interface ExploreLink {
  url: string;
  /** The building or tour the link opens, e.g. "Hamilton Library". */
  label: string;
}

export interface Explore {
  plan3d?: ExploreLink;
  tour360?: ExploreLink;
  campusMap: string;
}

export const campusMapUrl = (buildingId: string) => `https://www.tcd.ie/Maps/map.php?b=${encodeURIComponent(buildingId)}`;

export function exploreFor(space: Space): Explore {
  const out: Explore = { campusMap: campusMapUrl(space.building) };
  const libKey = space.hours.kind === 'library' ? space.hours.key : null;
  if (space.id.startsWith('lecky-')) {
    out.plan3d = PLAN.lecky;
    out.tour360 = TOUR.complex;
  } else if (space.building === '55') {
    out.plan3d = PLAN.boland;
    out.tour360 = TOUR.complex;
  } else if (space.building === '246') {
    // Ussher Library, including Kinsella Hall (floors 1–3 of the Ussher) and the ATIC.
    out.plan3d = PLAN.ussher;
    out.tour360 = TOUR.complex;
  } else if (libKey === 'hamilton') {
    out.plan3d = PLAN.hamilton;
    out.tour360 = TOUR.hamilton;
  } else if (libKey === 'stearne') {
    out.plan3d = PLAN.stearne;
    out.tour360 = TOUR.stearne;
  }
  return out;
}
