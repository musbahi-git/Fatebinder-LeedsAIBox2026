// Who a fate sends. A lantern that walks with you, bats, rats, a canary, a
// light that knows where the ore is, somebody at the end of the tunnel.
//
// None of them can be touched and none of them can touch you. Each one is made
// when its fate lands and taken apart when it lifts.

import * as THREE from 'three';
import { createMinerModel, animateMiner, disposeModel } from '../models.js';

const TAU = Math.PI * 2;
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const mesh = (geometry, material, at = [0, 0, 0]) => {
  const made = new THREE.Mesh(geometry, material);
  made.position.set(...at);
  return made;
};
const box = (w, h, d, material, at) => mesh(new THREE.BoxGeometry(w, h, d), material, at);
const aim = (x, z) => Math.atan2(-x, -z);

/** A miner's shape in one dark or pale colour, with no name over its head. */
function figure(colour, opacity = 1) {
  const model = createMinerModel('');
  model.userData.parts.tag.visible = false;
  const skin = basic(colour, { transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
  model.traverse((part) => {
    if (!part.isMesh) return;
    part.material.dispose();
    part.material = skin;
  });
  return model;
}

function flock(root, count, build) {
  return Array.from({ length: count }, (_, i) => {
    const one = build(i);
    one.userData.seed = Math.random();
    root.add(one);
    return one;
  });
}

const wing = (w, d, colour) => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -d / 2, 0, 0, d / 2, w, 0, 0, w * 0.6, 0, d * 0.7, 0, 0, d / 2, w, 0, 0], 3));
  shape.computeVertexNormals();
  return new THREE.Mesh(shape, basic(colour, { side: THREE.DoubleSide }));
};

function flapper(span, depth, colour, body) {
  const group = new THREE.Group();
  const left = wing(span, depth, colour), right = wing(-span, depth, colour);
  group.add(left, right, box(depth * 0.35, depth * 0.3, depth * 1.1, basic(body)));
  group.userData.flap = (angle) => { left.rotation.z = angle; right.rotation.z = -angle; };
  return group;
}

