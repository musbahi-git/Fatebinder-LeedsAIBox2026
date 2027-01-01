import { test, expect } from '@playwright/test';
import { enterGame, snapshot } from './helpers.js';

test.use({ viewport: { width: 900, height: 600 } });

const SAY = (words, hp = 0) => ({ ResolvedMoralChoice: {
  title: 'Test', next_question: `Somebody said "${words}". And you?`, player_answer: words,
  // Not true, and the server has to know better.
  source_id: '00000000-0000-4000-8000-000000000000', source_name: 'Somebody else', source_question: 'What?',
  effect: { hp_delta: hp, ore_multiplier: 1, world_note: words, effect_type: '', effect_amount: 0,
    suggested_choices: [], local_kind: 'vitality', local_pole: 'wound', local_magnitude: 1, local_duration: 5, local_tier: 1, local_note: words },
} });

/** Another player, without the weight of another game to draw. */
async function stranger(page, room, name, device) {
  await page.evaluate(([room_id, who, number]) => new Promise((resolve) => {
    const socket = new WebSocket('ws://127.0.0.1:4000');
    const me = { socket, others: {}, heard: [], prompts: [] };
    (window.__strangers ??= {})[who] = me;
    socket.onopen = () => socket.send(JSON.stringify({ Join: { room_id, name: who, device: number } }));
    socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.Welcome) { me.id = msg.Welcome.id; resolve(); }
      if (msg.StateSync) me.others = msg.StateSync.players;
      if (msg.FateStrike || msg.ResolvedFate) me.heard.push(msg);
      if (msg.ReportReceived) me.report = msg.ReportReceived.reference;
    };
  }), [room, name, device]);
  return {
    send: (message) => page.evaluate(([who, m]) => window.__strangers[who].socket.send(JSON.stringify(m)), [name, message]),
    get: (key) => page.evaluate(([who, k]) => window.__strangers[who][k], [name, key]),
    drop: () => page.evaluate((who) => window.__strangers[who].socket.close(), name),
  };
}

test('the rules come before other people, and only once', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__fatebinder);
  await page.locator('#start-cave').fill(`rules ${Date.now()}`);
  await page.locator('#start-crew').click();
  await expect(page.locator('#rules')).toBeVisible();
  await page.locator('.rules-decline').click();
  await expect(page.locator('#rules')).toBeHidden();
  expect((await snapshot(page)).session).toBeNull();

  await page.locator('#start-crew').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#rules')).toBeHidden();
  expect((await snapshot(page)).session).toBeNull();

  await page.locator('#start-crew').click();
  await page.locator('.rules-agree').click();
  await expect.poll(async () => (await snapshot(page)).session?.mode).toBe('crew');
  await page.reload();
  await page.waitForFunction(() => window.__fatebinder);
  await page.locator('#start-crew').click();
  await expect(page.locator('#rules')).toBeHidden();
  await expect.poll(async () => (await snapshot(page)).session?.mode).toBe('crew');
});

test('somebody can be reported and blocked, and stays blocked when they come back', async ({ page, context }) => {
  const cave = `conduct ${Date.now()}`;
  const room = cave.replace(' ', '-');
  await enterGame(page, { cave, name: 'Ada' });
  const line = await context.newPage();
  await line.goto('/package.json');
  const number = `mallory-${Date.now()}-0000`;
  const mallory = await stranger(line, room, 'Mallory', number);
  const grace = await stranger(line, room, 'Grace', `grace-${Date.now()}-000000`);
  await page.bringToFront();
  await expect(page.locator('#hud-ping')).toHaveText('Crew: 3');

  // What she says is starred out for others, left alone for her, and hers
  // whatever her client claims.
  const words = 'fuck this cave, ring 07700 900123';
  const say = SAY(words);
  say.ResolvedMoralChoice.player_id = await grace.get('id');
  await mallory.send(say);
  await expect.poll(async () => (await grace.get('heard')).length).toBe(2);
  const [strike, resolved] = await grace.get('heard');
  expect(strike.FateStrike.source_name).toBe('Mallory');
  expect(strike.FateStrike.source_id).toBe(await mallory.get('id'));
  expect(JSON.stringify([strike, resolved])).not.toMatch(/fuck|900123/);
  expect(JSON.stringify(await mallory.get('heard'))).toContain(words);

  await page.evaluate(() => document.exitPointerLock());
  await page.locator('#pause-people').click();
  const row = page.locator('.people-row', { hasText: 'Mallory' });
  await expect(row.locator('.people-said')).toContainText('this cave');
  await row.getByRole('button', { name: 'Report' }).click();
  await row.getByRole('button', { name: 'Threats or bullying' }).click();
  await expect(row.locator('.people-note')).toHaveText(/^Reported\. Reference [0-9A-F]{6}\.$/);

  await row.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page.locator('#hud-ping')).toHaveText('Crew: 2');
  await expect(page.locator('.people-row', { hasText: 'Mallory' }).getByRole('button')).toHaveText('Unblock');

  // Her next fate is aimed straight at Ada and must not touch her.
  const before = await snapshot(page);
  const aimed = SAY('this is for you', -50);
  aimed.ResolvedMoralChoice.player_id = before.id;
  await mallory.send(aimed);
  await expect.poll(async () => (await grace.get('heard')).length).toBe(4);
  const after = await snapshot(page);
  expect(after.health).toBe(before.health);
  expect(after.activeFates).toBe(before.activeFates);

  await mallory.drop();
  const again = await stranger(line, room, 'Nobody you know', number);
  await expect.poll(async () => Object.keys(await again.get('others')).length).toBe(3);
  await page.bringToFront();
  await expect(page.locator('#hud-ping')).toHaveText('Crew: 2');
  expect((await snapshot(page)).models.remote).toBe(1);

  await page.locator('.people-row', { hasText: 'Mallory' }).getByRole('button', { name: 'Unblock' }).click();
  await expect(page.locator('#hud-ping')).toHaveText('Crew: 3');
});

test('a dropped connection picks the cave up where it was', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.WebSocket;
    window.WebSocket = class extends Real {
      constructor(url) { super(url); window.__socket = this; }
    };
  });
  await enterGame(page, {});
  const first = await snapshot(page);
  const taken = await page.evaluate((id) => {
    const wound = { player_id: id, title: 'Test', next_question: '', player_answer: 'x', source_question: '',
      effect: { hp_delta: -40, ore_multiplier: 1, world_note: '', effect_type: '', effect_amount: 0, suggested_choices: [] } };
    window.__socket.send(JSON.stringify({ ResolvedMoralChoice: wound }));
    return true;
  }, first.id);
  expect(taken).toBe(true);
  await expect.poll(async () => (await snapshot(page)).health).toBe(60);

  // As a phone does it: put away first, then the line goes, then back.
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('#pause')).toBeVisible();
  await page.evaluate(() => window.__socket.close(4000));
  await expect(page.locator('#hud-room')).toHaveText('Disconnected');
  await page.locator('#pause-resume').click();
  await expect.poll(async () => {
    const now = await snapshot(page);
    return Boolean(now.id) && now.id !== first.id && now.body.onGround;
  }, { timeout: 30_000 }).toBe(true);
  const now = await snapshot(page);
  expect(now.session.room).toBe(first.session.room);
  await expect.poll(async () => (await snapshot(page)).health).toBe(60);
});

test('the pages behind the links are there', async ({ page }) => {
  for (const name of ['rules', 'privacy']) {
    await page.goto(`/${name}.html`);
    await expect(page.locator('h1')).toHaveText(new RegExp(name, 'i'));
  }
});
