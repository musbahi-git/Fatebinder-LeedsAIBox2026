import { test, expect } from '@playwright/test';
import { FAMILIES, effectsFor, poleByKey } from '../fate/effects.js';
import { enterGame, snapshot, injectStrike } from './helpers.js';

const strike = (id, key, { tier = 5, duration = 30 } = {}) => {
  const [kind, pole] = key.split(':');
  return {
    target_id: id, source_id: id, source_name: 'You', source_answer: 'I would keep all of it and run.', kind, pole, tier, duration,
    magnitude: effectsFor(kind).find((e) => e.pole === pole && e.tier === tier).magnitude, hp_delta: 0, ore_multiplier: 1,
  };
};

const land = async (page, key, options) => {
  const { id } = await snapshot(page);
  await page.evaluate(() => window.__fatebinder.clearFates());
  await injectStrike(page, strike(id, key, options));
  await page.evaluate(() => window.__fatebinder.skipCutscene());
};

/** How many different shades the picture has in it: a blank one has one or two. */
const look = (page) => page.evaluate(async () => {
  const to = Object.assign(document.createElement('canvas'), { width: 64, height: 36 });
  const g = to.getContext('2d', { willReadFrequently: true });
  let most = 0;
  // Some refreshes are skipped and have nothing in them to read.
  for (let turn = 0; turn < 6; turn += 1) {
    await new Promise((done) => { requestAnimationFrame(done); });
    g.drawImage(document.querySelector('body > canvas'), 0, 0, 64, 36);
    const { data } = g.getImageData(0, 0, 64, 36);
    const shades = new Set();
    for (let i = 0; i < data.length; i += 4) shades.add(`${data[i] >> 3},${data[i + 1] >> 3},${data[i + 2] >> 3}`);
    most = Math.max(most, shades.size);
  }
  return most;
});

/** One fate for each thing that can be asked for, rather than all two hundred. */
function oneOfEverything() {
  const wanted = new Map();
  for (const family of FAMILIES) {
    for (const pole of family.poles) {
      const fx = pole.fx(1);
      for (const group of ['see', 'rock', 'air', 'props', 'beings', 'world', 'view', 'light', 'held', 'push']) {
        for (const name in fx[group]) if (!wanted.has(`${group}.${name}`)) wanted.set(`${group}.${name}`, `${family.id}:${pole.id}`);
      }
    }
  }
  return [...new Set(wanted.values())];
}

// In parts, because without a graphics card each fate takes seconds to draw.
const PARTS = 6;
for (let part = 0; part < PARTS; part += 1) {
  test(`every shader and every creature a fate uses can be drawn, part ${part + 1} of ${PARTS}`, async ({ page }) => {
    test.setTimeout(420_000);
    const broken = [];
    page.on('console', (message) => {
      // Reading the picture back is slow, and the browser says so. That is this test's doing.
      if (/THREE|shader|WebGL/i.test(message.text()) && !/ReadPixels/.test(message.text())) broken.push(message.text().slice(0, 400));
    });
    page.on('pageerror', (error) => broken.push(error.message));
    await enterGame(page);
    const empty = [];
    for (const key of oneOfEverything().filter((_, i) => i % PARTS === part)) {
      await land(page, key);
      await page.waitForTimeout(500);
      if (await look(page) < 3) empty.push(key);
    }
    expect(broken).toEqual([]);
    expect(empty).toEqual([]);
  });
}

test('a fate is listed, runs out, and turns into the one it is tied to', async ({ page }) => {
  await enterGame(page);
  const next = poleByKey(poleByKey('frost:rime').then);
  await land(page, 'frost:rime', { tier: 4, duration: 4 });
  await expect(page.locator('.hud-fate-name')).toHaveText('Hard Rime');
  await expect(page.locator('.hud-fate-then')).toHaveText(`then ${next.label}`);
  await expect(page.locator('.hud-fate-name')).toHaveText(next.label, { timeout: 20_000 });
  expect((await snapshot(page)).fates[0].tier).toBe(3);
  await expect.poll(async () => (await snapshot(page)).activeFates, { timeout: 60_000 }).toBe(0);
});

test('fates push, carry and lift a body, and let go of it again', async ({ page }) => {
  await enterGame(page);
  const at = async () => (await snapshot(page)).body;
  const start = await at();
  await land(page, 'laughter:hiccups');
  await expect.poll(async () => (await at()).y - start.y, { timeout: 20_000 }).toBeGreaterThan(0.25);

  await page.evaluate(() => window.__fatebinder.clearFates());
  await expect.poll(async () => (await at()).onGround).toBe(true);
  const still = await at();
  await page.waitForTimeout(700);
  const after = await at();
  expect(Math.hypot(after.x - still.x, after.z - still.z)).toBeLessThan(0.05);

  await land(page, 'stillness:restless');
  await expect.poll(async () => { const now = await at(); return Math.hypot(now.x - still.x, now.z - still.z); }, { timeout: 20_000 }).toBeGreaterThan(0.6);
});

test('the web in the pause menu lights up with what you have met, and remembers', async ({ page }) => {
  await enterGame(page);
  await land(page, 'rot:spores');
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('#pause')).toHaveClass(/show/);
  await expect(page.locator('.web-count')).toHaveText('1 of 200 fates found');
  await expect(page.locator('.web-dot')).toHaveCount(200);
  await expect(page.locator('.web-dot.held')).toHaveCount(1);
  await expect(page.locator('.web-note')).toContainText('Spore Bloom');

  await enterGame(page);
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('.web-dot.known')).toHaveCount(1);
});

test('asking for less flicker keeps the fate and loses the flashing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fatebinder.settings.v1', JSON.stringify({ calm: true })));
  await enterGame(page);
  await land(page, 'thunder:lightning');
  const { felt, settings } = await snapshot(page);
  expect(settings.calm).toBe(true);
  expect(felt.air).toContain('rain');
  await page.waitForTimeout(6000);
  expect((await snapshot(page)).audio.played.thunder ?? 0).toBe(0);
});
