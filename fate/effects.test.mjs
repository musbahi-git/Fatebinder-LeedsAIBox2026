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
  poleByKey,
  threadFrom,
} from './effects.js';
import { mechanicsFor } from './voice.js';

test('there are exactly 2,000 fates', () => {
  assert.equal(EFFECT_COUNT, 2000);
  assert.equal(EFFECTS.length, 2000);
});

test('a hundred families of twenty', () => {
  assert.equal(FAMILIES.length, 100);
  for (const family of FAMILIES) {
    assert.equal(family.effects.length, 20, `${family.id} should have 20 fates`);
    assert.equal(effectsFor(family.id).length, 20);
  }
});

test('every fate id is unique and resolvable', () => {
  const ids = new Set(EFFECTS.map((e) => e.id));
  assert.equal(ids.size, 2000);
  for (const effect of EFFECTS) {
    assert.equal(effectById(effect.id), effect);
  }
});

test('every fate is fully specified', () => {
  for (const effect of EFFECTS) {
    assert.ok(Number.isFinite(effect.magnitude), `${effect.id} magnitude`);
    assert.ok([30, 60].includes(effect.duration), `${effect.id} duration`);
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
    assert.deepEqual([...spans].sort((a, b) => a - b), [30, 60]);
    assert.equal(poles.size, 2);
  }
});

test('intensity tiers and durations are the ones the game advertises', () => {
  assert.equal(TIERS.length, 5);
  assert.equal(DURATIONS.length, 2);
  assert.deepEqual(DURATIONS.map((d) => d.seconds), [30, 60]);
});

test('every family can ask two questions with three answers', () => {
  for (const family of FAMILIES) {
    assert.equal(family.questions.length, 2, `${family.id} questions`);
    for (const question of family.questions) {
      assert.ok(question.q.length > 15, `${family.id} question text`);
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

test('fates change the game in at least 1,500 mechanically distinct ways', () => {
  // Two fates are mechanically the same only if they touch the same family,
  // turn it the same way, by the same amount, for the same length of time.
  const signatures = new Set(EFFECTS.map((e) =>
    `${e.family}|${e.pole}|${e.magnitude}|${e.duration}`));
  assert.ok(signatures.size >= 1500,
    `expected at least 1,500 distinct mechanical signatures, saw ${signatures.size}`);
});

test('every pole says what it does and has something to say later', () => {
  const said = new Set();
  for (const family of FAMILIES) {
    for (const pole of family.poles) {
      const key = `${family.id}:${pole.id}`;
      const landed = family.effects.find((e) => e.pole === pole.id && e.tier === 3);
      assert.match(mechanicsFor(landed), /^[A-Z\d].{12,}[.]$/, `${key} does`);
      // A few do their own talking while they have hold, and say null here.
      assert.ok(pole.say !== undefined, `${key} has nothing to say`);
      if (pole.say) assert.match(pole.say, /^[A-Z].{5,}[.?!]$/, `${key} say`);
      assert.ok(!said.has(pole.say ?? key), `${key} says what another says`);
      said.add(pole.say ?? key);
      assert.equal(typeof pole.fx, 'function', `${key} fx`);
      assert.equal(poleByKey(key), pole);
    }
  }
});

test('every thread leads to another fate, and the web holds together', () => {
  const reached = new Set();
  for (const family of FAMILIES) {
    for (const pole of family.poles) {
      const key = `${family.id}:${pole.id}`;
      assert.ok(poleByKey(pole.then), `${key} leads to ${pole.then}, which is not a fate`);
      assert.notEqual(pole.then, key);
      reached.add(pole.then);
    }
  }
  assert.ok(reached.size >= 80, `only ${reached.size} fates can be reached by a thread`);
});

test('a strong answer pulls its thread, a weak one does not, and it always ends', () => {
  const from = { family: 'rot', pole: 'mould' };
  assert.equal(threadFrom({ ...from, tier: 2 }), null);
  assert.equal(threadFrom({ ...from, tier: 3, turn: 1 }), null);
  const next = threadFrom({ ...from, tier: 4 });
  assert.equal(`${next.family}:${next.pole}`, poleByKey('rot:mould').then);
  assert.ok(next.tier < 4);
  const second = threadFrom({ ...from, tier: 5, turn: 1 });
  assert.ok(second.duration < threadFrom({ ...from, tier: 5 }).duration);
  assert.equal(threadFrom({ ...from, tier: 5, turn: 2 }), null);
  assert.equal(threadFrom({ family: 'nothing', pole: 'here', tier: 5 }), null);
  assert.equal(threadFrom(), null);
});
