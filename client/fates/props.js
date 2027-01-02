// What a fate grows out of the floor: flowers, graves, candles, doors.
//
// Each kind is a handful of boxes and cones put together once. They come up
// on open floor near the player and, as the player walks on, come up again
// further along.

import * as THREE from 'three';

// [shape, size, place, colour, glow, turn]. Sizes are width, height, depth.
const box = (size, at, colour, glow = 0, turn = [0, 0, 0]) => ({ make: () => new THREE.BoxGeometry(...size), at, colour, glow, turn });
const cone = (size, at, colour, glow = 0, turn = [0, 0, 0]) => ({ make: () => new THREE.ConeGeometry(size[0], size[1], size[2] ?? 5), at, colour, glow, turn });
const ball = (size, at, colour, glow = 0, squash = 1) => ({ make: () => new THREE.SphereGeometry(size, 7, 5).scale(1, squash, 1), at, colour, glow, turn: [0, 0, 0] });

const flower = (head, heart) => [
  box([0.035, 0.42, 0.035], [0, 0.21, 0], 0x2f7a35),
  box([0.16, 0.02, 0.06], [0.07, 0.15, 0], 0x3f9a45, 0, [0, 0.4, 0.4]),
  ...[0, 1, 2, 3, 4].map((i) => box([0.13, 0.03, 0.1],
    [Math.cos(i * 1.257) * 0.1, 0.44, Math.sin(i * 1.257) * 0.1], head, 0.3, [0, -i * 1.257, 0.35])),
  ball(0.055, [0, 0.46, 0], heart, 0.5),
];

