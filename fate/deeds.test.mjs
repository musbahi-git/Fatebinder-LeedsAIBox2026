import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEEDS, GOAL_TYPES, createProgress, currentDeed, deedById, gearFrom,
  isComplete, noteEvent, progressLabel, progressTowards, rewardNames,
} from './deeds.js';

const run = (events) => events.reduce((p, e) => noteEvent(p, e).progress, createProgress());

test('the cave has a list of deeds, and each one is complete', () => {
  assert.ok(DEEDS.length >= 8, `only ${DEEDS.length} deeds`);
  const ids = new Set();
  for (const deed of DEEDS) {
    assert.ok(deed.id && !ids.has(deed.id), `bad or duplicate id: ${deed.id}`);
    ids.add(deed.id);
    assert.ok(deed.title.length > 4, `${deed.id} has no title`);
    assert.ok(GOAL_TYPES.includes(deed.goal.type), `${deed.id} has an unknown goal`);
    assert.ok(deed.goal.count > 0, `${deed.id} asks for nothing`);
    assert.ok(deed.line.split(' ').length > 8, `${deed.id} needs a real ask`);
    assert.ok(deed.done.split(' ').length > 12, `${deed.id} needs a real ending`);
    assert.ok(deed.reward?.name, `${deed.id} pays out nothing`);
  }
});

test('ten blocks finishes the first deed, nine does not', () => {
  let progress = createProgress();
  let completed = [];
  for (let i = 0; i < 9; i++) {
    const out = noteEvent(progress, { type: 'mine', block: 'rock' });
    progress = out.progress;
    completed = completed.concat(out.completed);
  }
  assert.equal(completed.length, 0);
  assert.equal(currentDeed(progress).id, 'first-cut');

  const out = noteEvent(progress, { type: 'mine', block: 'rock' });
  assert.deepEqual(out.completed.map((d) => d.id), ['first-cut']);
  assert.equal(isComplete(out.progress, deedById('first-cut')), true);
  assert.equal(currentDeed(out.progress).id, 'first-ore');
});

test('ore counts up, and losing ore does not undo what was already shown', () => {
  const mined = run([{ type: 'mine', block: 'rock', count: 10 }]);
  const three = noteEvent(mined, { type: 'ore', value: 3 });
  assert.deepEqual(three.completed.map((d) => d.id), ['first-ore']);

  const dropped = noteEvent(three.progress, { type: 'ore', value: 0 });
  assert.equal(dropped.progress.counters.ore, 3);
  assert.equal(isComplete(dropped.progress, deedById('first-ore')), true);
});

test('a gem counts as a block and as a gem, but waits its turn', () => {
  const early = noteEvent(createProgress(), { type: 'mine', block: 'gem' });
  assert.equal(early.progress.counters.mine, 1);
  assert.equal(early.progress.counters.gem, 1);
  assert.deepEqual(early.completed, [], 'the cave still wants its first ten blocks');

  // Once the earlier asks are done, the gem is recognised straight away.
  const ready = run([
    { type: 'mine', block: 'rock', count: 30 },
    { type: 'ore', value: 3 },
    { type: 'answer' },
  ]);
  const out = noteEvent(ready, { type: 'mine', block: 'gem' });
  assert.deepEqual(out.completed.map((d) => d.id), ['first-gem']);
});

test('an answer is counted the moment it is given', () => {
  const out = noteEvent(createProgress(), { type: 'answer' });
  assert.equal(out.progress.counters.answer, 1);
  assert.deepEqual(out.completed, [], 'answering is not the first thing the cave asks');
});

test('depth is measured by the deepest point reached', () => {
  let progress = createProgress();
  progress = noteEvent(progress, { type: 'depth', value: 11 }).progress;
  assert.equal(progress.counters.depth, 11);
  progress = noteEvent(progress, { type: 'depth', value: 4 }).progress;
  assert.equal(progress.counters.depth, 11);
  // Too early to be paid for, but the depth is remembered.
  const early = noteEvent(progress, { type: 'depth', value: 12 });
  assert.deepEqual(early.completed, []);
  assert.equal(early.progress.counters.depth, 12);

  const ready = run([
    { type: 'mine', block: 'rock', count: 30 },
    { type: 'ore', value: 3 },
    { type: 'answer' },
    { type: 'mine', block: 'gem' },
  ]);
  const out = noteEvent(ready, { type: 'depth', value: 12 });
  assert.deepEqual(out.completed.map((d) => d.id), ['descend']);
});

