// What a fate puts in the air: snow, ash, petals, stars, letters.
//
// Every speck is a seed. The graphics chip works out where each one is from
// the time alone and wraps it round the player, so a cave full of falling
// paper costs the game nothing per frame.

import * as THREE from 'three';

const SHAPE = { dot: 0, streak: 1, ring: 2, petal: 3, star: 4, square: 5, smoke: 6, feather: 7, letters: 8, notes: 9 };
const WARM = [0xff7a2a, 0xffb04a, 0xff4a1a];
const PAPER = [0xff4d6d, 0xffd166, 0x4dd6ff, 0x7bea7b, 0xc77dff];

// speed is blocks a second, sway is how far a speck wanders, glow ignores fog.
const KINDS = {
  snow: { count: 600, size: 0.1, fall: -0.9, sway: 0.5, colours: [0xffffff, 0xd6ecff], shape: 'dot', light: 0.9 },
  rain: { count: 620, size: 0.26, fall: -13, sway: 0, colours: [0x9fc8e8], shape: 'streak', light: 0.45 },
  drips: { count: 130, size: 0.2, fall: -7, sway: 0, colours: [0x8fc4dd], shape: 'streak', light: 0.6 },
  dust: { count: 420, size: 0.075, fall: -0.05, sway: 0.7, colours: [0xd8b48a, 0xffdcb0], shape: 'dot', light: 0.8 },
  ash: { count: 460, size: 0.12, fall: -0.55, sway: 0.6, colours: [0x8a8482, 0x5c5756, 0xb5aeac], shape: 'petal', light: 0.8 },
  embers: { count: 340, size: 0.1, fall: 1.15, sway: 0.7, colours: WARM, shape: 'dot', light: 1, glow: true },
  bubbles: { count: 240, size: 0.18, fall: 0.85, sway: 0.25, colours: [0xa8e6ff, 0xd6f5ff], shape: 'ring', light: 0.8 },
  spores: { count: 420, size: 0.1, fall: 0.12, sway: 0.9, colours: [0xc7e07a, 0xe8d9a0, 0x9ad1a0], shape: 'dot', light: 0.85, glow: true },
  motes: { count: 340, size: 0.09, fall: 0.18, sway: 0.5, colours: [0xffe3a0, 0xfff5d6], shape: 'star', light: 1, glow: true },
  petals: { count: 300, size: 0.19, fall: -0.7, sway: 1, colours: [0xffb3c6, 0xff8fab, 0xffe0e9], shape: 'petal', light: 0.95 },
  sparks: { count: 210, size: 0.11, fall: 2.6, sway: 1.5, colours: [0xa8f0ff, 0xffffff, 0x6fb7ff], shape: 'star', light: 1, glow: true },
  stars: { count: 300, size: 0.17, fall: -1.5, sway: 0.08, colours: [0xffffff, 0xbfd0ff, 0xffe9b8], shape: 'star', light: 1, glow: true },
  rubble: { count: 60, size: 0.34, fall: -9, sway: 0, colours: [0x8a3a16, 0x6b2b10, 0xa85020], shape: 'square', light: 0.8 },
  feathers: { count: 170, size: 0.36, fall: -0.45, sway: 1.3, colours: [0xffffff, 0xe6e0d6], shape: 'feather', light: 0.9 },
  smoke: { count: 90, size: 1.9, fall: 0.22, sway: 0.6, colours: [0x3a332e, 0x57504a], shape: 'smoke', light: 0.22 },
  confetti: { count: 360, size: 0.16, fall: -1.4, sway: 1, colours: PAPER, shape: 'square', light: 1 },
  letters: { count: 190, size: 0.36, fall: 0.3, sway: 0.7, colours: [0xffe6c8, 0xe0b890], shape: 'letters', light: 0.85 },
  notes: { count: 130, size: 0.4, fall: 0.5, sway: 0.8, colours: [0xffd166, 0xff9ecb, 0x9be7ff], shape: 'notes', light: 1, glow: true },
  plankton: { count: 480, size: 0.085, fall: 0.05, sway: 1.1, colours: [0x38e0ff, 0x58ffc2, 0x6a7bff], shape: 'dot', light: 1, glow: true },
};

export const AIR_PIECES = Object.keys(KINDS);
const BOX = new THREE.Vector3(15, 10, 15);
const AT_ONCE = 3;

let glyphs = null;
function glyphSheet() {
  if (glyphs) return glyphs;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 46px Georgia, serif';
  [...'eaotnsry'].forEach((c, i) => g.fillText(c, 32 + i * 64, 34));
  glyphs = new THREE.CanvasTexture(canvas);
  return glyphs;
}

const VERTEX = `
attribute vec4 seed; attribute vec3 tint;
uniform float t; uniform float size; uniform float fall; uniform float sway; uniform vec3 box; uniform float scale; uniform float amount;
varying vec3 colour; varying float shown; varying vec2 turn; varying float pick;
void main() {
  vec3 p = seed.xyz * box;
  p.y += fall * t * (0.7 + 0.6 * seed.w);
  p.x += sway * sin(t * (0.4 + seed.w) + seed.x * 40.0);
  p.z += sway * cos(t * (0.35 + seed.y) + seed.z * 40.0);
  vec3 away = mod(p - cameraPosition, box) - box * 0.5;
  vec4 seen = viewMatrix * vec4(cameraPosition + away, 1.0);
  gl_Position = projectionMatrix * seen;
  float near = length(away / (box * 0.5));
  shown = smoothstep(1.0, 0.6, near) * smoothstep(0.35, 0.9, -seen.z) * step(seed.w * 0.999, amount);
  colour = tint;
  float spin = t * (seed.x - 0.5) * 5.0 + seed.y * 6.28;
  turn = vec2(cos(spin), sin(spin));
  pick = floor(seed.z * 8.0);
  gl_PointSize = shown > 0.0 ? size * scale * (0.6 + 0.8 * seed.y) / max(0.1, -seen.z) : 0.0;
}`;

