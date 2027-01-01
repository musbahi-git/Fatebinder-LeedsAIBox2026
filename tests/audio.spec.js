import { test, expect } from '@playwright/test';
import { enterGame, snapshot } from './helpers.js';

test('the cave has sound, and the volume and voice settings reach it', async ({ page }) => {
  await page.addInitScript(() => {
    // A stand-in voice, so the spoken path runs on machines without one.
    window.__said = [];
    const voice = { name: 'Test', lang: 'en-GB', localService: true };
    Object.defineProperty(window, 'speechSynthesis', { value: {
      getVoices: () => [voice],
      cancel() {},
      speak(line) { window.__said.push(line.text); setTimeout(() => { line.onstart?.(); line.onend?.(); }, 20); },
    } });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  });
  await enterGame(page);
  let { audio } = await snapshot(page);
  expect(audio.state).toBe('running');
  expect(audio.ambience).toBe(true);

  await page.evaluate(() => window.__fatebinder.aimAtSolid());
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await snapshot(page)).audio.played.rock ?? 0).toBeGreaterThan(0);

  await page.evaluate(() => window.__fatebinder.speak('The stone hears you. It is not kind.'));
  await expect.poll(() => page.evaluate(() => window.__said)).toEqual(['The stone hears you.', 'It is not kind.']);

  await page.evaluate(() => document.exitPointerLock());
  await page.locator('#set-voice').uncheck();
  await page.locator('#set-volume').evaluate((el) => {
    el.value = '0.3';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  ({ audio } = await snapshot(page));
  expect(audio.voiceOn).toBe(false);
  expect(audio.volume).toBeCloseTo(0.3);
});
