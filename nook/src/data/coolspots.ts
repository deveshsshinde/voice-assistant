/**
 * Cool spots: places at Trinity worth a visit beyond studying, with exactly how to get in.
 *
 * Every fact here comes from the page listed in `sources` (checked 8 Dec 2026). Where a detail is
 * not published (prices for guests, visiting slots), the text says so instead of guessing.
 */
import { week, type HoursSpec } from '../hours/status';
import type { Source } from './types';

export type SpotKind = 'heritage' | 'art' | 'social' | 'outdoor' | 'sport' | 'nature' | 'talks' | 'booking';

export const SPOT_KIND_LABEL: Record<SpotKind, string> = {
  heritage: 'Heritage',
  art: 'Art',
  social: 'Social',
  outdoor: 'Outdoors',
  sport: 'Sport',
  nature: 'Nature',
  talks: 'Talks & events',
  booking: 'Bookable rooms',
};

export type BookingNeed = 'none' | 'required' | 'membership' | 'varies' | 'limited';

export const BOOKING_LABEL: Record<BookingNeed, string> = {
  none: 'No booking needed',
  required: 'Booking required',
  membership: 'Membership + app booking',
  varies: 'Register per event',
  limited: 'Limited public access',
};

export interface BookingLink {
  url: string;
  label: string;
}

export interface Booking {
  need: BookingNeed;
  /** One line shown on the card. */
  summary: string;
  /** Step-by-step guidance, shown in order. */
  steps?: string[];
  links?: BookingLink[];
  /** What to bring on the day. */
  bring?: string[];
}

export interface CoolSpot {
  id: string;
  name: string;
  kind: SpotKind;
  /** Building id in Trinity's campus map database, when the spot is on one of its pages. */
  building?: string;
  coords: [number, number];
  /** The pin is placed by hand from the description, not taken from Trinity's map database. */
  approxPin?: boolean;
  campus: 'Main campus' | 'Off campus';
  where: string;
  tagline: string;
  description: string;
  highlights: string[];
  cost: string;
  hours: HoursSpec;
  booking: Booking;
  tips?: string[];
  access?: string;
  sources: Source[];
}

const S = {
  oldLibrary: { label: 'The Old Library (Library of Trinity College Dublin)', url: 'https://www.tcd.ie/library/old-library/' },
  longRoom: { label: 'The Long Room', url: 'https://www.tcd.ie/library/old-library/long-room/' },
  olrpFaq: { label: 'Old Library Redevelopment: FAQ', url: 'https://www.tcd.ie/old-library-campaign/faq/' },
  olrp: {
    label: 'Estates & Facilities: Old Library Redevelopment Project',
    url: 'https://www.tcd.ie/estatesandfacilities/services/capital-projects--planning/current-projects/old-library-redevelopment-project/',
  },
  kellsBook: { label: 'Visit Trinity: Book of Kells tickets', url: 'https://www.visittrinity.ie/book-of-kells/' },
  kellsExp: { label: 'Visit Trinity: Book of Kells Experience (students & staff)', url: 'https://www.visittrinity.ie/book-of-kells-experience/' },
  dhgAccess: {
    label: 'Disability Service: Douglas Hyde Gallery access & hours',
    url: 'https://www.tcd.ie/disability/physical-access-information/building/douglas-hyde-gallery/',
  },
  dhg: { label: 'The Douglas Hyde Gallery', url: 'https://thedouglashyde.ie/' },
  pavAccess: { label: 'Disability Service: Pavilion Bar access & hours', url: 'https://www.tcd.ie/disability/physical-access-information/building/pavillion-bar/' },
  pavUT: { label: 'University Times: An ode to the Pav (2024)', url: 'https://universitytimes.ie/2024/08/an-ode-to-the-pav/' },
  gates: { label: 'Trinity campus map: gate access times', url: 'https://www.tcd.ie/Maps/access-times.php' },
  pomodoro: {
    label: 'Trinity Art Collections: Arnaldo Pomodoro, Sfera con Sfera',
    url: 'https://www.tcd.ie/artcollections/engage/art-on-campus/arnaldo-pomodoro-sfera-con-sfera-bronze/',
  },
  pomodoroNews: {
    label: 'Trinity News & Events: Arnaldo Pomodoro has died (2025)',
    url: 'https://www.tcd.ie/news_events/articles/2025/italian-sculptor-arnaldo-pomodoro-the-creator-of-sfera-con-sfera-has-died/',
  },
  sport: { label: 'Trinity Sport: app, opening times & Christmas hours', url: 'https://www.tcd.ie/sport/' },
  sportFacilities: { label: 'Trinity Sport: facilities & facility hire', url: 'https://www.tcd.ie/sport/facilities/' },
  hub: { label: 'Trinity Long Room Hub: events', url: 'https://www.tcd.ie/trinitylongroomhub/events/' },
  rooms: { label: 'Library: Group Study Rooms', url: 'https://www.tcd.ie/library/using-library/study-rooms.php' },
  botanic: { label: 'Botany: Trinity College Botanic Garden', url: 'https://www.tcd.ie/botany/facilities/botanic-garden/' },
  botanicSite: { label: 'Trinity College Botanic Garden (garden website)', url: 'https://trinitybotanicgarden.ie/' },
} satisfies Record<string, Source>;

