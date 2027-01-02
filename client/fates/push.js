// What a fate does to the way you move.
//
// Pure, like ../physics.js: a body, what the player asked for and what the
// fate wants go in, and a changed request and a list of things to do to the
// body come out. Anything that has to remember the last few seconds keeps it
// in the memory object, which starts again empty when the fate lifts.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createPushMemory() {
  return { clock: 0, still: 0, past: [], asked: [], anchor: null, hops: 0, mined: 0, marks: {}, luck: null, air: 0 };
}

/** Let go of what a lifted fate was keeping track of. */
export function forgetPushes(push, memory) {
  if (!push.tether) memory.anchor = null;
  if (!push.rewind) memory.past = [];
  if (!push.lag) { memory.asked = []; memory.last = null; }
  if (!push.chance) memory.luck = null;
  if (!push.ledger) memory.mined = 0;
  for (const name in memory.marks) if (!push[name === 'creak' ? 'tether' : name]) delete memory.marks[name];
}

/** True once every `gap` seconds, for each name separately. */
function every(memory, name, gap, first = gap * 0.5) {
  const due = memory.marks[name] ?? (memory.marks[name] = memory.clock + first);
  if (memory.clock < due) return false;
  memory.marks[name] = memory.clock + gap;
  return true;
}

const LUCK = [
  { mods: { speed: 1.7 }, good: 'Heads. Quick feet.', bad: 'Snake eyes. Feet of lead.' },
  { mods: { jump: 1.75 }, good: 'Heads. Long legs.', bad: 'Snake eyes. No knees.' },
  { mods: { reach: 1.9 }, good: 'Heads. Long arms.', bad: 'Snake eyes. Short arms.' },
  { mods: { mine: 2.6 }, good: 'Heads. Busy hands.', bad: 'Snake eyes. Numb hands.' },
  { mods: { grip: 2.5 }, good: 'Heads. Sure footing.', bad: 'Snake eyes. Ice.' },
];

/**
 * @param push    the fate's push amounts, see fate/families
 * @param body    { x, y, z, vx, vy, vz, onGround }
 * @param input   { wishX, wishZ, jump, jumpHeld, sprint, crouch }, in the world
 * @param c       { ahead, right, home, ore, doors, against, random }
 * @returns { input, mods, impulse, drift, place, climb, maxFall, hop, events }
 */
