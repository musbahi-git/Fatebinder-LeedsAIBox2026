import test from 'node:test';
import assert from 'node:assert/strict';

import { createReader } from './reader.js';

function harness(options = {}) {
  const sent = [];
  const reader = createReader({ send: (message) => { sent.push(message.ReadAnswer); return true; }, ...options });
  return { reader, sent };
}

test('a reply reaches the question it belongs to, in any order', async () => {
  const { reader, sent } = harness();
  const first = reader.read('I stay.');
  const second = reader.read('I go.');
  assert.deepEqual(sent.map((m) => m.text), ['I stay.', 'I go.']);
  reader.receive({ id: sent[1].id, families: { stride: 0.5 }, poles: { 'stride:swift': 0.4 } });
  reader.receive({ id: sent[0].id, families: { weight: 0.3 }, poles: {} });
  assert.deepEqual(await second, { families: { stride: 0.5 }, poles: { 'stride:swift': 0.4 } });
  assert.deepEqual(await first, { families: { weight: 0.3 }, poles: {} });
});

test('a slow server is not waited for, and its late reply is ignored', async () => {
  const { reader, sent } = harness({ patience: 10 });
  assert.equal(await reader.read('I wait.'), null);
  reader.receive({ id: sent[0].id, families: {}, poles: {} });
});

test('with no socket the answer comes back at once', async () => {
  const reader = createReader({ send: () => false });
  assert.equal(await reader.read('Hello?'), null);
});

test('losing the socket lets go of everything that was waiting', async () => {
  const { reader } = harness();
  const answers = [reader.read('one'), reader.read('two')];
  reader.drop();
  assert.deepEqual(await Promise.all(answers), [null, null]);
});
