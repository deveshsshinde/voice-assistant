# Nook: find a place to study at Trinity, right now

Nook is an **unofficial** study-space finder for Trinity College Dublin, in the
spirit of Cambridge's [Spacefinder](https://spacefinder.lib.cam.ac.uk/) and Leeds'
[Spacefinder](https://spacefinder.leeds.ac.uk/). Trinity has no equivalent tool.
Nook answers one question: *where can I study right now, the way I like to study?*

## Features

- **Spaces**: 41 study spaces across the main campus, the East End, St James's
  and the city centre. Each one carries a live open or closed status, its noise
  level, whether group work and food are allowed, PCs, booking links, step-free
  access and the official sources. Search ignores accents, and you can filter and
  sort by "best now", "open latest" or "nearest".
- **Live library hours**: a serverless function (`api/hours.ts`) reads the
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
- **Map**: Leaflet with OpenStreetMap. Pins are coloured by live status, spaces
  in the same building are grouped, and "Me" shows your distance with consent.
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
npm test           # 47 unit tests (parser, status engine, calendar, API, filters, quiz)
npm run build      # type-check and build the production bundle in dist/
npm run e2e        # build, then 12 browser flows (needs Playwright + Chromium:
                   #   npm i -D playwright && npx playwright install chromium)
```

Add `?now=2026-12-25T12:00` to the URL to preview any moment, for example the
Christmas closure or 3am during exams.

## Deploy

The app is ready for Vercel. Import the repository and set the **root directory
to `nook`**. Vercel detects Vite, and `api/hours.ts` becomes a serverless
function that is cached for an hour at the edge.

## Data sources

All facts come from public tcd.ie pages, and each space links its own sources:
- Library opening hours
- Library study-space pages
- The TCD Sense spaces and Sense Map
- The campus map building database
- The campus access-times page
- Student orientation safety information
- Trinity's academic year structure 2026/27 (closures and exam sessions)

## Disclaimer

Nook is a student project. It is not affiliated with or endorsed by Trinity
College Dublin. Always check the official Library website before making plans
that depend on opening hours.
