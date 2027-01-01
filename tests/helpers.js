import { expect } from '@playwright/test';

/** Load the game, wait for the world, and take pointer lock. */
export async function enterGame(page) {
  await page.goto(`/?e2e=${Date.now()}`);
  await expect(page.locator('#instructions')).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => window.__fatebinder, null, { timeout: 30_000 });
  await expect.poll(
    () => page.evaluate(() => Boolean(window.__fatebinder?.snapshot().id)),
    { timeout: 20_000 },
  ).toBe(true);

  await page.locator('#instructions').click();
  await expect.poll(
    () => page.evaluate(() => Boolean(document.pointerLockElement)),
    { timeout: 10_000 },
  ).toBe(true);
  await expect.poll(
    () => page.evaluate(() => window.__fatebinder.snapshot().body.onGround),
    { timeout: 20_000 },
  ).toBe(true);
}

export function snapshot(page) {
  return page.evaluate(() => window.__fatebinder.snapshot());
}

export function injectStrike(page, strike) {
  return page.evaluate((value) => window.__fatebinder.injectStrike(value), strike);
}
