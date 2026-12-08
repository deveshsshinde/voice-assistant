# Nook: find a place to study at Trinity, right now

Nook is an **unofficial** study-space finder for Trinity College Dublin, in the
spirit of Cambridge's [Spacefinder](https://spacefinder.lib.cam.ac.uk/) and Leeds'
[Spacefinder](https://spacefinder.leeds.ac.uk/), brought to Trinity.
Nook answers one question: *where can I study right now, the way I like to study?*

**Live:** https://nook-tcd-devesh-b5f1.vercel.app ·
**Demo video (5 min, narrated):** https://youtu.be/DBApD7gFG-U (also at https://nook-tcd-devesh-b5f1.vercel.app/demo/nook-demo.mp4)

## Features

- **Spaces**: 42 study spaces across the main campus, the East End, St James's
  and the city centre. Each one carries a live open or closed status, its noise
  level, whether group work and food are allowed, PCs, booking links, step-free
  access and the official sources. Search ignores accents, and you can filter and
  sort by "best now", "open latest" or "nearest".
- **Live library hours**: the backend (`server/`) reads the
  official tcd.ie opening-hours pages for the Library, Hamilton, Stearne, Kinsella
  Hall, the 1937 Reading Room and the Map Library. It handles term and vacation
  periods, the Christmas closures and overnight 24-hour rooms. If the live fetch
  fails, the app falls back to a bundled snapshot (`npm run fetch-hours`).
- **Honest confidence**: hours are labelled *official* (from the live Library
  pages), *listed* (from the campus-map building hours) or *unconfirmed*. Nook
  never guesses.
- **Find my spot**: a four-question matcher (task, noise, must-haves and when)
  that ranks spaces and explains why each one fits.
- **Late night**: what stays open 24 hours, what is still open this evening,
  which campus gates are open, card-only or locked now, and the safety numbers
  from Trinity's orientation page.
- **Books**: which library and floor holds your subject, with Dewey ranges.
- **Map with a campus plan**: Leaflet with OpenStreetMap street tiles, plus
  Trinity's own building footprints, lawns, pitches, paths and campus outline
  drawn underneath the pins (bundled from OpenStreetMap, so it still shows if the
  tiles fail). Zoom in to see building names. Pins are coloured by live status,
  spaces in the same building are grouped, and "Me" shows your distance with
  consent.
- **Look before you go**: each space links the Library's 3D floor plans, its
  360° virtual tour and the building's page on Trinity's campus map, where
  Trinity publishes them.
- **Cool spots**: 11 places worth knowing beyond the desks (the Book of Kells,
  the Douglas Hyde Gallery, the Pav, College Park, the Sport Centre, the Long
  Room Hub, the Botanic Garden and more). Each one says whether you need to
  book, how (ticket, app, membership or room booking) and gives step-by-step
  directions to the official booking page.
- **How busy is it?**: students can anonymously report how busy an open space
  is. Reports from the last 90 minutes are combined, newer ones weighted more,
  and shown on the cards and the space page. Nothing personal is stored: rate
  limits use a salted hash of the IP address.
- **Trinity colours**: the palette follows Trinity's brand blue, in light and
  dark mode.
- **Profile**: undergrad or postgrad, and Disability Service registration, which
  unlocks restricted rooms such as the 1937 Reading Room or ATIC. Favourites are
  saved on your device.
- **Academic calendar**: the official Christmas closure (24 Dec 2026 to 3 Jan
  2027), Irish public holidays and exam sessions come from Trinity's 2026/27
  academic year structure. Campus-map hours and gate times give way to them, and
  the Spaces screen says when it is exam season.
- **Library notices**: if the Library posts an "urgent notice" banner, such as an
  unexpected closure, Nook shows it on the affected spaces.
- **Works offline**: a service worker keeps the app and the last live hours, so
  it opens with no signal. It follows the device's dark mode and can be
  installed to the home screen.
- **Accessible**: passes axe-core with zero violations on every view, in light
  and dark mode. It has keyboard navigation, focus management, a skip link and
  reduced-motion support.
- Responsive: a list-and-map split on desktop and a bottom-tab app on mobile. Map
  pins are clustered by screen distance, so they never overlap.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (parser, status engine, calendar, API, campus plan, filters, quiz)
npm run build      # type-check and build the production bundle in dist/
npm run e2e        # build, then the browser flows in e2e/smoke.cjs (needs Playwright + Chromium:
                   #   npm i -D playwright && npx playwright install chromium)
```

Add `?now=2026-12-25T12:00` to the URL to preview any moment, for example the
Christmas closure or 3am during exams.

## Backend

`server/` is a small JSON API written from scratch on web-standard
`Request`/`Response`, with no framework. The same handler runs on Vercel, in
`npm run dev` and in `vite preview`.

| Endpoint | What it returns |
| --- | --- |
| `GET /api/health` | Status, version and storage backend |
| `GET /api/openapi.json` | OpenAPI 3.1 description of every endpoint |
| `GET /api/spaces` | Study spaces, filterable by `noise`, `category`, `campus`, `group`, `open`, `q` |
| `GET /api/spaces/:id` | One space with its week of hours, explore links and busyness |
| `GET /api/cool-spots` | Cool spots, filterable by `kind` and `booking` |
| `GET /api/cool-spots/:id` | One cool spot with its booking steps |
| `GET /api/hours` | Live Library opening hours parsed from tcd.ie (cached for 1 hour) |
| `GET /api/busyness` | Current crowd-sourced busyness per space |
| `POST /api/reports` | `{ "spaceId", "level" }` to report busyness (rate-limited) |

Reports are kept in a private Vercel Blob document when
`BLOB_READ_WRITE_TOKEN` is set (writes use ETags, so concurrent reports aren't
lost), and in memory otherwise. Set `REPORT_SALT` to a random secret in
production.

## Deploy

`npm run build:vercel` builds the site and bundles the API with esbuild into
`.vercel/output` (Vercel's Build Output API). On Vercel, set the project's
**root directory to `nook`**, the framework to "Other", the install command to
`npm ci` and the build command to `npm run build:vercel`. Connect a private Blob
store and add `REPORT_SALT` to keep busyness reports between requests.

## Data sources

All facts come from public tcd.ie pages, and each space links its own sources:
- Library opening hours
- Library study-space pages
- The TCD Sense spaces and Sense Map
- The campus map building database
- The campus access-times page
- Student orientation safety information
- Trinity's academic year structure 2026/27 (closures and exam sessions)
- Library virtual tours and 3D floor plans
- Visit Trinity, the Douglas Hyde Gallery, Trinity Sport and the Long Room Hub
  (cool spots and how to book them)
- Campus plan: © OpenStreetMap contributors, available under the Open Database
  Licence (ODbL)

## How it was built

Nook was built with Claude Code, from planning to deployment: the React and
TypeScript app, the hand-written API in `server/`, the scraper that parses the
Library's opening-hours pages, the campus plan pipeline
(`scripts/fetch-campus.mjs`), the unit and browser tests, and the Vercel
deployment. Every fact in the app links back to the tcd.ie page it came from.

## Disclaimer

Nook is a student project. It is not affiliated with or endorsed by Trinity
College Dublin. Always check the official Library website before making plans
that depend on opening hours.