const SHAPES = {
  mushroom: [
    box([0.1, 0.34, 0.1], [0, 0.17, 0], 0xe8dcc4, 0.15),
    { make: () => new THREE.SphereGeometry(0.26, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), at: [0, 0.3, 0], colour: 0xc8553d, glow: 0.45, turn: [0, 0, 0] },
    box([0.07, 0.02, 0.07], [0.1, 0.5, 0.06], 0xfff1d6, 0.5),
    box([0.06, 0.02, 0.06], [-0.09, 0.51, -0.05], 0xfff1d6, 0.5),
    box([0.05, 0.16, 0.05], [0.26, 0.08, 0.14], 0xe8dcc4, 0.15),
    { make: () => new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), at: [0.26, 0.14, 0.14], colour: 0xd9744f, glow: 0.45, turn: [0, 0, 0] },
  ],
  crystal: [
    cone([0.15, 1.05, 5], [0, 0.5, 0], 0x7be8ff, 0.9),
    cone([0.11, 0.74, 5], [0.2, 0.33, 0.05], 0x9d8bff, 0.9, [0, 0, -0.42]),
    cone([0.1, 0.62, 5], [-0.17, 0.28, 0.1], 0xff9df0, 0.9, [0.2, 0, 0.5]),
    cone([0.07, 0.4, 5], [0.02, 0.19, -0.2], 0x7be8ff, 0.9, [-0.6, 0, 0]),
  ],
  flower: flower(0xff8fc7, 0xffd84d),
  poppy: flower(0xd81e2c, 0x1a0c0c),
  thorn: [
    box([0.07, 0.07, 1.25], [0, 0.16, 0], 0x3b2a1a, 0, [0.25, 0.3, 0]),
    box([0.06, 0.06, 1.1], [0.1, 0.24, 0.05], 0x4a3420, 0, [-0.35, 1.4, 0]),
    ...[-0.45, -0.25, -0.05, 0.15, 0.35].flatMap((z, i) => [
      cone([0.025, 0.2, 4], [0.03 * i, 0.3 - z * 0.2, z], 0x9a7a58, 0, [0.3, 0, i % 2 ? 0.5 : -0.5]),
      cone([0.02, 0.16, 4], [z, 0.34, 0.05 * i], 0x9a7a58, 0, [i % 2 ? 0.6 : -0.4, 0, 0.2]),
    ]),
  ],
  candle: [
    box([0.13, 0.3, 0.13], [0, 0.15, 0], 0xf0e4c8, 0.35),
    box([0.16, 0.05, 0.1], [0.02, 0.03, 0.03], 0xf0e4c8, 0.2),
    box([0.02, 0.05, 0.02], [0, 0.32, 0], 0x1a1210),
    cone([0.045, 0.16, 6], [0, 0.42, 0], 0xffb23d, 3),
    box([0.09, 0.19, 0.09], [0.19, 0.095, 0.08], 0xe6d8b8, 0.35),
    cone([0.035, 0.12, 6], [0.19, 0.27, 0.08], 0xffb23d, 3),
  ],
  grave: [
    box([0.6, 0.78, 0.14], [0, 0.39, 0], 0x8b8a90),
    { make: () => new THREE.CylinderGeometry(0.3, 0.3, 0.14, 10, 1, false, 0, Math.PI), at: [0, 0.78, 0], colour: 0x8b8a90, glow: 0, turn: [Math.PI / 2, -Math.PI / 2, 0] },
    box([0.32, 0.03, 0.02], [0, 0.62, 0.075], 0x3c3b42),
    box([0.24, 0.03, 0.02], [0, 0.52, 0.075], 0x3c3b42),
    box([0.06, 0.24, 0.02], [0, 0.76, 0.075], 0x4a4950),
    box([0.72, 0.1, 0.3], [0, 0.05, 0.03], 0x6c6b72),
    box([0.64, 0.07, 1.2], [0, 0.03, 0.72], 0x3d2a1c),
  ],
  bone: [
    box([0.52, 0.06, 0.06], [0.05, 0.05, 0.12], 0xe6dcc3, 0, [0, 0.5, 0]),
    ball(0.055, [0.27, 0.06, -0.01], 0xe6dcc3), ball(0.055, [-0.18, 0.06, 0.25], 0xe6dcc3),
    box([0.4, 0.05, 0.05], [-0.1, 0.04, -0.2], 0xd8ccb0, 0, [0, -0.8, 0]),
    ball(0.15, [-0.2, 0.15, -0.04], 0xefe6d0, 0, 0.95),
    box([0.16, 0.08, 0.1], [-0.2, 0.05, 0.06], 0xe6dcc3),
    box([0.05, 0.05, 0.02], [-0.255, 0.16, 0.1], 0x120c0a), box([0.05, 0.05, 0.02], [-0.145, 0.16, 0.1], 0x120c0a),
  ],
  coin: [0, 1, 2, 3, 4, 5, 6].map((i) => ({
    make: () => new THREE.CylinderGeometry(0.11, 0.11, 0.035, 10),
    at: [Math.cos(i * 2.4) * 0.05 * i, 0.03 + (i % 4) * 0.037, Math.sin(i * 2.4) * 0.05 * i],
    colour: 0xffc83d, glow: 0.55, turn: [i % 3 ? 0 : 0.25, 0, i % 2 ? 0 : 0.15],
  })),
  door: [
    box([0.14, 2.3, 0.18], [-0.62, 1.15, 0], 0x6b4226), box([0.14, 2.3, 0.18], [0.62, 1.15, 0], 0x6b4226),
    box([1.38, 0.16, 0.2], [0, 2.32, 0], 0x6b4226),
    box([1.1, 2.24, 0.02], [0, 1.12, 0], 0xffe2a6, 1.5),
    box([0.95, 2.18, 0.07], [-0.78, 1.1, 0.42], 0x8f5a32, 0, [0, 1.05, 0]),
    ball(0.05, [-0.52, 1.05, 0.83], 0xffd27a, 0.5),
  ],
};

export const PROP_PIECES = Object.keys(SHAPES);
const MOST = { door: 5, grave: 14, crystal: 18, thorn: 20, bone: 18, candle: 20, coin: 20 };
const TALL = { door: 3, crystal: 2 };

function assemble(parts) {
  const position = [], normal = [], color = [], glow = [];
  const tint = new THREE.Color();
  for (const part of parts) {
    const piece = part.make().toNonIndexed();
    piece.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...part.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.turn)), new THREE.Vector3(1, 1, 1),
    ));
    tint.setHex(part.colour);
    position.push(...piece.attributes.position.array);
    normal.push(...piece.attributes.normal.array);
    for (let i = 0; i < piece.attributes.position.count; i += 1) { color.push(tint.r, tint.g, tint.b); glow.push(part.glow); }
    piece.dispose();
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  whole.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  whole.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  whole.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
  return whole;
}

