import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLIC_CAVE, cleanCaveName, cleanPlayerName, randomPlayerName, retryDelay, roomLabel, soloRoom,
} from './session.js';

test('the same cave name typed differently leads to the same cave', () => {
  assert.equal(cleanCaveName('  Ember Hall! '), 'ember-hall');
  assert.equal(cleanCaveName('ember---hall'), 'ember-hall');
  assert.equal(cleanCaveName('***'), '');
  assert.equal(cleanCaveName('Größe 9'), 'größe-9');
  assert.ok(cleanCaveName('x'.repeat(90)).length <= 24);
  assert.equal(cleanCaveName(PUBLIC_CAVE), PUBLIC_CAVE);
});

test('player names are trimmed, single-spaced and bounded', () => {
  assert.equal(cleanPlayerName('  Ada\n  Lovelace '), 'Ada Lovelace');
  assert.equal(cleanPlayerName('a'.repeat(50)).length, 20);
  assert.equal(cleanPlayerName(undefined), '');
  assert.match(randomPlayerName(), /^[A-Z][a-z]+ \d\d$/);
});

test('a solo cave is private and cannot collide with a typed name', () => {
  const a = soloRoom();
  assert.notEqual(a, soloRoom());
  assert.ok(a.length <= 32, 'fits the room limit on the server');
  assert.ok(a.length > 24, 'longer than anything a player can type');
});

test('the client waits long enough for a sleeping server, then stops', () => {
  let total = 0;
  let attempt = 0;
  for (let d = retryDelay(0); d !== null; d = retryDelay(attempt)) { total += d; attempt += 1; }
  assert.ok(total >= 70_000 && total <= 120_000, `${total}ms`);
});

test('the HUD says where you are in words', () => {
  assert.equal(roomLabel({ mode: 'solo', room: 'solo-abc' }), 'Alone');
  assert.equal(roomLabel({ mode: 'crew', room: 'ember-hall' }), 'Cave: ember hall');
});
