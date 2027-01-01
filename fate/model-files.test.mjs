import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { meaningTexts } from './weaver.js';

const model = (name) => readFile(new URL(`../server/model/${name}`, import.meta.url), 'utf8');

test('the server compares answers with the catalogue as it is now', async () => {
  // Out of date? node scripts/model-texts.mjs, then rebuild the vectors.
  assert.deepEqual(JSON.parse(await model('meanings.json')), meaningTexts());
});

test('the cave never says anything a fate would contradict', async () => {
  const lines = (await model('cave-lines.txt')).split('\n').filter(Boolean);
  assert.ok(lines.length >= 200, `only ${lines.length} lines`);
  assert.equal(new Set(lines.map((l) => l.toLowerCase())).size, lines.length, 'a line is repeated');
  for (const line of lines) {
    assert.match(line, /^[A-Z][^"*_#<>]{14,140}[.?!]$/, line);
    // The real cost is read out straight after, from the server's own numbers.
    assert.doesNotMatch(line, /\d|\b(health|damage|percent|seconds?|minutes?|points?|game|player)\b/i, line);
  }
});
