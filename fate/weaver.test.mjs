import test from 'node:test';
import assert from 'node:assert/strict';

import { FAMILIES, effectById, familyById } from './effects.js';
import { weaveFate, meaningTexts, _internals } from './weaver.js';
import { LEANINGS } from './balance.js';

// A stand-in for the server's model: one dimension per keyword in the whole
// catalogue, lit up when a text uses that word. It is not clever, but it
// stands in for the shape of the real embeddings.
const TAG_SETS = FAMILIES.map((f) => f.tags.split(',').map((t) => t.trim().toLowerCase()));
const POLE_SETS = FAMILIES.flatMap((f) => f.poles.map((p) => p.keywords.split(',').map((t) => t.trim().toLowerCase())));
const VOCAB = [...new Set([...TAG_SETS.flat(), ...POLE_SETS.flat()])];

function stubEmbedder(texts) {
  return texts.map((text) => {
    const lower = text.toLowerCase();
    // Count occurrences, not just presence: a word said three times should
    // weigh more than a word in the prompt. This is the shape of a real
    // sentence embedding, reduced to a bag of tags.
    return VOCAB.map((tag) => {
      if (!tag) return 0;
      let count = 0;
      let at = lower.indexOf(tag);
      while (at !== -1) {
        count += 1;
        at = lower.indexOf(tag, at + tag.length);
      }
      return count;
    });
  });
}

function cosine(a, b) {
  const dot = (x, y) => x.reduce((sum, value, i) => sum + value * y[i], 0);
  const size = Math.sqrt(dot(a, a) * dot(b, b));
  return size ? dot(a, b) / size : 0;
}

// The same reply the server would send, worked out with the stand-in.
const MEANINGS = meaningTexts();
const MEANING_VECTORS = stubEmbedder(MEANINGS.map(([, text]) => text));

async function stubRead(text) {
  const [answer] = stubEmbedder([text]);
  const meaning = { families: {}, poles: {} };
  MEANINGS.forEach(([key], i) => {
    meaning[key.includes(':') ? 'poles' : 'families'][key] = cosine(answer, MEANING_VECTORS[i]);
  });
  return meaning;
}

const actor = { id: 'a', name: 'Ash' };
const party = [
  { id: 'a', name: 'Ash', health: 90, ore: 4 },
  { id: 'b', name: 'Bryn', health: 40, ore: 1 },
];

async function weave(overrides = {}) {
  return weaveFate({
    answer: 'I kneel, dress the wound and stay to heal them. Mercy is medicine.',
    question: 'A miner is bleeding out beside a rich seam. Do you help or take the ore?',
    actor,
    party,
    chronicle: [],
    seed: 'test',
    read: stubRead,
    ...overrides,
  });
}

test('the model reads the answer and lands on the matching family of fate', async () => {
  const result = await weave();
  assert.equal(result.meta.source, 'model');
  assert.equal(result.meta.family, 'vitality');
});

test('a greedy answer lands on fortune, not on mercy', async () => {
  const result = await weave({
    answer: 'I take the ore and leave them. Gold is all I came for, and greed is honest.',
    question: 'A miner is trapped beside a rich seam. Do you help or take the ore?',
  });
  assert.equal(result.meta.family, 'fortune');
});

test('the fate is one of the two thousand, fully formed', async () => {
  const result = await weave();
  const effect = effectById(result.fateId);
  assert.ok(effect, 'fate id exists in the catalogue');
  assert.equal(result.effect.local_kind, effect.family);
  assert.equal(result.effect.local_pole, effect.pole);
  assert.ok(result.effect.local_duration === 30 || result.effect.local_duration === 60);
  assert.match(result.effect.world_note, /I kneel, dress the wound/);
});

test('the answer is quoted in the narrative, so cause is visible', async () => {
  const result = await weave({ answer: 'I split the risk and take half the ore.' });
  assert.match(result.narrative, /I split the risk and take half the ore/);
});

test('mercy mends, and the wound takes health away', async () => {
  const mend = await weave({ answer: 'I dress the wound and heal them. Mercy is medicine.' });
  const wound = await weave({ answer: 'I leave them in pain. Their wound is not my problem.' });
  assert.equal(mend.meta.family, 'vitality');
  assert.ok(mend.effect.hp_delta > 0);
  // The same family turns the other way when the answer is cruel.
  assert.equal(wound.meta.family, 'vitality');
  assert.ok(wound.effect.hp_delta < 0);
});

test('fortune moves ore through the server, in the right direction', async () => {
  const gift = await weave({ answer: 'I share the ore and the gold with the crew, all of it.' });
  assert.equal(gift.meta.family, 'fortune');
  assert.equal(gift.effect.effect_type, 'ore_gain');
  assert.ok(gift.effect.effect_amount > 0);
});

test('the consequence lands on the other player, not the one who answered', async () => {
  const result = await weave();
  assert.equal(result.target.id, 'b');
  assert.equal(result.target.alone, false);
});

test('alone in the cave, the consequence lands on you', async () => {
  const result = await weave({ party: [{ id: 'a', name: 'Ash', health: 90 }] });
  assert.equal(result.target.id, 'a');
  assert.equal(result.target.alone, true);
});

test('the weakest living player is the mark', async () => {
  const result = await weave({
    party: [
      { id: 'a', name: 'Ash', health: 100 },
      { id: 'b', name: 'Bryn', health: 70 },
      { id: 'c', name: 'Cass', health: 12 },
      { id: 'd', name: 'Dee', health: 0 },
    ],
  });
  assert.equal(result.target.id, 'c');
});

