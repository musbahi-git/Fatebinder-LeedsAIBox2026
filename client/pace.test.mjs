import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacer, STEPS } from './pace.js';

function framesPerSecond(hz, resting = false) {
  const pacer = createPacer();
  let drawn = 0;
  for (let i = 0; i < hz; i += 1) if (pacer.due((i * 1000) / hz, resting)) drawn += 1;
  return drawn;
}

test('fast screens are not asked for every refresh', () => {
  assert.equal(framesPerSecond(60), 60);
  assert.equal(framesPerSecond(75), 75);
  assert.equal(framesPerSecond(120), 60);
  assert.equal(framesPerSecond(144), 72);
  assert.ok(framesPerSecond(240) <= 80);
});

test('menus tick over slowly', () => {
  assert.ok(framesPerSecond(60, true) <= 12);
});

function play(pacer, from, seconds, gap) {
  const changes = [];
  let now = from;
  while (now < from + seconds * 1000) {
    now += gap;
    const scale = pacer.sample(now, gap);
    if (scale) changes.push(scale);
  }
  return changes;
}

test('a machine that keeps up keeps its full picture', () => {
  assert.deepEqual(play(createPacer(), 0, 60, 16.7), []);
});

test('a slow machine gets a softer picture, one step at a time, down to a floor', () => {
  const pacer = createPacer();
  const changes = [];
  for (let now = 0; now < 60_000;) {
    const gap = 90 * pacer.scale ** 2 + 5;
    now += gap;
    const scale = pacer.sample(now, gap);
    if (scale) changes.push(scale);
  }
  assert.deepEqual(changes, STEPS.slice(1));
  assert.equal(pacer.reset(), 1);
  assert.deepEqual(play(pacer, 100_000, 2, 40), [], 'given time to settle again');
});

test('the full picture comes back when softening it did not help', () => {
  const pacer = createPacer();
  assert.deepEqual(play(pacer, 0, 60, 33), [STEPS[1], 1]);
  assert.equal(pacer.scale, 1);
});

test('one long stall is not a slow machine', () => {
  const pacer = createPacer();
  play(pacer, 0, 5, 16.7);
  assert.equal(pacer.sample(5900, 900), null);
  assert.deepEqual(play(pacer, 6000, 5, 16.7), []);
});
