import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { FAMILIES, effectsFor, poleByKey } from '../../fate/effects.js';
import { mergeFx } from './merge.js';
import { createLedger } from './ledger.js';
import { createPushMemory, forgetPushes, pushBody } from './push.js';
import { layWeb } from '../web.js';
import { carry } from '../physics.js';

const POLES = FAMILIES.flatMap((f) => f.poles.map((p) => ({ kind: f.id, pole: p.id, key: `${f.id}:${p.id}` })));
const source = (name) => readFile(new URL(name, import.meta.url), 'utf8');

// Modules that draw need three.js, which only a browser can load by that name,
// so the names they answer to are read out of the source.
const namesIn = (text, from) => {
  const table = text.slice(text.indexOf(from));
  return new Set([...table.slice(0, table.indexOf('\n};')).matchAll(/^ {2}([a-zA-Z]+)(?::|\()/gm)].map((m) => m[1]));
};

test('every effect a fate asks for is one the game can make', async () => {
  const [screen, rock, air, props, beings, sound, main, eyes] = await Promise.all(
    ['./screen.js', './rock.js', './air.js', './props.js', './beings.js', './sound.js', '../main.js', './eyes.js'].map(source));
  const has = {
    see: namesIn(screen, 'const PIECES'),
    rock: new Set([...namesIn(rock, 'const PIECES'), 'seen', 'buried', 'fools']),
    air: namesIn(air, 'const KINDS'),
    props: namesIn(props, 'const SHAPES'),
    beings: namesIn(beings, 'const MAKERS'),
  };
  for (const { kind, pole, key } of POLES) {
    const fx = mergeFx([{ kind, pole, tier: 5, text: 'I said so.' }]);
    for (const [group, names] of Object.entries(has)) {
      for (const name in fx[group]) assert.ok(names.has(name), `${key} wants ${group}.${name}, which nothing draws`);
    }
    for (const name in fx.hear) assert.ok(new RegExp(`\\b${name}\\b`).test(sound), `${key} wants to be heard as ${name}`);
    for (const name in fx.view) assert.ok(eyes.includes(`view.${name}`) || eyes.includes(`'${name}'`), `${key} wants view.${name}`);
    for (const name in fx.light) assert.ok(eyes.includes(`light.${name}`) || eyes.includes(`'${name}'`), `${key} wants light.${name}`);
    for (const group of ['dig', 'hud', 'held']) {
      for (const name in fx[group]) assert.ok(main.includes(`${group}.${name}`), `${key} wants ${group}.${name}`);
    }
  }
});

test('every fate can be felt, and the strong end of it more than the weak', () => {
  // The first families also turn knobs of their own, in client/main.js.
  const knobs = new Set(FAMILIES.slice(0, 25).map((f) => f.id));
  const size = (fx) => Object.values(fx).filter((v) => typeof v === 'object').flatMap(Object.values)
    .reduce((sum, v) => sum + (typeof v === 'number' ? Math.abs(v) : 0), 0);
  for (const { kind, pole, key } of POLES) {
    const weak = mergeFx([{ kind, pole, tier: 1, text: 'I said so.' }]);
    const strong = mergeFx([{ kind, pole, tier: 5, text: 'I said so.' }]);
    const parts = Object.values(strong).filter((v) => (typeof v === 'object' ? Object.keys(v).length : v)).length;
    assert.ok(knobs.has(kind) ? parts >= 1 : parts >= 2, `${key} does too little`);
    if (!knobs.has(kind)) assert.notEqual(size(weak).toFixed(3), size(strong).toFixed(3), `${key} feels the same however it lands`);
  }
});

test('fates add up without taking the game away', () => {
  const slow = { kind: 'flood', pole: 'rising', tier: 5 };
  const both = mergeFx([slow, { kind: 'grief', pole: 'weeping', tier: 5 }]);
  assert.ok(both.mods.speed < mergeFx([slow]).mods.speed);
  const heap = mergeFx(POLES.map(({ kind, pole }) => ({ kind, pole, tier: 5 })));
  assert.ok(heap.mods.speed >= 0.35 && heap.mods.speed <= 2.4);
  assert.ok(heap.mods.lamp >= 0.08);
  assert.ok(heap.mods.time >= 0.45);
});

test('calm takes out the flashing and most of the shaking', () => {
  for (const { kind, pole, key } of POLES) {
    const calm = mergeFx([{ kind, pole, tier: 5 }], true);
    assert.ok(!calm.light.flash && !calm.light.flicker, `${key} still flashes`);
    assert.ok((calm.view.jolt ?? 0) <= 0.2 && (calm.view.shake ?? 0) <= 0.03, `${key} still shakes`);
  }
});

test('a fate runs out, turns into what it is tied to, and then lets go', () => {
  const ledger = createLedger();
  ledger.add({ kind: 'rot', pole: 'mould', tier: 4, magnitude: 0.8, duration: 30, text: 'I lied.' }, 0);
  assert.equal(ledger.size, 1);
  assert.deepEqual(ledger.tick(5000).said, []);
  assert.equal(ledger.tick(12_500).said[0].say, poleByKey('rot:mould').say);
  assert.equal(ledger.tick(13_000).said.length, 0);
  const { ended, begun, changed } = ledger.tick(30_000);
  assert.equal(ended[0].key, 'rot:mould');
  assert.equal(begun[0].key, poleByKey('rot:mould').then);
  assert.equal(begun[0].text, 'I lied.');
  assert.ok(changed && begun[0].magnitude > 0);
  const last = ledger.tick(60_000);
  assert.equal(last.ended.length, 1);
  assert.equal(last.begun.length, 0);
  assert.equal(ledger.size, 0);
});

test('no more than four have hold at once, and the same one starts over', () => {
  const ledger = createLedger();
  for (const [i, { kind, pole }] of POLES.slice(0, 7).entries()) ledger.add({ kind, pole, tier: 3, duration: 30 }, i);
  assert.equal(ledger.size, 4);
  const { kind, pole } = POLES[6];
  ledger.add({ kind, pole, tier: 3, duration: 30 }, 9000);
  assert.equal(ledger.size, 4);
  assert.equal(ledger.list.at(-1).until, 39_000);
});

const standing = { x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, onGround: true };
const walking = { wishX: 0, wishZ: -1, jump: false, jumpHeld: false, sprint: true, crouch: false };
const facing = { ahead: { x: 0, z: -1 }, right: { x: 1, z: 0 }, home: { x: 9, y: 2, z: 0 }, ore: { x: 0, y: 1, z: 8 }, random: () => 0.9 };
const push = (amounts, body = standing, input = walking, memory = createPushMemory(), seconds = 0.1) => {
  const seen = [];
  let out;
  for (let t = 0; t < seconds; t += 0.05) { out = pushBody(amounts, memory, body, input, 0.05, facing); seen.push(...out.events); }
  return { ...out, seen, memory };
};

test('winds, ropes, home and ore each pull the way they should', () => {
  assert.ok(push({ head: 4 }).drift[1] > 2);
  assert.ok(push({ tail: 3.4 }).drift[1] < -2);
  assert.ok(push({ homeward: 1.9 }).drift[0] > 1);
  assert.ok(push({ lure: 2.6 }).drift[1] > 1);
  assert.ok(Math.abs(push({ head: 4, steady: 1 }).drift[1]) < 1);
  const memory = createPushMemory();
  push({ tether: 6 }, standing, walking, memory);
  assert.ok(push({ tether: 6 }, { ...standing, z: -9 }, walking, memory).drift[1] > 4);
});

test('feet can be swapped, slowed, hurried and walked for you', () => {
  const side = { ...walking, wishX: 1, wishZ: 0 };
  assert.equal(push({ swap: 1 }, standing, side).input.wishX, -1);
  assert.equal(push({ noSprint: 1 }).input.sprint, false);
  assert.equal(push({ walk: 0.9 }, standing, { ...walking, wishZ: 0 }).input.wishZ, -1);
  assert.equal(push({ lag: 0.5 }).input.wishZ, 0);
  assert.equal(push({ lag: 0.5 }, standing, walking, createPushMemory(), 1).input.wishZ, -1);
});

test('hiccups lift, rewinding takes you back, and skipping says so', () => {
  assert.ok(push({ hiccup: 1 }, standing, walking, createPushMemory(), 6).seen.includes('hiccup'));
  assert.ok(push({ skip: 5 }, standing, walking, createPushMemory(), 6).seen.includes('skip'));
  const memory = createPushMemory();
  let placed = null;
  for (let i = 0; i < 160; i += 1) placed ??= pushBody({ rewind: 7 }, memory, { ...standing, x: i * 0.1 }, walking, 0.05, facing).place;
  assert.ok(placed && placed.x < 9.8 - 3, `put back at ${placed?.x}`);
});

test('air jumps are counted and come back on the ground', () => {
  const memory = createPushMemory();
  const up = { ...standing, onGround: false, vy: 1 };
  const leap = { ...walking, jump: true };
  push({ hops: 1 }, up, walking, memory, 0.3);
  assert.equal(pushBody({ hops: 1 }, memory, up, leap, 0.05, facing).hop, 1);
  assert.equal(pushBody({ hops: 1 }, memory, up, leap, 0.05, facing).hop, 0);
  pushBody({ hops: 1 }, memory, standing, walking, 0.05, facing);
  push({ hops: 1 }, up, walking, memory, 0.3);
  assert.equal(pushBody({ hops: 1 }, memory, up, leap, 0.05, facing).hop, 1);
});

test('what a lifted fate was keeping track of is forgotten', () => {
  const memory = createPushMemory();
  push({ tether: 6, ledger: 1, rewind: 8, lag: 0.3, chance: 1, hiccup: 1 }, standing, walking, memory, 1);
  memory.mined = 12;
  forgetPushes({ hiccup: 1 }, memory);
  assert.equal(memory.anchor, null);
  assert.equal(memory.mined, 0);
  assert.equal(memory.past.length + memory.asked.length, 0);
  assert.deepEqual(Object.keys(memory.marks), ['hiccup']);
});

test('digging weighs on somebody in debt and lightens somebody settling up', () => {
  const memory = { ...createPushMemory(), mined: 8 };
  assert.ok(push({ ledger: 1 }, standing, walking, memory).mods.speed < 1);
  assert.ok(push({ ledger: -1 }, standing, walking, memory).mods.speed > 1);
});

test('being carried stops at a wall and leaves your own speed alone', () => {
  const wall = (x) => x > 0.5;
  const body = { ...standing, vx: 3 };
  assert.equal(carry(body, 0.4, 0, wall).x, 0.4);
  assert.equal(carry(body, 0.6, 0.2, wall).x, 0);
  assert.equal(carry(body, 0.6, 0.2, wall).z, 0.2);
  assert.equal(carry(body, 0.4, 0, wall).vx, 3);
});

test('the web hangs all two hundred apart and inside its frame', () => {
  const { places, threads } = layWeb();
  assert.equal(places.size, 200);
  assert.equal(threads.length, 200);
  const spots = [...places.values()];
  for (const { x, y } of spots) assert.ok(x > 5 && x < 635 && y > 5 && y < 425);
  let closest = Infinity;
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => { closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y)); }));
  assert.ok(closest > 7, `two fates hang ${closest.toFixed(1)} apart`);
});

test('every fate the ledger can start has a size for each strength', () => {
  for (const { kind, pole, key } of POLES) {
    for (const tier of [1, 2, 3, 4, 5]) {
      assert.ok(Number.isFinite(effectsFor(kind).find((e) => e.pole === pole && e.tier === tier)?.magnitude), `${key} ${tier}`);
    }
  }
});
