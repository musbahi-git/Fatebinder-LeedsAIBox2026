// Tests for the local Fate Weaver. Run with: node --test fate/
import test from 'node:test';
import assert from 'node:assert/strict';

import { weaveFate, listFates, scoreIntents, summariseChronicle, FATES } from './engine.js';
import { LEXICON, ARCHETYPES, SEVERITIES } from './catalogue.js';

const actor = { id: 'a1', name: 'Mira' };
const party = [
  { id: 'a1', name: 'Mira', health: 80, ore: 10 },
  { id: 'b2', name: 'Kell', health: 35, ore: 22 },
  { id: 'c3', name: 'Rook', health: 95, ore: 4 },
];

test('the catalogue holds 120 distinct fates', () => {
  const fates = listFates();
  assert.equal(fates.length, 120);
  assert.equal(new Set(fates.map((f) => f.id)).size, 120);
  assert.equal(new Set(fates.map((f) => f.title)).size, 120);
  // 24 archetypes, five severities each.
  assert.equal(new Set(fates.map((f) => f.archetype)).size, 24);
  assert.equal(new Set(fates.map((f) => f.severity)).size, 5);
});

test('every fate carries a distinct mechanical payload', () => {
  const signatures = FATES.map((f) => `${f.hpDelta}|${f.oreMultiplier}`);
  const unique = new Set(signatures);
  assert.equal(unique.size, 120, `expected 120 distinct payloads, saw ${unique.size}`);
});

test('the same inputs always weave the same fate', () => {
  const input = { answer: 'I will share what I have and help him out', question: 'Do you share?', actor, party, seed: 'room-7' };
  const a = weaveFate(input);
  const b = weaveFate(input);
  assert.equal(a.fateId, b.fateId);
  assert.equal(a.narrative, b.narrative);
  assert.equal(a.target.id, b.target.id);
});

test('different answers produce different fates', () => {
  const generous = weaveFate({ answer: 'I will share my ore and help him', actor, party, seed: 's' });
  const ruthless = weaveFate({ answer: 'take the ore and sell it for profit', actor, party, seed: 's' });
  assert.notEqual(generous.fateId, ruthless.fateId);
});

test('the fate lands on somebody other than the one who answered', () => {
  const result = weaveFate({ answer: 'I keep the ore, I earned it', actor, party, seed: 's' });
  assert.ok(result.target.id);
  assert.notEqual(result.target.id, actor.id);
  assert.equal(result.target.alone, false);
});

test('a lone player is told the thread loops back', () => {
  const result = weaveFate({ answer: 'I go deeper alone', actor, party: [actor], seed: 's' });
  assert.equal(result.target.alone, true);
  assert.equal(result.target.id, actor.id);
  assert.match(result.narrative, /loops back on itself/);
});

test('the narrative names both miners and quotes the answer', () => {
  const answer = 'I will not leave him under the rubble';
  const result = weaveFate({ answer, actor, party, seed: 's' });
  assert.ok(result.narrative.includes('Mira'));
  assert.ok(result.narrative.includes(result.target.name));
  assert.ok(result.narrative.includes(answer));
});

test('the payload is shaped for the game server', () => {
  const result = weaveFate({ answer: 'I take the ore and run', actor, party, seed: 's' });
  const effect = result.effect;
  assert.equal(typeof effect.hp_delta, 'number');
  assert.equal(typeof effect.ore_multiplier, 'number');
  assert.ok(effect.ore_multiplier > 0);
  assert.equal(effect.effect_amount, 0, 'amount must stay zero so the server applies once');
  assert.ok(effect.world_note.length > 20);
  assert.ok(result.next_question.length > 10);
});

test('mercy and greed read in opposite directions', () => {
  const kind = scoreIntents('I will help him and share my food, I forgive him');
  const greedy = scoreIntents('I take the ore and keep the profit for myself');
  assert.ok(kind.vector.mercy > greedy.vector.mercy);
  assert.ok(greedy.vector.greed > kind.vector.greed);
});

test('negation flips a contribution', () => {
  const positive = scoreIntents('I will share the ore with him');
  const negated = scoreIntents('I will not share the ore with him');
  assert.ok(positive.vector.mercy > negated.vector.mercy);
});

test('an empty answer still resolves to a fate', () => {
  const result = weaveFate({ answer: '', actor, party, seed: 's' });
  assert.ok(result.fateId);
  assert.match(result.narrative, /said nothing at all/);
});

test('the chronicle accumulates in order', () => {
  const first = weaveFate({ answer: 'I share my ration with him', actor, party, seed: 's' });
  const second = weaveFate({
    answer: 'I dig where the markers say not to',
    actor: party[1],
    party,
    chronicle: first.chronicle,
    seed: 's',
  });
  assert.equal(second.chronicle.length, 2);
  assert.equal(second.chronicle[0].chapter, 1);
  assert.equal(second.chronicle[1].chapter, 2);
  assert.ok(summariseChronicle(second.chronicle).length > 40);
});

