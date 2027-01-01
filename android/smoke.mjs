// Plays the first minutes of the Android app on whatever phone or emulator adb
// can see, the way a thumb would, against the live game server.
//
// Usage: node android/smoke.mjs path/to/fatebinder-android-debug.apk [pictures]
//
// It needs the debug build, because that is the one that lets a test look inside.

import { _android } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const PKG = 'com.musbahi.fatebinder';
const [apk, pictures = 'android-pictures'] = process.argv.slice(2);
await mkdir(pictures, { recursive: true });

const [device] = await _android.devices();
assert.ok(device, 'adb sees no device');
device.setDefaultTimeout(120_000);
const sh = async (command) => String(await device.shell(command));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const note = (text) => console.log(`${new Date().toISOString().slice(11, 19)}  ${text}`);
const picture = async (name) => writeFile(path.join(pictures, `${name}.png`), await device.screenshot());

async function until(what, check, ms = 60_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await check(); if (last) return last; } catch (error) { last = error.message; }
    await pause(400);
  }
  await picture('failed');
  throw new Error(`Waited ${ms / 1000}s: ${what}. Last saw: ${JSON.stringify(last)}`);
}

const launch = () => sh(`am start -W -n ${PKG}/.MainActivity`);
const inFront = async () => /ResumedActivity.*?\s([\w.]+)\//.exec(await sh('dumpsys activity activities | grep -i ResumedActivity'))?.[1];
const back = () => sh('input keyevent KEYCODE_BACK');

await sh(`pm uninstall ${PKG}`).catch(() => {});
await device.installApk(apk);
await sh('settings put secure immersive_mode_confirmations confirmed');
await launch();
note(`Android ${(await sh('getprop ro.build.version.release')).trim()}, ${/versionName=(\S+)/.exec(await sh('dumpsys package com.google.android.webview'))?.[1] ?? 'unknown'} web view`);

if (process.env.EXPECT_OLD_WEB_VIEW) {
  await until('the message about an old web view', async () => (await device.info({ text: /too old/ })).text);
  await picture('old-web-view');
  note('An old web view is explained rather than left as a black screen');
  await device.close();
  process.exit(0);
}

const view = await device.webView({ pkg: PKG });
const page = await view.page();
const problems = [];
page.on('pageerror', (error) => problems.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
const snap = () => page.evaluate(() => window.__fatebinder.snapshot());

// Where something on the page is on the glass.
const density = await page.evaluate(() => devicePixelRatio);
async function tap(selector) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box, `${selector} is not on screen`);
  await device.input.tap({ x: Math.round((box.x + box.width / 2) * density), y: Math.round((box.y + box.height / 2) * density) });
}

await until('the game to start', () => page.evaluate(() => Boolean(window.__fatebinder)));
await pause(1500);
await picture('1-start');
const size = await page.evaluate(() => [innerWidth, innerHeight, document.body.classList.contains('touch')]);
assert.ok(size[0] > size[1], `landscape: ${size}`);
assert.equal(size[2], true, 'thumb controls are on');
note(`Start screen, ${size[0]} by ${size[1]}`);

await back();
await until('Back to put the app away', async () => (await inFront()) !== PKG);
await launch();
await until('the app to come back', async () => (await inFront()) === PKG);
note('Back on the start screen puts the app away, and it comes back');

await page.locator('.start-links a').last().scrollIntoViewIfNeeded();
await tap('.start-links a >> nth=1');
await until('the privacy page to open outside', async () => (await inFront()) !== PKG);
assert.match(page.url(), /game\/index\.html$/);
await launch();
await until('the app to come back', async () => (await inFront()) === PKG);
note('The privacy page opens in the browser, not over the game');

await page.locator('#start-name').scrollIntoViewIfNeeded();
await tap('#start-name');
await pause(1500);
await device.input.type('Ada');
await pause(600);
await picture('2-keyboard');
assert.equal(await page.locator('#start-name').inputValue(), 'Ada');
await back();
await pause(800);

// Collect where the ore is, so a question can be asked for.
await page.evaluate(() => {
  const Real = window.WebSocket;
  window.__ores = [];
  window.WebSocket = class extends Real {
    constructor(url) {
      super(url);
      window.__socket = this;
      this.addEventListener('message', ({ data }) => {
        const { ChunkData } = JSON.parse(data);
        if (!ChunkData) return;
        const [chunk_x, chunk_y, chunk_z] = ChunkData.chunk;
        ChunkData.voxels.forEach((v, i) => {
          if (v === 2) window.__ores.push({ chunk_x, chunk_y, chunk_z, x: i % 16, y: Math.floor(i / 16) % 16, z: Math.floor(i / 256) });
        });
      });
    }
  };
});
await page.locator('#start-crew').scrollIntoViewIfNeeded();
await tap('#start-crew');
await until('the rules', () => page.locator('#rules').isVisible());
await picture('3-rules');
await back();
await until('Back to close the rules', async () => !(await page.locator('#rules').isVisible()));
assert.equal((await snap()).session, null);
note('The rules come before other people, and Back declines them');

