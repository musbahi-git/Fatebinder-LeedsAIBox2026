import { test, expect } from '@playwright/test';
import { enterGame, snapshot } from './helpers.js';

test('the cave loads, connects, and shows the first task without errors', async ({ page }) => {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`page: ${err.message}`));

  await page.goto(`/?e2e=${Date.now()}`);
  await expect(page).toHaveTitle(/Fatebinder/);
  await expect(page.locator('#hud-room')).toContainText('Room: test', { timeout: 30_000 });
  await page.waitForFunction(() => window.__fatebinder, null, { timeout: 30_000 });

  await expect(page.locator('#hud-hp')).toHaveText('HP: 100');
  await expect(page.locator('#hud-ore')).toHaveText('Ore: 0');
  await expect(page.locator('#deed-panel')).toContainText('Break ten blocks');
  await expect(page.locator('.deed-count')).toHaveText('0 / 10 blocks');
  await expect(page.locator('#instructions')).toContainText('Shift to Sprint');
  await expect(page.locator('#instructions')).toContainText('C to Crouch');

  expect(errors).toEqual([]);
});

test('clicking the start screen takes pointer lock and starts the game', async ({ page }) => {
  await enterGame(page);
  const state = await snapshot(page);
  expect(state.health).toBe(100);
  expect(state.deed).toBe('first-cut');
  await expect(page.locator('#crosshair')).toBeVisible();
});

test('walking accelerates and moves the body through the cave', async ({ page }) => {
  await enterGame(page);
  const start = (await snapshot(page)).body;

  await page.keyboard.down('w');
  await expect.poll(async () => {
    const body = (await snapshot(page)).body;
    return Math.hypot(body.x - start.x, body.z - start.z);
  }, { timeout: 15_000 }).toBeGreaterThan(0.2);

  const moving = (await snapshot(page)).body;
  expect(Math.hypot(moving.vx, moving.vz)).toBeGreaterThan(0.5);
  await page.keyboard.up('w');

  await expect.poll(async () => {
    const body = (await snapshot(page)).body;
    return Math.hypot(body.vx, body.vz);
  }, { timeout: 10_000 }).toBeLessThan(0.2);
});

test('jumping leaves the floor and the body rises', async ({ page }) => {
  await enterGame(page);
  const before = (await snapshot(page)).body;
  expect(before.onGround).toBe(true);

  await page.keyboard.down('Space');
  await expect.poll(async () => {
    const body = (await snapshot(page)).body;
    return body.y > before.y + 0.03 || body.vy > 0.5 || !body.onGround;
  }, { timeout: 10_000 }).toBe(true);
  await page.keyboard.up('Space');

  const airborne = (await snapshot(page)).body;
  expect(airborne.y).toBeGreaterThan(before.y);
});

test('mining a block advances the cave task', async ({ page }) => {
  await enterGame(page);
  const aimed = await page.evaluate(() => window.__fatebinder.aimAtSolid());
  expect(aimed).toBe(true);

  await expect.poll(async () => (await snapshot(page)).aim.canMine, { timeout: 10_000 }).toBe(true);
  const before = (await snapshot(page)).deedCounters.mine;

  await page.mouse.down();
  await page.mouse.up();

  await expect.poll(async () => (await snapshot(page)).deedCounters.mine, { timeout: 15_000 })
    .toBeGreaterThan(before);
  await expect(page.locator('.deed-count')).toContainText('/ 10 blocks');
});