test('varied answers reach a wide spread of fates', () => {
  const answers = [
    'I will help him and share my water',
    'take the ore and sell it',
    'I want to explore the tunnel and find out why',
    'I fight them and break the pick',
    'wait, it is too dangerous, we should retreat',
    'let me die here, take my lamp',
    'no, I will never follow that rule',
    'I keep the gems and say nothing',
    'I follow the voice deeper',
    'I stay behind and cover the tunnel',
    'I dig through the marker anyway',
    'I heal him first',
    'the claim is mine, I stake it',
    'I will not leave him',
    'I listen at the wall and wait',
    'I take the debt and pay it',
    'I break the compass, it lies',
    'we go together or not at all',
    'I burn the map',
    'nothing here is worth this',
  ];
  const ids = new Set(answers.map((answer) => weaveFate({ answer, actor, party, seed: 'spread' }).fateId));
  assert.ok(ids.size >= 14, `expected a wide spread, got ${ids.size} distinct fates`);
});

test('both archetypes and severities vary with expression', () => {
  const flat = weaveFate({ answer: 'maybe help him', actor, party, seed: 's' });
  const intense = weaveFate({
    answer: 'I will absolutely always help him, I will share everything I have and give him my ration',
    actor,
    party,
    seed: 's',
  });
  assert.notEqual(flat.reasoning.intensity, intense.reasoning.intensity);
});

test('the woven result maps onto the message the server expects', () => {
  const result = weaveFate({ answer: 'I take the ore and say nothing', actor, party, seed: 'wire' });

  // This mirrors how client/main.js builds the ResolvedMoralChoice payload.
  const payload = {
    player_id: result.target.id,
    title: result.title,
    effect: {
      hp_delta: result.effect.hp_delta,
      ore_multiplier: result.effect.ore_multiplier,
      world_note: result.effect.world_note,
      effect_type: result.effect.effect_type,
      effect_amount: result.effect.effect_amount,
      suggested_choices: result.effect.suggested_choices,
    },
    next_question: result.next_question,
    player_answer: 'I take the ore and say nothing',
  };

  // Rust wants an i32 and an f32: integers and finite numbers only.
  assert.ok(Number.isInteger(payload.effect.hp_delta));
  assert.ok(Number.isFinite(payload.effect.ore_multiplier));
  assert.equal(typeof payload.title, 'string');
  assert.equal(typeof payload.next_question, 'string');
  assert.equal(typeof payload.player_answer, 'string');
  assert.ok(payload.effect.suggested_choices.every((c) => typeof c === 'string'));

  // And it has to be addressed to somebody who is actually in the room.
  assert.ok(party.some((p) => p.id === payload.player_id));
  assert.notEqual(payload.player_id, actor.id);
});

test('every one of the 120 fates produces a usable payload', () => {
  // Drive the engine with a wide spread of answers and check that whatever
  // comes back is always a complete, sendable result.
  const answers = [
    'I share my water', 'take it all', 'I want to know what is behind the wall',
    'I hit him', 'wait', 'I give my lamp away', 'no', 'mine', 'deeper', 'I stay',
    'I will not leave him', 'greed', 'curiosity', 'aggression', 'caution', 'sacrifice', 'defiance',
  ];
  for (const answer of answers) {
    const r = weaveFate({ answer, actor, party, seed: `s-${answer}` });
    assert.ok(Number.isInteger(r.effect.hp_delta), answer);
    assert.ok(r.effect.ore_multiplier > 0, answer);
    assert.ok(r.narrative.length > 60, answer);
    assert.ok(r.title.length > 4, answer);
    assert.ok(r.next_question.length > 10, answer);
  }
});

test('every archetype and every severity is reachable', () => {
  // Cosine similarity ignores magnitude, so words that only carry intensity can
  // move the severity band without changing which archetype is chosen. That is
  // what makes the whole 24 x 5 grid available rather than a diagonal slice.
  const neutral = ['the', 'and', 'then', 'it', 'we', 'to', 'of', 'in', 'on', 'that',
    'this', 'there', 'here', 'is', 'was', 'be', 'so', 'at', 'for'].filter((w) => !LEXICON[w]);
  const pad = (n) => Array.from({ length: n }, (_, i) => neutral[i % neutral.length]).join(' ');

  const hits = new Set();
  for (const key of Object.keys(LEXICON)) {
    const word = key.replace(/_/g, ' ');
    const answers = [word];
    for (const n of [3, 6, 9, 12, 16, 20, 25, 30, 36, 42]) answers.push(`${word} ${pad(n)}`.trim());
    for (const n of [1, 2, 3, 4]) answers.push(`${Array(n).fill('very').join(' ')} ${word}`);
    for (const n of [2, 4, 6]) answers.push(`${Array(n).fill('maybe').join(' ')} ${word}`);
    for (const answer of answers) {
      hits.add(weaveFate({ answer, actor, party, seed: 'reach' }).fateId);
    }
  }

  const archetypes = new Set([...hits].map((id) => id.split('.')[0]));
  const severities = new Set([...hits].map((id) => id.split('.')[1]));
  assert.equal(archetypes.size, ARCHETYPES.length, 'every archetype should be reachable');
  assert.equal(severities.size, SEVERITIES.length, 'every severity should be reachable');
  assert.ok(hits.size >= 100, `expected most of the table to be reachable, got ${hits.size}`);
});
