// Movement for Fatebinder.
//
// The cave is made of cubes, but the body in it does not have to move like a
// cube. This is a small character controller with weight: acceleration and
// friction instead of instant speed, air control that keeps momentum, coyote
// time for late jumps, a jump buffer for early ones, variable jump height,
// collision sliding, knockback and a terminal velocity.
//
// It is pure: positions and velocities in, positions and velocities out, with
// collision delegated to the world. That keeps it testable without a browser
// and keeps the render loop in client/main.js from becoming a physics engine.

export const DEFAULTS = {
  walkSpeed: 5.4,
  sprintSpeed: 8.2,
  crouchSpeed: 2.5,
  groundAccel: 52,
  groundDecel: 38,
  airAccel: 13,
  airDrag: 0.35,
  jumpSpeed: 7.6,
  jumpCut: 22,
  gravity: 19.6,
  maxFall: 42,
  coyoteTime: 0.12,
  jumpBufferTime: 0.15,
  stepHeight: 0.55,
  eyeHeight: 1.6,
  radius: 0.35,
};

export function createBodyState(overrides = {}) {
  return {
    x: 0,
    y: DEFAULTS.eyeHeight,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: false,
    coyote: 0,
    jumpBuffer: 0,
    jumpHeld: false,
    sprinting: false,
    crouching: false,
    ...overrides,
  };
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function moveToward(value, target, maxDelta) {
  if (value < target) return Math.min(target, value + maxDelta);
  if (value > target) return Math.max(target, value - maxDelta);
  return value;
}

function planarSpeed(vx, vz) {
  return Math.hypot(vx, vz);
}

/**
 * Advance one body by dt seconds.
 *
 * input:  { wishX, wishZ, jump, jumpHeld, sprint, crouch }
 * world:  { bodyHits(x,y,z), loadedAt(x,y,z) }
 * mods:   { speed, jump, gravity } multipliers from fates and gear
 *
 * Returns { state, events } and never mutates the state passed in.
 */
export function stepBody(state, input = {}, dtRaw = 1 / 60, world = {}, mods = {}) {
  const dt = clamp(Number(dtRaw) || 0, 0, 0.1);
  const cfg = mods.config ? { ...DEFAULTS, ...mods.config } : DEFAULTS;
  const speedMod = Number.isFinite(mods.speed) ? mods.speed : 1;
  const jumpMod = Number.isFinite(mods.jump) ? mods.jump : 1;
  const gravityMod = Number.isFinite(mods.gravity) ? mods.gravity : 1;
  const bodyHits = typeof world.bodyHits === 'function' ? world.bodyHits : () => false;
  const loadedAt = typeof world.loadedAt === 'function' ? world.loadedAt : () => true;

  const s = { ...state };
  const events = { jumped: false, landed: false, fallSpeed: 0, hitWall: false };

  const wishX = Number(input.wishX) || 0;
  const wishZ = Number(input.wishZ) || 0;
  const wishLength = Math.hypot(wishX, wishZ);
  const moving = wishLength > 0.001;
  const nx = moving ? wishX / wishLength : 0;
  const nz = moving ? wishZ / wishLength : 0;

  s.crouching = Boolean(input.crouch);
  s.sprinting = Boolean(input.sprint) && !s.crouching && moving;
  s.jumpHeld = Boolean(input.jumpHeld);

  const topSpeed = (s.crouching ? cfg.crouchSpeed : s.sprinting ? cfg.sprintSpeed : cfg.walkSpeed) * speedMod;

  // Timers. A press is remembered briefly so a jump asked for just before
  // landing still happens; leaving a ledge leaves a short window to jump.
  s.jumpBuffer = input.jump ? cfg.jumpBufferTime : Math.max(0, s.jumpBuffer - dt);
  if (s.coyote > 0 && !s.onGround) s.coyote = Math.max(0, s.coyote - dt);

  const wasGround = s.onGround;

  // Jump before horizontal movement, so the first air frame already carries
  // the speed the player had on the ground.
  if (s.jumpBuffer > 0 && (s.onGround || s.coyote > 0)) {
    s.vy = cfg.jumpSpeed * jumpMod;
    s.onGround = false;
    s.coyote = 0;
    s.jumpBuffer = 0;
    events.jumped = true;
  }

  // Ground movement accelerates towards the wish; releasing the key applies
  // friction rather than stopping dead. Air movement is weaker and keeps the
  // momentum the jump started with.
  const accel = s.onGround ? cfg.groundAccel * (s.crouching ? 0.7 : 1) : cfg.airAccel;
  const beforeSpeed = planarSpeed(s.vx, s.vz);
  if (moving) {
    s.vx = moveToward(s.vx, nx * topSpeed, accel * dt);
    s.vz = moveToward(s.vz, nz * topSpeed, accel * dt);
  } else if (s.onGround) {
    s.vx = moveToward(s.vx, 0, cfg.groundDecel * dt);
    s.vz = moveToward(s.vz, 0, cfg.groundDecel * dt);
  } else {
    const drag = Math.exp(-cfg.airDrag * dt);
    s.vx *= drag;
    s.vz *= drag;
  }

  // Do not let air control add speed beyond what the body already had. A
  // sprint jump keeps its momentum; a standing jump cannot build more.
  const cap = s.onGround ? topSpeed : Math.max(topSpeed, beforeSpeed);
  const afterSpeed = planarSpeed(s.vx, s.vz);
  if (afterSpeed > cap && afterSpeed > 0) {
    s.vx = (s.vx / afterSpeed) * cap;
    s.vz = (s.vz / afterSpeed) * cap;
  }

  // Horizontal collision, one axis at a time so a wall makes you slide along
  // it instead of stopping both directions.
  const tryAxis = (axis, delta) => {
    if (Math.abs(delta) < 1e-6) return;
    const nextX = axis === 'x' ? s.x + delta : s.x;
    const nextZ = axis === 'z' ? s.z + delta : s.z;
    if (!bodyHits(nextX, s.y, nextZ)) {
      if (axis === 'x') s.x = nextX; else s.z = nextZ;
      return;
    }
    // A low lip can be stepped over while grounded. Voxel walls are a full
    // block, so this only matters for half-buried blocks and rubble.
    if (s.onGround && !bodyHits(nextX, s.y + cfg.stepHeight, nextZ)
      && !bodyHits(s.x, s.y + cfg.stepHeight, s.z)) {
      if (axis === 'x') s.x = nextX; else s.z = nextZ;
      s.y += cfg.stepHeight;
      return;
    }
    if (axis === 'x') s.vx = 0; else s.vz = 0;
    events.hitWall = true;
  };

  tryAxis('x', s.vx * dt);
  tryAxis('z', s.vz * dt);

  // Vertical movement, in small steps so a slow frame cannot tunnel through
  // the floor. Gravity is paused while the ground below has not arrived.
  let landed = false;
  if (loadedAt(s.x, s.y - 3, s.z)) {
    s.vy = Math.max(s.vy - cfg.gravity * gravityMod * dt, -cfg.maxFall);
    // Releasing jump early cuts the rise short: a tap is a hop, a hold is a
    // full jump.
    if (!s.jumpHeld && s.vy > 0) s.vy = Math.max(0, s.vy - cfg.jumpCut * dt);

    let remaining = s.vy * dt;
    let guard = 0;
    while (Math.abs(remaining) > 0.0001 && guard < 240) {
      guard += 1;
      const dir = Math.sign(remaining);
      const stepY = Math.abs(remaining) > 0.3 ? dir * 0.3 : remaining;
      const testY = s.y + stepY;
      if (bodyHits(s.x, testY, s.z)) {
        let gap = 0;
        while (gap < Math.abs(stepY) && !bodyHits(s.x, s.y + dir * (gap + 0.02), s.z)) gap += 0.02;
        s.y += dir * gap;
        if (dir < 0) {
          landed = true;
          events.fallSpeed = Math.abs(s.vy);
        }
        s.vy = 0;
        break;
      }
      s.y = testY;
      remaining -= stepY;
    }
  }

  if (landed) {
    if (!wasGround) events.landed = true;
    s.onGround = true;
    s.coyote = 0;
  } else {
    // Walking off a ledge starts the coyote window; a jump clears it.
    if (wasGround && !events.jumped) s.coyote = cfg.coyoteTime;
    s.onGround = false;
  }

  return { state: s, events };
}

/**
 * Carry a body along without it having any say, the way wind, water or a rope
 * does. It stops at walls and does not change the speed the body has itself.
 */
export function carry(state, dx, dz, bodyHits = () => false) {
  const s = { ...state };
  if (dx && !bodyHits(s.x + dx, s.y, s.z)) s.x += dx;
  if (dz && !bodyHits(s.x, s.y, s.z + dz)) s.z += dz;
  return s;
}

/** Add a shove to a body, the way a heavy consequence would. */
export function applyImpulse(state, ix = 0, iy = 0, iz = 0) {
  return {
    ...state,
    vx: state.vx + ix,
    vy: state.vy + iy,
    vz: state.vz + iz,
    onGround: false,
    coyote: 0,
  };
}

/** Horizontal speed of a body, for bob and lean. */
export function speedOf(state) {
  return planarSpeed(state?.vx ?? 0, state?.vz ?? 0);
}
