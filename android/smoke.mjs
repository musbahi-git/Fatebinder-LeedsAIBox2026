// Plays the first minutes of the Android app on whatever phone or emulator adb
// can see, the way a thumb would, against the live game server.
//
// Usage: node android/smoke.mjs path/to/fatebinder-android-debug.apk [pictures]
//
// It needs the debug build, because that is the one that lets a test look inside,
// and Node 22 or later.
// SLOW=10 waits ten times as long, for an emulator with no processor of its own.

import { _android } from '@playwright/test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const PKG = 'com.musbahi.fatebinder.test';
const SLOW = Number(process.env.SLOW) || 1;
const ADB = process.env.ANDROID_HOME ? path.join(process.env.ANDROID_HOME, 'platform-tools/adb') : 'adb';
const PORT = 9333;
const [apk, pictures = 'android-pictures'] = process.argv.slice(2);
await mkdir(pictures, { recursive: true });

const [device] = await _android.devices();
assert.ok(device, 'adb sees no device');
device.setDefaultTimeout(120_000 * SLOW);
const sh = async (command) => String(await device.shell(command));
const pause = (ms) => new Promise((r) => setTimeout(r, ms * Math.min(SLOW, 4)));
const note = (text) => console.log(`${new Date().toISOString().slice(11, 19)}  ${text}`);
const picture = async (name) => writeFile(path.join(pictures, `${name}.png`), await device.screenshot());

async function until(what, check, ms = 60_000) {
  const end = Date.now() + ms * SLOW;
  let last;
  while (Date.now() < end) {
    try { last = await check(); if (last) return last; } catch (error) { last = error.message; }
    await pause(400);
  }
  await picture('failed');
  throw new Error(`Waited ${(ms * SLOW) / 1000}s: ${what}. Last saw: ${JSON.stringify(last)}`);
}

const launch = () => sh(`am start -W -n ${PKG}/com.musbahi.fatebinder.MainActivity`);
const inFront = async () => /mCurrentFocus=.*?\s([\w.]+)\//.exec(await sh('dumpsys window | grep mCurrentFocus'))?.[1];
const back = () => sh('input keyevent KEYCODE_BACK');
const touch = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
const drag = (x1, y1, x2, y2, ms) => sh(`input swipe ${[x1, y1, x2, y2, ms].map(Math.round).join(' ')}`);
const type = (text) => sh(`input text '${text.replaceAll(' ', '%s')}'`);

await sh(`pm uninstall ${PKG}`).catch(() => {});
await device.installApk(apk);
await sh('settings put secure immersive_mode_confirmations confirmed');
// A machine this slow would otherwise take every tap for a finger held down.
if (SLOW > 1) await sh('settings put secure long_press_timeout 20000');
await launch();
note(`Android ${(await sh('getprop ro.build.version.release')).trim()}, web view ${/\(([\w.]+), ([\d.]+)\)/.exec(await sh('dumpsys webviewupdate'))?.[2] ?? 'unknown'}`);

if (process.env.EXPECT_OLD_WEB_VIEW) {
  await until('the message about an old web view', async () => /too old/.test(await sh('uiautomator dump /sdcard/ui.xml >/dev/null; cat /sdcard/ui.xml')));
  await picture('old-web-view');
  note('An old web view is explained rather than left as a black screen');
  await device.close();
  process.exit(0);
}

