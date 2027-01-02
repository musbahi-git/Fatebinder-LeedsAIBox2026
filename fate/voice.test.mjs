import test from 'node:test';
import assert from 'node:assert/strict';

import { EFFECTS, effectById } from './effects.js';
import { readAnswer } from './reading.js';
import {
  narrate,
  mechanicsFor,
  witnessNarration,
  hiddenNarration,
  shouldTellSource,
  witnessRoll,
  quoteAnswer,
  turnNarration,
  _internals,
} from './voice.js';

const effect = effectById('vitality:wound:4:1');
const reading = readAnswer('I take the ore and leave him. He is nothing to me.');

function telling(overrides = {}) {
  return narrate({
    answer: 'I take the ore and leave him. He is nothing to me.',
    effect,
    reading,
    hpDelta: -26,
    seed: 'voice-test',
    ...overrides,
  });
}

test('the cave speaks in its own voice and quotes the answer', () => {
  const text = telling();
  assert.match(text, /"I take the ore and leave him/);
  assert.match(text, /\b(I|my|me)\b/);
  assert.ok(text.length > 120);
});

test('every one of the two thousand fates has a mechanical telling', () => {
  for (const fate of EFFECTS) {
    const line = mechanicsFor(fate, {});
    assert.ok(line.length > 8, `${fate.id} has no mechanics line`);
    assert.match(line, /[.!]$/, `${fate.id} does not end in a full stop`);
  }
});

test('the telling carries the real number the game will apply', () => {
  const wound = telling({ hpDelta: -24 });
  assert.match(wound, /You lose 24 health\./);
  const stride = telling({
    effect: effectById('stride:swift:5:1'),
    hpDelta: 0,
  });
  assert.match(stride, /Your walk is 60% faster\./);
  const toll = telling({
    effect: effectById('fortune:toll:5:1'),
    hpDelta: 0,
    oreMultiplier: 0.9,
  });
  assert.match(toll, /10% of your ore goes\./);
});

test('a heavy wound is described as bleeding, not just damage', () => {
  const text = witnessNarration({
    sourceName: 'Bryn',
    sourceAnswer: 'I take the ore and leave him.',
    effect,
    hpDelta: -24,
    healthAfter: 60,
    seed: 'wound',
  });
  assert.match(text, /The wound opens and blood follows it\./);
  assert.match(text, /You lose 24 health\./);
});

test('a target on low health is told they are on the floor', () => {
  const text = witnessNarration({
    sourceName: 'Bryn',
    sourceAnswer: 'I take the ore.',
    effect,
    hpDelta: -24,
    healthAfter: 18,
    seed: 'floor',
  });
  assert.match(text, /You are on the floor/);
});

test('the witness telling names the other player and quotes them', () => {
  const text = witnessNarration({
    sourceName: 'Bryn',
    sourceAnswer: 'I take the ore and leave him.',
    effect,
    hpDelta: -12,
    healthAfter: 70,
    seed: 'witness',
  });
  assert.match(text, /Bryn/);
  assert.match(text, /"I take the ore and leave him"/);
});

test('the hidden telling keeps the speaker to itself', () => {
  const text = hiddenNarration({
    effect,
    hpDelta: -12,
    healthAfter: 70,
    seed: 'hidden',
  });
  assert.doesNotMatch(text, /Bryn/);
  assert.doesNotMatch(text, /"I take the ore/);
  assert.match(text, /You lose 12 health\./);
});

test('about three in five tellings name the other player', () => {
  let told = 0;
  const total = 10000;
  for (let i = 0; i < total; i += 1) {
    if (shouldTellSource(`fate-${i}`)) told += 1;
  }
  const ratio = told / total;
  assert.ok(ratio > 0.56 && ratio < 0.64, `ratio was ${ratio}`);
});

test('the witness roll is stable and spans the range', () => {
  assert.equal(witnessRoll('abc'), witnessRoll('abc'));
  let low = 0;
  let high = 0;
  for (let i = 0; i < 1000; i += 1) {
    const r = witnessRoll(`roll-${i}`);
    if (r < 0.2) low += 1;
    if (r > 0.8) high += 1;
  }
  assert.ok(low > 120 && high > 120, `low ${low} high ${high}`);
});

test('three hundred fates are told three hundred different ways', () => {
  const seen = new Set();
  const answers = [
    'I take the ore and leave him.',
    'I stay and hold the wound until the bleeding stops.',
    'I follow the tunnel deeper because I need to know.',
    'I run. There is nothing else to do but run.',
    'I light the lamp and look at what the dark was hiding.',
    'I will not leave them. Never.',
  ];
  let i = 0;
  while (seen.size < 300 && i < 3000) {
    const text = narrate({
      answer: answers[i % answers.length],
      effect: EFFECTS[(i * 37) % EFFECTS.length],
      reading: readAnswer(answers[i % answers.length]),
      seed: `variety-${i}`,
    });
    seen.add(text);
    i += 1;
  }
  assert.equal(seen.size, 300);
});

test('the same seed says the same thing, another seed does not', () => {
  assert.equal(telling(), telling());
  assert.notEqual(telling({ seed: 'one' }), telling({ seed: 'two' }));
});

test('the telling can be kept away from recent tellings', () => {
  const first = telling({ seed: 'avoid' });
  const second = telling({ seed: 'avoid', avoid: [first] });
  assert.notEqual(first, second);
  assert.ok(!second.includes(first));
});

test('the tone of the answer changes how the cave opens', () => {
  const warm = readAnswer('I stay and hold him. He should not die alone.');
  const cold = readAnswer('I take the ore and leave him. He is worthless.');
  const warmColdOpenings = _internals.OPENINGS.filter((o) => o.tone === 'cold').map((o) => o.line);
  const coldWarmOpenings = _internals.OPENINGS.filter((o) => o.tone === 'warm').map((o) => o.line);
  for (let i = 0; i < 30; i += 1) {
    const warmText = telling({ reading: warm, seed: `warm-${i}` });
    const coldText = telling({ reading: cold, seed: `cold-${i}` });
    assert.ok(!warmColdOpenings.some((line) => warmText.startsWith(line)), `warm used cold opening: ${warmText}`);
    assert.ok(!coldWarmOpenings.some((line) => coldText.startsWith(line)), `cold used warm opening: ${coldText}`);
  }
});

test('a long answer is quoted in full up to a sensible limit', () => {
  const long = 'I would follow the tunnel all the way down and keep going because the only way out is through and I am not turning back now.';
  assert.ok(quoteAnswer(long).length <= 120);
  assert.match(telling({ answer: long }), /I would follow the tunnel/);
});

test('a silent answer is still answered', () => {
  const text = telling({ answer: '' });
  assert.match(text, /You said nothing/);
  assert.ok(text.length > 80);
});

test('a narrator line becomes the cave opening without touching the facts', () => {
  const written = 'The stone drinks what falls from your hands.';
  const text = telling({ opening: written });
  assert.ok(text.startsWith(written));
  assert.match(text, /"I take the ore and leave him/);
  assert.match(text, /You lose 26 health\./);
});

test('a narrator line leads a witness telling and keeps the source', () => {
  const written = 'The dark swallows what is left of your breath.';
  const text = witnessNarration({
    sourceName: 'Mira',
    sourceAnswer: 'I take the ore and leave him.',
    effect,
    hpDelta: -26,
    seed: 'voice-test',
    opening: written,
  });
  assert.ok(text.startsWith(written));
  assert.match(text, /Mira/);
  assert.match(text, /I take the ore and leave him/);
  assert.match(text, /You lose 26 health\./);
});

test('a narrator line leads a hidden telling and still hides the source', () => {
  const written = 'The dark swallows what is left of your breath.';
  const text = hiddenNarration({
    effect,
    hpDelta: -26,
    seed: 'voice-test',
    opening: written,
  });
  assert.ok(text.startsWith(written));
  assert.doesNotMatch(text, /Mira/);
  assert.match(text, /You lose 26 health\./);
});

test('an empty narrator line changes nothing', () => {
  assert.equal(telling({ opening: '' }), telling());
  assert.equal(telling({ opening: '   ' }), telling());
});

test('a fate that turns into another is told as one, with its real cost', () => {
  for (const effect of EFFECTS.filter((e) => e.duration === 30)) {
    const text = turnNarration(effect);
    assert.match(text, /^[A-Z].{40,}[.?!]$/, effect.id);
    assert.ok(text.endsWith(mechanicsFor(effect)), effect.id);
  }
});