const FRAGMENT = `
uniform int shape; uniform float light; uniform sampler2D sheet; uniform float t;
varying vec3 colour; varying float shown; varying vec2 turn; varying float pick;
void main() {
  vec2 p = gl_PointCoord - 0.5; float a = 0.0; vec3 c = colour;
  vec2 r = mat2(turn.x, -turn.y, turn.y, turn.x) * p;
  if (shape == 0) a = smoothstep(0.5, 0.12, length(p));
  else if (shape == 1) a = smoothstep(0.07, 0.0, abs(p.x)) * smoothstep(0.5, 0.2, abs(p.y));
  else if (shape == 2) { float d = length(p); a = smoothstep(0.07, 0.0, abs(d - 0.38)) + 0.7 * smoothstep(0.12, 0.0, length(p - vec2(-0.15, -0.15))); }
  else if (shape == 3) a = smoothstep(0.5, 0.42, length(r * vec2(1.0, 1.3 + 1.3 * abs(turn.y))));
  else if (shape == 4) a = smoothstep(0.5, 0.0, length(p)) * 0.5 + smoothstep(0.06, 0.0, abs(p.x)) * smoothstep(0.5, 0.0, abs(p.y)) + smoothstep(0.06, 0.0, abs(p.y)) * smoothstep(0.5, 0.0, abs(p.x));
  else if (shape == 5) { vec2 s = abs(r * vec2(1.0, 1.0 + 1.2 * abs(turn.x))); a = step(max(s.x, s.y), 0.33); c *= 0.75 + 0.35 * turn.x; }
  else if (shape == 6) a = pow(smoothstep(0.5, 0.0, length(p)), 1.6);
  else if (shape == 7) { a = smoothstep(0.02, 0.0, abs(r.x + 0.5 * r.y * r.y) - 0.1 * (1.0 - 3.5 * r.y * r.y)) * step(abs(r.y), 0.46); c *= 0.8 + 0.2 * step(0.012, abs(r.x + 0.5 * r.y * r.y)); }
  else if (shape == 8) a = texture2D(sheet, vec2((pick + r.x + 0.5) / 8.0, 0.5 - r.y)).a * step(max(abs(r.x), abs(r.y)), 0.48);
  else { float stem = step(abs(p.x - 0.14), 0.03) * step(-0.4, p.y) * step(p.y, 0.26); float head = step(length((p - vec2(0.02, 0.27)) * vec2(0.9, 1.3)), 0.16); float flag = step(abs(p.y + 0.3 - (p.x - 0.14) * 0.6), 0.06) * step(0.12, p.x) * step(p.x, 0.36); a = max(max(stem, head), flag); }
  a *= shown * light;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
}`;

export function createAir(scene) {
  const live = new Map();
  let wanted = {};
  let scale = 600;

  function open(kind) {
    const k = KINDS[kind];
    const seeds = new Float32Array(k.count * 4);
    const tints = new Float32Array(k.count * 3);
    const colour = new THREE.Color();
    for (let i = 0; i < k.count; i += 1) {
      for (let j = 0; j < 3; j += 1) seeds[i * 4 + j] = Math.random();
      // The last number doubles as the order specks turn up in.
      seeds[i * 4 + 3] = (i + 0.5) / k.count;
      // These go to the screen as they are, so they stay in screen colours.
      colour.setHex(k.colours[i % k.colours.length], THREE.LinearSRGBColorSpace).toArray(tints, i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k.count * 3), 3));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
    geometry.setAttribute('tint', new THREE.BufferAttribute(tints, 3));
    const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: k.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        t: { value: Math.random() * 90 }, size: { value: k.size }, fall: { value: k.fall }, sway: { value: k.sway },
        box: { value: BOX }, scale: { value: scale }, amount: { value: 0 },
        shape: { value: SHAPE[k.shape] }, light: { value: k.light },
        sheet: { value: k.shape === 'letters' ? glyphSheet() : null },
      },
    }));
    points.frustumCulled = false;
    points.renderOrder = 4;
    points.name = `air:${kind}`;
    scene.add(points);
    return { points, amount: 0 };
  }

  return {
    want(pieces) {
      // The thickest few. Any more is fog.
      const most = Object.entries(pieces).filter(([kind]) => KINDS[kind])
        .sort((a, b) => b[1] - a[1]).slice(0, AT_ONCE);
      wanted = Object.fromEntries(most);
      for (const kind in wanted) if (!live.has(kind)) live.set(kind, open(kind));
    },
    /** How many screen pixels one block covers at one block away. */
    fit(pixels) { scale = pixels; },
    ease(dt) {
      for (const [kind, air] of live) {
        const to = wanted[kind] ?? 0;
        air.amount += (to - air.amount) * Math.min(1, dt * 1.8);
        if (to === 0 && air.amount < 0.01) {
          scene.remove(air.points);
          air.points.geometry.dispose();
          air.points.material.dispose();
          live.delete(kind);
          continue;
        }
        const u = air.points.material.uniforms;
        u.t.value += dt;
        u.amount.value = air.amount;
        u.scale.value = scale;
      }
    },
    get active() { return [...live.keys()]; },
  };
}