test('one big event finishes the deeds it can, then stops for the next ask', () => {
  const out = noteEvent(createProgress(), { type: 'mine', block: 'rock', count: 100 });
  assert.deepEqual(out.completed.map((d) => d.id), ['first-cut'], 'ore comes before the thirty-block ask');
  assert.equal(currentDeed(out.progress).id, 'first-ore');
  assert.equal(out.progress.counters.mine, 100, 'the work is still counted');
});

test('a deed is never paid out twice', () => {
  let progress = noteEvent(createProgress(), { type: 'mine', block: 'rock', count: 10 }).progress;
  const again = noteEvent(progress, { type: 'mine', block: 'rock', count: 10 });
  assert.equal(again.completed.length, 0);
  assert.equal(again.progress.completed.filter((id) => id === 'first-cut').length, 1);
});

test('the input progress is left alone', () => {
  const before = createProgress();
  const snapshot = JSON.stringify(before);
  noteEvent(before, { type: 'mine', block: 'rock', count: 40 });
  assert.equal(JSON.stringify(before), snapshot);
});

test('gear stacks into numbers the client can use', () => {
  const bare = gearFrom(createProgress());
  assert.deepEqual(bare, { reach: 1, lamp: 1, speed: 1, jump: 1, oreGlow: 1 });

  const one = gearFrom(run([{ type: 'mine', block: 'rock', count: 10 }]));
  assert.equal(one.reach, 1.25);
  assert.equal(one.lamp, 1);

  const all = gearFrom(run([
    { type: 'mine', block: 'rock', count: 100 },
    { type: 'mine', block: 'gem' },
    { type: 'ore', value: 100 },
    { type: 'answer' },
    { type: 'depth', value: 30 },
  ]));
  assert.equal(all.reach, 1.25 * 1.2 * 1.25 * 1.3);
  assert.equal(all.lamp, 1.3 * 1.35);
  assert.equal(all.speed, 1.08);
  assert.equal(all.jump, 1.06);
  assert.equal(all.oreGlow, 1.9);
});

test('rewards are named so the HUD can thank the player', () => {
  const progress = run([{ type: 'mine', block: 'rock', count: 10 }, { type: 'ore', value: 3 }]);
  assert.deepEqual(rewardNames(progress), ['Stone Pick', 'Cave Wick']);
});

test('progress reads the way the cave counts', () => {
  const deed = deedById('first-cut');
  assert.equal(progressLabel(deed, 4, 10), '4 / 10 blocks');
  assert.equal(progressLabel(deedById('first-ore'), 1, 3), '1 / 3 ore');
  assert.deepEqual(progressTowards(run([{ type: 'mine', block: 'rock', count: 4 }]), deed), { have: 4, need: 10 });
});

test('the cave pays out in the order it tells them', () => {
  let progress = createProgress();
  const order = [];
  const feed = (event) => {
    const out = noteEvent(progress, event);
    progress = out.progress;
    order.push(...out.completed.map((d) => d.id));
  };

  feed({ type: 'mine', block: 'rock', count: 30 });
  assert.deepEqual(order, ['first-cut'], 'thirty blocks done, but ore still to find');
  feed({ type: 'ore', value: 3 });
  assert.deepEqual(order, ['first-cut', 'first-ore']);
  feed({ type: 'answer' });
  assert.deepEqual(order, ['first-cut', 'first-ore', 'first-answer', 'thirty-blocks']);
  feed({ type: 'mine', block: 'gem' });
  feed({ type: 'depth', value: 12 });
  feed({ type: 'ore', value: 15 });
  feed({ type: 'mine', block: 'rock', count: 70 });
  feed({ type: 'ore', value: 100 });

  assert.deepEqual(order, DEEDS.map((d) => d.id));
  assert.equal(currentDeed(progress), null);
  assert.equal(rewardNames(progress).length, DEEDS.length);
});

test('the last deed is the way out', () => {
  const last = DEEDS[DEEDS.length - 1];
  assert.equal(last.id, 'hundred-ore');
  assert.equal(last.goal.type, 'ore');
  assert.equal(last.goal.count, 100);
});
