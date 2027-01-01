import test from 'node:test';
import assert from 'node:assert/strict';
import { createConduct, RULES_VERSION } from './conduct.js';

const TAG = '0123456789abcdef';

function shelf(initial = {}) {
  const items = { ...initial };
  return { items, getItem: (k) => items[k] ?? null, setItem: (k, v) => { items[k] = v; } };
}

test('the device number and blocks last from one visit to the next', () => {
  const storage = shelf();
  const first = createConduct(storage);
  first.block({ tag: TAG, name: 'Ada' });
  first.block({ tag: TAG, name: 'Ada again' });
  const second = createConduct(storage);
  assert.equal(second.device, first.device);
  assert.deepEqual(second.blocked(), [{ tag: TAG, name: 'Ada' }]);
  assert.ok(second.isBlocked(TAG));
  second.unblock(TAG);
  assert.deepEqual(createConduct(storage).tags(), []);
});

test('rules are agreed to once', () => {
  const storage = shelf();
  assert.equal(createConduct(storage).hasAgreed(), false);
  createConduct(storage).agree();
  assert.equal(createConduct(storage).hasAgreed(), true);
  assert.ok(RULES_VERSION >= 1);
});

test('damaged, hostile or missing storage still gives a working list', () => {
  for (const raw of ['{', 'null', '[]', '{"blocked":"no","device":4}', '{"blocked":[null,{"tag":"<b>"},{"tag":9}]}']) {
    const conduct = createConduct(shelf({ 'fatebinder.conduct.v1': raw }));
    assert.deepEqual(conduct.tags(), []);
    assert.ok(conduct.device.length >= 16);
  }
  const sealed = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  const conduct = createConduct(sealed);
  conduct.block({ tag: TAG, name: '' });
  assert.deepEqual(conduct.blocked(), [{ tag: TAG, name: 'Miner' }]);
  conduct.block({ tag: 'not a tag', name: 'x' });
  assert.equal(conduct.tags().length, 1);
  assert.equal(createConduct(null).hasAgreed(), false);
});
