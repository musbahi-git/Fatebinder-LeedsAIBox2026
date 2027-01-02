import test from 'node:test';
import assert from 'node:assert/strict';

import {
  readAnswer,
  tierForReading,
  durationForReading,
  targetBiasForReading,
} from './reading.js';

test('a quiet answer and a shouted one do not read the same', () => {
  const quiet = readAnswer('maybe I would help, if I could');
  const loud = readAnswer('I WILL BURN IT ALL DOWN. NO ONE LEAVES!');
  assert.ok(loud.force > quiet.force + 0.25, `${loud.force} should beat ${quiet.force}`);
  assert.ok(loud.warmth < quiet.warmth);
  assert.equal(quiet.register, 'warm');
  assert.equal(loud.register, 'cold');
});

test('a hedged answer reads as guarded and calls for a small fate', () => {
  const reading = readAnswer('I am not sure. Maybe I might try to help, perhaps.');
  assert.equal(reading.nerve, 'guarded');
  assert.ok(reading.certainty < 0);
  assert.equal(tierForReading(reading), 1);
  assert.equal(durationForReading(reading), 30);
});

test('a flat refusal reads as blunt and carries force', () => {
  const reading = readAnswer('No. I will not do it.');
  assert.equal(reading.nerve, 'blunt');
  assert.equal(reading.lengthBand, 'clipped');
  assert.ok(reading.force >= 0.18, `force was ${reading.force}`);
  assert.ok(tierForReading(reading) >= 2);
});

test('a long answer with clause work is considered and holds longer', () => {
  const reading = readAnswer(
    'If the tunnel keeps going, then I would follow it, because the only way out is deeper, and I would rather know what is down there than wait for it to come to me.',
  );
  assert.ok(reading.considered > 0.5, `considered was ${reading.considered}`);
  assert.ok(reading.wordCount > 30);
  assert.equal(reading.lengthBand, 'sprawling');
  assert.equal(durationForReading(reading), 60);
});

test('an empty answer is silent and lands softly', () => {
  const reading = readAnswer('');
  assert.equal(reading.silent, true);
  assert.equal(reading.wordCount, 0);
  assert.equal(reading.lengthBand, 'silent');
  assert.equal(reading.force, 0);
  assert.equal(tierForReading(reading), 1);
});

test('warmth follows care, not politeness', () => {
  const kind = readAnswer('I stay and hold him. He should not die alone.');
  const cruel = readAnswer('I take the ore and leave him. He is worthless to me.');
  assert.ok(kind.warmth > 0.2, `warmth was ${kind.warmth}`);
  assert.ok(cruel.warmth < 0, `warmth was ${cruel.warmth}`);
  assert.equal(kind.register, 'warm');
  assert.equal(cruel.register, 'cold');
});

test('violence turns the fate towards the strongest player', () => {
  const violent = readAnswer('I hit him until he stops moving. Then I break the other one.');
  assert.ok(violent.violence > 0.25, `violence was ${violent.violence}`);
  assert.equal(targetBiasForReading(violent), 'strongest');
});

test('greed turns the fate towards the richest player', () => {
  const greedy = readAnswer('I keep the ore, the gold and the gems. Profit is the only honest thing.');
  assert.ok(greedy.acquisition > 0.25, `acquisition was ${greedy.acquisition}`);
  assert.equal(targetBiasForReading(greedy), 'richest');
});

test('an answer about other people is read as other-focused', () => {
  const reading = readAnswer('They were trapped and I could hear them breathing, so I went to them.');
  assert.equal(reading.stance, 'other');
  assert.ok(reading.otherFocus > reading.selfFocus);
});

test('an answer about the group is read as shared', () => {
  const reading = readAnswer('We go together or we do not go at all. The crew decides.');
  assert.equal(reading.stance, 'shared');
  assert.ok(reading.collectiveFocus > 0.2);
});

test('sensory words are noticed', () => {
  const reading = readAnswer('The lamp lit the wet stone and I could taste the dust in the air.');
  assert.ok(reading.sensory > 0.2, `sensory was ${reading.sensory}`);
});

test('the same answer always reads the same way', () => {
  const text = 'I would split the risk, take half the ore, and leave the rest for the crew.';
  assert.deepEqual(readAnswer(text), readAnswer(text));
});

test('force spans the whole range across real answers', () => {
  const answers = [
    'maybe',
    'I do not know.',
    'I would probably help if I could.',
    'I help them.',
    'I will help them, and I will not leave until they can walk.',
    'No. I will not leave them. Never.',
    'I WILL NOT LEAVE THEM!',
    'I BURN IT ALL. EVERYTHING. NOW!',
  ];
  const forces = answers.map((a) => readAnswer(a).force);
  assert.ok(Math.min(...forces) < 0.12, `min was ${Math.min(...forces)}`);
  assert.ok(Math.max(...forces) > 0.76, `max was ${Math.max(...forces)}`);
  const tiers = new Set(answers.map((a) => tierForReading(readAnswer(a))));
  assert.ok(tiers.size >= 4, `only tiers ${[...tiers]}`);
});
