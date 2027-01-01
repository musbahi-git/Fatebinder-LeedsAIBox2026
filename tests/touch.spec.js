import { test, expect, devices } from '@playwright/test';
import { snapshot } from './helpers.js';

const { defaultBrowserType, ...phone } = devices['Pixel 7 landscape'];
test.use({ ...phone, deviceScaleFactor: 1 });

/** A finger that stays down, which Playwright's own tap cannot do. */
async function finger(page) {
  const client = await page.context().newCDPSession(page);
  const send = (type, points) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
  });
  return {
    press: (x, y) => send('touchStart', [[x, y]]),
    drag: (x, y) => send('touchMove', [[x, y]]),
    lift: () => send('touchEnd', []),
  };
}

test('a phone can walk, look, dig, answer and pause', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const Real = window.WebSocket;
    window.WebSocket = class extends Real {
      constructor(url) {
        super(url);
        window.__socket = this;
        window.__ores = [];
        this.addEventListener('message', (event) => {
          const { ChunkData } = JSON.parse(event.data);
          if (!ChunkData) return;
          const [chunk_x, chunk_y, chunk_z] = ChunkData.chunk;
          ChunkData.voxels.forEach((v, i) => {
            if (v === 2) window.__ores.push({ chunk_x, chunk_y, chunk_z, x: i % 16, y: Math.floor(i / 16) % 16, z: Math.floor(i / 256) });
          });
        });
      }
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__fatebinder);
  await expect(page.locator('.start-controls.for-touch')).toBeVisible();
  await page.locator('#start-solo').tap();
  // There is no mouse to lock, so the cave opens without asking for one.
  await expect.poll(async () => (await snapshot(page)).playing, { timeout: 30_000 }).toBe(true);
  await expect(page.locator('.touch-btn[data-touch="mine"]')).toBeVisible();

  const thumb = await finger(page);
  const before = await snapshot(page);
  await thumb.press(600, 120);
  await thumb.drag(520, 120);
  await thumb.lift();
  await expect.poll(async () => Math.abs((await snapshot(page)).aim.yaw - before.aim.yaw)).toBeGreaterThan(0.05);

  await thumb.press(100, 240);
  await thumb.drag(100, 170);
  await expect.poll(async () => {
    const { body } = await snapshot(page);
    return Math.hypot(body.x - before.body.x, body.z - before.body.z);
  }).toBeGreaterThan(0.3);
  await thumb.lift();
  await expect.poll(async () => {
    const { body } = await snapshot(page);
    return Math.hypot(body.vx, body.vz);
  }).toBeLessThan(0.2);

  expect(await page.evaluate(() => window.__fatebinder.aimAtSolid())).toBe(true);
  const dug = (await snapshot(page)).deedCounters.mine;
  const mine = await page.locator('.touch-btn[data-touch="mine"]').boundingBox();
  await thumb.press(mine.x + mine.width / 2, mine.y + mine.height / 2);
  await expect.poll(async () => (await snapshot(page)).deedCounters.mine).toBeGreaterThan(dug);
  await thumb.lift();

  await page.evaluate(() => window.__socket.send(JSON.stringify({ Mine: window.__ores[0] })));
  await expect(page.locator('#fate-modal')).toBeVisible();
  await page.locator('#fate-answer').fill('I would put out every lamp and leave them in the dark.');
  await page.locator('#fate-submit').tap();
  await expect.poll(async () => (await snapshot(page)).lastReading).toBe('model');
  await expect.poll(async () => (await snapshot(page)).playing).toBe(true);

  await page.evaluate(() => window.__fatebinder.skipCutscene());
  await page.locator('.touch-btn[data-touch="menu"]').tap();
  await expect(page.locator('#pause')).toBeVisible();
  await page.locator('#pause-resume').tap();
  await expect.poll(async () => (await snapshot(page)).playing).toBe(true);
  expect(errors).toEqual([]);
});

test('a phone that reports its glass as a stylus still plays by thumb', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => (/pointer|hover/.test(query) ? real('not all') : real(query));
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__fatebinder);
  await expect(page.locator('body')).toHaveClass(/touch/);
  await expect(page.locator('#instructions')).not.toContainText('Left click', { useInnerText: true });
});

test('holding a finger on a button does not select its words', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__fatebinder);
  const selectable = (selector) => page.locator(selector).evaluate((element) => getComputedStyle(element).userSelect);
  expect(await selectable('#start-crew')).toBe('none');
  expect(await selectable('#start-name')).toBe('text');
  expect(await selectable('#fate-answer')).toBe('text');
});
