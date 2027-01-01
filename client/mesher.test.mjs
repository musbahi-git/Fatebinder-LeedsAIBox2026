import test from 'node:test';
import assert from 'node:assert/strict';
import { castRay, meshChunk, UNKNOWN } from './mesher.js';

const SIZE = 4;
const empty = () => new Uint8Array(SIZE ** 3);
const at = (x, y, z) => x + y * SIZE + z * SIZE * SIZE;
const faces = (built) => [...built.values()].reduce((n, d) => n + d.index.length / 6, 0);
const air = () => 0;

test('one block in the open shows six faces that all look outwards', () => {
  const voxels = empty();
  voxels[at(1, 2, 1)] = 1;
  const built = meshChunk(voxels, SIZE, [0, 0, 0], air);
  assert.equal(faces(built), 6);
  const { position, normal, index } = built.get(1);
  const middle = [1, 2, 1].map((v) => v - SIZE / 2);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((i) => position[index[t + k] * 3 + i]));
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const out = a.map((v, i) => (v + b[i] + c[i]) / 3 - middle[i]);
    assert.ok(cross.reduce((n, v, i) => n + v * out[i], 0) > 0, 'wound to face outwards');
    assert.ok(out.reduce((n, v, i) => n + v * normal[index[t] * 3 + i], 0) > 0, 'lit from outside');
  }
});

test('faces between two blocks are never drawn', () => {
  const voxels = empty();
  voxels[at(1, 1, 1)] = 1;
  voxels[at(2, 1, 1)] = 2;
  const built = meshChunk(voxels, SIZE, [0, 0, 0], air);
  assert.equal(built.get(1).index.length / 6, 5);
  assert.equal(built.get(2).index.length / 6, 5);
});

test('the edge of a chunk follows the rock next door', () => {
  const voxels = empty().fill(1);
  assert.equal(faces(meshChunk(voxels, SIZE, [0, 0, 0], () => UNKNOWN)), 0, 'nothing until it arrives');
  assert.equal(faces(meshChunk(voxels, SIZE, [0, 0, 0], () => 1)), 0, 'solid against solid');
  assert.equal(faces(meshChunk(voxels, SIZE, [0, 0, 0], (x) => (x < 0 ? 0 : 1))), SIZE * SIZE, 'open on one side');
});

test('a corner is darker where blocks crowd it', () => {
  const voxels = empty();
  voxels[at(1, 0, 1)] = 1;
  const open = meshChunk(voxels, SIZE, [0, 0, 0], air).get(1).color;
  assert.equal(Math.min(...open), Math.max(...open));
  voxels[at(2, 1, 1)] = 2;
  const crowded = meshChunk(voxels, SIZE, [0, 0, 0], air).get(1).color;
  assert.ok(Math.min(...crowded) < Math.max(...crowded));
});

test('a ray finds the nearest block, how far it is, and nothing past its reach', () => {
  const blocks = new Set(['3,0,0', '5,0,0', '2,2,0']);
  const solid = (x, y, z) => blocks.has(`${x},${y},${z}`);
  assert.deepEqual(castRay([0, 0, 0], [1, 0, 0], 8, solid), { x: 3, y: 0, z: 0, distance: 2.5 });
  assert.equal(castRay([0, 0, 0], [1, 0, 0], 2.4, solid), null);
  assert.equal(castRay([0, 0, 0], [-1, 0, 0], 8, solid), null);
  const slant = castRay([0, 0, 0], [1, 1, 0], 8, solid);
  assert.deepEqual([slant.x, slant.y, slant.z], [2, 2, 0]);
  assert.equal(castRay([0, 0, 0], [0, 0, 0], 8, solid), null);
});