export function pushBody(push, memory, body, input, dt, c) {
  const m = memory;
  const random = c.random ?? Math.random;
  m.clock += dt;
  const out = {
    input: { ...input }, mods: {}, impulse: [0, 0, 0], drift: [0, 0], place: null, climb: 0, maxFall: null, hop: 0, events: [],
  };
  const ask = out.input;
  const shove = (x, y, z) => { out.impulse[0] += x; out.impulse[1] += y; out.impulse[2] += z; };
  const wind = (x, z) => { out.drift[0] += x; out.drift[1] += z; };
  // A steady wind leans on a body that is standing its ground a good deal less.
  const firm = push.steady ? 0.15 : 1;
  const { ahead, right } = c;

  if (push.swap) {
    const side = ask.wishX * right.x + ask.wishZ * right.z;
    ask.wishX -= 2 * side * right.x;
    ask.wishZ -= 2 * side * right.z;
  }
  if (push.walk && Math.hypot(ask.wishX, ask.wishZ) < 0.1 && !ask.crouch) {
    ask.wishX = ahead.x; ask.wishZ = ahead.z;
    out.mods.speed = push.walk;
  }
  if (push.swerve) {
    const turn = push.swerve * (0.75 * Math.sin(m.clock * 0.9) + 0.35 * Math.sin(m.clock * 2.3));
    const { wishX, wishZ } = ask;
    ask.wishX = wishX * Math.cos(turn) - wishZ * Math.sin(turn);
    ask.wishZ = wishX * Math.sin(turn) + wishZ * Math.cos(turn);
  }
  if (push.ticks) {
    const beat = (m.clock * 2.1) % 1;
    if (beat > 1 - 0.55 * push.ticks) { ask.wishX = 0; ask.wishZ = 0; }
    out.mods.speed = (out.mods.speed ?? 1) * (1 + 0.5 * push.ticks);
  }
  if (push.lag) {
    m.asked.push({ at: m.clock, wishX: ask.wishX, wishZ: ask.wishZ, jump: ask.jump });
    let then = { wishX: 0, wishZ: 0, jump: false };
    while (m.asked.length && m.asked[0].at <= m.clock - push.lag) then = m.asked.shift();
    if (then.at !== undefined) m.last = then;
    ask.wishX = (m.last ?? then).wishX; ask.wishZ = (m.last ?? then).wishZ; ask.jump = then.jump;
  }
  if (push.noSprint) ask.sprint = false;

  const walking = Math.hypot(ask.wishX, ask.wishZ) > 0.1;

  if (push.head) {
    const gust = 0.72 + 0.28 * Math.sin(m.clock * 1.3) + 0.12 * Math.sin(m.clock * 4.1);
    wind(-ahead.x * push.head * gust * firm, -ahead.z * push.head * gust * firm);
  }
  if (push.tail) wind(ahead.x * push.tail * firm, ahead.z * push.tail * firm);

  if (push.tether) {
    m.anchor ??= { x: body.x, y: body.y, z: body.z };
    const dx = m.anchor.x - body.x, dy = m.anchor.y - body.y, dz = m.anchor.z - body.z;
    const gap = Math.hypot(dx, dy, dz);
    if (gap > push.tether) {
      const pull = Math.min(9, (gap - push.tether) * 5);
      wind((dx / gap) * pull, (dz / gap) * pull);
      // Somewhere it cannot drag you back from, it lets you go.
      if (gap > push.tether + 6) m.anchor = { x: body.x, y: body.y, z: body.z };
      if (every(m, 'creak', 1.4, 0)) out.events.push('creak');
    }
  }
  if (push.homeward && c.home) {
    const dx = c.home.x - body.x, dz = c.home.z - body.z, gap = Math.hypot(dx, dz);
    if (gap > 1.5) wind((dx / gap) * push.homeward * firm, (dz / gap) * push.homeward * firm);
  }
  if (push.lure && c.ore) {
    const dx = c.ore.x - body.x, dz = c.ore.z - body.z, gap = Math.hypot(dx, dz);
    const near = push.lure < 0 ? clamp(1.6 - gap / 7, 0, 1) : clamp(gap - 1.2, 0, 1);
    if (gap > 0.01) wind((dx / gap) * push.lure * near * firm, (dz / gap) * push.lure * near * firm);
  }

  if (push.stumble && walking && body.onGround && every(m, 'stumble', 3.6 - 1.8 * push.stumble)) {
    const side = random() < 0.5 ? -1 : 1;
    shove(right.x * side * 2.6 * push.stumble - body.vx * 0.55, 0, right.z * side * 2.6 * push.stumble - body.vz * 0.55);
    out.events.push('trip');
  }
  if (push.yank && walking && body.onGround && every(m, 'yank', 2.4 - 0.9 * push.yank)) {
    shove(-body.vx * 1.15, 0, -body.vz * 1.15);
    out.events.push('yank');
  }
  if (push.strings && every(m, 'strings', 3.4 - 1.4 * push.strings)) {
    const turn = random() * Math.PI * 2;
    shove(Math.cos(turn) * 3.4 * push.strings, body.onGround ? 3.5 + 2.2 * push.strings : 0, Math.sin(turn) * 3.4 * push.strings);
    out.events.push('yank');
  }
  if (push.hiccup && every(m, 'hiccup', 4.6 - 1.7 * push.hiccup)) {
    shove(0, 3.4 + 3.6 * push.hiccup, 0);
    out.events.push('hiccup');
  }

  // Extra jumps, counted from the last time you stood on anything.
  m.air = body.onGround ? 0 : m.air + dt;
  if (body.onGround) m.hops = 0;
  else if (push.hops && ask.jump && m.air > 0.16 && m.hops < push.hops) {
    m.hops += 1;
    out.hop = 1;
    ask.jump = false;
    out.events.push('hop');
  }
  if (push.glide && ask.jumpHeld && !body.onGround && body.vy < 0) out.maxFall = 3.4 - 2.1 * push.glide;
  if (push.hover && !ask.crouch) {
    const beat = Math.sin(m.clock * 0.8);
    if (body.onGround && beat > 0.9) shove(0, 2.4 + 2 * push.hover, 0);
    if (!body.onGround && body.vy < 0) out.maxFall = Math.min(out.maxFall ?? 99, 3.6 - 2 * push.hover);
  }
  if (push.climb && walking && ask.jumpHeld && c.against) out.climb = push.climb;

  if (push.rewind) {
    m.past.push({ at: m.clock, x: body.x, y: body.y, z: body.z });
    while (m.past.length && m.past[0].at < m.clock - 4) m.past.shift();
    if (every(m, 'rewind', push.rewind, push.rewind * 0.7) && m.past.length) {
      out.place = { x: m.past[0].x, y: m.past[0].y, z: m.past[0].z };
      m.past = [];
      out.events.push('rewind');
    }
  }
  if (push.skip && every(m, 'skip', push.skip)) out.events.push('skip');

  if (push.ledger) {
    const weight = clamp(m.mined * 0.055 * Math.abs(push.ledger), 0, 0.6);
    if (push.ledger > 0) Object.assign(out.mods, { speed: (out.mods.speed ?? 1) * (1 - weight), jump: 1 - weight * 0.7, gravity: 1 + weight });
    else Object.assign(out.mods, { speed: (out.mods.speed ?? 1) * (1 + weight), jump: 1 + weight, gravity: 1 - weight * 0.5 });
  }
  if (push.chance) {
    if (every(m, 'chance', 5, 0.4)) {
      const turn = LUCK[Math.floor(random() * LUCK.length) % LUCK.length];
      m.luck = turn;
      out.events.push({ say: push.chance > 0 ? turn.good : turn.bad });
    }
    for (const [name, full] of Object.entries(m.luck?.mods ?? {})) {
      const part = 1 + (full - 1) * Math.abs(push.chance);
      out.mods[name] = (out.mods[name] ?? 1) * (push.chance > 0 ? part : 1 / part);
    }
  }
  return out;
}