const asked = Date.now();
await page.locator('#start-solo').scrollIntoViewIfNeeded();
await tap('#start-solo');
await until('the cave to open', async () => (await snap()).playing, 150_000);
note(`In the cave after ${((Date.now() - asked) / 1000).toFixed(1)}s`);
await pause(2500);
await picture('4-cave');

const [w, h] = [size[0] * density, size[1] * density];
const before = await snap();
await device.input.swipe({ x: w * 0.8, y: h * 0.4 }, [{ x: w * 0.6, y: h * 0.4 }], 20);
await until('a drag to turn the view', async () => Math.abs((await snap()).aim.yaw - before.aim.yaw) > 0.05);
await sh(`input swipe ${Math.round(w * 0.12)} ${Math.round(h * 0.7)} ${Math.round(w * 0.12)} ${Math.round(h * 0.4)} 2500`);
await until('a thumb to walk', async () => {
  const { body } = await snap();
  return Math.hypot(body.x - before.body.x, body.z - before.body.z) > 0.4;
});
await page.evaluate(() => window.__fatebinder.aimAtSolid());
const broken = (await snap()).deedCounters;
for (let i = 0; i < 6; i += 1) { await tap('.touch-btn[data-touch="mine"]'); await pause(350); }
await until('the pick to break something', async () => JSON.stringify((await snap()).deedCounters) !== JSON.stringify(broken));
note('Looking, walking and mining by thumb');

await page.evaluate(() => {
  window.__said = 0;
  const real = window.fatebinderSpoken;
  window.fatebinderSpoken = (id, spoken) => { window.__said = spoken ? 1 : -1; real(id, spoken); };
  window.__fatebinder.speak('The cave has been listening to you walk.');
});
await pause(1200);
await picture('5-voice');
const said = await until('the phone to answer about its voice', () => page.evaluate(() => window.__said), 30_000);
note(said === 1 ? 'The phone read a line aloud' : 'This phone has no voice ready, and the game went on without it');

await back();
await until('Back to open the menu', () => page.locator('#pause').isVisible());
await picture('6-menu');
await tap('#pause-people');
await until('the people panel', () => page.locator('#people').isVisible());
await picture('7-people');
await back();
await until('Back to leave the people panel', async () => !(await page.locator('#people').isVisible()));
await back();
await until('Back to return to the cave', async () => (await snap()).playing);
note('Back walks out of each panel in turn');

await sh('input keyevent KEYCODE_HOME');
await pause(2500);
await launch();
await until('the game to be paused on return', () => page.locator('#pause').isVisible());
assert.equal((await snap()).audio.state, 'running');
await page.evaluate(() => window.__socket.close(4000));
await pause(800);
const old = (await snap()).id;
await tap('#pause-resume');
await until('a dropped line to be picked up', async () => { const s = await snap(); return s.playing && s.id && s.id !== old && s.body.onGround; });
note('Home pauses the game, and a line lost meanwhile is picked up again');

await page.evaluate(() => window.__socket.send(JSON.stringify({ Mine: window.__ores.pop() })));
await until('a question', () => page.locator('#fate-modal').isVisible());
await pause(800);
await picture('8-question');
await tap('#fate-answer');
await pause(1800);
await device.input.type('I would carry them out myself');
await pause(800);
await picture('9-answering');
const room = await page.evaluate(() => {
  const box = document.getElementById('fate-answer').getBoundingClientRect();
  return { top: box.top, bottom: box.bottom, height: innerHeight };
});
assert.ok(room.bottom > 20 && room.top < room.height - 10, `the answer box stays above the keyboard: ${JSON.stringify(room)}`);
await page.locator('#fate-submit').scrollIntoViewIfNeeded();
await tap('#fate-submit');
await until('a fate', async () => (await snap()).activeFates > 0);
assert.equal((await snap()).lastReading, 'model');
await pause(3500);
await picture('10-fate');
note('Answered with the keyboard, and the server read it');

const frames = await page.evaluate(() => new Promise((resolve) => {
  let n = 0; const start = performance.now();
  const tick = () => { n += 1; if (performance.now() - start > 4000) resolve(n / 4); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}));
note(`${frames.toFixed(0)} frames a second here`);
assert.deepEqual(problems, []);
note('No errors on the page');
await device.close();
