import test from 'node:test';
import assert from 'node:assert/strict';

import { readStick, isTap } from './touch.js';

test('a resting thumb does not creep', () => {
  assert.deepEqual(readStick(0, 0), { forward: 0, side: 0, sprint: false });
  assert.deepEqual(readStick(5, -4), { forward: 0, side: 0, sprint: false });
});

test('up is forward, right is right', () => {
  const up = readStick(0, -30);
  assert.ok(up.forward > 0.5 && up.side === 0 && !up.sprint);
  const right = readStick(30, 0);
  assert.ok(right.side > 0.5 && right.forward === 0);
});

test('the rim sprints, and pushing past it is no stronger', () => {
  assert.equal(readStick(0, -52).sprint, true);
  assert.deepEqual(readStick(0, -400), readStick(0, -52));
});

test('only a short still press is a tap', () => {
  assert.equal(isTap(120, 3), true);
  assert.equal(isTap(120, 30), false);
  assert.equal(isTap(600, 2), false);
  assert.equal(isTap(Infinity, 0), false);
});
