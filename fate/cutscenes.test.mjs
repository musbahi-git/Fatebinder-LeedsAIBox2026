import test from 'node:test';
import assert from 'node:assert/strict';

import { cutsceneFor, FAMILY_SCENE } from './cutscenes.js';
import { FAMILIES } from './effects.js';
import { readAnswer } from './reading.js';

const cold = readAnswer('I will burn it all and leave them bleeding.');
const warm = readAnswer('I will stay and carry them out, gently.');
const plain = readAnswer('I think I would keep walking for a while.');

function strike(family, tier = 4, extra = {}) {
  return { family, tier, ...extra };
}

test('every fate family has a cutscene kind', () => {
  for (const family of FAMILIES) {
    assert.ok(FAMILY_SCENE[family.id], `${family.id} has no cutscene`);
  }
  assert.equal(Object.keys(FAMILY_SCENE).length, FAMILIES.length);
});

test('small fates do not interrupt the game', () => {
  for (const tier of [1, 2, 3]) {
    assert.equal(cutsceneFor({ reading: cold, effect: strike('gloom', tier) }), null);
  }
});

test('large fates stage the scene their family belongs to', () => {
  const expected = {
    gloom: 'dark',
    mirror: 'dark',
    stride: 'motion',
    tremor: 'motion',
    ember: 'colour',
    lucid: 'colour',
    reach: 'deep',
    vitality: 'deep',
    thunder: 'height',
    kin: 'circle',
    garden: 'low',
    door: 'turn',
  };
  for (const [family, kind] of Object.entries(expected)) {
    const scene = cutsceneFor({ reading: plain, effect: strike(family, 4) });
    assert.ok(scene, `${family} should stage a scene`);
    assert.equal(scene.kind, kind);
    assert.ok(scene.caption.length > 20);
  }
});

test('the reading changes what the cave says over the scene', () => {
  const a = cutsceneFor({ reading: warm, effect: strike('gloom', 5) });
  const b = cutsceneFor({ reading: cold, effect: strike('gloom', 5) });
  const c = cutsceneFor({ reading: plain, effect: strike('gloom', 5) });
  assert.equal(a.register, 'warm');
  assert.equal(b.register, 'cold');
  assert.equal(c.register, 'plain');
  assert.notEqual(a.caption, b.caption);
  assert.notEqual(b.caption, c.caption);
  assert.notEqual(a.caption, c.caption);
});

test('a consequence from another player reads as arriving from outside', () => {
  const own = cutsceneFor({ reading: plain, effect: strike('weight', 4) });
  const other = cutsceneFor({ reading: plain, effect: strike('weight', 4), fromOther: true });
  assert.equal(own.fromOther, false);
  assert.equal(other.fromOther, true);
  assert.match(other.caption, /Someone else/);
  assert.ok(other.id.endsWith(':other'));
});

test('the deepest fates hold the screen a little longer', () => {
  const four = cutsceneFor({ reading: plain, effect: strike('violet', 4) });
  const five = cutsceneFor({ reading: plain, effect: strike('violet', 5) });
  assert.ok(five.duration > four.duration);
});

test('nothing plays when the strike has already put the player down', () => {
  assert.equal(cutsceneFor({
    reading: cold,
    effect: strike('vitality', 5),
    healthAfter: 0,
  }), null);
});

test('a scene is headed by the name of what has hold of you', () => {
  assert.equal(cutsceneFor({ reading: plain, effect: strike('rot', 5, { pole: 'spores' }) }).eyebrow, 'Spore Bloom');
  assert.ok(cutsceneFor({ reading: plain, effect: strike('rot', 5) }).eyebrow.length > 5);
});

test('unknown or missing families are ignored', () => {
  assert.equal(cutsceneFor({ reading: plain, effect: strike('unknown', 5) }), null);
  assert.equal(cutsceneFor({ reading: plain, effect: null }), null);
  assert.equal(cutsceneFor({}), null);
});

test('a missing reading falls back to plain without failing', () => {
  const scene = cutsceneFor({ effect: strike('moss', 4) });
  assert.ok(scene);
  assert.equal(scene.register, 'plain');
});
