import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FAMILIES,
  EFFECTS,
  EFFECT_COUNT,
  familyById,
  effectById,
  effectsFor,
  TIERS,
  DURATIONS,
} from './effects.js';

test('there are exactly 500 fates', () => {
  assert.equal(EFFECT_COUNT, 500);
  assert.equal(EFFECTS.length, 500);
});

test('twenty-five families of twenty', () => {
  assert.equal(FAMILIES.length, 25);
  for (const family of FAMILIES) {
    assert.equal(family.effects.length, 20, `${family.id} should have 20 fates`);
    assert.equal(effectsFor(family.id).length, 20);
  }
});

test('every fate id is unique and resolvable', () => {
  const ids = new Set(EFFECTS.map((e) => e.id));
  assert.equal(ids.size, 500);
  for (const effect of EFFECTS) {
    assert.equal(effectById(effect.id), effect);
  }
});

test('every fate is fully specified', () => {
  for (const effect of EFFECTS) {
    assert.ok(Number.isFinite(effect.magnitude), `${effect.id} magnitude`);
    assert.ok([20, 45].includes(effect.duration), `${effect.id} duration`);
    assert.ok(effect.tier >= 1 && effect.tier <= 5, `${effect.id} tier`);
    assert.ok(effect.name.length > 3, `${effect.id} name`);
    assert.ok(effect.note.length > 20, `${effect.id} note`);
    assert.ok(effect.pole.length > 1, `${effect.id} pole`);
    assert.ok(familyById(effect.family), `${effect.id} family`);
  }
});

test('all five intensities and both durations appear in each family', () => {
  for (const family of FAMILIES) {
    const tiers = new Set(family.effects.map((e) => e.tier));
    const spans = new Set(family.effects.map((e) => e.duration));
    const poles = new Set(family.effects.map((e) => e.pole));
    assert.deepEqual([...tiers].sort((a, b) => a - b), [1, 2, 3, 4, 5]);
    assert.deepEqual([...spans].sort((a, b) => a - b), [20, 45]);
    assert.equal(poles.size, 2);
  }
});

test('intensity tiers and durations are the ones the game advertises', () => {
  assert.equal(TIERS.length, 5);
  assert.equal(DURATIONS.length, 2);
  assert.deepEqual(DURATIONS.map((d) => d.seconds), [20, 45]);
});

test('every family can ask two questions with three answers', () => {
  for (const family of FAMILIES) {
    assert.equal(family.questions.length, 2, `${family.id} questions`);
    for (const question of family.questions) {
      assert.ok(question.q.length > 20, `${family.id} question text`);
      assert.equal(question.choices.length, 3);
      for (const choice of question.choices) {
        assert.ok(choice.length > 0);
      }
    }
  }
});

test('effects that touch the body move in the right direction', () => {
  const vital = FAMILIES.find((f) => f.id === 'vitality');
  const mend = vital.effects.filter((e) => e.pole === 'mend');
  const wound = vital.effects.filter((e) => e.pole === 'wound');
  assert.ok(mend.every((e) => e.magnitude >= 4));
  assert.ok(wound.every((e) => e.magnitude >= 4));

  const stride = FAMILIES.find((f) => f.id === 'stride');
  const swift = stride.effects.filter((e) => e.pole === 'swift');
  const leaden = stride.effects.filter((e) => e.pole === 'leaden');
  assert.ok(swift.every((e) => e.magnitude > 1));
  assert.ok(leaden.every((e) => e.magnitude < 1 && e.magnitude >= 0.5));
});
