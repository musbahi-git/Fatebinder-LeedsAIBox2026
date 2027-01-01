import { test, expect } from '@playwright/test';
import { enterGame, snapshot, injectStrike } from './helpers.js';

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
  await expect(page.locator('#instructions')).toContainText('Sprint');
  await expect(page.locator('#instructions')).toContainText('Crouch');
  await expect(page.locator('#instructions')).toContainText('Left click');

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

test('the pause menu holds settings that survive a reload', async ({ page }) => {
  test.setTimeout(180_000);
  await enterGame(page);
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('#pause')).toBeVisible();

  await page.locator('#set-sens').evaluate((el) => {
    el.value = '1.45';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#set-fov').evaluate((el) => {
    el.value = '86';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#set-invert').check();

  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('fatebinder.settings.v1') || '{}')))
    .toMatchObject({ sensitivity: 1.45, fov: 86, invertY: true });

  await page.reload();
  await page.waitForFunction(() => window.__fatebinder, null, { timeout: 30_000 });
  await expect(page.locator('#set-sens')).toHaveValue('1.45');
  await expect(page.locator('#set-fov')).toHaveValue('86');
  await expect(page.locator('#set-invert')).toBeChecked();
});

test('holding the mouse keeps the pick working', async ({ page }) => {
  await enterGame(page);
  expect(await page.evaluate(() => window.__fatebinder.aimAtSolid())).toBe(true);
  await expect.poll(async () => (await snapshot(page)).aim.canMine, { timeout: 15_000 }).toBe(true);

  const before = (await snapshot(page)).deedCounters.mine;
  await page.mouse.down();
  await expect.poll(async () => (await snapshot(page)).deedCounters.mine, { timeout: 20_000 })
    .toBeGreaterThanOrEqual(before + 2);
  await page.mouse.up();
});

test('a large fate stages a cutscene and gives the view back', async ({ page }) => {
  test.setTimeout(180_000);
  await enterGame(page);
  const state = await snapshot(page);
  expect(state.models.pickaxeVisible).toBe(true);
  expect(state.models.selfVisible).toBe(false);

  const during = await page.evaluate((strike) => {
    window.__fatebinder.injectStrike(strike);
    const snap = window.__fatebinder.snapshot();
    const overlay = document.getElementById('cutscene');
    return {
      cutscene: snap.cutscene,
      selfVisible: snap.models.selfVisible,
      pickaxeVisible: snap.models.pickaxeVisible,
      bodyClass: document.body.className,
      caption: overlay.querySelector('.cutscene-caption').textContent,
    };
  }, {
    target_id: state.id,
    source_id: state.id,
    source_name: 'You',
    source_answer: 'I will burn it all and leave them bleeding.',
    source_question: 'What do you do?',
    kind: 'gloom',
    pole: 'deep',
    magnitude: 0.7,
    duration: 20,
    tier: 5,
    label: 'The dark deepens.',
    note: 'The dark leans close.',
    hp_delta: 0,
    ore_multiplier: 1,
  });

  expect(during.cutscene).toMatch(/^dark:/);
  expect(during.bodyClass).toContain('cutscene');
  expect(during.caption).toContain('The dark comes close');
  expect(during.selfVisible).toBe(true);
  expect(during.pickaxeVisible).toBe(false);
  await page.waitForFunction(
    () => Number(getComputedStyle(document.getElementById('cutscene')).opacity) > 0.4,
    null,
    { timeout: 10_000 },
  );

  const after = await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    return window.__fatebinder.snapshot();
  });
  expect(after.cutscene).toBe(null);
  expect(after.models.selfVisible).toBe(false);
  await page.waitForFunction(() => window.__fatebinder.snapshot().models.pickaxeVisible, null, { timeout: 10_000 });
});
