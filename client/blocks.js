// What the cave is made of.
//
// Sixteen-pixel faces painted at start-up: rough rock, rock with ore in it, and
// rock with gems in it. Ore and gems keep their own glow map, so the gear that
// makes them shine lights the seams and not the stone around them.

import * as THREE from 'three';

const SIZE = 16;

// Small seeded generator, so the cave looks the same every time it is opened.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function texture(paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d');
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const [r, gr, b] = paint(x, y);
      g.fillStyle = `rgb(${Math.round(r)},${Math.round(gr)},${Math.round(b)})`;
      g.fillRect(x, y, 1, 1);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  return map;
}

// Patches of four tones with a few cracks, darker along two edges.
function rockTones(seed) {
  const random = seeded(seed);
  const coarse = Array.from({ length: 36 }, () => random());
  const tones = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const patch = coarse[Math.floor(y / 3) * 6 + Math.floor(x / 3)];
      let tone = [0.78, 0.9, 1, 1.12][Math.floor((patch * 0.6 + random() * 0.4) * 4)] ?? 1;
      if (x === SIZE - 1 || y === SIZE - 1) tone *= 0.74;
      else if (x === 0 || y === 0) tone *= 1.1;
      tones[y * SIZE + x] = tone;
    }
  }
  for (let c = 0; c < 3; c += 1) {
    let x = 2 + Math.floor(random() * 12), y = 2 + Math.floor(random() * 8);
    for (let i = 0; i < 5; i += 1) {
      tones[y * SIZE + x] *= 0.83;
      x = Math.min(14, Math.max(1, x + Math.floor(random() * 3) - 1));
      y = Math.min(14, y + 1);
    }
  }
  return tones;
}

// Clusters of two to five pixels, clear of the edges.
function seams(seed, clusters) {
  const random = seeded(seed);
  const found = new Map();
  for (let c = 0; c < clusters; c += 1) {
    let x = 2 + Math.floor(random() * 11), y = 2 + Math.floor(random() * 11);
    for (let i = 0; i < 5; i += 1) {
      found.set(y * SIZE + x, 0.78 + random() * 0.34);
      x = Math.min(13, Math.max(2, x + Math.floor(random() * 3) - 1));
      y = Math.min(13, Math.max(2, y + Math.floor(random() * 3) - 1));
    }
  }
  return found;
}

const ROCK = [222, 82, 20];

function block({ seed, colour, clusters, emissive }) {
  const tones = rockTones(seed);
  const veins = colour ? seams(seed + 1, clusters) : new Map();
  const map = texture((x, y) => {
    const i = y * SIZE + x;
    const base = veins.has(i) ? colour : ROCK;
    const tone = veins.get(i) ?? tones[i];
    return base.map((v) => Math.min(255, v * tone));
  });
  if (!colour) return new THREE.MeshLambertMaterial({ map });
  const emissiveMap = texture((x, y) => (veins.has(y * SIZE + x) ? [255, 255, 255] : [14, 14, 14]));
  return new THREE.MeshLambertMaterial({ map, emissive, emissiveMap });
}

/** Indexed by voxel type: 0 empty, 1 rock, 2 ore, 3 gem. */
export function createVoxelMaterials() {
  return [
    null,
    block({ seed: 11 }),
    block({ seed: 23, colour: [255, 200, 70], clusters: 8, emissive: 0xb87410 }),
    block({ seed: 37, colour: [96, 236, 255], clusters: 7, emissive: 0x1a8fa5 }),
  ];
}

/** A steady brightness for one block position, between 0.8 and 1.08. */
export function blockShade(x, y, z) {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(z, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491);
  return 0.8 + (((h ^ (h >>> 13)) >>> 0) / 4294967296) * 0.28;
}
