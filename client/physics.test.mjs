import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULTS,
  stepBody,
  createBodyState,
  applyImpulse,
  speedOf,
} from './physics.js';

const FLOOR = DEFAULTS.eyeHeight;

function flatWorld(extra = {}) {
  return {
    bodyHits: (x, y) => y < FLOOR - 1e-6,
    loadedAt: () => true,
    ...extra,
  };
}

function bodyAtGround(overrides = {}) {
  return createBodyState({ x: 0, y: FLOOR, z: 0, onGround: true, ...overrides });
}

test('a standing body rests on the floor', () => {
  let s = bodyAtGround();
  for (let i = 0; i < 10; i += 1) {
    s = stepBody(s, {}, 1 / 60, flatWorld()).state;
  }
  assert.equal(s.onGround, true);
  assert.ok(Math.abs(s.y - FLOOR) < 0.01);
  assert.equal(s.vy, 0);
});

test('ground movement accelerates instead of reaching full speed instantly', () => {
  let s = bodyAtGround();
  const first = stepBody(s, { wishX: 1 }, 1 / 60, flatWorld());
  s = first.state;
  assert.ok(s.vx > 0.5, `expected some speed, got ${s.vx}`);
  assert.ok(s.vx < DEFAULTS.walkSpeed, `expected less than top speed, got ${s.vx}`);
  for (let i = 0; i < 30; i += 1) s = stepBody(s, { wishX: 1 }, 1 / 60, flatWorld()).state;
  assert.ok(Math.abs(speedOf(s) - DEFAULTS.walkSpeed) < 0.05);
});

test('releasing the key applies friction rather than stopping dead', () => {
  let s = bodyAtGround({ vx: DEFAULTS.walkSpeed });
  s = stepBody(s, {}, 1 / 60, flatWorld()).state;
  assert.ok(s.vx < DEFAULTS.walkSpeed);
  assert.ok(s.vx > 0, `expected the body to keep gliding, got ${s.vx}`);
  for (let i = 0; i < 60; i += 1) s = stepBody(s, {}, 1 / 60, flatWorld()).state;
  assert.ok(Math.abs(s.vx) < 0.01);
});

test('sprinting is faster than walking and crouching is slower', () => {
  const run = (input) => {
    let s = bodyAtGround();
    for (let i = 0; i < 90; i += 1) s = stepBody(s, input, 1 / 60, flatWorld()).state;
    return speedOf(s);
  };
  const walk = run({ wishX: 1 });
  const sprint = run({ wishX: 1, sprint: true });
  const crouch = run({ wishX: 1, crouch: true });
  assert.ok(sprint > walk + 1, `sprint ${sprint} should beat walk ${walk}`);
  assert.ok(crouch < walk - 1, `crouch ${crouch} should be below walk ${walk}`);
});

test('air control is weaker than ground control but still steers', () => {
  const ground = stepBody(bodyAtGround(), { wishX: 1 }, 1 / 60, flatWorld()).state;
  const air = stepBody(bodyAtGround({ onGround: false, y: 10 }), { wishX: 1 }, 1 / 60, flatWorld()).state;
  assert.ok(air.vx > 0, 'air control should still move the body');
  assert.ok(air.vx < ground.vx * 0.5, `air ${air.vx} should be much weaker than ground ${ground.vx}`);
});

test('air control cannot add speed beyond the momentum the body already had', () => {
  let s = bodyAtGround({ onGround: false, y: 10, vx: DEFAULTS.sprintSpeed });
  for (let i = 0; i < 30; i += 1) s = stepBody(s, { wishX: 1, wishZ: 1 }, 1 / 60, flatWorld()).state;
  assert.ok(speedOf(s) <= DEFAULTS.sprintSpeed + 0.01);
});

test('jumping leaves the ground and rises', () => {
  let s = bodyAtGround();
  const { state, events } = stepBody(s, { jump: true, jumpHeld: true }, 1 / 60, flatWorld());
  s = state;
  assert.equal(events.jumped, true);
  assert.equal(s.onGround, false);
  assert.ok(s.vy > 5);
  assert.ok(s.y > FLOOR);
});

test('a tap jumps lower than a held jump', () => {
  const run = (held) => {
    let s = stepBody(bodyAtGround(), { jump: true, jumpHeld: true }, 1 / 60, flatWorld()).state;
    for (let i = 0; i < 5; i += 1) s = stepBody(s, { jumpHeld: held }, 1 / 60, flatWorld()).state;
    return s.vy;
  };
  assert.ok(run(false) < run(true) - 1);
});

test('coyote time allows a late jump just after leaving a ledge', () => {
  const s = createBodyState({ y: 10, onGround: false, coyote: 0.1 });
  const { state, events } = stepBody(s, { jump: true, jumpHeld: true }, 1 / 60, flatWorld());
  assert.equal(events.jumped, true);
  assert.ok(state.vy > 0);
});