test('sometimes the cave builds on what another player said', async () => {
  const others = [{
    id: 'b',
    name: 'Bryn',
    answer: 'I took the ore and left them. Gold is all I came for.',
    question: 'The seam was rich and someone was trapped beside it. What did you do?',
  }];
  let found = null;
  for (let i = 0; i < 30 && !found; i += 1) {
    const result = await weave({ seed: `other-voice-${i}`, others });
    if (result.meta.basis === 'other') found = result;
  }
  assert.ok(found, 'expected at least one fate to grow from the other voice');
  assert.equal(found.target.id, 'b');
  assert.equal(found.meta.basisName, 'Bryn');
  assert.match(found.narrative, /Bryn/);
  assert.match(found.narrative, /I took the ore and left them/);
});

test('otherwise the fate grows from the answer just given', async () => {
  const result = await weave({ seed: 'own-voice' });
  assert.equal(result.meta.basis, 'self');
  assert.match(result.narrative, /I kneel, dress the wound/);
  assert.doesNotMatch(result.narrative, /Bryn/);
});

test('the next question comes from the fate, or from what it is tied to', async () => {
  const asked = (family) => family.questions.map((q) => q.q);
  let along = 0;
  for (let i = 0; i < 24; i += 1) {
    const result = await weave({ answer: `I kneel, dress the wound and stay to heal them, time ${'again '.repeat(i)}.` });
    const family = familyById(result.meta.family);
    const pole = family.poles.find((p) => p.id === result.effect.local_pole);
    const next = familyById(pole.then.split(':')[0]);
    assert.ok([...asked(family), ...asked(next)].includes(result.next_question));
    assert.equal(result.next_choices.length, 3);
    if (!asked(family).includes(result.next_question)) along += 1;
  }
  assert.ok(along > 2 && along < 18, `${along} of 24 questions followed the thread`);
});

test('every family has been weighed against ordinary answers', () => {
  // Missing one? Run the embed example in server/, which measures them all.
  assert.deepEqual(Object.keys(LEANINGS), FAMILIES.map((f) => f.id));
  for (const [family, leaning] of Object.entries(LEANINGS)) assert.ok(Math.abs(leaning) < 0.2, `${family} ${leaning}`);
});

test('the same answer and seed always weave the same fate', async () => {
  const first = await weave();
  const second = await weave();
  assert.equal(first.fateId, second.fateId);
});

test('different answers reach many different fates', async () => {
  const answers = [
    'I take the ore.', 'I save them.', 'I walk away.', 'I light the lamp and look closer.',
    'I hold the wall while it shakes.', 'I trust the voice.', 'I go deeper.', 'I turn back.',
    'I share what I have.', 'I keep it all.', 'I lie about what I saw.', 'I tell the truth.',
  ];
  const ids = new Set();
  for (const answer of answers) {
    const result = await weave({ answer });
    ids.add(result.fateId);
  }
  assert.ok(ids.size >= 5, `expected variety, got ${ids.size}`);
});

test('the keyword path still works when the server cannot read the answer', async () => {
  for (const nothing of [null, { families: {}, poles: {} }]) {
    const result = await weave({ read: async () => nothing });
    assert.equal(result.meta.source, 'keywords');
    assert.ok(effectById(result.fateId));
    assert.ok(result.next_question.length > 10);
  }
});

test('hashing is stable and spreads', () => {
  assert.equal(_internals.hashString('abc'), _internals.hashString('abc'));
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) seen.add(_internals.hashString(`answer ${i}`));
  assert.ok(seen.size > 190);
});

test('how hard the answer lands decides how hard the fate lands', async () => {
  const quiet = await weave({ answer: 'Maybe I would take a little of the ore.' });
  const loud = await weave({ answer: 'I TAKE THE ORE! ALL OF IT! GOLD AND GEMS AND EVERYTHING!' });
  assert.equal(quiet.meta.family, 'fortune');
  assert.equal(loud.meta.family, 'fortune');
  assert.ok(loud.meta.tier > quiet.meta.tier, `${loud.meta.tier} should beat ${quiet.meta.tier}`);
  assert.ok(loud.meta.reading.force > quiet.meta.reading.force);
});

test('a considered answer makes the fate hold longer', async () => {
  const clipped = await weave({ answer: 'I save them.' });
  const considered = await weave({
    answer: 'If the tunnel keeps going, then I would follow it, because the only way out is deeper, and I would rather know what is down there than wait for it to come to me.',
  });
  assert.ok(considered.meta.reading.weight > clipped.meta.reading.weight);
  assert.equal(considered.effect.local_duration, 60);
  assert.equal(clipped.effect.local_duration, 30);
});

test('greed aims the fate at the richest player, not the weakest', async () => {
  const richParty = [
    { id: 'a', name: 'Ash', health: 100, ore: 0 },
    { id: 'b', name: 'Bryn', health: 70, ore: 40 },
    { id: 'c', name: 'Cass', health: 12, ore: 1 },
  ];
  const result = await weave({
    answer: 'I take the ore, the gold and the gems. Profit is the only honest thing.',
    party: richParty,
  });
  assert.equal(result.meta.family, 'fortune');
  assert.equal(result.target.id, 'b');
  assert.equal(result.meta.reading.acquisition > 0.25, true);
});

test('the cave remembers every fate it has told', async () => {
  const first = await weave({ seed: 'chronicle-one' });
  assert.equal(first.chronicle.length, 1);
  assert.equal(first.chronicle[0].chapter, 1);
  assert.equal(first.chronicle[0].note, first.narrative);
  const second = await weave({ seed: 'chronicle-two', chronicle: first.chronicle });
  assert.equal(second.chronicle.length, 2);
  assert.equal(second.chronicle[1].chapter, 2);
});
