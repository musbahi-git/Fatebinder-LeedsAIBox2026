import { test, expect } from '@playwright/test';
import { enterGame, snapshot, injectStrike } from './helpers.js';
import { shouldTellSource } from '../fate/voice.js';

function pickAnswer(target, sourceId, wantWitness) {
  for (let i = 0; i < 200; i += 1) {
    const answer = `I take the ore number ${i} and leave him`;
    const seed = `${sourceId}|${answer}|${target}|stride|leaden|3|0.5`;
    if (shouldTellSource(seed) === wantWitness) return answer;
  }
  throw new Error('could not find a deterministic answer for the narration test');
}

function strikeFor(target, sourceId, answer, overrides = {}) {
  return {
    target_id: target,
    source_id: sourceId,
    source_name: 'Mira',
    source_answer: answer,
    source_question: 'Do you help him?',
    kind: 'stride',
    pole: 'leaden',
    magnitude: 0.5,
    duration: 20,
    tier: 3,
    label: 'Your legs are heavy.',
    note: 'Something drags at your boots.',
    hp_delta: -18,
    ore_multiplier: 1,
    ...overrides,
  };
}

test('a fate from another player names them, quotes them, and states the real cost', async ({ page }) => {
  await enterGame(page);
  const state = await snapshot(page);
  const answer = pickAnswer(state.id, 'test-source', true);

  await injectStrike(page, strikeFor(state.id, 'test-source', answer));
  // Counted now: on a slow machine the fate can wear off before the telling ends.
  expect((await snapshot(page)).activeFates).toBe(1);

  await expect(page.locator('#cave-voice')).toHaveClass(/show/);
  const voice = page.locator('.cave-voice-text');
  await expect.poll(() => voice.textContent(), { timeout: 20_000 }).toContain('Mira');
  const line = await voice.textContent();
  expect(line).toContain(answer);
  expect(line).toContain('You lose 18 health');
  expect(line).toContain('50% slower');

  await expect(page.locator('#hud-hp')).toHaveText('HP: 82');
  expect((await snapshot(page)).health).toBe(82);
});

test('the cave sometimes keeps the speaker to itself but still states the cost', async ({ page }) => {
  await enterGame(page);
  const state = await snapshot(page);
  const answer = pickAnswer(state.id, 'test-source', false);

  await injectStrike(page, strikeFor(state.id, 'test-source', answer, { hp_delta: -10 }));

  const voice = page.locator('.cave-voice-text');
  await expect.poll(() => voice.textContent(), { timeout: 20_000 }).toContain('You lose 10 health');
  const line = await voice.textContent();
  expect(line).not.toContain('Mira');
  expect(line).not.toContain(answer);
  const after = await snapshot(page);
  expect(after.health).toBe(90);
});

test('a killing blow puts the player on the floor and the cave lets them up', async ({ page }) => {
  await enterGame(page);
  const state = await snapshot(page);
  const answer = pickAnswer(state.id, 'test-source', true);

  await injectStrike(page, strikeFor(state.id, 'test-source', answer, { hp_delta: -100 }));

  const dying = await snapshot(page);
  expect(dying.health).toBe(0);
  expect(dying.downed).toBe(true);
  expect(dying.downedClass).toBe(true);
  await expect.poll(
    () => page.locator('#cave-voice .cave-voice-text').textContent(),
    { timeout: 20_000 },
  ).toContain('You are on the floor');

  await expect.poll(async () => (await snapshot(page)).health, { timeout: 15_000 }).toBe(30);
  const revived = await snapshot(page);
  expect(revived.downed).toBe(false);
  expect(revived.downedClass).toBe(false);
});

test('a fate that turns on the speaker still quotes their own words', async ({ page }) => {
  await enterGame(page);
  const state = await snapshot(page);
  const answer = 'I keep the water for myself';

  await injectStrike(page, strikeFor(state.id, state.id, answer, {
    kind: 'vitality',
    pole: 'wound',
    magnitude: 12,
    tier: 2,
    note: 'The water goes down the wrong way.',
    hp_delta: -12,
  }));

  const voice = page.locator('.cave-voice-text');
  await expect.poll(() => voice.textContent(), { timeout: 20_000 }).toContain(answer);
  const line = await voice.textContent();
  expect(line).toContain('You lose 12 health');
  expect(line).not.toContain('Mira');
  expect((await snapshot(page)).health).toBe(88);
});