const MAKERS = {
  // A second lamp at shoulder height that keeps to your right and waits.
  lantern(root) {
    const lamp = new THREE.Group();
    lamp.add(
      box(0.16, 0.2, 0.16, basic(0xffd58a)), box(0.2, 0.04, 0.2, lambert(0x3a2c22), [0, 0.12, 0]), box(0.2, 0.04, 0.2, lambert(0x3a2c22), [0, -0.12, 0]),
      mesh(new THREE.TorusGeometry(0.07, 0.012, 5, 10), lambert(0x3a2c22), [0, 0.2, 0]),
    );
    root.add(lamp);
    let placed = false;
    return (dt, t, k, c) => {
      const x = c.x + c.right.x * 1.25 + c.ahead.x * 1.7, z = c.z + c.right.z * 1.25 + c.ahead.z * 1.7;
      if (!placed) { lamp.position.set(x, c.y, z); placed = true; }
      const pull = Math.min(1, dt * 2.4);
      lamp.position.x += (x - lamp.position.x) * pull;
      lamp.position.z += (z - lamp.position.z) * pull;
      lamp.position.y += (c.y - 0.45 + Math.sin(t * 5) * 0.03 - lamp.position.y) * pull;
      lamp.rotation.z = Math.sin(t * 2.5) * 0.12;
      c.shine(lamp.position, 0xffb560, 8 * k * (0.9 + 0.1 * Math.sin(t * 17)));
    };
  },

  // Where you have just been, twice over.
  past(root) {
    const selves = [figure(0x8fa9c9, 0.3), figure(0x6f83a8, 0.17)];
    root.add(...selves);
    const trail = [];
    return (dt, t, k, c) => {
      trail.push({ t, x: c.x, y: c.feet, z: c.z, yaw: c.yaw, v: c.speed });
      while (trail.length && t - trail[0].t > 4) trail.shift();
      selves.forEach((self, i) => {
        const then = trail.find((p) => p.t >= t - 1.3 * (i + 1));
        const gap = then ? Math.hypot(then.x - c.x, then.z - c.z) : 0;
        self.visible = gap > 0.9 && trail[0].t <= t - 1.2 * (i + 1);
        if (!self.visible) return;
        self.position.set(then.x, then.y, then.z);
        self.rotation.y = then.yaw;
        animateMiner(self, dt, then.v);
      });
    };
  },

  // Somebody who walks when you walk and is never where you turn to look.
  follower(root) {
    const shape = figure(0x050304);
    root.add(shape);
    let ready = false;
    return (dt, t, k, c) => {
      const back = 3.6 - 1.2 * k;
      const x = c.x - c.ahead.x * back, z = c.z - c.ahead.z * back;
      if (!ready) { shape.position.set(x, c.feet, z); ready = true; }
      const dx = shape.position.x - c.x, dz = shape.position.z - c.z;
      const seen = (dx * c.ahead.x + dz * c.ahead.z) / (Math.hypot(dx, dz) + 0.01) > 0.35;
      // Looked at, it stands still. Looked at closely, it is not there.
      if (!seen) {
        const pull = Math.min(1, dt * 1.6);
        shape.position.x += (x - shape.position.x) * pull;
        shape.position.z += (z - shape.position.z) * pull;
        shape.position.y = c.floorAt(shape.position.x, c.feet + 1, shape.position.z) ?? c.feet;
        shape.rotation.y = aim(c.x - shape.position.x, c.z - shape.position.z);
      }
      shape.visible = Math.hypot(dx, dz) > 1.4 && !c.solid(shape.position.x, shape.position.y + 1, shape.position.z);
      animateMiner(shape, dt, seen ? 0 : c.speed);
    };
  },

  // Your opposite, on the far side of the point where the fate landed.
  twin(root) {
    const shape = figure(0xc9a27e);
    root.add(shape);
    let centre = null;
    return (dt, t, k, c) => {
      centre ??= { x: c.x + c.ahead.x * 3.2, z: c.z + c.ahead.z * 3.2 };
      const dx = c.x - centre.x, dz = c.z - centre.z;
      const gap = Math.hypot(dx, dz);
      if (gap > 6.5) { centre.x += dx * (1 - 6.5 / gap); centre.z += dz * (1 - 6.5 / gap); }
      const x = centre.x * 2 - c.x, z = centre.z * 2 - c.z;
      shape.position.set(x, (c.floorAt(x, c.feet + 1.5, z) ?? c.feet) + Math.max(0, c.feet - (c.floorAt(c.x, c.feet + 0.6, c.z) ?? c.feet)), z);
      shape.rotation.y = c.yaw + Math.PI;
      shape.visible = gap > 0.8 && !c.solid(x, shape.position.y + 1, z);
      animateMiner(shape, dt, c.speed);
    };
  },

  // Nearer every time you look away, and gone when you get there.
  visitor(root) {
    const shape = figure(0x030203);
    const eyes = [-0.1, 0.1].map((x) => mesh(new THREE.SphereGeometry(0.028, 6, 4), basic(0xffe2b0), [x, 1.68, -0.25]));
    shape.add(...eyes);
    root.add(shape);
    let far = 9, wait = 1.5, here = false;
    return (dt, t, k, c) => {
      wait -= dt;
      const dx = shape.position.x - c.x, dz = shape.position.z - c.z;
      const gap = Math.hypot(dx, dz);
      const seen = (dx * c.ahead.x + dz * c.ahead.z) / (gap + 0.01) > 0.6;
      if (here && (gap < 2.3 || (wait <= 0 && !seen) || gap > 14)) { here = false; wait = 1 + Math.random() * 1.6; far = gap < 2.3 ? 9 : Math.max(3, far - 1.5); }
      if (!here && wait <= 0) {
        for (let tries = 0; tries < 7 && !here; tries += 1) {
          const turn = (Math.random() - 0.5) * 1.5;
          const ax = c.ahead.x * Math.cos(turn) - c.ahead.z * Math.sin(turn), az = c.ahead.z * Math.cos(turn) + c.ahead.x * Math.sin(turn);
          const d = far * (0.7 + Math.random() * 0.4);
          const x = c.x + ax * d, z = c.z + az * d;
          const floor = c.floorAt(x, c.feet + 2.5, z);
          if (floor === null || c.solid(x, floor + 1, z) || c.solid(x, floor + 1.9, z)) continue;
          shape.position.set(x, floor, z);
          here = true;
          wait = 4 + Math.random() * 4;
        }
        if (!here) wait = 0.4;
      }
      shape.visible = here;
      shape.rotation.y = aim(c.x - shape.position.x, c.z - shape.position.z);
      shape.userData.parts.head.rotation.z = Math.sin(t * 0.7) * 0.25;
    };
  },

  // Pairs of eyes set in the dark. They shut when you look straight at them.
  eyes(root) {
    const pairs = flock(root, 26, () => {
      const pair = new THREE.Group();
      const colour = [0xffd76a, 0xff8a4a, 0xd8ff8a][Math.floor(Math.random() * 3)];
      for (const x of [-0.09, 0.09]) {
        pair.add(mesh(new THREE.SphereGeometry(0.052, 7, 5), basic(colour, { fog: false }), [x, 0, 0]), box(0.02, 0.07, 0.02, basic(0x080202), [x, 0, 0.05]));
      }
      pair.userData.wait = Math.random() * 2;
      pair.visible = false;
      return pair;
    });
    return (dt, t, k, c) => pairs.forEach((pair, i) => {
      const state = pair.userData;
      state.wait -= dt;
      const dx = pair.position.x - c.x, dy = pair.position.y - c.y, dz = pair.position.z - c.z;
      const gap = Math.hypot(dx, dy, dz);
      if (i > 26 * k || gap > 12 || state.wait < -9) { pair.visible = false; if (i > 26 * k) return; }
      if (!pair.visible && state.wait <= 0) {
        // Set into the first wall in some direction.
        const yaw = Math.random() * TAU, pitch = (Math.random() - 0.4) * 1.1;
        const ax = Math.cos(yaw) * Math.cos(pitch), ay = Math.sin(pitch), az = Math.sin(yaw) * Math.cos(pitch);
        for (let d = 2.4; d < 11; d += 0.3) {
          if (!c.solid(c.x + ax * d, c.y + ay * d, c.z + az * d)) continue;
          pair.position.set(c.x + ax * (d - 0.42), c.y + ay * (d - 0.42), c.z + az * (d - 0.42));
          pair.visible = true;
          break;
        }
        state.wait = pair.visible ? Math.random() * 3 : 0.5;
        return;
      }
      pair.lookAt(c.x, c.y, c.z);
      const stare = (dx * c.look.x + dy * c.look.y + dz * c.look.z) / (gap + 0.01);
      const open = stare > 0.985 ? 0 : Math.sin(t * 0.8 + state.seed * 90) > 0.965 ? 0.05 : 1;
      pair.scale.y += (open - pair.scale.y) * Math.min(1, dt * 14);
    });
  },

  rats(root) {
    const fur = lambert(0x3b2c26), tail = lambert(0xb07a6a);
    const pack = flock(root, 14, () => {
      const rat = new THREE.Group();
      rat.add(box(0.13, 0.12, 0.3, fur, [0, 0.08, 0]), box(0.09, 0.09, 0.13, fur, [0, 0.1, -0.2]), box(0.025, 0.025, 0.3, tail, [0, 0.07, 0.28]),
        box(0.05, 0.05, 0.02, tail, [-0.05, 0.16, -0.17]), box(0.05, 0.05, 0.02, tail, [0.05, 0.16, -0.17]));
      rat.visible = false;
      return rat;
    });
    return (dt, t, k, c) => pack.forEach((rat, i) => {
      if (i > 14 * k) { rat.visible = false; return; }
      const state = rat.userData;
      const gone = Math.hypot(rat.position.x - c.x, rat.position.z - c.z);
      if (!rat.visible || gone > 10) {
        state.yaw = c.yaw + (Math.random() - 0.5) * 0.9;
        const side = (Math.random() - 0.5) * 5;
        rat.position.set(c.x - c.ahead.x * (4 + state.seed * 4) + c.right.x * side, c.feet, c.z - c.ahead.z * (4 + state.seed * 4) + c.right.z * side);
        rat.visible = true;
      }
      const pace = 3.6 + state.seed * 2.6;
      const x = rat.position.x - Math.sin(state.yaw) * pace * dt, z = rat.position.z - Math.cos(state.yaw) * pace * dt;
      const floor = c.floorAt(x, rat.position.y + 1.3, z);
      if (floor === null || Math.abs(floor - rat.position.y) > 1.2) state.yaw += 1.2 + state.seed;
      else rat.position.set(x, floor + Math.abs(Math.sin(t * 22 + state.seed * 9)) * 0.03, z);
      state.yaw += Math.sin(t * 3 + state.seed * 40) * dt * 2;
      rat.rotation.y = state.yaw;
    });
  },

  bats(root) {
    const pack = flock(root, 30, () => flapper(0.4, 0.28, 0x4a2a30, 0x6b3a3e));
    return (dt, t, k, c) => pack.forEach((bat, i) => {
      if (i > 30 * k) { bat.visible = false; return; }
      const { seed } = bat.userData;
      // They come in waves from in front of you and leave behind you.
      const run = (t * 0.33 + (i % 2) * 0.5 + seed * 0.3) % 1;
      const d = 13 - run * 20;
      const wide = Math.sin(seed * 91) * (1 + 2.6 * Math.abs(d) / 13);
      bat.visible = run < 0.98;
      bat.position.set(
        c.x + c.ahead.x * d + c.right.x * wide + Math.sin(t * 9 + seed * 60) * 0.22,
        c.y + 0.35 + Math.sin(seed * 47) * 0.9 + Math.sin(t * 7 + seed * 30) * 0.18,
        c.z + c.ahead.z * d + c.right.z * wide,
      );
      bat.rotation.y = c.yaw + Math.PI;
      bat.userData.flap(Math.sin(t * 24 + seed * 50) * 0.9);
    });
  },

  moths(root) {
    const pack = flock(root, 34, () => flapper(0.085, 0.07, [0xcbb08a, 0xa88c66, 0xe6d3ae][Math.floor(Math.random() * 3)], 0x6b5436));
    return (dt, t, k, c) => pack.forEach((moth, i) => {
      if (i > 34 * k) { moth.visible = false; return; }
      const { seed } = moth.userData;
      const a = t * (1.2 + seed * 2.2) * (i % 2 ? 1 : -1) + seed * 40;
      const r = 0.55 + 0.75 * Math.abs(Math.sin(t * 0.7 + seed * 25));
      moth.visible = true;
      moth.position.set(
        c.x + c.look.x * 1.2 + c.right.x * Math.cos(a) * r,
        c.y + c.look.y * 1.2 + Math.sin(a * 1.3) * r * 0.62 + 0.1,
        c.z + c.look.z * 1.2 + c.right.z * Math.cos(a) * r,
      );
      moth.rotation.set(0.6, a, 0);
      moth.userData.flap(Math.sin(t * 32 + seed * 20) * 1.1);
    });
  },

  fish(root) {
    const pack = flock(root, 24, (i) => {
      const fish = new THREE.Group();
      const skin = lambert([0xff9a3c, 0x5cc8ff, 0xffe066, 0xff6f91][i % 4], { emissive: 0x1a2c38 });
      const back = new THREE.Group();
      back.add(mesh(new THREE.ConeGeometry(0.1, 0.16, 4).rotateX(-Math.PI / 2), skin, [0, 0, 0.1]));
      back.position.z = 0.15;
      fish.add(mesh(new THREE.SphereGeometry(0.12, 7, 5).scale(0.45, 0.9, 1.5), skin), back);
      fish.userData.back = back;
      return fish;
    });
    return (dt, t, k, c) => pack.forEach((fish, i) => {
      if (i > 24 * k) { fish.visible = false; return; }
      const { seed, back } = fish.userData;
      const a = t * (0.16 + seed * 0.14) + seed * TAU, r = 2.4 + 3.6 * ((seed * 7) % 1);
      const ox = c.home.x + Math.cos(a) * r, oz = c.home.z + Math.sin(a) * r;
      fish.visible = !c.solid(ox, c.home.y, oz);
      fish.position.set(ox, c.home.y - 0.7 + 1.9 * ((seed * 13) % 1) + Math.sin(t * 0.9 + seed * 20) * 0.2, oz);
      fish.rotation.y = aim(-Math.sin(a), Math.cos(a));
      back.rotation.y = Math.sin(t * 9 + seed * 30) * 0.55;
    });
  },

  jelly(root) {
    const pack = flock(root, 13, (i) => {
      const colour = [0x49e6ff, 0xb18aff, 0x5cffc4][i % 3];
      const jelly = new THREE.Group();
      jelly.add(mesh(new THREE.SphereGeometry(0.24, 10, 6, 0, TAU, 0, Math.PI / 2), basic(colour, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })));
      for (let n = 0; n < 5; n += 1) jelly.add(box(0.015, 0.5, 0.015, basic(colour, { transparent: true, opacity: 0.5 }), [Math.cos(n * 1.26) * 0.13, -0.25, Math.sin(n * 1.26) * 0.13]));
      return jelly;
    });
    return (dt, t, k, c) => {
      pack.forEach((jelly, i) => {
        const { seed } = jelly.userData;
        const a = seed * TAU + t * 0.07, r = 2 + 4 * ((seed * 5) % 1);
        jelly.visible = i <= 13 * k;
        jelly.position.set(c.home.x + Math.cos(a) * r, c.home.y - 0.6 + ((seed * 11 + t * 0.045) % 1) * 2.4, c.home.z + Math.sin(a) * r);
        const beat = 1 + 0.16 * Math.sin(t * 2.4 + seed * 30);
        jelly.scale.set(beat, 1 / beat, beat);
      });
      c.shine(pack[0].position, 0x5ad8ff, 11 * k);
    };
  },

  bird(root) {
    const bird = new THREE.Group();
    const yellow = lambert(0xffd93b, { emissive: 0x6b5200 });
    const wings = flapper(0.15, 0.12, 0xf2c21e, 0xffd93b);
    bird.add(box(0.11, 0.12, 0.18, yellow), box(0.09, 0.09, 0.09, yellow, [0, 0.09, -0.1]), mesh(new THREE.ConeGeometry(0.022, 0.06, 4).rotateX(-Math.PI / 2), lambert(0xff8a1e), [0, 0.085, -0.17]), box(0.06, 0.02, 0.12, yellow, [0, 0.01, 0.13]), wings);
    root.add(bird);
    let ready = false;
    return (dt, t, k, c) => {
      const a = t * 0.9;
      const x = c.x + c.ahead.x * 1.9 + c.right.x * Math.sin(a) * 1.1, z = c.z + c.ahead.z * 1.9 + c.right.z * Math.sin(a) * 1.1;
      if (!ready) { bird.position.set(x, c.y + 1, z); ready = true; }
      const pull = Math.min(1, dt * 2.2);
      const px = bird.position.x, pz = bird.position.z;
      bird.position.x += (x - px) * pull;
      bird.position.z += (z - pz) * pull;
      bird.position.y += (c.y + 0.1 + Math.sin(t * 2.3) * 0.16 - bird.position.y) * pull;
      if (Math.hypot(bird.position.x - px, bird.position.z - pz) > 0.002) bird.rotation.y = aim(bird.position.x - px, bird.position.z - pz);
      wings.userData.flap(Math.sin(t * 26) * 0.9);
    };
  },

  // Blue leads to ore. Red, asked for with a negative strength, leads away.
  wisp(root, k0) {
    const colour = k0 < 0 ? 0xff5a3c : 0x6fd0ff;
    const core = mesh(new THREE.SphereGeometry(0.085, 8, 6), basic(0xffffff, { fog: false }));
    const glow = mesh(new THREE.SphereGeometry(0.22, 10, 8), basic(colour, { transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const wisp = new THREE.Group();
    wisp.add(core, glow);
    root.add(wisp);
    let ready = false;
    return (dt, t, k, c) => {
      const ore = c.nearestOre();
      let x = c.ahead.x, z = c.ahead.z, reach = 2.6, rise = 0;
      if (ore) {
        const dx = ore.x - c.x, dz = ore.z - c.z, gap = Math.hypot(dx, dz) || 1;
        const way = k0 < 0 ? -1 : 1;
        x = (dx / gap) * way; z = (dz / gap) * way;
        // Goes ahead, comes back, goes ahead.
        reach = Math.min(way > 0 ? gap : 9, 2.1 + 1.2 * (0.5 + 0.5 * Math.sin(t * 1.3)));
        rise = way > 0 ? Math.max(-1.1, Math.min(1.1, (ore.y - c.y) * (reach / gap))) : 0;
      }
      const to = [c.x + x * reach, c.y - 0.15 + rise + Math.sin(t * 3.1) * 0.12, c.z + z * reach];
      if (!ready) { wisp.position.set(c.x, c.feet, c.z); ready = true; }
      const pull = Math.min(1, dt * 2.8);
      ['x', 'y', 'z'].forEach((axis, i) => { wisp.position[axis] += (to[i] - wisp.position[axis]) * pull; });
      glow.scale.setScalar(1 + 0.25 * Math.sin(t * 7));
      c.shine(wisp.position, colour, 6 * Math.abs(k));
    };
  },

  spider(root) {
    const spider = new THREE.Group();
    const black = lambert(0x1a1216, { emissive: 0x0a0406 });
    spider.add(mesh(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.8, 1.25), black, [0, 0, 0.16]), mesh(new THREE.SphereGeometry(0.11, 7, 5), black, [0, -0.01, -0.12]));
    for (const x of [-0.045, 0.045]) spider.add(box(0.03, 0.03, 0.02, basic(0xff3a2a), [x, 0.03, -0.22]));
    const legs = [];
    for (const side of [-1, 1]) for (let i = 0; i < 4; i += 1) {
      const leg = new THREE.Group();
      leg.add(box(0.34, 0.022, 0.022, black, [side * 0.17, 0.09, 0]), box(0.022, 0.3, 0.022, black, [side * 0.34, -0.05, 0]));
      leg.rotation.y = side * (i - 1.5) * 0.42;
      spider.add(leg);
      legs.push(leg);
    }
    const thread = box(0.012, 1, 0.012, basic(0xd9dde2, { transparent: true, opacity: 0.6 }));
    root.add(spider, thread);
    return (dt, t, k, c) => {
      const x = c.home.x + Math.cos(t * 0.13) * 1.9, z = c.home.z + Math.sin(t * 0.13) * 1.9;
      const y = c.home.y + 0.5 - 0.8 * k + Math.sin(t * 0.6) * 0.55;
      spider.position.set(x, y, z);
      spider.rotation.y = aim(c.x - x, c.z - z);
      legs.forEach((leg, i) => { leg.rotation.z = Math.sin(t * 5 + i * 1.7) * 0.13; });
      thread.position.set(x, y + 2, z);
      thread.scale.y = 4;
    };
  },
};

export const BEING_PIECES = Object.keys(MAKERS);

export function createBeings(scene) {
  const live = new Map();
  // One light between all of them. Adding and removing lights makes every
  // material in the cave start again, which is a stutter nobody needs.
  const light = new THREE.PointLight(0xffffff, 0, 15, 1.5);
  scene.add(light);
  const shine = (at, colour, bright) => { light.position.copy(at); light.color.setHex(colour); light.intensity = bright; };
  let wanted = {};
  const home = new THREE.Vector3();
  let settled = false;

  return {
    want(pieces) {
      wanted = Object.fromEntries(Object.entries(pieces).filter(([kind]) => MAKERS[kind]));
      for (const [kind, k] of Object.entries(wanted)) {
        if (live.has(kind)) continue;
        const root = new THREE.Group();
        root.name = `being:${kind}`;
        scene.add(root);
        live.set(kind, { root, step: MAKERS[kind](root, k), k: 0 });
      }
    },
    ease(dt, t, ctx) {
      light.intensity = 0;
      if (!live.size) { settled = false; return; }
      // Things that keep to a place rather than to you drift after you slowly.
      if (!settled || home.distanceTo(ctx.at) > 9) { home.copy(ctx.at); settled = true; }
      home.lerp(ctx.at, Math.min(1, dt * 0.35));
      const c = { ...ctx, home, shine };
      for (const [kind, being] of live) {
        const to = wanted[kind] ?? 0;
        being.k += (to - being.k) * Math.min(1, dt * 2);
        if (to === 0 && Math.abs(being.k) < 0.03) {
          scene.remove(being.root);
          disposeModel(being.root);
          live.delete(kind);
          continue;
        }
        being.step(dt, t, being.k, c);
      }
    },
    get active() { return [...live.keys()]; },
  };
}