export const COOL_SPOTS: CoolSpot[] = [
  {
    id: 'book-of-kells',
    name: 'Book of Kells & the Long Room',
    kind: 'heritage',
    building: '56',
    coords: [53.343858, -6.256877],
    campus: 'Main campus',
    where: 'Old Library, between Front Square and Fellows’ Square',
    tagline: 'The 9th-century gospel book and the Long Room, free for Trinity students.',
    description:
      'Trinity’s most famous building. The visit runs through the Book of Kells exhibition and the Treasury, where a volume of the Book of Kells is on show, then up to the Long Room. About 90% of the Long Room’s books have been moved out for the Old Library Redevelopment Project, so right now you see the chamber as it has never looked before.',
    highlights: [
      'The Book of Kells, a 9th-century gospel manuscript',
      'The Long Room: nearly 65 metres long, lined with marble busts, with one of the few remaining copies of the 1916 Proclamation',
      'The Book of Kells Experience, an immersive exhibition in the red pavilion on New Square, is booked on the same site',
    ],
    cost: 'Free for current Trinity students and staff, who can bring up to 2 guests',
    hours: { kind: 'unknown', note: 'Visiting times are released per day on the Visit Trinity booking site.' },
    booking: {
      need: 'required',
      summary: 'Free, but you must book a timed ticket in advance with your student number.',
      steps: [
        'Open the Book of Kells booking page on Visit Trinity and pick a date and time.',
        'Type your Trinity student number into the promo code box.',
        'Choose the “TCD Staff/Student” ticket that then appears at the end of the ticket list.',
        'Bringing friends? Book a separate ticket for each guest, up to 2. Check the guest price shown before you pay.',
        'Bring your student card: it is checked at the door.',
      ],
      links: [
        { url: S.kellsBook.url, label: 'Book on Visit Trinity' },
        { url: S.kellsExp.url, label: 'Book of Kells Experience' },
      ],
      bring: ['Valid Trinity student card', 'Your booking confirmation'],
    },
    tips: [
      'Pre-booking is essential: summer slots go days ahead.',
      'The Old Library and Long Room stay open to visitors until the end of 2027. After that, restoration starts and the Book of Kells goes on show in the Printing House.',
    ],
    access: 'The Old Library is listed as accessible at all levels on Trinity’s campus map.',
    sources: [S.oldLibrary, S.longRoom, S.olrpFaq, S.olrp, S.kellsExp],
  },
  {
    id: 'douglas-hyde-gallery',
    name: 'The Douglas Hyde Gallery',
    kind: 'art',
    building: '58',
    coords: [53.34296, -6.25738],
    approxPin: true,
    campus: 'Main campus',
    where: 'Arts Building, left of the Nassau Street entrance',
    tagline: 'Trinity’s free contemporary art gallery. Just walk in.',
    description:
      'A gallery of contemporary art built into the Arts Building. The front door is on the left as you come in the Nassau Street entrance, with a bookshop at reception and two exhibition spaces below.',
    highlights: ['Free contemporary art exhibitions', 'Bookshop at the front desk', 'Two galleries: a large main space and a smaller lower gallery'],
    cost: 'Free',
    hours: {
      kind: 'weekly',
      week: week({ 2: '12:00-17:00', 3: '12:00-18:00', 4: '12:00-17:00', 5: '12:00-17:00', 6: '12:00-17:00' }),
      sourceLabel: 'Douglas Hyde Gallery hours on Trinity’s accessibility guide (closed Monday and Tuesday)',
      sourceUrl: S.dhgAccess.url,
    },
    booking: { need: 'none', summary: 'No ticket or booking: walk in during opening hours.' },
    tips: ['For accessible exhibition materials, ISL at events or a different visiting time, contact the gallery on +353 1 896 1116.'],
    access:
      'Accessible at all levels. 16 steps lead down to the main gallery, with lift access through the Arts Building and folding chairs on request.',
    sources: [S.dhgAccess, S.dhg],
  },
  {
    id: 'the-pav',
    name: 'The Pav (Pavilion Bar)',
    kind: 'social',
    building: '5010',
    coords: [53.34322, -6.25555],
    approxPin: true,
    campus: 'Main campus',
    where: 'The pavilion on College Park, first floor',
    tagline: 'The student bar and café on College Park, run for Trinity Sport.',
    description:
      'The Pavilion overlooks College Park, with the student bar and café upstairs and sports changing rooms below. It is owned by DUCAC, Trinity’s sporting body, and its profits go back into Trinity Sport.',
    highlights: ['Student bar and café', 'Views over College Park', 'Changing rooms with 24-hour keypad access for sports clubs'],
    cost: 'Free to go in: you pay for food and drink',
    hours: {
      kind: 'weekly',
      week: week({ 0: '12:00-23:00', 1: '12:00-23:00', 2: '12:00-23:00', 3: '12:00-23:00', 4: '12:00-23:00', 5: '12:00-23:00', 6: '12:00-23:00' }),
      sourceLabel: 'Pavilion Bar hours on Trinity’s accessibility guide',
      sourceUrl: S.pavAccess.url,
      note: 'That guide is not dated, and the Pav runs its own events, so check its social channels before a late visit.',
    },
    booking: { need: 'none', summary: 'No booking needed.' },
    access: 'Accessible at all levels.',
    sources: [S.pavAccess, S.pavUT],
  },
  {
    id: 'front-square',
    name: 'Front Square & the Campanile',
    kind: 'heritage',
    building: '5012',
    coords: [53.34421, -6.25719],
    approxPin: true,
    campus: 'Main campus',
    where: 'Through the Front Gate from College Green',
    tagline: 'The cobbled heart of Trinity, with the bell tower in the middle.',
    description:
      'The first thing you see through the Front Gate: cobbled squares with the Campanile bell tower at the centre. Campus legend says students who walk under the Campanile while its bell rings will fail their exams, so plenty walk around it.',
    highlights: ['The Campanile bell tower', 'Open to everyone in daytime', 'The Front Gate, Exam Hall and Chapel all face onto the squares'],
    cost: 'Free',
    hours: {
      kind: 'weekly',
      week: week({ 0: '07:00-24:00', 1: '07:00-24:00', 2: '07:00-24:00', 3: '07:00-24:00', 4: '07:00-24:00', 5: '07:00-24:00', 6: '07:00-24:00' }),
      sourceLabel: 'Front Gate open 07:00–00:00 (Trinity gate access times)',
      sourceUrl: S.gates.url,
    },
    booking: { need: 'none', summary: 'Open to all, no booking.' },
    sources: [S.gates],
  },
  {
    id: 'pomodoro',
    name: 'Sfera con Sfera (“the Pomodoro”)',
    kind: 'art',
    building: '55',
    coords: [53.34392, -6.25603],
    approxPin: true,
    campus: 'Main campus',
    where: 'Forecourt of the Eavan Boland Library (formerly the Berkeley Library)',
    tagline: 'Arnaldo Pomodoro’s bronze sphere outside the Boland Library.',
    description:
      'A cracked-open bronze sphere with a second sphere inside, hence the name, “sphere within sphere”. It is by the Italian sculptor Arnaldo Pomodoro, who gave it to the College in 1982, and stands in the forecourt of the Eavan Boland Library. Students call it “the Pomodoro”.',
    highlights: ['Bronze sculpture by Arnaldo Pomodoro, given in 1982', 'Right outside the Eavan Boland Library'],
    cost: 'Free',
    hours: {
      kind: 'weekly',
      week: week({ 0: '07:00-24:00', 1: '07:00-24:00', 2: '07:00-24:00', 3: '07:00-24:00', 4: '07:00-24:00', 5: '07:00-24:00', 6: '07:00-24:00' }),
      sourceLabel: 'Campus grounds: Front Gate open 07:00–00:00 (Trinity gate access times)',
      sourceUrl: S.gates.url,
    },
    booking: { need: 'none', summary: 'Outdoors and open to all.' },
    sources: [S.pomodoro, S.pomodoroNews],
  },
  {
    id: 'college-park',
    name: 'College Park',
    kind: 'outdoor',
    building: '5010',
    coords: [53.343063, -6.254281],
    campus: 'Main campus',
    where: 'The big green in the middle of campus, between the Library Complex and the East end',
    tagline: 'Trinity’s main green, cricket ground and lunch spot.',
    description:
      'The open playing fields at the centre of campus, ringed by benches. On a dry day it fills up with students eating lunch, and in summer you can watch cricket from the edge of the pitch.',
    highlights: ['Benches all around the pitch', 'Cricket in summer', 'The Pav on its edge'],
    cost: 'Free',
    hours: {
      kind: 'weekly',
      week: week({ 0: '07:00-24:00', 1: '07:00-24:00', 2: '07:00-24:00', 3: '07:00-24:00', 4: '07:00-24:00', 5: '07:00-24:00', 6: '07:00-24:00' }),
      sourceLabel: 'Campus grounds: Front Gate open 07:00–00:00 (Trinity gate access times)',
      sourceUrl: S.gates.url,
      note: 'Outdoor space: daylight and weather permitting. Keep off the pitch during matches.',
    },
    booking: { need: 'none', summary: 'Open to all, no booking.' },
    sources: [S.gates],
  },
  {
    id: 'sport-centre',
    name: 'Trinity Sport Centre',
    kind: 'sport',
    building: '251',
    coords: [53.343805, -6.249775],
    campus: 'Main campus',
    where: 'East end of campus',
    tagline: 'Pool, gym, classes and courts. Everything is booked in the Trinity Sport app.',
    description:
      'Trinity’s sport centre has a swimming pool, gym, fitness and wellness classes, and courts. The Trinity Sport app handles every booking, membership, class and payment.',
    highlights: ['Swimming pool and gym', 'Fitness and wellness classes and courses', 'Social sport and student clubs'],
    cost: 'Membership needed: see student prices in the Trinity Sport app',
    hours: {
      kind: 'weekly',
      week: week({
        0: '07:00-22:00',
        1: '07:00-22:00',
        2: '07:00-22:00',
        3: '07:00-22:00',
        4: '07:00-22:00',
        5: '09:00-17:30',
        6: '09:00-17:30',
      }),
      sourceLabel: 'Trinity Sport Centre opening times and Christmas hours (tcd.ie/sport)',
      sourceUrl: S.sport.url,
      ownHolidayHours: true,
      exceptions: {
        '2026-12-23': '07:00-19:00',
        '2026-12-24': 'closed',
        '2026-12-25': 'closed',
        '2026-12-26': 'closed',
        '2026-12-27': 'closed',
        '2026-12-28': 'closed',
        '2026-12-29': '10:00-17:30',
        '2026-12-30': '10:00-17:30',
        '2026-12-31': '10:00-15:30',
        '2027-01-01': 'closed',
        '2027-01-02': '09:00-17:30',
      },
    },
    booking: {
      need: 'membership',
      summary: 'Join and book classes, swims and courts in the Trinity Sport app.',
      steps: [
        'Download the Trinity Sport app.',
        'Complete the login process in the app before your first visit: Trinity Sport says every member must.',
        'Choose a membership in the app.',
        'Book classes, the pool and courts in the app, and pay there too.',
      ],
      links: [
        { url: S.sport.url, label: 'Trinity Sport: get the app' },
        { url: S.sportFacilities.url, label: 'Facility hire requests' },
      ],
      bring: ['Your phone with the Trinity Sport app'],
    },
    tips: [
      'The pool’s shallow-end floor is set at 0.9 m until further notice.',
      'The sauna closes every day from 2 to 3pm for cleaning.',
      'Changing rooms stay open 30 minutes after closing time.',
    ],
    sources: [S.sport, S.sportFacilities],
  },
  {
    id: 'group-study-rooms',
    name: 'Library group study rooms',
    kind: 'booking',
    building: '55',
    coords: [53.343746, -6.255976],
    campus: 'Main campus',
    where: 'Eavan Boland, Hamilton and John Stearne libraries',
    tagline: 'Book a room for your project group, free, in three libraries.',
    description:
      'Group study rooms are open during Library hours to registered students working together in groups of two or more. Each library has its own booking page.',
    highlights: ['Free to book', 'For groups of two or more', 'Eavan Boland, Hamilton and John Stearne libraries'],
    cost: 'Free for registered students',
    hours: { kind: 'library', key: 'complex', note: 'Rooms can be used during Library opening hours. These are the Library Complex hours.' },
    booking: {
      need: 'required',
      summary: 'Book online for a group of two or more. Add a group name so your team can find the room.',
      steps: [
        'Pick the library: Eavan Boland, Hamilton or John Stearne.',
        'Choose a free slot on its booking page and book for your group (two or more students).',
        'Enter a group name when you book.',
        'To check which room you got, open the booking page, choose the library and date, click “Confirmed Bookings” and search for your group name.',
      ],
      links: [
        { url: 'https://tcd-ie.libcal.com/reserve/librarygsr', label: 'Eavan Boland rooms' },
        { url: 'https://tcd-ie.libcal.com/reserve/hamiltongsr', label: 'Hamilton room' },
        { url: 'https://tcd-ie.libcal.com/reserve/stearnegsr', label: 'John Stearne rooms' },
      ],
      bring: ['Student card to enter the library'],
    },
    tips: ['Without a group name you can’t look the room up under “Confirmed Bookings” later.'],
    sources: [S.rooms],
  },
  {
    id: 'long-room-hub',
    name: 'Trinity Long Room Hub',
    kind: 'talks',
    building: '5007',
    coords: [53.34372, -6.25727],
    approxPin: true,
    campus: 'Main campus',
    where: 'Beside the Old Library, on Fellows’ Square',
    tagline: 'Public talks and debates from Trinity’s arts and humanities institute.',
    description:
      'Trinity’s Arts and Humanities Research Institute runs a public programme of panel discussions, lectures, workshops and seminars, including the “Behind the Headlines” series. Past events can be watched or listened to online.',
    highlights: ['Public panels, lectures and workshops', '“Behind the Headlines” series', 'Recordings of past events'],
    cost: 'See each event’s listing',
    hours: { kind: 'unknown', note: 'The Hub is open for events; times are on each event’s listing.' },
    booking: {
      need: 'varies',
      summary: 'Each event has its own listing with how to attend.',
      steps: ['Open the Hub’s events page.', 'Pick an event and follow the registration link on its listing, if it has one.'],
      links: [{ url: S.hub.url, label: 'Long Room Hub events' }],
    },
    sources: [S.hub],
  },
  {
    id: 'printing-house',
    name: 'The Printing House',
    kind: 'heritage',
    building: '40',
    coords: [53.34477, -6.25589],
    campus: 'Main campus',
    where: 'Off New Square',
    tagline: 'The 18th-century building that will be the Book of Kells’ next home.',
    description:
      'Trinity’s third-oldest building, restored to house the Book of Kells while the Old Library is conserved. From the end of 2027 visitors will see the manuscript here, followed by the Book of Kells Experience.',
    highlights: ['Trinity’s third-oldest building', 'Future home of the Book of Kells from the end of 2027'],
    cost: 'Free to see from outside',
    hours: { kind: 'unknown', note: 'Not open as a visitor attraction until the Book of Kells moves here.' },
    booking: { need: 'none', summary: 'Nothing to book yet: admire it from New Square.' },
    sources: [S.olrpFaq, S.olrp],
  },
  {
    id: 'botanic-garden',
    name: 'Trinity College Botanic Garden',
    kind: 'nature',
    coords: [53.3172, -6.2578],
    approxPin: true,
    campus: 'Off campus',
    where: 'Beside Trinity Hall, Dartry, Dublin 6',
    tagline: 'A research garden with glasshouses and Ireland’s threatened-plant seedbank.',
    description:
      'A multi-acre botanic garden in Dartry that supports Trinity’s botany teaching and research. It holds around 4,000 species, heated and unheated glasshouses and the Irish Threatened Plant Seedbank. The garden began as a physic garden on the main campus in 1687.',
    highlights: ['About 4,000 plant species', 'Glasshouses and arboretum', 'Irish Threatened Plant Seedbank', 'Next to Trinity Hall residences'],
    cost: 'Free at events',
    hours: {
      kind: 'weekly',
      week: week({ 0: '09:00-16:00', 1: '09:00-16:00', 2: '09:00-16:00', 3: '09:00-16:00', 4: '09:00-15:00' }),
      sourceLabel: 'Garden hours as published by the Botanic Garden (closed at weekends)',
      sourceUrl: S.botanicSite.url,
      note: 'These are the garden’s working hours. Public access is limited: visitors are invited in for events.',
    },
    booking: {
      need: 'limited',
      summary: 'Not open for casual visits. Go to an event or Open Day, or email the garden.',
      steps: [
        'Check the events calendar on the garden’s website for the next Open Day or event.',
        'For a visit linked to your course, email botanicgarden@tcd.ie.',
      ],
      links: [
        { url: S.botanicSite.url, label: 'Garden website & events' },
        { url: 'mailto:botanicgarden@tcd.ie', label: 'Email the garden' },
      ],
    },
    tips: ['Botany and Environmental Science undergraduates can apply for a 6-week summer internship at the garden.'],
    sources: [S.botanic, S.botanicSite],
  },
];

export const SPOT_BY_ID: Record<string, CoolSpot> = Object.fromEntries(COOL_SPOTS.map((s) => [s.id, s]));