// The page is asked directly. Playwright would tell it that it is always being
// looked at, and then pressing Home goes unnoticed.
const problems = [];
const page = await until('the page to answer', async () => {
  const pid = (await sh(`pidof ${PKG}`)).trim();
  execFileSync(ADB, ['-s', device.serial(), 'forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
  const [{ url, webSocketDebuggerUrl }] = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  return url.endsWith('/game/index.html') && connect(webSocketDebuggerUrl);
});

async function connect(address) {
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const waiting = new Map();
  let count = 0;
  const send = (method, params) => new Promise((resolve) => {
    count += 1;
    waiting.set(count, resolve);
    socket.send(JSON.stringify({ id: count, method, params }));
  });
  socket.onmessage = ({ data }) => {
    const { id, result, method, params } = JSON.parse(data);
    waiting.get(id)?.(result);
    waiting.delete(id);
    if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') problems.push(params.args.map((a) => a.value ?? a.description).join(' '));
    if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(params.entry.text);
  };
  await send('Runtime.enable');
  await send('Log.enable');
  return {
    async evaluate(what, given) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression: `(${what})(${JSON.stringify(given) ?? ''})`, returnByValue: true, awaitPromise: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
    close: () => socket.close(),
  };
}
const snap = () => page.evaluate(() => window.__fatebinder.snapshot());

// Where something on the page is on the glass. Web views older than 128 measure
// inside a zoomed panel as though it were not zoomed.
const density = await page.evaluate(() => devicePixelRatio);
const where = (selector) => page.evaluate((which) => {
  const element = document.querySelector(which);
  element.scrollIntoView({ block: 'nearest' });
  const box = element.getBoundingClientRect();
  let zoom = 1;
  if (!('currentCSSZoom' in element)) for (let e = element; e; e = e.parentElement) zoom *= Number(getComputedStyle(e).zoom) || 1;
  return { x: (box.x + box.width / 2) * zoom, y: (box.y + box.height / 2) * zoom, top: box.top * zoom, bottom: box.bottom * zoom, height: innerHeight };
}, selector);
const visible = (selector) => page.evaluate((which) => document.querySelector(which).getClientRects().length > 0, selector);
const keyboard = async () => /mInputShown=true/.test(await sh('dumpsys input_method'));
const written = (selector) => page.evaluate((which) => document.querySelector(which).value, selector);
async function write(selector, text) {
  await tap(selector);
  await until(`${selector} to take the tap`, () => page.evaluate((which) => document.activeElement === document.querySelector(which), selector));
  await pause(1500);
  await type(text);
  await until(`${selector} to hold what was typed`, async () => (await written(selector)) === text);
}
async function tap(selector) {
  const spot = await where(selector);
  assert.ok(spot.y > 0 && spot.y < spot.height, `${selector} is not on screen: ${JSON.stringify(spot)}`);
  await touch(spot.x * density, spot.y * density);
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

await tap('.start-links a:last-child');
await until('the privacy page to open outside', async () => (await inFront()) !== PKG);
assert.match(await page.evaluate(() => location.href), /game\/index\.html$/);
await launch();
await until('the app to come back', async () => (await inFront()) === PKG);
note('The privacy page opens in the browser, not over the game');

await write('#start-name', 'Ada');
await picture('2-keyboard');
if (await keyboard()) {
  await back();
  await until('Back to put the keyboard away', async () => !(await keyboard()));
  note('The keyboard opens over the start screen, and Back closes only that');
} else note('This phone has no keyboard of its own to check');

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
await tap('#start-crew');
await until('the rules', () => visible('#rules'));
await picture('3-rules');
await back();
await until('Back to close the rules', async () => !(await visible('#rules')));
assert.equal((await snap()).session, null);
note('The rules come before other people, and Back declines them');

const asked = Date.now();
await tap('#start-solo');
await until('the cave to open', async () => (await snap()).playing, 150_000);
note(`In the cave after ${((Date.now() - asked) / 1000).toFixed(1)}s`);
await pause(2500);
await picture('4-cave');

const [w, h] = [size[0] * density, size[1] * density];
const before = await snap();
await until('a drag to turn the view', async () => {
  await drag(w * 0.8, h * 0.4, w * 0.6, h * 0.4, 400 * SLOW);
  return Math.abs((await snap()).aim.yaw - before.aim.yaw) > 0.05;
});
await drag(w * 0.12, h * 0.7, w * 0.12, h * 0.4, 1500 * SLOW);
await until('a thumb to walk', async () => {
  const { body } = await snap();
  return Math.hypot(body.x - before.body.x, body.z - before.body.z) > 0.4;
});
await page.evaluate(() => window.__fatebinder.aimAtSolid());
const broken = (await snap()).deedCounters;
const pick = await where('.touch-btn[data-touch="mine"]');
await drag(pick.x * density, pick.y * density, pick.x * density, pick.y * density, 900 * SLOW);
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
await until('Back to open the menu', () => visible('#pause'));
await picture('6-menu');
await tap('#pause-people');
await until('the people panel', () => visible('#people'));
await picture('7-people');
await back();
await until('Back to leave the people panel', async () => !(await visible('#people')));
await back();
await until('Back to return to the cave', async () => (await snap()).playing);
note('Back walks out of each panel in turn');

await sh('input keyevent KEYCODE_HOME');
await pause(2500);
await launch();
await until('the game to be paused on return', () => visible('#pause'));
await until('the sound to come back', async () => (await snap()).audio.state === 'running');
await page.evaluate(() => window.__socket.close(4000));
await pause(800);
const old = (await snap()).id;
await tap('#pause-resume');
await until('a dropped line to be picked up', async () => { const s = await snap(); return s.playing && s.id && s.id !== old && s.body.onGround; });
note('Home pauses the game, and a line lost meanwhile is picked up again');

await page.evaluate(() => window.__socket.send(JSON.stringify({ Mine: window.__ores.pop() })));
await until('a question', () => visible('#fate-modal'));
await pause(800);
await picture('8-question');
await write('#fate-answer', 'I would carry them out myself');
await picture('9-answering');
const room = await where('#fate-answer');
assert.ok(room.bottom > 20 && room.top < room.height - 10, `the answer box stays above the keyboard: ${JSON.stringify(room)}`);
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
// A connection that fails is tried again, and everything above needed one that worked.
const serious = problems.filter((problem) => !problem.startsWith('WebSocket connection to'));
assert.deepEqual(serious, []);
note(`No errors on the page, and ${problems.length - serious.length} connections that had to be tried again`);
page.close();
await device.close();
