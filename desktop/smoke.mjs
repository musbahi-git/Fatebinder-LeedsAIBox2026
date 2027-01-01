// Plays the first minute of a packaged build: enter alone, strike ore, answer
// the cave, and take the fate that comes back.
//
// Usage: node desktop/smoke.mjs desktop <path to the executable>
//        node desktop/smoke.mjs web <address of the unzipped web build>
//
// The web build is loaded inside a frame on another origin, the way itch.io
// shows it. Set GAME_SERVER to play it against a server other than the live one.

import { _electron, chromium } from '@playwright/test';
import { once } from 'node:events';
import { createServer } from 'node:http';
import path from 'node:path';

const [mode, target, shots] = process.argv.slice(2);
const outside = [];
const errors = [];

let app = null;
let browser = null;
let frame = null;
let page;
let game;
if (mode === 'desktop') {
  app = await _electron.launch({ executablePath: path.resolve(target), timeout: 90_000 });
  page = await app.firstWindow({ timeout: 90_000 });
} else {
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
}
page.setDefaultTimeout(90_000);

const local = /^(fatebinder:|blob:|data:|http:\/\/localhost|http:\/\/127\.0\.0\.1|ws:\/\/127\.0\.0\.1)/;
page.on('request', (request) => { if (!local.test(request.url())) outside.push(request.url()); });
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
await page.addInitScript((server) => {
  // Watch the game's own socket, to find ore and see the fate come back.
  const Real = window.WebSocket;
  window.__seen = { ores: [], prompts: 0, strikes: [], urls: [] };
  window.WebSocket = class extends Real {
    constructor(url) {
      super(server || url);
      window.__socket = this;
      window.__seen.urls.push(this.url);
      this.addEventListener('message', (event) => {
        const msg = JSON.parse(event.data);
        if (msg.FatePrompt) window.__seen.prompts += 1;
        if (msg.FateStrike) window.__seen.strikes.push(msg.FateStrike);
        if (msg.ChunkData) {
          const [chunk_x, chunk_y, chunk_z] = msg.ChunkData.chunk;
          msg.ChunkData.voxels.forEach((v, i) => {
            if (v === 2) window.__seen.ores.push({ chunk_x, chunk_y, chunk_z, x: i % 16, y: Math.floor(i / 16) % 16, z: Math.floor(i / 256) });
          });
        }
      });
    }
  };
}, process.env.GAME_SERVER ?? null);
if (mode === 'desktop') {
  await page.reload();
  game = page.mainFrame();
} else {
  frame = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end(`<body style="margin:0"><iframe src="${target}" allow="autoplay; fullscreen *; gamepad" style="border:0;width:100vw;height:100vh"></iframe>`);
  }).listen(0, '127.0.0.1');
  await once(frame, 'listening');
  await page.goto(`http://localhost:${frame.address().port}/`);
  game = await (await page.locator('iframe').elementHandle()).contentFrame();
}

const step = async (name, run) => {
  const started = Date.now();
  const value = await run();
  console.log(`ok  ${name}  ${((Date.now() - started) / 1000).toFixed(1)}s${value ? `  ${JSON.stringify(value)}` : ''}`);
};
const shoot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) }); };

await step('the start screen opens', () => game.waitForFunction(() => window.__fatebinder).then(() => {}));
await shoot('start');
await step('a cave opens with ground underfoot', async () => {
  await game.locator('#start-solo').click();
  await game.waitForFunction(() => {
    const snap = window.__fatebinder.snapshot();
    return snap.id && snap.body.onGround;
  });
  return game.evaluate(() => window.__seen.urls);
});
await step('the cave asks about the first ore', async () => {
  const go = game.locator('#start-go');
  if (await go.isVisible()) await go.click().catch(() => {});
  await game.waitForFunction(() => document.pointerLockElement);
  await game.waitForFunction(() => window.__seen.ores.length > 0);
  await game.evaluate(() => window.__socket.send(JSON.stringify({ Mine: window.__seen.ores[0] })));
  await game.locator('#fate-modal.show').waitFor();
});
await step('the bundled model reads the answer', async () => {
  const status = () => game.evaluate(async () => {
    const { modelStatus } = await import(new URL('fate/weaver.js', document.baseURI).href);
    return modelStatus();
  });
  for (let now = await status(); now.state !== 'ready'; now = await status()) {
    if (now.state === 'failed') throw new Error(now.error);
    await page.waitForTimeout(250);
  }
  await game.locator('#fate-answer').fill('I would put out every lamp and leave them in the dark.');
  await game.locator('#fate-answer').press('Enter');
  await game.waitForFunction(() => window.__seen.strikes.length > 0);
  return game.evaluate(() => {
    const { kind, pole, tier, note } = window.__seen.strikes[0];
    return { kind, pole, tier, note };
  });
});
await page.waitForTimeout(1500);
await shoot('fate');
await step('an answer with no obvious words is still understood', () => game.evaluate(async () => {
  const { weaveFateWithModel } = await import(new URL('fate/weaver.js', document.baseURI).href);
  const { meta, effect } = await weaveFateWithModel({ answer: 'He could hardly see his own fingers by the end.', actor: { id: 'a', name: 'A' } });
  if (meta.source === 'keywords') throw new Error('read by keyword');
  return { source: meta.source, kind: effect.local_kind };
}));

console.log('addresses outside the build:', outside.length ? outside : 'none');
console.log('errors:', errors.length ? errors : 'none');
if (app) {
  const started = Date.now();
  await app.close();
  console.log(`closed in ${Date.now() - started} ms`);
} else {
  await browser.close();
  frame.close();
  frame.closeAllConnections();
}
if (errors.length) process.exitCode = 1;
