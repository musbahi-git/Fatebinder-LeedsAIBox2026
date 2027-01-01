import test from 'node:test';
import assert from 'node:assert/strict';

import {
  narratorPrompt,
  cleanGeneratedLine,
  validateNarratorLine,
  generateCaveLine,
  takeCaveLine,
  narratorStatus,
  isNarratorReady,
  _internals,
} from './narrator.js';

test('every theme asks for one line in the cave voice', () => {
  for (const theme of _internals.THEMES) {
    const messages = narratorPrompt(theme);
    assert.equal(messages.length, 2);
    assert.equal(messages[0].role, 'system');
    assert.match(messages[0].content, /cave/i);
    assert.equal(messages[1].role, 'user');
    assert.match(messages[1].content, new RegExp(theme.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(messages[1].content, /Only the line/);
  }
});

test('the prompt falls back to a subject when none is given', () => {
  const messages = narratorPrompt('');
  assert.match(messages[1].content, /the dark/);
});

test('cleaning removes quotes, labels and stage directions', () => {
  assert.equal(
    cleanGeneratedLine('"The stone drinks what falls from your hands."'),
    'The stone drinks what falls from your hands.',
  );
  assert.equal(
    cleanGeneratedLine('The cave says: the dark is patient tonight.'),
    'The dark is patient tonight.',
  );
  assert.equal(
    cleanGeneratedLine('(softly) Your lamp is a small thing to carry.'),
    'Your lamp is a small thing to carry.',
  );
  assert.equal(
    cleanGeneratedLine('The floor is cold. It has always been cold.'),
    'The floor is cold.',
  );
});

test('cleaning drops an unfinished reply', () => {
  assert.equal(cleanGeneratedLine('The tunnel goes on and on and'), '');
  assert.equal(cleanGeneratedLine(''), '');
  assert.equal(cleanGeneratedLine(null), '');
});

test('a good cave line passes validation', () => {
  const verdict = validateNarratorLine('The dark swallows what is left of your breath.');
  assert.equal(verdict.ok, true);
  assert.ok(verdict.score >= 2);
});

test('validation rejects numbers, mechanics and assistant talk', () => {
  assert.equal(validateNarratorLine('You lose 20 health in the dark.').ok, false);
  assert.equal(validateNarratorLine('Your damage is higher now.').ok, false);
  assert.equal(validateNarratorLine('As an assistant I cannot write this.').ok, false);
  assert.equal(validateNarratorLine('This is a story about the deep.').ok, false);
});

test('validation rejects names, markup and quotations', () => {
  assert.equal(validateNarratorLine("The tunnel was Mira's to keep.").ok, false);
  assert.equal(validateNarratorLine('The **stone** is cold against your skin.').ok, false);
  assert.equal(validateNarratorLine('"The stone is cold against your skin."').ok, false);
});

test('validation rejects unfinished and malformed sentences', () => {
  assert.equal(validateNarratorLine('The stone is').ok, false);
  assert.equal(validateNarratorLine('the stone is cold against your skin.').ok, false);
  assert.equal(validateNarratorLine('The stone.. is cold against your skin.').ok, false);
  assert.equal(validateNarratorLine('Yes.').ok, false);
});

test('validation rejects animal bodies and weak endings', () => {
  assert.equal(validateNarratorLine('Your frozen paws hold the secrets of the dark.').ok, false);
  assert.equal(validateNarratorLine('The chill sharpens your claws as you dig deeper.').ok, false);
  assert.equal(validateNarratorLine('The dust settles over the floor slowly.').ok, false);
});

test('validation rejects cliches and empty comfort', () => {
  assert.equal(validateNarratorLine('Your journey through the dark is a testament to your soul.').ok, false);
  assert.equal(validateNarratorLine('The shadows whisper your name in the dark.').ok, false);
});

test('the narrator is disabled without a browser', async () => {
  assert.equal(isNarratorReady(), false);
  assert.equal(narratorStatus().state, 'disabled');
  assert.equal(await generateCaveLine({ seed: 'x' }), null);
  assert.equal(takeCaveLine(), '');
});

test('the narrator model is pinned and small enough to ship', async () => {
  const { NARRATOR_MODEL } = await import('./narrator-model.js');
  assert.match(NARRATOR_MODEL.id, /Instruct/);
  assert.match(NARRATOR_MODEL.revision, /^[0-9a-f]{40}$/);
  assert.equal(NARRATOR_MODEL.dtype, 'q4f16');
  assert.ok(NARRATOR_MODEL.downloadBytes > 0);
});
