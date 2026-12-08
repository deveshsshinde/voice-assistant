/**
 * End-to-end smoke test: serves dist/ with `vite preview`, then drives Chromium through every
 * main flow on desktop and phone sizes.
 *
 *   npm run e2e            (builds first)
 *
 * Needs Playwright with Chromium: `npm i -D playwright && npx playwright install chromium`.
 */
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const snapshot = require('../src/hours/snapshot.json');

const PORT = 4321;
const BASE = `http://localhost:${PORT}/`;
const results = [];

async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    results.push(['ok', name, Date.now() - t]);
  } catch (e) {
    results.push(['FAIL', name, Date.now() - t, e.message.split('\n')[0]]);
  }
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('preview server did not start');
}

(async () => {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

    /** New page with a set profile and a console-error collector. */
    const open = async (path, { mobile = false, profile = { who: 'ug', ds: false }, dark = false } = {}) => {
      const ctx = await browser.newContext({
        ...(mobile ? devices['iPhone 13'] : { viewport: { width: 1360, height: 860 } }),
        ...(dark ? { colorScheme: 'dark' } : {}),
      });
      const page = await ctx.newPage();
      page.errors = [];
      page.on('pageerror', (e) => page.errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/tile|Failed to load resource|api\/hours/.test(m.text())) page.errors.push(m.text());
      });
      if (profile) await page.addInitScript((p) => localStorage.setItem('nook.profile', JSON.stringify(p)), profile);
      await page.goto(BASE + path);
      return page;
    };
    const done = async (page) => {
      assert.deepEqual(page.errors, [], 'console errors');
      await page.context().close();
    };

    await step('home: hero counts open spaces (Tue 8 Dec, 15:10)', async () => {
      const p = await open('?now=2026-12-08T15:10#/');
      const h1 = await p.textContent('h1');
      assert.match(h1, /^\d+ of \d+ study spaces are open$/);
      const [openNow, total] = h1.match(/\d+/g).map(Number);
      assert.ok(openNow > 20 && openNow <= total, h1);
      assert.equal(await p.locator('.card').count(), total);
      await done(p);
    });

    await step('search narrows the list; clearing restores it', async () => {
      const p = await open('#/');
      await p.fill('input[type=search]', 'kinsella');
      const n = await p.locator('.card').count();
      assert.ok(n >= 1 && n <= 4, `${n} results`);
      // A space named after the search comes first, ahead of ones that only mention it.
      assert.match(await p.locator('.card h3').first().textContent(), /Kinsella/);
      await p.click('button[aria-label="Clear search"]');
      assert.ok((await p.locator('.card').count()) > 30);
      await done(p);
    });

    await step('Christmas: closure note, nothing open, "Open now" shows the empty state', async () => {
      const p = await open('?now=2026-12-27T12:00#/');
      assert.match(await p.textContent('.cal-note'), /closed for Christmas/);
      assert.match(await p.textContent('h1'), /^0 of/);
      await p.click('button.chip:has-text("Open now")');
      assert.equal(await p.locator('.card').count(), 0);
      await p.locator('.empty').waitFor();
      await done(p);
    });

    await step('space detail: hours table, booking link, share button', async () => {
      const p = await open('?now=2026-12-08T15:10#/space/boland-group-rooms');
      await p.locator('h1#space-title').waitFor();
      assert.ok((await p.locator('table tr').count()) >= 7);
      assert.ok(await p.locator('a[href*="libcal.com/reserve/librarygsr"]').count());
      assert.ok(await p.locator('button:has-text("Share")').count());
      await done(p);
    });

    await step('profile: switching to postgraduate unlocks the 1937 Reading Room', async () => {
      const p = await open('#/', { profile: null });
      const before = await p.locator('.card').count();
      await p.getByRole('button', { name: 'Set up' }).click();
      await p.getByLabel('Postgraduate').check();
      await p.getByRole('button', { name: 'Save', exact: true }).click();
      const after = await p.locator('.card').count();
      assert.ok(after > before, `${before} -> ${after}`);
      assert.ok(await p.locator('.card h3:has-text("1937")').count());
      await done(p);
    });

    await step('Find my spot: quiz returns ranked matches with reasons', async () => {
      const p = await open('?now=2026-12-08T15:10#/match');
      await p.click('[role=radio]:has-text("Deep focus")');
      await p.click('[role=radio]:has-text("Total silence")');
      await p.click('[role=radio]:has-text("Right now")');
      await p.locator('h2:has-text("Your best matches")').waitFor();
      const n = await p.locator('.cards .card').count();
      assert.ok(n >= 3 && n <= 5, `${n} results`);
      assert.ok(await p.locator('.why-yes').count());
      await done(p);
    });

    await step('Late night at 23:30: Kinsella open 24h, gates listed', async () => {
      const p = await open('?now=2026-12-08T23:30#/late');
      assert.match(await p.locator('.card').first().textContent(), /Kinsella[\s\S]*Open 24 hours/);
      assert.ok((await p.locator('.gate').count()) >= 5);
      await done(p);
    });

    await step('Books: subject search finds a library and floor', async () => {
      const p = await open('#/books');
      await p.fill('input[aria-label="Search subjects"]', 'law');
      assert.ok(await p.locator('.subject').count());
      await done(p);
    });

    await step('mobile map: pins never overlap, no sideways scroll, Esc closes the peek card', async () => {
      const p = await open('?now=2026-12-08T15:10#/map', { mobile: true });
      await p.locator('.marker').first().waitFor();
      await p.waitForTimeout(500);
      const min = await p.$$eval('.marker', (els) => {
        const c = els.map((e) => {
          const r = e.getBoundingClientRect();
          return [r.x + r.width / 2, r.y + r.height / 2];
        });
        let m = Infinity;
        for (let i = 0; i < c.length; i++)
          for (let j = i + 1; j < c.length; j++) m = Math.min(m, Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1]));
        return m;
      });
      assert.ok(min >= 34, `closest pins ${Math.round(min)}px apart`);
      const [inner, scroll] = await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
      assert.equal(inner, scroll, 'page wider than the phone');
      await p.locator('.marker:not(.cluster)').first().dispatchEvent('click');
      await p.locator('.map-peek').waitFor();
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('.map-peek').count(), 0);
      await done(p);
    });

    await step('live hours: /api/hours data is used and a Library notice is shown', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
      const p = await ctx.newPage();
      const live = JSON.parse(JSON.stringify(snapshot));
      live.kinsella.notices = ['Kinsella Hall is closed today for a test.'];
      await p.route('**/api/hours', (r) =>
        r.fulfill({ json: { fetchedAt: new Date().toISOString(), schedules: live, errors: {} } }),
      );
      await p.addInitScript(() => localStorage.setItem('nook.profile', JSON.stringify({ who: 'ug', ds: false })));
      await p.goto(BASE + '#/space/kinsella-hall');
      await p.locator('.src-badge.live').waitFor();
      assert.match(await p.textContent('.notice.warn'), /Library notice:.*closed today for a test/);
      await p.goto(BASE + '#/');
      await p.locator('.card').first().waitFor();
      assert.ok(await p.locator('.card:has-text("Kinsella") .tag:has-text("Library notice")').count());
      await ctx.close();
    });

    await step('dark mode follows the device setting', async () => {
      const p = await open('#/', { dark: true });
      const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.equal(bg, 'rgb(16, 21, 29)');
      await done(p);
    });

    await step('offline: the app reloads from the service worker cache', async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await p.goto(BASE);
      await p.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await p.reload();
      await p.waitForTimeout(2500); // the map code is preloaded and cached
      await ctx.setOffline(true);
      await p.reload();
      assert.match(await p.textContent('h1'), /study spaces are open/);
      await p.goto(BASE + '#/space/kinsella-hall');
      assert.match(await p.textContent('h1'), /Kinsella/);
      await ctx.close();
    });
  } finally {
    await browser?.close();
    server.kill();
  }

  for (const [s, name, ms, err] of results) console.log(`${s === 'ok' ? '✓' : '✗'} ${name} (${ms} ms)${err ? `\n    ${err}` : ''}`);
  const failed = results.filter((r) => r[0] !== 'ok').length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