function glowing() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow; varying float lit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nlit = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float lit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * lit;');
  };
  material.customProgramCacheKey = () => 'fate-prop';
  return material;
}

export function createProps(scene, solidAt) {
  const live = new Map();
  let wanted = {};
  const put = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const size = new THREE.Vector3();

  function open(kind) {
    const most = MOST[kind] ?? 26;
    const mesh = new THREE.InstancedMesh(assemble(SHAPES[kind]), glowing(), most);
    mesh.frustumCulled = false;
    mesh.name = `prop:${kind}`;
    mesh.count = 0;
    scene.add(mesh);
    return { mesh, most, spots: [], next: 0 };
  }

  // Open floor somewhere between two and eight blocks off.
  function floorNear(kind, x, y, z) {
    const angle = Math.random() * Math.PI * 2;
    const far = 2 + Math.random() * 6.5;
    const bx = Math.round(x + Math.cos(angle) * far), bz = Math.round(z + Math.sin(angle) * far);
    for (let by = Math.round(y) + 2; by > y - 6; by -= 1) {
      if (!solidAt(bx, by, bz)) continue;
      for (let over = 1; over <= (TALL[kind] ?? 1); over += 1) if (solidAt(bx, by + over, bz)) return null;
      return { x: bx, y: by + 0.5, z: bz };
    }
    return null;
  }

  function write(prop) {
    prop.mesh.count = prop.spots.length;
    prop.spots.forEach((spot, i) => {
      turn.setFromAxisAngle(up, spot.turn);
      const s = spot.size * spot.grown;
      put.compose(spot, turn, size.set(s, s, s));
      prop.mesh.setMatrixAt(i, put);
    });
    prop.mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    want(pieces) {
      wanted = Object.fromEntries(Object.entries(pieces).filter(([kind]) => SHAPES[kind]));
      for (const kind in wanted) if (!live.has(kind)) live.set(kind, open(kind));
    },
    ease(dt, at) {
      for (const [kind, prop] of live) {
        const share = wanted[kind] ?? 0;
        const many = share ? Math.max(3, Math.round(prop.most * share)) : 0;
        prop.next -= dt;
        if (prop.spots.length < many && prop.next <= 0) {
          prop.next = 0.09;
          const spot = floorNear(kind, at.x, at.y, at.z);
          const room = kind === 'door' ? 2.5 : 0.9;
          if (spot && prop.spots.every((s) => Math.hypot(s.x - spot.x, s.z - spot.z) > room)) {
            prop.spots.push({
              x: spot.x + (kind === 'door' ? 0 : (Math.random() - 0.5) * 0.5), y: spot.y, z: spot.z + (kind === 'door' ? 0 : (Math.random() - 0.5) * 0.5),
              turn: kind === 'door' || kind === 'grave' ? Math.round(Math.random() * 3) * Math.PI / 2 : Math.random() * 6.28,
              size: kind === 'door' || kind === 'grave' ? 1 : 0.75 + Math.random() * 0.6, grown: 0,
            });
          }
        }
        for (let i = prop.spots.length - 1; i >= 0; i -= 1) {
          const spot = prop.spots[i];
          const stays = i < many && solidAt(Math.round(spot.x), Math.round(spot.y - 0.5), Math.round(spot.z))
            && Math.hypot(spot.x - at.x, spot.y - at.y, spot.z - at.z) < 13;
          spot.grown += ((stays ? 1 : 0) - spot.grown) * Math.min(1, dt * (stays ? 3.5 : 6));
          if (!stays && spot.grown < 0.05) prop.spots.splice(i, 1);
        }
        if (!share && !prop.spots.length) {
          scene.remove(prop.mesh);
          prop.mesh.geometry.dispose();
          prop.mesh.material.dispose();
          prop.mesh.dispose();
          live.delete(kind);
        } else write(prop);
      }
    },
    /** Where the doors stand, for anybody walking into one. */
    doors: () => (live.get('door')?.spots ?? []).filter((spot) => spot.grown > 0.8),
    get active() { return [...live.keys()]; },
  };
}
