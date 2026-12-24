// A page opened right after a deploy stayed blank: the site served the new index.html while a new file under
// /assets/ still answered with index.html (200, text/html), which the browser refuses as a script, so the app
// never started (seen live on 2026-12-23). public/start-retry.js reloads until the files are there.
// The built app is served as Cloudflare serves it (n2-dist-server.js), under its Content-Security-Policy.
import { test, expect } from '@playwright/test';
import { serveDist } from './n2-dist-server.js';
import { buildTestState, STORAGE_KEY } from '../helpers.js';

const KEY = 'cpwtcv_start_retries';
const CARD = '[data-testid="resume-card"]';

let site;
test.beforeAll(async () => { site = await serveDist(); });
test.afterAll(async () => { await site.close(); });

/**
 * The site's answer for a file that is not there yet, for the first `times` requests of `file`; counts them. With
 * its nosniff header (public/_headers): without it Chromium calls such a stylesheet loaded, and fires no error.
 */
async function lateFile(page, file, times) {
  const seen = { asked: 0 };
  await page.route(file, (route) => {
    seen.asked += 1;
    return seen.asked <= times
      ? route.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' }, body: '<!doctype html><title>CPWT-CV</title><div id="root"></div>' })
      : route.continue();
  });
  return seen;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript((args) => localStorage.setItem(args.key, JSON.stringify(args.state)), { key: STORAGE_KEY, state: buildTestState('classic') });
});

for (const [what, file] of [['the main script', /\/assets\/index-[^/]+\.js$/], ['a file the main script imports', /\/assets\/react-[^/]+\.js$/]]) {
  test(`${what} is late: the page says so, and starts by itself once the file is there`, async ({ page }) => {
    const seen = await lateFile(page, file, 2);
    await page.goto(`${site.url}/#/`);
    await expect(page.locator('#root')).toContainText('Loading the latest version');
    await page.waitForSelector(CARD, { timeout: 25_000 });
    expect(seen.asked).toBeGreaterThan(2);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), KEY), 'a start that works clears the count').toBeNull();
  });
}

test('the stylesheet is late: the page gets its look by itself', async ({ page }) => {
  const seen = await lateFile(page, /\/assets\/index-[^/]+\.css$/, 1);
  await page.goto(`${site.url}/#/`);
  await expect.poll(() => seen.asked, { timeout: 10_000 }).toBeGreaterThan(1);
  await page.waitForSelector(CARD, { timeout: 20_000 });
  expect(await page.evaluate(() => [...document.styleSheets].some((s) => s.href?.includes('/assets/index-') && s.cssRules.length > 0))).toBe(true);
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), KEY)).toBeNull();
});

test('a file that never comes: the reloads stop, and the page says what to do', async ({ page }) => {
  await lateFile(page, /\/assets\/index-[^/]+\.js$/, Infinity);
  await page.addInitScript((key) => sessionStorage.setItem(key, '12'), KEY); // the minute of reloads is over
  await page.goto(`${site.url}/#/`);
  await expect(page.locator('#root')).toContainText('reload the page');
  let loads = 0;
  page.on('load', () => { loads += 1; });
  await page.waitForTimeout(6_000);
  expect(loads, 'no reload after the last one').toBe(0);
});

test('a page whose files are there loads once', async ({ page }) => {
  let loads = 0;
  page.on('load', () => { loads += 1; });
  await page.goto(`${site.url}/#/`);
  await page.waitForSelector(CARD, { timeout: 20_000 });
  await page.waitForTimeout(1_500);
  expect(loads).toBe(1);
});
