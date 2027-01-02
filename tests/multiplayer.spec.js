import { test, expect } from '@playwright/test';
import { enterGame, snapshot } from './helpers.js';

test('two miners in one cave see each other, and a third cave does not', async ({ browser }) => {
  const cave = `test ${Date.now()}`;
  const pages = [];
  for (const [name, where] of [['Ada', cave], ['Grace', cave.toUpperCase()], ['Edsger', `${cave} b`]]) {
    const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
    await enterGame(page, { cave: where, name });
    pages.push(page);
  }
  await expect(pages[0].locator('#hud-ping')).toHaveText('Crew: 2', { timeout: 20_000 });
  await expect(pages[1].locator('#hud-ping')).toHaveText('Crew: 2', { timeout: 20_000 });
  await expect(pages[2].locator('#hud-ping')).toHaveText('Crew: 1');
  expect((await snapshot(pages[0])).models.remote).toBe(1);

  await pages[1].context().close();
  await expect(pages[0].locator('#hud-ping')).toHaveText('Crew: 1', { timeout: 20_000 });
});

test.describe('one miner', () => {
  test.use({ viewport: { width: 900, height: 600 } });

test('leaving a cave resets the run and another can be entered', async ({ page }) => {
  await enterGame(page, { cave: `leave ${Date.now()}` });
  const first = (await snapshot(page)).id;
  await page.evaluate(() => document.exitPointerLock());
  await page.locator('#pause-leave').click();
  await expect(page.locator('#instructions')).toBeVisible();
  expect((await snapshot(page)).session).toBeNull();

  await page.locator('#start-solo').click();
  await expect.poll(async () => (await snapshot(page)).id, { timeout: 30_000 }).not.toBeNull();
  const second = await snapshot(page);
  expect(second.id).not.toBe(first);
  expect(second.session.mode).toBe('solo');
});

test('an answer is read, whoever gave it is asked again, and a downed miner gets up for everyone', async ({ page }) => {
  // A page with no game on it, so the sockets are not waiting behind a render.
  await page.goto('/package.json');
  const result = await page.evaluate(async () => {
    const room = `protocol-${Date.now()}`;
    const open = (name) => new Promise((resolve) => {
      const socket = new WebSocket('ws://127.0.0.1:4000');
      const client = { socket, prompts: 0, chunks: [], health: {}, lowest: {}, strikes: [], readings: [] };
      socket.onopen = () => socket.send(JSON.stringify({ Join: { room_id: room, name } }));
      socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.Welcome) { client.id = msg.Welcome.id; resolve(client); }
        if (msg.FatePrompt) client.prompts += 1;
        if (msg.ChunkData) client.chunks.push(msg.ChunkData);
        if (msg.FateStrike) client.strikes.push(msg.FateStrike);
        if (msg.AnswerRead) client.readings.push(msg.AnswerRead);
        if (msg.StateSync) {
          for (const [id, p] of Object.entries(msg.StateSync.players)) {
            client.health[id] = p.health;
            client.lowest[id] = Math.min(client.lowest[id] ?? 100, p.health);
          }
        }
      };
    });
    const until = async (check, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (check()) return true; await new Promise((r) => setTimeout(r, 40)); }
      return false;
    };
    const a = await open('Asker');
    const b = await open('Target');
    for (const y of [-1, 0, 1]) for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      a.socket.send(JSON.stringify({ RequestChunk: { chunk_x: x, chunk_y: y, chunk_z: z } }));
    }
    await until(() => a.chunks.length === 27);
    const ores = a.chunks.flatMap(({ chunk, voxels }) => voxels
      .map((v, i) => (v === 2 ? { chunk, i } : null)).filter(Boolean));
    const mine = () => {
      const { chunk, i } = ores.pop();
      a.socket.send(JSON.stringify({ Mine: {
        chunk_x: chunk[0], chunk_y: chunk[1], chunk_z: chunk[2], x: i % 16, y: Math.floor(i / 16) % 16, z: Math.floor(i / 256),
      } }));
    };
    mine();
    await until(() => a.prompts === 1);
    const first = a.prompts;
    // Asked twice at once, so the second is turned away rather than queued.
    a.socket.send(JSON.stringify({ ReadAnswer: { id: 7, text: 'There are diamonds in my pockets and I have never been so rich.' } }));
    a.socket.send(JSON.stringify({ ReadAnswer: { id: 8, text: 'And this.' } }));
    await until(() => a.readings.length === 2);
    const reading = a.readings.find((r) => r.id === 7);
    const closest = Object.entries(reading.families).sort((x, y) => y[1] - x[1])[0][0];
    const refused = Object.keys(a.readings.find((r) => r.id === 8).families).length;
    a.socket.send(JSON.stringify({ ResolvedMoralChoice: {
      player_id: b.id, title: 'Test', next_question: 'And now?', player_answer: 'x'.repeat(900),
      source_id: a.id, source_name: 'Asker', source_question: 'What?',
      effect: { hp_delta: -100, ore_multiplier: 1, world_note: '', effect_type: 'hp_loss', effect_amount: 0,
        suggested_choices: [], local_kind: 'vitality', local_pole: 'wound', local_magnitude: 1, local_duration: 5, local_tier: 5, local_note: '' },
    } }));
    const fell = await until(() => a.lowest[b.id] === 0);
    mine(); mine();
    await until(() => a.prompts === 2);
    const rose = await until(() => a.health[b.id] === 30);
    a.socket.close(); b.socket.close();
    return { first, second: a.prompts, fell, rose, quoted: b.strikes[0]?.source_answer.length,
      closest, refused, families: Object.keys(reading.families).length, poles: Object.keys(reading.poles).length,
      spoke: b.strikes[0]?.cave_line.length > 10 };
  });
  expect(result).toEqual({
    first: 1, second: 2, fell: true, rose: true, quoted: 280,
    closest: 'hoard', refused: 0, families: 100, poles: 200, spoke: true,
  });
});
});
