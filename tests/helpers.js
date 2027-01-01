import { expect } from '@playwright/test';

/** Load the game, choose a cave, and wait until there is ground underfoot. */
export async function enterGame(page, { cave = '', name = '' } = {}) {
  await page.goto(`/?e2e=${Date.now()}`);
  await expect(page.locator('#instructions')).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => window.__fatebinder, null, { timeout: 30_000 });
  if (name) await page.locator('#start-name').fill(name);
  if (cave) await page.locator('#start-cave').fill(cave);
  await page.locator(cave ? '#start-crew' : '#start-solo').click();
  const agree = page.locator('.rules-agree');
  if (cave && await agree.isVisible()) await agree.click();
  await expect.poll(
    () => page.evaluate(() => {
      const snap = window.__fatebinder.snapshot();
      return Boolean(snap.id) && snap.body.onGround;
    }),
    { timeout: 30_000 },
  ).toBe(true);
  // Software rendering can outlast the click that asked for the mouse.
  const go = page.locator('#start-go');
  await expect.poll(async () => {
    if (await page.evaluate(() => Boolean(document.pointerLockElement))) return true;
    if (await go.isVisible()) await go.click().catch(() => {});
    return false;
  }, { timeout: 20_000 }).toBe(true);
}

export function snapshot(page) {
  return page.evaluate(() => window.__fatebinder.snapshot());
}

export function injectStrike(page, strike) {
  return page.evaluate((value) => window.__fatebinder.injectStrike(value), strike);
}