test('a jump pressed in the air is remembered until landing', () => {
  const s = createBodyState({ y: 3, onGround: false, vy: -1 });
  const first = stepBody(s, { jump: true }, 1 / 60, flatWorld());
  assert.equal(first.events.jumped, false);
  assert.ok(first.state.jumpBuffer > 0);
  const landed = { ...first.state, onGround: true, y: FLOOR, vy: 0 };
  const second = stepBody(landed, { jump: false, jumpHeld: true }, 1 / 60, flatWorld());
  assert.equal(second.events.jumped, true);
});

test('a wall stops horizontal movement', () => {
  const wall = flatWorld({ bodyHits: (x, y) => y < FLOOR - 1e-6 || x > 2 });
  let s = bodyAtGround();
  for (let i = 0; i < 120; i += 1) s = stepBody(s, { wishX: 1, sprint: true }, 1 / 60, wall).state;
  assert.ok(s.x <= 2.001, `expected to stop at the wall, got x=${s.x}`);
  assert.equal(s.vx, 0);
});

test('a wall lets the body slide along it instead of stopping both axes', () => {
  const wall = flatWorld({ bodyHits: (x, y) => y < FLOOR - 1e-6 || x > 2 });
  let s = bodyAtGround();
  for (let i = 0; i < 120; i += 1) s = stepBody(s, { wishX: 1, wishZ: 1, sprint: true }, 1 / 60, wall).state;
  assert.ok(s.x <= 2.001);
  assert.ok(s.z > 2, `expected sideways movement along the wall, got z=${s.z}`);
});

test('a long fall lands and reports the impact speed', () => {
  let s = createBodyState({ y: 8, onGround: false });
  let sawLanding = false;
  let impact = 0;
  for (let i = 0; i < 240; i += 1) {
    const step = stepBody(s, {}, 1 / 60, flatWorld());
    s = step.state;
    if (step.events.landed) {
      sawLanding = true;
      impact = Math.max(impact, step.events.fallSpeed);
    }
  }
  assert.equal(sawLanding, true);
  assert.equal(s.onGround, true);
  assert.ok(Math.abs(s.y - FLOOR) < 0.05, `expected floor, got ${s.y}`);
  assert.ok(impact > 5, `expected a real impact, got ${impact}`);
});

test('fall speed is capped at terminal velocity', () => {
  let s = createBodyState({ y: 1000, onGround: false });
  const voidWorld = { bodyHits: () => false, loadedAt: () => true };
  for (let i = 0; i < 300; i += 1) s = stepBody(s, {}, 1 / 60, voidWorld).state;
  assert.ok(s.vy >= -DEFAULTS.maxFall - 0.001);
  assert.ok(s.vy <= -DEFAULTS.maxFall + 1);
});

test('gravity waits while the ground below is not loaded', () => {
  let s = createBodyState({ y: 30, onGround: false, vy: 0 });
  const waiting = { bodyHits: () => false, loadedAt: () => false };
  s = stepBody(s, {}, 1 / 60, waiting).state;
  assert.equal(s.y, 30);
  assert.equal(s.vy, 0);
});

test('a huge frame time cannot tunnel through a wall', () => {
  const wall = flatWorld({ bodyHits: (x, y) => y < FLOOR - 1e-6 || x > 0.6 });
  const s = bodyAtGround();
  const step = stepBody(s, { wishX: 1, sprint: true }, 10, wall).state;
  assert.ok(step.x <= 0.6, `expected the wall to hold, got x=${step.x}`);
});

test('knockback launches the body and clears ground state', () => {
  const s = bodyAtGround();
  const hit = applyImpulse(s, 4, 3, -2);
  assert.equal(hit.vx, 4);
  assert.equal(hit.vy, 3);
  assert.equal(hit.vz, -2);
  assert.equal(hit.onGround, false);
  assert.equal(hit.coyote, 0);
});

test('the same inputs produce the same movement', () => {
  const run = () => {
    let s = bodyAtGround();
    for (let i = 0; i < 45; i += 1) {
      s = stepBody(s, { wishX: 1, wishZ: i % 3 === 0 ? 1 : 0, sprint: i > 10 }, 1 / 60, flatWorld()).state;
    }
    return s;
  };
  const a = run();
  const b = run();
  assert.deepEqual(a, b);
});

test('fate speed multipliers change how fast the body can move', () => {
  const run = (speed) => {
    let s = bodyAtGround();
    for (let i = 0; i < 90; i += 1) s = stepBody(s, { wishX: 1 }, 1 / 60, flatWorld(), { speed }).state;
    return speedOf(s);
  };
  assert.ok(run(1.6) > run(1) + 1);
  assert.ok(run(0.6) < run(1) - 1);
});
